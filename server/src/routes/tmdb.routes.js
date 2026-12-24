import { Router } from "express";
import { requestTMDB } from "../services/tmdb.service.js";

const router = Router();

// Explicit allowlist: this is a TMDB proxy, not an arbitrary URL proxy.
const allowedPaths = [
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

export const isAllowedTMDBPath = (path) =>
  allowedPaths.some((pattern) => pattern.test(path));

router.get(/.*/, async (req, res) => {
  // Inside a mounted Express router, req.url is relative to /api/tmdb
  // and retains the original query string.
  const upstreamPath = req.url || req.path;
  const pathname = upstreamPath.split("?", 1)[0];

  if (!isAllowedTMDBPath(pathname)) {
    return res.status(404).json({
      error: "TMDB endpoint is not enabled by this proxy.",
      path: pathname,
    });
  }

  try {
    const data = await requestTMDB(upstreamPath);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    return res.json(data);
  } catch (error) {
    const status = Number(error.status) || 502;
    console.error(`[tmdb] ${pathname} ${status}: ${error.message}`);
    return res.status(status).json({
      error: error.message || "TMDB request failed.",
      provider: "tmdb",
      code: error.code || "TMDB_UPSTREAM_ERROR",
    });
  }
});

export default router;
