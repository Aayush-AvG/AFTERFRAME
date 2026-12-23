import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    status: "ok",
    service: "afterframe-api",
    timestamp: new Date().toISOString(),
    integrations: {
      tmdbConfigured: Boolean(process.env.TMDB_API_READ_ACCESS_TOKEN),
      miruroBaseUrlConfigured: Boolean(process.env.MIRURO_API_BASE_URL || "https://api.hiyori.tv"),
    },
    note: "Integration flags report configuration only; upstream reachability is checked when requests are made.",
  });
});

export default router;
