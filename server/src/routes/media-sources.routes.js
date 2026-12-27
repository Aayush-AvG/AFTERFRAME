import express from "express";

const router = express.Router();
const PROVIDER_TIMEOUT_MS = 18_000;
const MAX_PROXY_BYTES = 2 * 1024 * 1024 * 1024;

const parseHostAllowlist = () => new Set(
  String(process.env.MEDIA_SOURCE_STREAM_HOSTS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
);

const parseHttpUrl = (value) => {
  let url;
  try { url = new URL(String(value || "")); } catch { return null; }
  if (!(["http:", "https:"].includes(url.protocol))) return null;
  if (url.username || url.password) return null;
  return url;
};

const isAllowedHost = (url) => {
  const allowed = parseHostAllowlist();
  const host = url.hostname.toLowerCase();
  return allowed.has(host) || [...allowed].some((entry) => entry.startsWith("*.") && host.endsWith(entry.slice(1)) && host !== entry.slice(2));
};

const safeSource = (source) => {
  const rawUrl = source?.url || source?.file || source?.src;
  const url = parseHttpUrl(rawUrl);
  if (!url || !isAllowedHost(url)) return null;
  const path = url.pathname.toLowerCase();
  const declared = String(source?.type || source?.format || source?.mimeType || "").toLowerCase();
  let format = "unknown";
  if (/\.m3u8$/.test(path) || /mpegurl|\bhls\b/.test(declared)) format = "hls";
  else if (/\.mpd$/.test(path) || /dash/.test(declared)) format = "dash";
  else if (/\.(mp4|m4v)$/.test(path) || /mp4|m4v/.test(declared)) format = "mp4";
  else if (/embed|iframe/.test(declared)) format = "embed";
  if (!["mp4", "hls"].includes(format)) return null;
  return {
    id: String(source.id || `${format}:${url.href}`),
    url: `/api/media-sources/proxy?url=${encodeURIComponent(url.href)}`,
    originalUrl: url.href,
    type: format,
    format,
    quality: String(source.quality || "Auto").slice(0, 40),
    provider: String(source.provider || source.server || "Configured provider").slice(0, 80),
    mimeType: String(source.mimeType || ""),
    size: Math.max(0, Number(source.size) || 0),
    headers: {},
  };
};

router.get("/resolve", async (req, res) => {
  const endpoint = String(process.env.MEDIA_SOURCE_API_URL || "").trim();
  if (!endpoint) return res.json({ sources: [], status: "provider-not-configured", message: "No direct-source provider is configured." });

  const category = String(req.query.category || "").toLowerCase();
  const title = String(req.query.title || "").trim();
  const mediaId = String(req.query.mediaId || "").trim();
  const season = Number(req.query.season);
  const episode = Number(req.query.episode);
  if (!["movie", "tv"].includes(category) || !title || title.length > 240) {
    return res.status(400).json({ error: "A valid movie or TV title is required." });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  res.on("close", () => controller.abort());
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(process.env.MEDIA_SOURCE_API_KEY ? { Authorization: `Bearer ${process.env.MEDIA_SOURCE_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        category, title, mediaId,
        ...(category === "tv" ? { season, episode } : {}),
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return res.status(502).json({ sources: [], status: "provider-error", message: `Configured source provider returned HTTP ${response.status}.` });
    }
    const payload = await response.json();
    const candidates = Array.isArray(payload) ? payload : payload.sources || payload.streams || [];
    const sources = candidates.map(safeSource).filter(Boolean);
    return res.json({ sources, status: sources.length ? "sources-found" : "no-direct-sources", message: sources.length ? "Direct sources were returned by the configured provider." : "The configured provider returned no supported direct MP4 or HLS sources." });
  } catch (error) {
    if (error.name === "AbortError") return res.status(504).json({ sources: [], status: "provider-timeout", message: "The source provider timed out." });
    console.error("[media-sources] resolver failed:", error.message);
    return res.status(502).json({ sources: [], status: "provider-unavailable", message: "The configured source provider could not be reached." });
  } finally {
    clearTimeout(timeout);
  }
});

router.get("/proxy", async (req, res) => {
  const target = parseHttpUrl(req.query.url);
  if (!target || !isAllowedHost(target)) return res.status(403).json({ error: "This media host is not in MEDIA_SOURCE_STREAM_HOSTS." });
  const headers = { Accept: req.get("Accept") || "*/*" };
  const range = req.get("Range");
  if (range) headers.Range = range;
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  try {
    let requestUrl = target;
    let upstream;
    for (let redirectCount = 0; redirectCount <= 5; redirectCount += 1) {
      if (!isAllowedHost(requestUrl)) return res.status(403).json({ error: "The media host is not in the configured allowlist." });
      upstream = await fetch(requestUrl, { method: req.method === "HEAD" ? "HEAD" : "GET", headers, redirect: "manual", signal: controller.signal });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get("location");
      if (!location || redirectCount === 5) return res.status(502).json({ error: "The media source redirected too many times." });
      requestUrl = parseHttpUrl(new URL(location, requestUrl).href);
      if (!requestUrl || !isAllowedHost(requestUrl)) return res.status(403).json({ error: "The media host redirected outside the configured allowlist." });
    }
    const finalUrl = requestUrl;
    const contentType = (upstream.headers.get("content-type") || "").toLowerCase();
    const bodyText = contentType.includes("mpegurl") || /\.m3u8(?:$|\?)/i.test(finalUrl.pathname)
      ? await upstream.text()
      : null;

    res.status(upstream.status);
    for (const name of ["accept-ranges", "content-length", "content-range", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    res.setHeader("Cache-Control", "no-store");

    if (bodyText !== null) {
      res.removeHeader("Content-Length");
      const rewritten = bodyText.split(/\r?\n/).map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) {
          return line.replace(/URI="([^"]+)"/g, (_match, uri) => {
            const absolute = parseHttpUrl(new URL(uri, finalUrl).href);
            return absolute && isAllowedHost(absolute) ? `URI="/api/media-sources/proxy?url=${encodeURIComponent(absolute.href)}"` : "URI=\"\"";
          });
        }
        const absolute = parseHttpUrl(new URL(trimmed, finalUrl).href);
        return absolute && isAllowedHost(absolute) ? `/api/media-sources/proxy?url=${encodeURIComponent(absolute.href)}` : "";
      }).join("\n");
      res.setHeader("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return res.send(rewritten);
    }

    if (contentType) res.setHeader("Content-Type", contentType);
    const length = Number(upstream.headers.get("content-length"));
    if (length > MAX_PROXY_BYTES) return res.status(413).json({ error: "The requested media object exceeds the proxy size limit." });
    if (req.method === "HEAD") return res.end();
    if (!upstream.body) return res.end();
    const reader = upstream.body.getReader();
    res.on("close", () => reader.cancel().catch(() => {}));
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) await new Promise((resolve) => res.once("drain", resolve));
    }
    return res.end();
  } catch (error) {
    if (error.name === "AbortError") return;
    console.error("[media-sources] proxy failed:", error.message);
    if (!res.headersSent) return res.status(502).json({ error: "The media source could not be proxied." });
    return res.end();
  }
});

export default router;
