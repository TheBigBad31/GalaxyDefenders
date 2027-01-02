<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1d5-9pWq2FkWm50OvGzRmMngQ2eG473Ol

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Online Leaderboard API (`/api/leaderboard`)

The *Hall of Fame* syncs with a Vercel Serverless Function at `api/leaderboard.ts` backed by PostgreSQL / Neon Serverless.

- **Required env var**: `DATABASE_URL` (PostgreSQL connection string, e.g. Neon Serverless). See [.env.example](.env.example).
- Schema creation (`leaderboard_scores`) is idempotent on first request.
- If `DATABASE_URL` is not configured (e.g. local dev), the API returns HTTP `503` gracefully and the frontend transparently falls back to `localStorage`.
- **Endpoints**:
  - `GET /api/leaderboard?mode=arcade|boss_rush` — returns Top 10 and best record per ship.
  - `POST /api/leaderboard` — validates, sanitizes, and stores a new score for authenticated pilots.
