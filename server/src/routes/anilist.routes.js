import { Router } from "express";
import {
  getAniListAiring,
  getAniListAnimeDetails,
  getAniListRecentlyUpdated,
  getAniListTrending,
  searchAniListAnime,
} from "../services/anilist.service.js";

const router = Router();

const send = (cacheControl, handler) => async (req, res) => {
  try {
    const data = await handler(req);
    res.setHeader("Cache-Control", cacheControl);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.json(data);
  } catch (error) {
    const status = Number(error?.status) || 502;
    if (status === 429) {
      const retryAfterMs = Number(error.retryAfterMs) || 60_000;
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
    }
    console.error(`[anilist] ${req.path} ${status}: ${error?.message || "Request failed"}`);
    return res.status(status).json({
      error: error?.message || "AniList request failed.",
      provider: "anilist",
      code: error?.code || "ANILIST_UPSTREAM_ERROR",
    });
  }
};

const pageOptions = (req) => ({
  page: Math.min(20, Math.max(1, Number(req.query.page) || 1)),
  perPage: Math.min(25, Math.max(1, Number(req.query.perPage) || 18)),
});

router.get("/search", send("public, max-age=30, stale-while-revalidate=90", (req) =>
  searchAniListAnime({ query: String(req.query.query || ""), ...pageOptions(req) })
));
router.get("/trending", send("public, max-age=90, stale-while-revalidate=300", (req) =>
  getAniListTrending(pageOptions(req))
));
router.get("/airing", send("public, max-age=120, stale-while-revalidate=480", (req) =>
  getAniListAiring(pageOptions(req))
));
router.get("/recent", send("public, max-age=240, stale-while-revalidate=900", (req) =>
  getAniListRecentlyUpdated(pageOptions(req))
));
router.get("/details/:id", send("public, max-age=600, stale-while-revalidate=1800", (req) =>
  getAniListAnimeDetails(req.params.id)
));

export default router;