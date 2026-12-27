import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/geist-mono";
import "@fontsource/protest-revolution";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/ibm-plex-sans";

import "./index.css";
import "./styles/afterframe-atelier.css";
import "./styles/afterframe-home-fixes.css";
import "./styles/afterframe-pages.css";
import "./styles/afterframe-motion-fixes.css";

import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Keep application-shell caching.
// This is separate from the removed media-download system.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener(
    "load",
    () => {
      navigator.serviceWorker
        .register("/service-worker.js", { scope: "/" })
        .catch((error) => {
          console.error(
            "AFTERFRAME could not register its app shell:",
            error
          );
        });
    },
    { once: true }
  );
}