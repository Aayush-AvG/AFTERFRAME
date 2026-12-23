# AFTERFRAME API

Express 5 service for the AFTERFRAME frontend. It proxies Miruro and TMDB, keeps integration credentials server-side, deduplicates concurrent upstream GETs, caches successful responses, and aborts upstream work when callers disconnect.

## Local development

From the repository root, copy `server/.env.example` to `server/.env`, add your TMDB API Read Access Token, then run:

```bash
npm run server:dev
```

Health check: `http://localhost:3001/api/health/`.

## Production

Deploy this directory as a Node service with Node >=20.19.0. Start with `npm start`. Configure `PORT`, `CLIENT_ORIGINS`, and `TMDB_API_READ_ACCESS_TOKEN`. `CLIENT_ORIGINS` is a comma-separated list of exact frontend origins with no trailing slash. The frontend's `VITE_API_BASE_URL` must point to this service's public origin.

`STREAM_PROXY_HOSTS` is a comma-separated allowlist of HTTPS stream hostnames. The proxy rejects any initial or redirected host that is not in this allowlist.

See the root `DEPLOYMENT.md` for the complete Cloudflare Pages + Express setup and route checklist.
