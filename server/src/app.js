
import express from "express";
import healthRoutes from "./routes/health.routes.js";
import animeRoutes from "./routes/anime.routes.js";
import mediaSourcesRoutes from "./routes/media-sources.routes.js";

const app = express();
const configuredOrigins =
  process.env.CLIENT_ORIGINS ||
  process.env.CLIENT_ORIGIN ||
  "http://localhost:5173,http://127.0.0.1:5173";

const allowedOrigins = new Set(
  configuredOrigins
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean)
);

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

app.use((req, res, next) => {
  const origin = req.headers.origin;

  res.vary("Origin");

  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else if (origin) {
    return res.status(403).json({ error: "Origin is not allowed." });
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Accept, Content-Type, Range, If-None-Match, Authorization"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Accept-Ranges, Content-Length, Content-Range, Content-Type, ETag"
  );

  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use("/api/health", healthRoutes);
app.use("/api/anime", animeRoutes);
app.use("/api/media-sources", mediaSourcesRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: "Not found",
    path: req.path,
  });
});

export default app;
