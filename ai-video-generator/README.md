# AI Explainer Video Generator

Enter a topic and a duration. The app calls the OpenAI API and returns an animated HTML video with **Play, Stop and Reset** buttons (plus an optional browser voice-over). Durations of 60 seconds or less make a vertical "short"; longer ones make a landscape "long" video.

## How it works
1. `app/page.js` sends `{ topic, durationSec }` to `/api/generate`.
2. `app/api/generate/route.js` picks the format from the duration (`lib/config.js`), works out the scene count and words per scene, and asks OpenAI for a JSON script (heading, sentence, key points, narration per scene) using Structured Outputs.
3. `lib/player.js` drops that JSON into a fixed HTML/JS player template. The model never writes HTML, so the buttons always work and its output can't inject code.
4. The page previews the result in a sandboxed iframe and offers a one-file HTML download.

## Run locally
    npm install
    cp .env.example .env.local      # add your OPENAI_API_KEY
    npm run dev                     # http://localhost:3000

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. In Vercel: Add New > Project > import the repo (framework: Next.js is detected).
3. Settings > Environment Variables: add `OPENAI_API_KEY` (and optionally `OPENAI_MODEL`, `ACCESS_CODE`).
4. Deploy. (CLI alternative: `npm i -g vercel && vercel --prod`.)

## Protect your OpenAI credits
The API route is public once deployed. Set `ACCESS_CODE` so only people with the code can generate, and set a monthly spend limit in your OpenAI account.

## Tweak it
- Short/long threshold, min and max length: `lib/config.js`
- Scene pacing (6 s short, 25 s long), word counts, prompt rules: `app/api/generate/route.js`
- Look and animations: the template in `lib/player.js`
- Model: set `OPENAI_MODEL` (needs Structured Outputs support)

## YouTube kit
Each generation also returns 5 title options, a description (with chapter timestamps for long videos and `#Shorts` for short ones), tags trimmed to fit YouTube's 500-character limit, and thumbnail text. The thumbnail is drawn in the browser on a canvas (1280x720 for long videos, 1080x1920 for shorts); edit the headline, pick a colour theme and download the PNG. Edit `app/components/YouTubeKit.js` to change themes or layout.
