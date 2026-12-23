import { Router } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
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
const allowedStreamHosts = (process.env.STREAM_PROXY_HOSTS || "nexabloom.top,mysubsplay.com")
  .split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);

const isAllowedStreamUrl = (value) => {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || (url.port && url.port !== "443") || url.username || url.password) return false;
    return allowedStreamHosts.some((allowed) => {
      const domain = allowed.replace(/^\*\./, "");
      return url.hostname.toLowerCase() === domain || url.hostname.toLowerCase().endsWith(`.${domain}`);
    });
  } catch {
    return false;
  }
};

const makeProxyUrl = (url) => `/api/anime/proxy?url=${encodeURIComponent(url)}`;

const withClientSignal = (req, res) => {
  const controller = new AbortController();
  const abort = () => {
    if (!res.writableEnded) controller.abort(new DOMException("Client disconnected.", "AbortError"));
  };
  req.once("aborted", abort);
  res.once("close", abort);
  return {
    signal: controller.signal,
    cleanup: () => { req.off("aborted", abort); res.off("close", abort); },
  };
};

const handle = (request, { cacheSeconds = 30 } = {}) => async (req, res) => {
  const client = withClientSignal(req, res);
  try {
    const data = await request(req, client.signal);
    if (res.writableEnded || client.signal.aborted) return;
    res.setHeader("Cache-Control", cacheSeconds ? `public, max-age=${cacheSeconds}` : "no-store");
    return res.json(data);
  } catch (error) {
    if (client.signal.aborted) return;
    const status = Number(error.status) || 502;
    if (status >= 500) console.warn(`[miruro] ${req.path} ${status}: ${error.message}`);
    return res.status(status).json({ error: error.message || "Unable to retrieve anime data." });
  } finally {
    client.cleanup();
  }
};

router.get("/spotlight", handle((_req, signal) => getSpotlight({ signal })));
router.get("/trending", handle((_req, signal) => getTrending({ signal })));
router.get("/recent", handle((_req, signal) => getRecent({ signal })));

router.get("/search", handle((req, signal) => {
  const query = String(req.query.query || "").trim();
  if (!query) return Promise.reject(Object.assign(new Error("A search query is required."), { status: 400 }));
  return searchAnime({
    query,
    page: Math.max(1, Number(req.query.page) || 1),
    perPage: Math.min(50, Math.max(1, Number(req.query.per_page) || 20)),
    signal,
  });
}, { cacheSeconds: 15 }));

router.get("/info/:id", handle((req, signal) => getAnimeInfo(req.params.id, { signal })));
router.get("/episodes/:id", handle((req, signal) => getAnimeEpisodes(req.params.id, { signal }), { cacheSeconds: 20 }));
router.get("/watch", handle((req, signal) => {
  const id = String(req.query.id || "");
  if (!/^watch\/[a-z0-9_-]+\/\d+\/(sub|dub)\/[a-z0-9_-]+$/i.test(id)) {
    return Promise.reject(Object.assign(new Error("A valid Miruro episode ID is required."), { status: 400 }));
  }
  return getAnimeWatch(id, { signal });
}, { cacheSeconds: 0 }));

// Stream proxy: the timeout covers connection/headers only, not the media body.
router.get("/proxy", async (req, res) => {
  let targetUrl = String(req.query.url || "");
  if (!targetUrl || !isAllowedStreamUrl(targetUrl)) {
    return res.status(403).json({ error: "Stream host is not allowed." });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Stream host connection timed out.", "TimeoutError"));
  }, 15_000);
  const abortOnClose = () => {
    if (!res.writableEnded) controller.abort(new DOMException("Player disconnected.", "AbortError"));
  };
  req.once("aborted", abortOnClose);
  res.once("close", abortOnClose);

  try {
    let upstream;
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      upstream = await fetch(targetUrl, {
        redirect: "manual",
        headers: {
          Accept: req.headers.accept || "*/*",
          "Accept-Encoding": "identity",
          ...(req.headers.range ? { Range: req.headers.range } : {}),
        },
        signal: controller.signal,
      });

      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get("location");
      if (!location || redirects === 5) return res.status(502).json({ error: "The stream returned too many redirects." });
      targetUrl = new URL(location, targetUrl).href;
      if (!isAllowedStreamUrl(targetUrl)) return res.status(403).json({ error: "Redirected stream host is not allowed." });
    }

    if (!upstream?.ok) {
      clearTimeout(timeout);
      return res.status(upstream?.status || 502).json({ error: `Stream host returned HTTP ${upstream?.status || 502}.` });
    }

    res.setHeader("Cache-Control", "no-store");
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    const isPlaylist = /\.m3u8(?:$|[?#])/i.test(targetUrl) || /mpegurl/i.test(contentType);

    if (isPlaylist) {
      const playlist = await upstream.text();
      clearTimeout(timeout);
      const rewritten = playlist.split(/\r?\n/).map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith("#")) {
          return line.replace(/URI="([^"]+)"/g, (_match, uri) => {
            const absolute = new URL(uri, targetUrl).href;
            return `URI="${makeProxyUrl(absolute)}"`;
          });
        }
        return makeProxyUrl(new URL(trimmed, targetUrl).href);
      }).join("\n");
      res.status(upstream.status).setHeader("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return res.send(rewritten);
    }

    clearTimeout(timeout);
    for (const header of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const value = upstream.headers.get(header);
      if (value) res.setHeader(header, value);
    }
    if (!upstream.body) return res.sendStatus(502);
    res.status(upstream.status);
    const stream = Readable.fromWeb(upstream.body);
    try {
      await pipeline(stream, res);
    } catch (error) {
      if (!res.destroyed && !res.headersSent) {
        res.status(502).json({ error: "The stream transfer failed." });
      } else if (!res.destroyed) {
        res.destroy(error);
      }
    }
    return;
  } catch (error) {
    if (res.writableEnded || controller.signal.aborted && !timedOut) return;
    if (timedOut) return res.status(504).json({ error: "The stream host did not respond within 15 seconds." });
    console.warn("[stream-proxy] upstream request failed:", error.message);
    if (!res.headersSent) return res.status(502).json({ error: "Unable to retrieve the stream." });
    return res.end();
  } finally {
    clearTimeout(timeout);
    req.off("aborted", abortOnClose);
    res.off("close", abortOnClose);
  }
});

export default router;
