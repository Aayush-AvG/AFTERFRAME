import express from "express";
import { fileURLToPath } from "node:url";

// Load local environment variables before importing routes.
try {
  process.loadEnvFile(
    fileURLToPath(new URL("../.env", import.meta.url))
  );
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const [{ default: healthRoutes }, { default: animeRoutes }] =
  await Promise.all([
    import("./routes/health.routes.js"),
    import("./routes/anime.routes.js"),
  ]);

const app = express();
const port = Number(process.env.PORT) || 3001;

const allowedOrigins = new Set(
  (
    process.env.CLIENT_ORIGINS ||
    process.env.CLIENT_ORIGIN ||
    "http://localhost:5173"
  )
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
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Range, Accept-Ranges, Content-Length"
    );
  }

  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) {
      return res.status(403).json({
        error: "Origin is not permitted.",
      });
    }

    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, OPTIONS"
    );

    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, Range"
    );

    return res.sendStatus(204);
  }

  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({
      error: "Origin is not permitted.",
    });
  }

  next();
});

app.use("/api/health", healthRoutes);
app.use("/api/anime", animeRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: "Not found",
    path: req.path,
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`AFTERFRAME API listening on port ${port}`);
});