<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/189b156b-5567-440c-b686-25f51389c654

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

# focus-app

## Production Backend

The Express/PostgreSQL API lives in `server/`.

1. Install server dependencies:
   `npm install --prefix server`
2. Create a PostgreSQL database and run:
   `psql "$DATABASE_URL" -f server/src/db/schema.sql`
3. Copy `server/.env.example` to `server/.env` and fill in strong secrets.
4. Start the API:
   `npm run dev:server`

For a quick local smoke test without PostgreSQL installed, start the server with:
`DATABASE_URL=memory`

Frontend API calls use `VITE_API_URL`, for example:
`VITE_API_URL=http://localhost:8080/api`

Useful checks:
- `npm run lint`
- `npm run lint:server`
- `npm run build`
- `npm run build:server`
