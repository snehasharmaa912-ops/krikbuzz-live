# Krikbuzz Live

A real-time cricket match centre with AI.

**Live:** https://krikbuzz-live-7rl3.onrender.com

## Features
- Sign up and log in, with fan and admin roles
- Live scoreboard and ball-by-ball feed over WebSocket, with replay on reconnect
- Over predictions and a leaderboard
- Fan chat with rate limiting and moderation
- AI commentary and "Ask the match"

## Tech
Node.js, Express, ws, Postgres (Neon), Groq, hosted on Render.

## Run locally
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in. `LLM_SMART_MODEL` is optional.
3. `node --env-file=.env src/server.js`

## Test
- Unit tests: `npm test`
- Contract tests: `BASE_URL=<site-url> npm test`
- Load test (50 clients): `npm run load -- <site-url>`

## Limitations
- On free hosting the demo pauses when nobody is watching.
- AI free limits are small, so commentary falls back to template text.
- Code for innings summaries, offline scorecard, Redis scaling, wicket alerts and voice is included but not yet tested live.

See `ARCHITECTURE.md` for design notes.
