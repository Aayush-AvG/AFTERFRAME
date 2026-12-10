# AFTERFRAME

AFTERFRAME is a React + Vite media portal for movies, TV and anime.

## Anime providers

AFTERFRAME uses two distinct anime data sources so catalogue information and playback availability do not get mixed together:

- **AniList GraphQL** is the primary source for anime catalogue metadata: titles, synopsis, dates, format, score, genres, studios, characters, voice actors, staff, relations and recommendations.
- **Miruro Native API** is used for anime discovery/search and provider-specific episode availability and playback. Search results use AniList IDs, which are passed to both sources.
- If AniList metadata is temporarily unavailable, the details service falls back to Miruro's `/info/{anilistId}` response and marks that fallback in the details UI.

The Miruro integration runs through the local Express proxy:

1. Search/catalog: `/search?query=...`, `/spotlight`, `/trending`, `/recent`.
2. Fallback metadata: `/info/{anilistId}`.
3. Episode availability: `/episodes/{anilistId}`. Episode IDs are provider-specific paths returned by the API.
4. Playback: request the returned `watch/{provider}/{anilistId}/{sub|dub}/{slug}` path. HLS streams are played with `hls.js` through `VidPlayer`.

The Miruro API is a third-party, reverse-engineered service, not an official Miruro product API. Its uptime and provider availability can change. AniList is a separate public GraphQL API; no AniList API key is required for public catalogue data.

## Development

Install frontend dependencies at the project root:

```bash
npm install
npm run dev
```

In a second terminal, install and start the backend:

```bash
cd server
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:3001`.

## Server environment

Copy `server/.env.example` to `server/.env` if you need custom values. Default anime API base URL is `https://api.hiyori.tv`. No RapidAPI key is needed.

Movie and TV integrations remain separate from the anime provider.
