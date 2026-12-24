import { Router } from "express";
import {
  requestTMDB,
  getTMDBCacheControl,
} from "../services/tmdb.service.js";

const router = Router();

const ALLOWED_PATHS = [
  /^\/search\/(?:movie|multi)$/,
  /^\/find\/[A-Za-z0-9._%-]+$/,
  /^\/movie\/\d+$/,
  /^\/movie\/(?:popular|upcoming)$/,
  /^\/tv\/\d+$/,
  /^\/tv\/\d+\/season\/\d+$/,
  /^\/tv\/popular$/,
  /^\/trending\/(?:movie|tv)\/(?:day|week)$/,
  /^\/discover\/(?:movie|tv)$/,
];

export const isAllowedTMDBPath = (pathname) =>
  ALLOWED_PATHS.some((pattern) => pattern.test(pathname));

export const getTMDBUpstreamUrl = (req) => {
  let requestUrl = String(
    req.url || req.originalUrl || req.path || "/"
  );

  const prefixes = [req.baseUrl, "/api/tmdb"]
    .filter(Boolean)
    .map((prefix) => String(prefix).replace(/\/+$/, ""));

  for (const prefix of [...new Set(prefixes)]) {
    if (requestUrl === prefix) {
      requestUrl = "/";
      break;
    }

    if (requestUrl.startsWith(`${prefix}/`)) {
      requestUrl = requestUrl.slice(prefix.length);
      break;
    }
  }

  if (!requestUrl.startsWith("/")) {
    requestUrl = `/${requestUrl}`;
  }

  const parsed = new URL(
    requestUrl,
    "http://afterframe.internal"
  );

  return {
    pathname: parsed.pathname,
    upstreamUrl: `${parsed.pathname}${parsed.search}`,
  };
};

router.use(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).json({
      error: "Only GET requests are supported by the TMDB proxy.",
      code: "TMDB_METHOD_NOT_ALLOWED",
    });
  }

  const { pathname, upstreamUrl } =
    getTMDBUpstreamUrl(req);

  if (!isAllowedTMDBPath(pathname)) {
    console.warn("[tmdb-route] rejected path", {
      baseUrl: req.baseUrl,
      requestUrl: req.url,
      originalUrl: req.originalUrl,
      normalizedPath: pathname,
    });

    return res.status(404).json({
      error: "TMDB endpoint is not enabled by this proxy.",
      code: "TMDB_PATH_NOT_ALLOWED",
      path: pathname,
    });
  }

  try {
    const data = await requestTMDB(upstreamUrl);

    res.setHeader(
      "Cache-Control",
      getTMDBCacheControl(pathname)
    );

    return res.status(200).json(data);
  } catch (error) {
    const status = Number(error?.status) || 502;

    console.error(
      `[tmdb] ${pathname} ${status}:`,
      error?.message || "Unknown upstream error"
    );

    return res.status(status).json({
      error: error?.message || "TMDB request failed.",
      provider: "tmdb",
      code: error?.code || "TMDB_UPSTREAM_ERROR",
    });
  }
});

export default router;