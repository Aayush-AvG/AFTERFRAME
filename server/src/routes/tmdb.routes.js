import { Router } from "express";
import { requestTMDB } from "../services/tmdb.service.js";

const router = Router();
const allowedPath = (path) => [
  /^\/search\/(?:movie|multi)$/,
  /^\/find\/[^/]+$/,
  /^\/(?:movie|tv)\/\d+$/,
  /^\/tv\/\d+\/season\/\d+$/,
  /^\/trending\/(?:movie|tv)\/(?:day|week)$/,
  /^\/discover\/(?:movie|tv)$/,
  /^\/movie\/(?:popular|upcoming)$/,
  /^\/tv\/popular$/,
].some((pattern) => pattern.test(path));

router.get(/.*/, async (req, res) => {
  const path = req.path;
  if (!allowedPath(path)) return res.status(404).json({ error: "TMDB endpoint is not enabled by this proxy." });

  const controller = new AbortController();
  const abortIfDisconnected = () => {
    if (!res.writableEnded) controller.abort(new DOMException("Client disconnected.", "AbortError"));
  };
  req.on("aborted", abortIfDisconnected);
  res.on("close", abortIfDisconnected);

  try {
    const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
    const data = await requestTMDB(`${path}${query}`, { signal: controller.signal });
    if (res.writableEnded || controller.signal.aborted) return;
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    return res.json(data);
  } catch (error) {
    if (controller.signal.aborted) return;
    const status = Number(error.status) || 502;
    if (status >= 500) console.warn(`[tmdb] ${path} ${status}: ${error.message}`);
    return res.status(status).json({ error: error.message || "TMDB request failed." });
  } finally {
    req.off("aborted", abortIfDisconnected);
    res.off("close", abortIfDisconnected);
  }
});

export default router;
