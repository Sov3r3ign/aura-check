# AURA CHECK

Free to run: Vercel (hosting) + Google Gemini free tier (AI) + built-in fallback scorer.

## Get a free key
1. Go to https://aistudio.google.com and sign in.
2. Create an API key (no card needed).
3. Open the rate limits page in AI Studio and pick a light "flash-lite" model that supports images.
   Set it as GEMINI_MODEL if it differs from the default in api/aura.js.

## Deploy free on Vercel
1. Push this folder to a GitHub repo.
2. vercel.com -> Add New -> Project -> import the repo (Vite is auto-detected).
3. Settings -> Environment Variables -> add GEMINI_API_KEY (and GEMINI_MODEL if needed). Deploy.

## Check which engine answered
Open DevTools -> Network -> click the /api/aura request -> look for the x-aura-source header.
"gemini" = real AI. "fallback" = built-in scorer (quota hit, bad model name, or no key).
If it always says fallback, check Vercel -> Logs for the Gemini error.

## Run locally
npm install
npm i -g vercel
cp .env.example .env.local   # add your key
vercel dev

## Note
On Gemini's free tier, Google may use prompts to improve its products. The app footer says so.
