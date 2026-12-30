import { useState, useEffect, useRef } from "react";

const TIERS = [
  { min: 9000, label: "RADIOACTIVE", color: "#FFD700", glow: "#FFD700", bg: "#0f0d00" },
  { min: 7000, label: "S-TIER",      color: "#A78BFA", glow: "#7C3AED", bg: "#07051a" },
  { min: 5000, label: "BASED",       color: "#34D399", glow: "#059669", bg: "#00110a" },
  { min: 3000, label: "MID",         color: "#60A5FA", glow: "#2563EB", bg: "#00080f" },
  { min: 1000, label: "L RIZZ",      color: "#F97316", glow: "#EA580C", bg: "#0f0500" },
  { min: 0,    label: "COOKED",      color: "#F87171", glow: "#DC2626", bg: "#0f0000" },
];
function getTier(s) { return TIERS.find(t => s >= t.min) || TIERS[TIERS.length - 1]; }

const LOADING_MSGS = [
  "Consulting the aura council...",
  "Measuring your rizz frequency...",
  "Scanning for NPC energy...",
  "Calibrating the vibe detector...",
  "Cross-referencing sigma database...",
];
const PLACEHOLDER_EXAMPLES = [
  "I held the door for someone but they were too far away so we both awkwardly speed-walked",
  "Wore sunglasses inside because I forgot they were on my head",
  "Sent the wrong meme to the wrong group chat",
  "Made eye contact with someone for too long and then tripped",
  "Asked Spotify to play something good and it played my most skipped song",
];
const DAILY_SITUATIONS = [
  "You walked into a glass door at full speed in front of a whole café",
  "You texted your ex 'wrong number' but kept the conversation going for 20 minutes",
  "You laughed at someone's joke 5 seconds after everyone else and said it out loud",
  "You confidently walked into the wrong lecture hall and sat down before realising",
  "You waved back at someone who was waving at the person behind you",
  "You ordered food in a different accent and couldn't stop doing it for the rest of the meal",
  "You called your teacher mum in front of the whole class",
  "You ran to catch an elevator and the person inside watched you and let the doors close",
  "You were singing loudly in your car at a red light and the window was down",
  "You showed up to a party an hour early because you read the time wrong",
  "You tripped on nothing in front of a group of people and pointed at the floor like something was there",
  "You replied-all to a company email with something meant only for your friend",
  "You confidently gave someone directions and sent them the completely wrong way",
  "You laughed at your own joke before telling it and no one else found it funny",
  "You walked out of a shop without buying anything and the alarm went off",
  "You said 'you too' when the waiter said enjoy your meal and then said it again to recover",
  "You forgot someone's name mid-introduction after knowing them for two years",
  "You started a story and completely forgot the point halfway through in a group setting",
  "You liked a photo from 3 years ago while going through someone's profile",
  "You fell asleep on public transport and woke up at the wrong stop",
  "You sent a voice note meant for your best friend to your entire family group chat",
  "You showed up to a zoom call with your camera on in bed with yesterday's clothes",
  "You held the lift door for someone and they were walking so slowly you both made eye contact for 15 seconds",
  "You confidently tried to push a pull door three times before someone held it open for you",
  "You put your card in the wrong way at checkout four times while a queue formed behind you",
  "You asked someone to repeat themselves three times and then just laughed and nodded",
  "You wore your shirt inside out for an entire day and no one told you",
  "You answered your phone in a silent room and your ringtone was embarrassingly loud",
  "You fell asleep in a meeting with your eyes half open and someone called your name",
  "You introduced yourself to someone you had already met twice before",
];

function getDailyIdx() {
  const d = new Date();
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000) % DAILY_SITUATIONS.length;
}
function getDailyDateStr() {
  return new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

async function resizeImageFile(file, maxPx = 1280) {
  return new Promise((res) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res({ b64: c.toDataURL("image/jpeg", 0.85).split(",")[1], mime: "image/jpeg", w: c.width, h: c.height });
    };
    img.src = url;
  });
}

async function extractVideoFrames(file, count = 4) {
  return new Promise((res, rej) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    video.src = url;
    video.onloadedmetadata = async () => {
      const dur = video.duration;
      if (!isFinite(dur) || dur === 0) { rej(new Error("Cannot read video duration")); return; }
      const times = Array.from({ length: count }, (_, i) => (dur / (count + 1)) * (i + 1));
      const frames = [];
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      for (const t of times) {
        await new Promise(s => {
          video.onseeked = s;
          video.currentTime = t;
        });
        const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        c.width = Math.round(video.videoWidth * scale);
        c.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, c.width, c.height);
        frames.push(c.toDataURL("image/jpeg", 0.8).split(",")[1]);
      }
      URL.revokeObjectURL(url);
      res(frames);
    };
    video.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Video load error")); };
    video.load();
  });
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "";
  const lines = [];
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return lines.length;
}

