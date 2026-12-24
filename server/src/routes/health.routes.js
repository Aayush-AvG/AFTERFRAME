import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "afterframe-api",
    timestamp: new Date().toISOString(),
    integrations: {
      tmdbConfigured: Boolean(process.env.TMDB_API_READ_ACCESS_TOKEN),
      miruroBaseUrlConfigured: Boolean(
        process.env.MIRURO_API_BASE_URL || "https://api.hiyori.tv"
      ),
    },
  });
});

export default router;
