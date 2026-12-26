# Krikbuzz Live
Run: `npm install`, set the variables in `.env.example`, then `node --env-file=.env src/server.js`.
`LLM_URL` is any OpenAI-compatible chat completions URL (for example Groq or OpenRouter).
Test: `npm test` (set `BASE_URL` for contract tests); load test: `npm run load -- https://your-live-link`.
Includes AI innings summaries and an offline scorecard (PWA). Also has Redis fan-out, wicket push and voice questions.

## Optional
- Scaling: set `REDIS_URL` on both instances and `SIMULATOR=off` on the second. Rate limits are per instance.
- Push: run `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC` and `VAPID_PRIVATE`.