async function generateShareCard(result, tier) {
  const W = 1080, H = 580;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  await document.fonts.ready;
  ctx.fillStyle = tier.bg || "#060608"; ctx.fillRect(0, 0, W, H);
  const grd = ctx.createRadialGradient(W * .5, 0, 0, W * .5, 0, H * .85);
  grd.addColorStop(0, tier.color + "22"); grd.addColorStop(1, "transparent");
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.025;
  for (let y = 0; y < H; y += 4) { ctx.fillStyle = "#fff"; ctx.fillRect(0, y, W, 1); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = tier.color; ctx.globalAlpha = .6; ctx.fillRect(0, 0, W, 2); ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.font = "700 13px 'Syne',sans-serif";
  ctx.letterSpacing = "0.18em"; ctx.fillText("AURA CHECK", 54, 56);
  ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.font = "400 13px 'Outfit',sans-serif";
  ctx.textAlign = "right"; ctx.fillText(getDailyDateStr().toUpperCase(), W - 54, 56);
  ctx.textAlign = "left"; ctx.letterSpacing = "0";
  ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.fillRect(54, 70, W - 108, 1);
  ctx.fillStyle = tier.color; ctx.font = "800 165px 'Syne',sans-serif";
  ctx.textAlign = "center"; ctx.fillText(result.score.toLocaleString(), W / 2, 268);
  ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.font = "500 13px 'Outfit',sans-serif";
  ctx.letterSpacing = "0.22em"; ctx.fillText("AURA POINTS", W / 2, 296); ctx.letterSpacing = "0";
  const tl = tier.label; ctx.font = "700 12px 'Syne',sans-serif";
  const tw = ctx.measureText(tl).width;
  const pW = tw + 48, pX = W / 2 - pW / 2, pY = 314;
  ctx.fillStyle = tier.color + "20"; ctx.strokeStyle = tier.color + "50"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(pX, pY, pW, 30, 15); ctx.fill(); ctx.stroke();
  ctx.fillStyle = tier.color; ctx.letterSpacing = "0.22em"; ctx.fillText(tl, W / 2, pY + 20); ctx.letterSpacing = "0";
  ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.fillRect(54, 362, W - 108, 1);
  ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.font = "300 italic 17px 'Outfit',sans-serif";
  ctx.textAlign = "center";
  wrapText(ctx, `"${result.verdict}"`, W / 2, 396, W - 180, 28);
  const c1 = 54, c2 = W / 2 + 20, ry = 488;
  ["#34D399", "#F87171"].forEach((col, ci) => {
    const items = ci === 0 ? result.gains : result.losses;
    const lbl = ci === 0 ? "GAINED" : "LOST";
    const cx = ci === 0 ? c1 : c2;
    ctx.fillStyle = col; ctx.font = "700 10px 'Syne',sans-serif";
    ctx.textAlign = "left"; ctx.letterSpacing = "0.18em"; ctx.fillText(lbl, cx, ry); ctx.letterSpacing = "0";
    (items || []).slice(0, 2).forEach((item, ii) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx + 5, ry + 17 + ii * 22, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.font = "300 13px 'Outfit',sans-serif";
      ctx.fillText(item.length > 38 ? item.slice(0, 36) + "…" : item, cx + 16, ry + 21 + ii * 22);
    });
  });
  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.font = "500 12px 'Syne',sans-serif";
  ctx.textAlign = "right"; ctx.letterSpacing = "0.08em"; ctx.fillText("aura-check-sigma.vercel.app", W - 54, H - 22);
  return cv.toDataURL("image/png");
}

