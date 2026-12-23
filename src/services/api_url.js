const configuredBase = String(import.meta.env?.VITE_API_BASE_URL || "").trim();
export const API_BASE_URL = configuredBase.replace(/\/$/, "");

export const apiUrl = (path) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  if (import.meta.env?.PROD && !API_BASE_URL) {
    throw new Error(
      "The production API URL is not configured. Set VITE_API_BASE_URL to your deployed AFTERFRAME Express API origin in the frontend build environment."
    );
  }

  return `${API_BASE_URL}${normalizedPath}`;
};
