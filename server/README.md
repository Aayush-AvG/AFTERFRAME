# AFTERFRAME API server

The anime integration uses the community-documented Miruro Native API through a same-origin backend proxy. No RapidAPI key is required.

Copy `.env.example` to `.env` only if you need to change defaults:

```env
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
MIRURO_API_BASE_URL=https://api.hiyori.tv
```

Run with `npm install` and `npm run dev`. Vite proxies `/api` to `http://localhost:3001`.