const fonts = `@import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=Outfit:wght@300;400;500;600&display=swap');`;
const css = `
*{box-sizing:border-box;margin:0;padding:0}body{background:#060608}
.app{min-height:100vh;background:#060608;color:#f0eef8;font-family:'Outfit',sans-serif;display:flex;flex-direction:column;align-items:center;padding:0 1rem 5rem;position:relative;overflow-x:hidden}
.bg-orb{position:fixed;border-radius:50%;filter:blur(80px);pointer-events:none;z-index:0}
.orb1{width:500px;height:500px;background:#7C3AED;top:-150px;left:-100px;opacity:.14}
.orb2{width:400px;height:400px;background:#EC4899;bottom:-100px;right:-100px;opacity:.11}
.orb3{width:300px;height:300px;background:#06B6D4;top:50%;left:50%;transform:translate(-50%,-50%);opacity:.05}
.content{position:relative;z-index:1;width:100%;max-width:580px}
.header{text-align:center;padding:3rem 0 1.75rem}
.logo-tag{display:inline-block;font-family:'Syne',sans-serif;font-size:11px;font-weight:700;letter-spacing:.25em;color:#A78BFA;background:rgba(124,58,237,.12);border:1px solid rgba(124,58,237,.25);padding:4px 12px;border-radius:20px;margin-bottom:1rem;text-transform:uppercase}
.logo{font-family:'Syne',sans-serif;font-size:clamp(3rem,10vw,5.5rem);font-weight:800;line-height:1;background:linear-gradient(135deg,#FFD700 0%,#F9A8D4 50%,#A78BFA 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;letter-spacing:-.02em;margin-bottom:.5rem}
.logo-sub{font-size:15px;color:rgba(240,238,248,.4);font-weight:300;letter-spacing:.04em}
.daily-card{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:1.4rem 1.6rem;margin-bottom:1rem;position:relative;overflow:hidden}
.daily-card::before{content:'';position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,#7C3AED,#EC4899,#FFD700)}
.daily-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:.85rem}
.daily-pill{display:flex;align-items:center;gap:6px;font-family:'Syne',sans-serif;font-size:10px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#F9A8D4;background:rgba(249,168,212,.1);border:1px solid rgba(249,168,212,.2);padding:3px 10px;border-radius:20px}
.live-dot{width:6px;height:6px;border-radius:50%;background:#F9A8D4;animation:pulse 1.8s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
.daily-date{font-size:11px;color:rgba(240,238,248,.3);letter-spacing:.05em}
.daily-situation{font-size:15px;line-height:1.65;color:rgba(240,238,248,.8);margin-bottom:1rem;font-weight:300}
.btn-daily{width:100%;padding:.75rem;border-radius:10px;font-family:'Syne',sans-serif;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;border:1px solid rgba(249,168,212,.25);background:rgba(249,168,212,.07);color:#F9A8D4;transition:all .2s}
.btn-daily:hover:not(.used){background:rgba(249,168,212,.13);border-color:rgba(249,168,212,.4)}
.btn-daily.used{background:rgba(249,168,212,.04);color:rgba(249,168,212,.35);border-color:rgba(249,168,212,.1);cursor:default}
.card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:20px;padding:1.75rem;margin-bottom:1rem;backdrop-filter:blur(10px)}

/* MODE TABS */
.mode-tabs{display:flex;gap:6px;margin-bottom:1.25rem}
.mode-tab{flex:1;padding:.55rem;border-radius:10px;font-family:'Syne',sans-serif;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;border:1px solid rgba(255,255,255,.08);background:transparent;color:rgba(240,238,248,.4);transition:all .2s}
.mode-tab.active{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18);color:#f0eef8}
.mode-tab:hover:not(.active){background:rgba(255,255,255,.04);color:rgba(240,238,248,.7)}

.input-label{display:block;font-size:12px;font-weight:500;color:rgba(240,238,248,.4);letter-spacing:.1em;text-transform:uppercase;margin-bottom:.75rem}
.textarea{width:100%;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);border-radius:12px;color:#f0eef8;font-family:'Outfit',sans-serif;font-size:16px;font-weight:400;line-height:1.6;padding:1rem 1.1rem;resize:none;min-height:110px;transition:border-color .2s;outline:none}
.textarea::placeholder{color:rgba(240,238,248,.22)}
.textarea:focus{border-color:rgba(124,58,237,.5)}
.hint{font-size:12px;color:rgba(240,238,248,.28);margin-top:.6rem;font-style:italic;cursor:pointer;transition:color .2s}
.hint:hover{color:rgba(240,238,248,.5)}

/* MEDIA UPLOAD */
.drop-zone{border:1.5px dashed rgba(255,255,255,.14);border-radius:16px;padding:2.5rem 1.5rem;text-align:center;cursor:pointer;transition:all .2s;background:rgba(0,0,0,.25);position:relative}
.drop-zone:hover,.drop-zone.drag-over{border-color:rgba(167,139,250,.5);background:rgba(124,58,237,.07)}
.drop-zone input[type=file]{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
.drop-icon{width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;margin:0 auto .85rem;font-size:20px}
.drop-title{font-family:'Syne',sans-serif;font-size:14px;font-weight:700;color:rgba(240,238,248,.75);margin-bottom:.35rem;letter-spacing:.03em}
.drop-sub{font-size:12px;color:rgba(240,238,248,.3)}
.drop-types{display:flex;gap:6px;justify-content:center;margin-top:.75rem}
.type-chip{font-size:10px;font-weight:600;letter-spacing:.12em;padding:2px 9px;border-radius:20px;text-transform:uppercase}
.chip-img{background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.2);color:#34D399}
.chip-vid{background:rgba(167,139,250,.1);border:1px solid rgba(167,139,250,.2);color:#A78BFA}

/* MEDIA PREVIEW */
.preview-wrap{position:relative;border-radius:14px;overflow:hidden;background:#000;margin-bottom:1rem}
.preview-img{width:100%;max-height:300px;object-fit:contain;display:block}
.preview-video{width:100%;max-height:300px;display:block}
.preview-remove{position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.7);border:1px solid rgba(255,255,255,.2);color:#f0eef8;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:14px;backdrop-filter:blur(4px);transition:background .15s}
.preview-remove:hover{background:rgba(220,38,38,.7)}
.preview-badge{position:absolute;bottom:10px;left:10px;font-family:'Syne',sans-serif;font-size:10px;font-weight:700;letter-spacing:.15em;padding:3px 10px;border-radius:20px;text-transform:uppercase;backdrop-filter:blur(8px)}
.badge-img{background:rgba(52,211,153,.15);border:1px solid rgba(52,211,153,.3);color:#34D399}
.badge-vid{background:rgba(167,139,250,.15);border:1px solid rgba(167,139,250,.3);color:#A78BFA}
.frames-indicator{display:flex;gap:4px;align-items:center;padding:.5rem .75rem;background:rgba(167,139,250,.08);border:1px solid rgba(167,139,250,.15);border-radius:8px;margin-bottom:.85rem}
.frames-dot{width:6px;height:6px;border-radius:50%;background:#A78BFA}
.frames-text{font-size:12px;color:rgba(167,139,250,.8);font-weight:300}
.caption-label{display:block;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:rgba(240,238,248,.35);margin-bottom:.5rem}
.caption-input{width:100%;background:rgba(0,0,0,.3);border:1px solid rgba(255,255,255,.08);border-radius:10px;color:#f0eef8;font-family:'Outfit',sans-serif;font-size:14px;padding:.7rem .9rem;outline:none;transition:border-color .2s}
.caption-input::placeholder{color:rgba(240,238,248,.2)}
.caption-input:focus{border-color:rgba(124,58,237,.4)}

.btn{width:100%;padding:1rem;border-radius:12px;font-family:'Syne',sans-serif;font-size:15px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;border:none;transition:all .2s}
.btn-primary{background:linear-gradient(135deg,#7C3AED,#EC4899);color:white}
.btn-primary:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 8px 30px rgba(124,58,237,.3)}
.btn-primary:active:not(:disabled){transform:translateY(0)}
.btn-primary:disabled{opacity:.4;cursor:not-allowed}
.btn-ghost{background:transparent;border:1px solid rgba(255,255,255,.1);color:rgba(240,238,248,.5);font-size:13px;padding:.7rem;margin-top:.5rem}
.btn-ghost:hover{background:rgba(255,255,255,.04);color:rgba(240,238,248,.8)}
.action-row{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin-bottom:.5rem}
.btn-action{padding:.85rem .5rem;border-radius:12px;font-family:'Syne',sans-serif;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;border:none;transition:all .2s;color:white}
.btn-share{background:linear-gradient(135deg,#7C3AED,#EC4899)}
.btn-share:hover{transform:translateY(-1px);box-shadow:0 6px 20px rgba(124,58,237,.3)}
.btn-download{background:transparent;border:1px solid rgba(255,255,255,.12);color:rgba(240,238,248,.65)}
.btn-download:hover{background:rgba(255,255,255,.05);color:#f0eef8}
.btn-download.loading-dl{opacity:.6;cursor:wait}

/* LOADING */
.loading-card{text-align:center;padding:3rem 2rem}
.aura-spinner{width:72px;height:72px;border-radius:50%;border:2.5px solid transparent;border-top-color:#A78BFA;border-right-color:#EC4899;animation:spin .85s linear infinite;margin:0 auto 1.5rem}
@keyframes spin{to{transform:rotate(360deg)}}
.loading-msg{font-size:15px;color:rgba(240,238,248,.45);font-weight:300;min-height:22px}
.loading-submsg{font-size:12px;color:rgba(240,238,248,.25);margin-top:.5rem}

/* RESULT */
.result-card{border-radius:20px;overflow:hidden;margin-bottom:1rem;border:1px solid rgba(255,255,255,.09);animation:slideUp .45s cubic-bezier(.16,1,.3,1)}
@keyframes slideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
.result-header{padding:2.25rem 1.75rem 1.75rem;text-align:center}
.daily-badge{display:inline-block;font-family:'Syne',sans-serif;font-size:10px;font-weight:700;letter-spacing:.2em;padding:3px 12px;border-radius:20px;margin-bottom:.75rem;background:rgba(249,168,212,.1);border:1px solid rgba(249,168,212,.2);color:#F9A8D4}
.media-badge{display:inline-block;font-family:'Syne',sans-serif;font-size:10px;font-weight:700;letter-spacing:.2em;padding:3px 12px;border-radius:20px;margin-bottom:.75rem;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.2);color:#34D399}
.tier-badge{display:inline-block;font-family:'Syne',sans-serif;font-size:11px;font-weight:700;letter-spacing:.25em;padding:4px 14px;border-radius:20px;margin-bottom:1rem}
.aura-score{font-family:'Syne',sans-serif;font-size:clamp(4rem,14vw,7rem);font-weight:800;line-height:1;letter-spacing:-.03em}
.aura-label{font-size:11px;letter-spacing:.22em;text-transform:uppercase;opacity:.4;margin-top:.35rem}
.divider{height:1px;background:rgba(255,255,255,.06)}
.result-body{padding:1.5rem 1.75rem;background:rgba(0,0,0,.2)}
.verdict{font-size:15px;line-height:1.7;color:rgba(240,238,248,.75);margin-bottom:1.5rem;font-style:italic;font-weight:300}
.factors-grid{display:grid;grid-template-columns:1fr 1fr;gap:.75rem}
.factors-title{font-size:10px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;margin-bottom:.6rem}
.factor-item{display:flex;align-items:flex-start;gap:6px;font-size:13px;line-height:1.5;color:rgba(240,238,248,.65);margin-bottom:.4rem}
.factor-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;margin-top:6px}
.score-bar-wrap{margin-top:1.25rem;padding-top:1.25rem;border-top:1px solid rgba(255,255,255,.05)}
.score-bar-label{display:flex;justify-content:space-between;font-size:11px;color:rgba(240,238,248,.3);letter-spacing:.04em;margin-bottom:6px}
.score-bar-track{height:3px;background:rgba(255,255,255,.07);border-radius:2px;overflow:hidden}
.score-bar-fill{height:100%;border-radius:2px;transition:width 1.2s cubic-bezier(.16,1,.3,1)}

.stat-strip{display:flex;gap:.6rem;margin-bottom:1rem}
.stat-box{flex:1;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:12px;padding:.85rem;text-align:center}
.stat-val{font-family:'Syne',sans-serif;font-size:1.4rem;font-weight:700}
.stat-lbl{font-size:10px;color:rgba(240,238,248,.3);letter-spacing:.1em;text-transform:uppercase;margin-top:3px}
.history-section{margin-top:.5rem}
.history-label{font-size:10px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:rgba(240,238,248,.25);padding:0 .25rem;margin-bottom:.6rem}
.history-row{display:flex;align-items:center;gap:10px;padding:.65rem .9rem;background:rgba(255,255,255,.02);border-radius:10px;margin-bottom:.35rem;border:1px solid rgba(255,255,255,.05);font-size:13px;cursor:pointer;transition:background .15s}
.history-row:hover{background:rgba(255,255,255,.05)}
.history-score{font-family:'Syne',sans-serif;font-weight:700;font-size:14px;min-width:48px}
.history-situation{flex:1;color:rgba(240,238,248,.38);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.history-tier{font-size:10px;font-weight:700;letter-spacing:.08em}
.history-type{font-size:9px;margin-right:2px;opacity:.5}
.share-toast{position:fixed;bottom:2rem;left:50%;transform:translateX(-50%);background:rgba(10,10,15,.96);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.12);color:#f0eef8;font-size:13px;padding:.7rem 1.4rem;border-radius:40px;z-index:100;font-family:'Outfit',sans-serif;animation:toastIn .25s ease;white-space:nowrap}
@keyframes toastIn{from{opacity:0;transform:translateX(-50%) translateY(10px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
.footnote{text-align:center;font-size:11px;color:rgba(240,238,248,.22);margin-top:2.5rem;line-height:1.6}
.counter-anim{display:inline-block;animation:countPop .35s cubic-bezier(.16,1,.3,1)}
@keyframes countPop{0%{transform:scale(.7);opacity:0}100%{transform:scale(1);opacity:1}}
.processing-bar{height:2px;background:rgba(255,255,255,.06);border-radius:1px;overflow:hidden;margin-top:1rem}
.processing-fill{height:100%;background:linear-gradient(90deg,#7C3AED,#EC4899);border-radius:1px;animation:processBar 2.5s ease-in-out infinite}
@keyframes processBar{0%{width:0%;margin-left:0}60%{width:75%}100%{width:100%;margin-left:0}}
`;

