import express from "express";
import { fileURLToPath } from "node:url";

// Load server/.env before importing route/service modules that read process.env.
try {
  process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const [
  { default: healthRoutes },
  { default: animeRoutes },
  { default: tmdbRoutes },
  { default: anilistRoutes },
  { default: mediaSourcesRoutes },
] = await Promise.all([
  import("./routes/health.routes.js"),
  import("./routes/anime.routes.js"),
  import("./routes/tmdb.routes.js"),
  import("./routes/anilist.routes.js"),
  import("./routes/media-sources.routes.js"),
]);

const app = express();
const port = Number(process.env.PORT) || 3001;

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
app.set("trust proxy", 1);
app.use(express.json({ limit: "32kb" }));

app.use((req, res, next) => {
  const origin = req.get("Origin");
  res.vary("Origin");

  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Accept, Content-Type, Range, If-None-Match, Authorization"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Accept-Ranges, Content-Length, Content-Range, Content-Type, ETag"
  );
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) {
      return res.status(403).json({ error: "Origin is not allowed." });
    }
    return res.sendStatus(204);
  }

  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({
      error: "This frontend origin is not allowed by the API.",
    });
  }

  return next();
});

app.use((req, res, next) => {
  const startedAt = performance.now();
  res.on("finish", () => {
    const elapsed = Math.round(performance.now() - startedAt);
    console.info(`[api] ${req.method} ${req.path} ${res.statusCode} ${elapsed}ms`);
  });
  next();
});

app.get("/", (_req, res) => {
  res.json({ service: "afterframe-api", status: "ok" });
});

app.use("/api/health", healthRoutes);
app.use("/api/anime", animeRoutes);
app.use("/api/tmdb", tmdbRoutes);
app.use("/api/anilist", anilistRoutes);
app.use("/api/media-sources", mediaSourcesRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "API route not found.", path: req.path });
});

app.use((error, _req, res, _next) => {
  console.error("[api] Unhandled request error:", error.message);
  if (res.headersSent) return res.end();
  return res.status(500).json({ error: "Unexpected API error." });
});

app.listen(port, "0.0.0.0", () => {
  console.info(`AFTERFRAME API listening on port ${port}`);
});