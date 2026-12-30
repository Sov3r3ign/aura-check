// Vercel serverless function.
// Calls Google Gemini (free tier). If Gemini is unavailable, rate limited, blocked or
// returns junk, a built-in scorer answers instead, so users always get a result.
// The API key never reaches the browser.

const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
const MAX_OUTPUT_TOKENS = 1200;
const MAX_IMAGES = 5;
const MAX_TEXT = 2000;
const LIMIT = 15; // checks per IP per hour (best-effort, per server instance)
const WINDOW_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 20000;
const hits = new Map();

function limited(ip) {
  const now = Date.now();
  const fresh = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  fresh.push(now);
  hits.set(ip, fresh);
  return fresh.length > LIMIT;
}

/* ---------- Gemini ---------- */

function toParts(content) {
  if (typeof content === "string") return [{ text: content }];
  return content
    .map((b) => {
      if (b.type === "text" && typeof b.text === "string") return { text: b.text.slice(0, MAX_TEXT) };
      if (b.type === "image" && b.source?.data && String(b.source.media_type).startsWith("image/")) {
        return { inlineData: { mimeType: b.source.media_type, data: b.source.data } };
      }
      return null;
    })
    .filter(Boolean);
}

function parseResult(raw) {
  const clean = String(raw || "").replace(/```json|```/g, "").trim();
  let obj;
  try {
    obj = JSON.parse(clean);
  } catch {
    const m = clean.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { obj = JSON.parse(m[0]); } catch { return null; }
  }
  const score = Number(obj.score);
  if (!Number.isFinite(score) || typeof obj.verdict !== "string") return null;
  const list = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, 3) : []);
  return {
    score: Math.max(0, Math.min(10000, Math.round(score))),
    tier: obj.tier,
    verdict: obj.verdict.slice(0, 500),
    gains: list(obj.gains),
    losses: list(obj.losses),
  };
}

async function askGemini(system, content) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        signal: ctrl.signal,
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: toParts(content) }],
          generationConfig: {
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            temperature: 0.9,
            responseMimeType: "application/json",
          },
        }),
      }
    );
    if (!r.ok) {
      console.error("Gemini error", r.status, (await r.text()).slice(0, 300));
      return null;
    }
    const data = await r.json();
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
    const parsed = parseResult(text);
    if (!parsed) console.error("Gemini returned unusable output", data.candidates?.[0]?.finishReason);
    return parsed;
  } catch (e) {
    console.error("Gemini request failed", e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- Built-in fallback scorer ---------- */

const NEG = ["tripped","fell","wrong","awkward","forgot","embarrass","cringe","fail","stuck","late","lost","ghost","ignored","spilled","crash","walked into","too long","oops","mistake","sorry","fumbled","cried","panic"];
const POS = ["helped","won","saved","nailed","confident","smooth","aced","clutch","held the door","compliment","perfect","dance","laughed it off","handled","calm","kind","creative","funny","stylish","fit"];

const VERDICTS = {
  RADIOACTIVE: [
    "That is legendary behaviour. The council is standing up. Screenshot this before it gets patched.",
    "Main character energy, unmatched. People will retell this story without you in the room.",
    "Absolutely unreal. The aura here is visible from space and the council is jealous.",
  ],
  "S-TIER": [
    "Genuinely impressive. You made it look easy and everyone noticed.",
    "That's real aura. Not perfect, but the kind people quietly respect.",
    "Clean execution. The council nods once, which is rare.",
  ],
  BASED: [
    "Solid work. No notes, no drama, just good vibes and a respectable score.",
    "You handled it fine. Not a legend, not a liability, and that's a win.",
    "Based enough to survive the group chat. Take the point and move on.",
  ],
  MID: [
    "It happened and nobody will remember it. Forgettable energy, but safe.",
    "Neither good nor bad. The council yawned mid-verdict.",
    "A perfectly average moment. Your aura is on idle, waiting for a better plot.",
  ],
  "L RIZZ": [
    "That one's going to replay in your head at 3am. The council felt it too.",
    "Bold choice, wrong outcome. Aura took a visible hit here.",
    "Rough. Not fatal, but someone definitely told the story afterwards.",
  ],
  COOKED: [
    "Well. That's cooked. The council would like a moment of silence.",
    "Critical aura damage. Recovery is possible but it starts with never mentioning this again.",
    "Absolute disaster, and honestly iconic for it. Rebuild from here.",
  ],
};
const GAINS = [
  "Committed fully to the moment","Recovered with some style","Kept it surprisingly calm","Made it a story worth telling",
  "Owned the chaos","Didn't panic in public","Genuine, unforced energy","Good instincts in the clutch",
];
const LOSSES = [
  "Hesitated at the worst moment","Too many witnesses","Tried to explain it afterwards","Visible second thoughts",
  "Awkward eye contact","Overcorrected mid-moment","Left a pause nobody could fill","The follow-up made it worse",
];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function tierFor(s) {
  return s >= 9000 ? "RADIOACTIVE" : s >= 7000 ? "S-TIER" : s >= 5000 ? "BASED" : s >= 3000 ? "MID" : s >= 1000 ? "L RIZZ" : "COOKED";
}

function fallbackResult(content) {
  let text = "";
  let mediaSize = 0;
  if (typeof content === "string") text = content;
  else for (const b of content) {
    if (b.type === "text") text += " " + b.text;
    if (b.type === "image") mediaSize += (b.source?.data || "").length;
  }
  const lower = text.toLowerCase();
  const neg = NEG.filter((w) => lower.includes(w)).length;
  const pos = POS.filter((w) => lower.includes(w)).length;
  const rand = mulberry32(hash(lower) ^ mediaSize);
  let score = 5000 + (pos - neg) * 900 + Math.round((rand() - 0.5) * 3600);
  score = Math.max(200, Math.min(9700, score));
  const tier = tierFor(score);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const two = (arr) => {
    const a = pick(arr);
    let b = pick(arr);
    while (b === a) b = pick(arr);
    return [a, b];
  };
  return { score, tier, verdict: pick(VERDICTS[tier]), gains: two(GAINS), losses: two(LOSSES) };
}

/* ---------- Handler ---------- */

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const ip = (req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  if (limited(ip)) return res.status(429).json({ error: "Too many checks. Try again later." });

  const { system, messages } = req.body || {};
  if (typeof system !== "string" || system.length > 4000 || !Array.isArray(messages) || messages.length !== 1) {
    return res.status(400).json({ error: "Bad request" });
  }
  const content = messages[0]?.content;
  if (typeof content === "string") {
    if (content.length > MAX_TEXT) return res.status(400).json({ error: "Too long" });
  } else if (Array.isArray(content)) {
    if (content.filter((b) => b.type === "image").length > MAX_IMAGES) {
      return res.status(400).json({ error: "Too many images" });
    }
  } else {
    return res.status(400).json({ error: "Bad request" });
  }

  let result = await askGemini(system, content);
  const source = result ? "gemini" : "fallback";
  if (!result) result = fallbackResult(content);

  res.setHeader("x-aura-source", source); // check this in DevTools to see which engine answered
  // Same shape the frontend already parses
  return res.status(200).json({ content: [{ type: "text", text: JSON.stringify(result) }] });
}