function AnimatedScore({ target }) {
  const [val, setVal] = useState(0);
  const raf = useRef();
  useEffect(() => {
    const start = performance.now(), dur = 1100;
    const go = (now) => {
      const p = Math.min((now - start) / dur, 1);
      setVal(Math.round((1 - Math.pow(1 - p, 3)) * target));
      if (p < 1) raf.current = requestAnimationFrame(go);
    };
    raf.current = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf.current);
  }, [target]);
  return <span key={target} className="counter-anim">{val.toLocaleString()}</span>;
}

const MODES = ["text", "image", "video"];

export default function AuraCheck() {
  const [mode, setMode] = useState("text");
  const [situation, setSituation] = useState("");
  const [caption, setCaption] = useState("");
  const [media, setMedia] = useState(null); // { file, previewUrl, type: 'image'|'video' }
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState(0);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [result, setResult] = useState(null);
  const [resultIsDaily, setResultIsDaily] = useState(false);
  const [resultMediaType, setResultMediaType] = useState(null);
  const [history, setHistory] = useState([]);
  const [dailyDone, setDailyDone] = useState(false);
  const [toast, setToast] = useState(null);
  const [barWidth, setBarWidth] = useState(0);
  const [dlLoading, setDlLoading] = useState(false);
  const msgRef = useRef();
  const fileRef = useRef();

  const dailySituation = DAILY_SITUATIONS[getDailyIdx()];
  const dateStr = getDailyDateStr();

  useEffect(() => {
    if (loading) {
      let i = 0;
      msgRef.current = setInterval(() => { i = (i + 1) % LOADING_MSGS.length; setLoadingMsg(i); }, 1800);
    } else clearInterval(msgRef.current);
    return () => clearInterval(msgRef.current);
  }, [loading]);

  useEffect(() => {
    if (result) setTimeout(() => setBarWidth((result.score / 10000) * 100), 300);
    else setBarWidth(0);
  }, [result]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2800); };

  const handleFileSelect = (file) => {
    if (!file) return;
    const isImg = file.type.startsWith("image/");
    const isVid = file.type.startsWith("video/");
    if (!isImg && !isVid) { showToast("Only images and videos are supported."); return; }
    if (file.size > 200 * 1024 * 1024) { showToast("File too large. Max 200MB."); return; }
    if (media?.previewUrl) URL.revokeObjectURL(media.previewUrl);
    setMedia({ file, previewUrl: URL.createObjectURL(file), type: isImg ? "image" : "video" });
  };

  const clearMedia = () => {
    if (media?.previewUrl) URL.revokeObjectURL(media.previewUrl);
    setMedia(null);
  };

  const buildMessages = async (text, daily) => {
    const situationText = daily ? dailySituation : text;
    if (mode === "text" || (!media && mode !== "text")) {
      return [{ role: "user", content: situationText || "Rate my aura." }];
    }
    setProcessingMedia(true);
    try {
      let imageBlocks = [];
      if (media.type === "image") {
        const { b64, mime } = await resizeImageFile(media.file);
        imageBlocks = [{ type: "image", source: { type: "base64", media_type: mime, data: b64 } }];
      } else {
        const frames = await extractVideoFrames(media.file, 4);
        imageBlocks = frames.map(b64 => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } }));
      }
      const textBlock = {
        type: "text",
        text: media.type === "video"
          ? `These are ${imageBlocks.length} frames extracted from a video.${caption ? ` Context: ${caption}` : ""} Rate the aura of what you see.`
          : `This is an image.${caption ? ` Context: ${caption}` : ""} Rate the aura of what you see.`
      };
      return [{ role: "user", content: [...imageBlocks, textBlock] }];
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleSubmit = async (daily = false) => {
    const text = daily ? dailySituation : situation;
    if (mode === "text" && !text.trim() && !daily) return;
    if ((mode === "image" || mode === "video") && !media) return;
    if (loading) return;
    setLoading(true); setResult(null); setResultIsDaily(daily); setResultMediaType(mode !== "text" ? media?.type : null); setLoadingMsg(0);
    try {
      const messages = await buildMessages(text, daily);
      const mediaMode = mode !== "text" && media;
      const systemPrompt = `You are the Aura Council — an all-knowing, brutally honest judge of vibes, rizz, and social energy.${mediaMode ? ` You are analyzing ${media.type === "video" ? "frames from a video" : "an image"} to assess the person's aura.` : " When given a situation, rate the person's AURA from 0 to 10000."}

Respond ONLY with a valid JSON object, no markdown, no backticks:
{"score":<0-10000>,"tier":"RADIOACTIVE|S-TIER|BASED|MID|L RIZZ|COOKED","verdict":"<2-3 witty sentences, brutally honest, Gen Z voice, max 120 chars each${mediaMode ? ", reference specific visual details you can see" : ""}>","gains":["<specific aura boost>","<specific aura boost>"],"losses":["<specific aura drain>","<specific aura drain>"]}

Tiers: 9000-10000 RADIOACTIVE, 7000-8999 S-TIER, 5000-6999 BASED, 3000-4999 MID, 1000-2999 L RIZZ, 0-999 COOKED.
${mediaMode ? "Analyze the visual: aesthetics, body language, energy, outfit, setting, vibe. Be specific about what you see." : "Be specific about the situation details."}`;
      const resp = await fetch("/api/aura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ system: systemPrompt, messages }),
      });
      const data = await resp.json();
      const raw = data.content?.[0]?.text || "";
      let parsed;
      try { parsed = JSON.parse(raw); } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) parsed = JSON.parse(m[0]);
      }
      if (parsed) {
        parsed.situation = daily ? dailySituation : (media ? `[${media.type}] ${caption || media.file.name}` : text);
        parsed.isDaily = daily;
        parsed.mediaType = mode !== "text" ? media?.type : null;
        setResult(parsed);
        setHistory(h => [parsed, ...h].slice(0, 8));
        if (daily) setDailyDone(true);
      }
    } catch (e) {
      showToast(e.message?.includes("video") ? "Couldn't read that video format. Try MP4." : "The council is unreachable. Try again.");
    } finally { setLoading(false); setProcessingMedia(false); }
  };

  const handleShare = () => {
    if (!result) return;
    const t = getTier(result.score);
    navigator.clipboard.writeText(`AURA CHECK — ${dateStr}\n\n${result.score.toLocaleString()} / 10,000\n${t.label}\n\n"${result.verdict}"\n\naura-check-sigma.vercel.app`)
      .then(() => showToast("Copied. Drop it in the group chat."));
  };

  const handleDownload = async () => {
    if (!result || dlLoading) return;
    setDlLoading(true);
    try {
      const url = await generateShareCard(result, getTier(result.score));
      const a = document.createElement("a"); a.href = url; a.download = `aura-${result.score}.png`; a.click();
      showToast("Card saved.");
    } catch { showToast("Card generation failed."); }
    finally { setDlLoading(false); }
  };

  const tier = result ? getTier(result.score) : null;
  const avgScore = history.length ? Math.round(history.reduce((s, h) => s + h.score, 0) / history.length) : null;
  const canSubmit = mode === "text" ? situation.trim().length > 0 : !!media;

  return (
    <>
      <style>{fonts + css}</style>
      <div className="app">
        <div className="bg-orb orb1" /><div className="bg-orb orb2" /><div className="bg-orb orb3" />
        <div className="content">

          <header className="header">
            <div className="logo-tag">AI-Powered</div>
            <h1 className="logo">AURA CHECK</h1>
            <p className="logo-sub">Drop your situation. Get rated by the Aura Council.</p>
          </header>

          {/* Daily */}
          <div className="daily-card">
            <div className="daily-header">
              <div className="daily-pill"><span className="live-dot" />Council Pick</div>
              <span className="daily-date">{dateStr}</span>
            </div>
            <p className="daily-situation">{dailySituation}</p>
            <button className={`btn-daily${dailyDone ? " used" : ""}`} onClick={() => !dailyDone && handleSubmit(true)} disabled={loading}>
              {dailyDone ? "Today's pick rated" : "Rate today's situation"}
            </button>
          </div>

          {/* Stats */}
          {history.length > 0 && (
            <div className="stat-strip">
              <div className="stat-box"><div className="stat-val" style={{ color: "#A78BFA" }}>{history.length}</div><div className="stat-lbl">Checks</div></div>
              <div className="stat-box"><div className="stat-val" style={{ color: "#FFD700" }}>{avgScore?.toLocaleString()}</div><div className="stat-lbl">Avg Aura</div></div>
              <div className="stat-box"><div className="stat-val" style={{ color: "#34D399" }}>{Math.max(...history.map(h => h.score)).toLocaleString()}</div><div className="stat-lbl">Best</div></div>
            </div>
          )}

          {/* Input card */}
          {!result && !loading && (
            <div className="card">
              {/* Mode tabs */}
              <div className="mode-tabs">
                {MODES.map(m => (
                  <button key={m} className={`mode-tab${mode === m ? " active" : ""}`}
                    onClick={() => { setMode(m); clearMedia(); setSituation(""); setCaption(""); }}>
                    {m === "text" ? "Text" : m === "image" ? "Image" : "Video"}
                  </button>
                ))}
              </div>

              {mode === "text" && (
                <>
                  <label className="input-label" htmlFor="sit">Your situation</label>
                  <textarea id="sit" className="textarea"
                    placeholder="Describe what you did, what happened, or a situation you were in..."
                    value={situation} onChange={e => setSituation(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && e.metaKey && handleSubmit(false)} />
                  <p className="hint" onClick={() => setSituation(PLACEHOLDER_EXAMPLES[Math.floor(Math.random() * PLACEHOLDER_EXAMPLES.length)])}>
                    Try a random example
                  </p>
                </>
              )}

              {(mode === "image" || mode === "video") && (
                <>
                  {!media ? (
                    <div className={`drop-zone${dragOver ? " drag-over" : ""}`}
                      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={e => { e.preventDefault(); setDragOver(false); handleFileSelect(e.dataTransfer.files[0]); }}>
                      <input type="file" ref={fileRef}
                        accept={mode === "image" ? "image/*" : "video/*"}
                        onChange={e => handleFileSelect(e.target.files[0])} />
                      <div className="drop-icon">{mode === "image" ? "⬛" : "▶"}</div>
                      <p className="drop-title">{mode === "image" ? "Drop an image here" : "Drop a video here"}</p>
                      <p className="drop-sub">or click to browse</p>
                      <div className="drop-types">
                        {mode === "image"
                          ? ["JPG", "PNG", "WEBP", "GIF"].map(t => <span key={t} className="type-chip chip-img">{t}</span>)
                          : ["MP4", "MOV", "WEBM"].map(t => <span key={t} className="type-chip chip-vid">{t}</span>)
                        }
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="preview-wrap">
                        {media.type === "image"
                          ? <img src={media.previewUrl} className="preview-img" alt="preview" />
                          : <video src={media.previewUrl} className="preview-video" controls muted playsInline />
                        }
                        <button className="preview-remove" onClick={clearMedia}>✕</button>
                        <span className={`preview-badge ${media.type === "image" ? "badge-img" : "badge-vid"}`}>
                          {media.type === "image" ? "Image" : "Video"}
                        </span>
                      </div>
                      {media.type === "video" && (
                        <div className="frames-indicator">
                          {[0,1,2,3].map(i => <span key={i} className="frames-dot" />)}
                          <span className="frames-text">4 frames will be extracted for analysis</span>
                        </div>
                      )}
                      <label className="caption-label">Add context (optional)</label>
                      <input className="caption-input" placeholder={`What's happening in this ${media.type}?`}
                        value={caption} onChange={e => setCaption(e.target.value)} />
                    </>
                  )}
                </>
              )}

              <button className="btn btn-primary" style={{ marginTop: "1.25rem" }}
                onClick={() => handleSubmit(false)} disabled={!canSubmit}>
                Check My Aura
              </button>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="card loading-card">
              <div className="aura-spinner" />
              <p className="loading-msg">{LOADING_MSGS[loadingMsg]}</p>
              {processingMedia && <p className="loading-submsg">Processing media...</p>}
              <div className="processing-bar"><div className="processing-fill" /></div>
            </div>
          )}

          {/* Result */}
          {result && tier && (
            <>
              <div className="result-card" style={{ background: tier.bg }}>
                <div className="result-header" style={{ background: `linear-gradient(180deg,${tier.glow}1a 0%,transparent 100%)` }}>
                  {resultIsDaily && <div className="daily-badge">Council Pick</div>}
                  {resultMediaType && <div className="media-badge">{resultMediaType === "video" ? "Video Analysis" : "Image Analysis"}</div>}
                  <div className="tier-badge" style={{ background: `${tier.color}1a`, border: `1px solid ${tier.color}40`, color: tier.color }}>
                    {tier.label}
                  </div>
                  <div className="aura-score" style={{ color: tier.color }}><AnimatedScore target={result.score} /></div>
                  <div className="aura-label">aura points</div>
                </div>
                <div className="divider" />
                <div className="result-body">
                  <p className="verdict">"{result.verdict}"</p>
                  <div className="factors-grid">
                    <div>
                      <p className="factors-title" style={{ color: "#34D399" }}>Aura gained</p>
                      {(result.gains || []).map((g, i) => (
                        <div key={i} className="factor-item"><span className="factor-dot" style={{ background: "#34D399" }} />{g}</div>
                      ))}
                    </div>
                    <div>
                      <p className="factors-title" style={{ color: "#F87171" }}>Aura lost</p>
                      {(result.losses || []).map((l, i) => (
                        <div key={i} className="factor-item"><span className="factor-dot" style={{ background: "#F87171" }} />{l}</div>
                      ))}
                    </div>
                  </div>
                  <div className="score-bar-wrap">
                    <div className="score-bar-label"><span>0</span><span>10,000</span></div>
                    <div className="score-bar-track">
                      <div className="score-bar-fill" style={{ width: `${barWidth}%`, background: `linear-gradient(90deg,${tier.glow},${tier.color})` }} />
                    </div>
                  </div>
                </div>
              </div>
              <div className="action-row">
                <button className="btn-action btn-share" onClick={handleShare}>Copy result</button>
                <button className={`btn-action btn-download${dlLoading ? " loading-dl" : ""}`} onClick={handleDownload}>
                  {dlLoading ? "Generating..." : "Download card"}
                </button>
              </div>
              <button className="btn btn-ghost" onClick={() => { setResult(null); setSituation(""); setCaption(""); clearMedia(); }}>
                Check Again
              </button>
            </>
          )}

          {/* History */}
          {history.length > 1 && (
            <div className="history-section" style={{ marginTop: "2rem" }}>
              <p className="history-label">Aura history</p>
              {history.map((h, i) => {
                const t = getTier(h.score);
                return (
                  <div key={i} className="history-row" onClick={() => { setResult(h); setResultIsDaily(h.isDaily || false); setResultMediaType(h.mediaType || null); setSituation(h.situation); }}>
                    <span className="history-score" style={{ color: t.color }}>{h.score.toLocaleString()}</span>
                    <span className="history-type">{h.mediaType === "image" ? "img" : h.mediaType === "video" ? "vid" : ""}</span>
                    <span className="history-situation">{h.situation}</span>
                    {h.isDaily && <span style={{ fontSize: 9, color: "rgba(249,168,212,.55)", letterSpacing: ".05em" }}>PICK</span>}
                    <span className="history-tier" style={{ color: t.color }}>{t.label}</span>
                  </div>
                );
              })}
            </div>
          )}
          <p className="footnote">For entertainment only. Text, images and video you submit are processed by Google Gemini and may be used by Google to improve its products. Do not upload anything private.</p>
        </div>
        {toast && <div className="share-toast">{toast}</div>}
      </div>
    </>
  );
}
