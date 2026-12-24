
import { Router } from "express";
import { Readable } from "node:stream";
import {
  getAnimeEpisodes,
  getAnimeInfo,
  getAnimeWatch,
  getRecent,
  getSpotlight,
  getTrending,
  searchAnime,
} from "../services/anime.service.js";

const router = Router();

const allowedStreamHosts = (
  process.env.STREAM_PROXY_HOSTS ||
  "nexabloom.top,mysubsplay.com"
)
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

const isAllowedStreamUrl = (value) => {
  try {
    const url = new URL(value);

    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;

    const hostname = url.hostname.toLowerCase();

    return allowedStreamHosts.some((allowed) => {
      const domain = allowed.replace(/^\*\./, "");
      return hostname === domain || hostname.endsWith(`.${domain}`);
    });
  } catch {
    return false;
  }
};

const makeProxyUrl = (url) =>
  `/api/anime/proxy?url=${encodeURIComponent(url)}`;

const handle = (request, cacheControl = "public, max-age=90, stale-while-revalidate=300") => async (req, res) => {
  try {
    const data = await request(req);
    res.setHeader("Cache-Control", cacheControl);
    return res.json(data);
  } catch (error) {
    const status = Number(error.status) || 502;
    console.error("Miruro request failed:", error.message);

    return res.status(status).json({
      error: error.message || "Unable to retrieve anime data.",
    });
  }
};

// HLS playlist, subtitle, and segment proxy.
router.get("/proxy", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    let targetUrl = String(req.query.url || "");


    console.log("[AFTERFRAME PROXY REQUEST]", {
  hostname: (() => {
    try {
      return new URL(targetUrl).hostname;
    } catch {
      return "INVALID URL";
    }
  })(),
});

    if (!targetUrl || !isAllowedStreamUrl(targetUrl)) {
      return res.status(403).json({
        error: "Stream host is not allowed.",
      });
    }

    let upstream;

    // Validate every redirect destination, not just the original URL.
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      upstream = await fetch(targetUrl, {
        redirect: "manual",
        headers: {
          Accept: req.headers.accept || "*/*",
          "Accept-Encoding": "identity",
          ...(req.headers.range ? { Range: req.headers.range } : {}),
        },
        signal: AbortSignal.timeout(20000),
      });

      if (![301, 302, 303, 307, 308].includes(upstream.status)) {
        break;
      }

      const location = upstream.headers.get("location");

      if (!location || redirects === 5) {
        return res.status(502).json({
          error: "Too many or invalid stream redirects.",
        });
      }

      targetUrl = new URL(location, targetUrl).href;

      if (!isAllowedStreamUrl(targetUrl)) {
        return res.status(403).json({
          error: "Redirected stream host is not allowed.",
        });
      }
    }

    if (!upstream || !upstream.ok) {
      const status = upstream?.status || 502;

    console.error("[AFTERFRAME PROXY ERROR]", {
  status: upstream?.status,
  statusText: upstream?.statusText,
  targetHostname: (() => {
    try {
      return new URL(targetUrl).hostname;
    } catch {
      return "INVALID";
    }
  })(),
  contentType: upstream?.headers?.get("content-type"),
  server: upstream?.headers?.get("server"),
});

      return res.status(status).json({
        error: `Stream host returned HTTP ${status}.`,
      });
    }

    const contentType = upstream.headers.get("content-type") || "";
    const isPlaylist =
      /\.m3u8(?:$|[?#])/i.test(targetUrl) ||
      /mpegurl/i.test(contentType);

    res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
    res.setHeader("Vary", "Origin");
    res.setHeader("Cache-Control", "no-store");

    if (isPlaylist) {
      const playlist = await upstream.text();

      const rewritten = playlist
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();

          if (!trimmed) return line;

          // Rewrite URI attributes, including encryption keys and alternate audio.
          if (trimmed.startsWith("#")) {
            return line.replace(
              /URI="([^"]+)"/g,
              (_match, uri) => {
                const absoluteUrl = new URL(uri, targetUrl).href;
                return `URI="${makeProxyUrl(absoluteUrl)}"`;
              }
            );
          }

          // Rewrite segment and nested playlist URLs.
          const absoluteUrl = new URL(trimmed, targetUrl).href;
          return makeProxyUrl(absoluteUrl);
        })
        .join("\n");

      res.setHeader(
        "Content-Type",
        "application/vnd.apple.mpegurl; charset=utf-8"
      );

      return res.status(upstream.status).send(rewritten);
    }

    // Preserve range responses for video segments.
    for (const header of [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
    ]) {
      const value = upstream.headers.get(header);
      if (value) res.setHeader(header, value);
    }

    if (!upstream.body) {
      return res.sendStatus(502);
    }

    return Readable.fromWeb(upstream.body).pipe(res);
  } catch (error) {
    console.error("Stream proxy failed:", error.message);

    if (!res.headersSent) {
      return res.status(502).json({
        error: "Unable to retrieve the stream.",
      });
    }

    return res.end();
  }
});

router.get("/spotlight", handle(() => getSpotlight(), "public, max-age=120, stale-while-revalidate=600"));
router.get("/trending", handle(() => getTrending(), "public, max-age=120, stale-while-revalidate=600"));
router.get("/recent", handle(() => getRecent(), "public, max-age=90, stale-while-revalidate=300"));

router.get(
  "/search",
  handle((req) => {
    const query = String(req.query.query || "").trim();

    if (!query) {
      const error = new Error("A search query is required.");
      error.status = 400;
      throw error;
    }

    return searchAnime({
      query,
      page: Math.max(1, Number(req.query.page) || 1),
      perPage: Math.min(
        50,
        Math.max(1, Number(req.query.per_page) || 20)
      ),
    });
  }, "public, max-age=45, stale-while-revalidate=180")
);

router.get("/info/:id", handle((req) => getAnimeInfo(req.params.id), "public, max-age=1800, stale-while-revalidate=21600"));
router.get("/episodes/:id", handle((req) => getAnimeEpisodes(req.params.id), "public, max-age=120, stale-while-revalidate=900"));

router.get(
  "/watch",
  async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const id = String(req.query.id || "");

      if (
        !/^watch\/[a-z0-9_-]+\/\d+\/(sub|dub)\/[a-z0-9_-]+$/i.test(id)
      ) {
        return res.status(400).json({
          error: "A valid Miruro episode ID is required.",
        });
      }

      const data = await getAnimeWatch(id);

      console.log("[MIRURO WATCH]", {
        keys: Object.keys(data || {}),
        streams: (data?.results?.streams || data?.streams || []).map(
          (stream) => ({
            server: stream.server || stream.provider,
            type: stream.type,
            quality: stream.quality,
            hostname: (() => {
              try {
                return new URL(stream.url).hostname;
              } catch {
                return "invalid URL";
              }
            })(),
          })
        ),
      });

      res.setHeader("Cache-Control", "no-store");
      return res.json(data);
    } catch (error) {
      console.error("Miruro watch request failed:", error.message);

      return res.status(Number(error.status) || 502).json({
        error: error.message || "Unable to retrieve anime watch sources.",
      });
    }
  }
);

export default router;