
import { fileURLToPath } from "node:url";

try {
  process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const { default: app } = await import("./app.js");

const port = Number(process.env.PORT) || 3001;

app.listen(port, () => {
  console.log(`AFTERFRAME API listening on http://localhost:${port}`);
});
