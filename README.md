<div align="center">
  <h1>AFTERFRAME</h1>
  <p><strong>THE MOVING IMAGE ARCHIVE</strong></p>
  <p><em>Every story leaves a mark.</em></p>
  <p>
    A little home for films, series, anime, and the stories that stay long after the credits.
  </p>
</div>

<p align="center">
  <img
    src="docs/assets/afterframe-homepage.webp"
    alt="AFTERFRAME homepage: a quiet cinematic landscape, hand-painted typography, and the line Every story leaves a mark."
    width="100%"
  />
</p>

---

## So, what's AFTERFRAME?

Not another streaming giant. Not a startup pitch wearing a trench coat.

**AFTERFRAME** is an independent media-discovery project built around one simple idea: finding something worth watching should feel a little more special than scrolling through an endless wall of identical posters.

It brings films, television, and anime into one cinematic archive. Browse by mood, wander through genres, look up a title, explore its cast and details, and head to the screening room when something catches your eye.

Some stories are watched once. Some follow you home.

## Take a look around

- **A different kind of front door** — seven genre panels arranged in a distinctive V-shaped composition.
- **Films, series, and anime** — separate catalogue spaces, with trending, popular, upcoming, and discovery sections.
- **Search the archive** — find titles without having to remember which corner of the internet they live in.
- **Title dossiers** — artwork, synopsis, ratings, cast, crew, seasons, episodes, and related titles where the data is available.
- **The screening room** — a focused watch page with episode, audio, server, and source selection where supported.
- **Light and dark, with a little drama** — paper-and-ink themes connected by an animated, multi-directional transition.
- **Made to move** — responsive layouts and horizontally swipeable poster shelves on smaller screens.
- **A bit less waiting around** — request deduplication and caching help avoid repeating the same catalogue and metadata calls.

## Under the frame

AFTERFRAME uses different services for different jobs. No provider needs to pretend it does everything.

| Part | What it does |
|---|---|
| **TMDB** | Main metadata source for movies, series, and anime title pages, including credits and related title information where available. |
| **Miruro** | Anime identity matching and the episode/source bridge used by the anime playback flow. |
| **HLS.js** | Playback support for compatible HLS streams. |
| **AFTERFRAME API** | A small Express backend that keeps the TMDB read token on the server and proxies supported requests. |

A note about anime: TMDB is the source for the title information shown in AFTERFRAME. Miruro is retained for the anime episode identifiers and source resolution needed by the player. TMDB's cast coverage for anime can be incomplete, so the page can only show the credits TMDB actually has.

## The ingredients

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Node.js, Express
- **Metadata:** TMDB
- **Anime episode/source integration:** Miruro
- **Playback:** HLS.js and supported external embed sources
- **Icons:** Lucide

The project is built with a small, understandable stack. No grand framework migration just to make a README look impressive.

## Run it locally

You'll need a recent Node.js release, npm, and a TMDB API Read Access Token.

### 1. Install the frontend

From the project root:

```bash
npm install
```

### 2. Install the backend

```bash
npm --prefix server install
```

### 3. Add the backend environment

Create `server/.env`. You can copy `server/.env.example` first if it exists.

```env
PORT=3001
CLIENT_ORIGINS=http://localhost:5173
TMDB_API_READ_ACCESS_TOKEN=your_tmdb_read_access_token
MIRURO_API_BASE_URL=https://api.hiyori.tv
```

Use the **TMDB API Read Access Token** (the long Bearer token), not the v3 API key.

Keep this file private. Do not put the TMDB token in a `VITE_` variable, commit it, or paste it into an issue.

### 4. Start the backend

Open a terminal in the project root:

```bash
npm run server:dev
```

### 5. Start the frontend

Open a second terminal:

```bash
npm run dev
```

Vite serves the app locally and proxies `/api` requests to the Express server at `http://localhost:3001`.

### A couple of useful commands

```bash
npm run build       # Create the production frontend build
npm run preview     # Preview the production build locally
npm run lint        # Run ESLint
npm run server:start # Start the backend without watch mode
```

## How the folders fit together

```text
AFTERFRAME/
├── public/                 # Static assets
├── src/
│   ├── components/         # Shared UI and page components
│   ├── data/               # Genre and app data
│   ├── details/            # Media detail pages
│   ├── pages/              # Route-level pages, including the player
│   ├── services/           # TMDB, Miruro, caching, and API clients
│   ├── styles/              # AFTERFRAME visual layers
│   └── utils/               # Normalization, classification, navigation
└── server/
    └── src/
        ├── routes/          # Express API routes
        └── services/        # TMDB, anime integration, and cache
```

## A few things worth knowing

- This is a **work in progress**. Some edges are still being sanded down.
- Metadata and artwork depend on upstream catalogue coverage. A missing cast member or episode description doesn't mean the title is broken.
- Playback availability depends on the external source returned for a title or episode. Not every source is guaranteed to work forever.
- The backend cache is process-local. It helps during normal use, but it is cleared when the server process restarts.
- The project does not claim ownership of film, television, anime, poster, or other third-party media assets.

## Credits, because stories are never made alone

- [TMDB](https://www.themoviedb.org/) for movie and television metadata and artwork.
- [Miruro](https://www.miruro.tv/) for the anime episode/source integration.
- [HLS.js](https://github.com/video-dev/hls.js/) for HLS playback support.
- The open-source tools and libraries that make this little archive possible.

AFTERFRAME uses TMDB data. This project is not endorsed or certified by TMDB. All third-party names, marks, metadata, and artwork belong to their respective owners.

---

<div align="center">
  <strong>Stay for the stories.</strong>
  <br />
  <sub>AFTERFRAME · A story worth staying for.</sub>
</div>
