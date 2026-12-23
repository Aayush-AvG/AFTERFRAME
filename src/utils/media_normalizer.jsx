import { classifyMedia } from "@/utils/media_classifier";

const imageValue = (...candidates) => {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate;
    if (candidate && typeof candidate === "object") {
      const nested = candidate.original || candidate.extraLarge || candidate.large || candidate.medium || candidate.url || candidate.src;
      if (typeof nested === "string" && nested.trim()) return nested;
    }
  }
  return null;
};

const normalizeImageUrl = (value, size = "w500") => {
  const image = imageValue(value);
  if (!image) return null;
  if (/^(https?:)?\/\//i.test(image) || image.startsWith("data:")) return image;
  return `https://image.tmdb.org/t/p/${size}${image.startsWith("/") ? image : `/${image}`}`;
};

const normalizeReleaseDate = (item) => {
  const value = item.releaseDate || item.release_date || item.first_air_date || item.startDate || item.premiered || item.release;
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "object") {
    const { year, month, day } = value;
    if (!year) return null;
    return [year, month, day].filter(Boolean).map((part, index) => index === 0 ? String(part) : String(part).padStart(2, "0")).join("-");
  }
  return null;
};

const normalizeGenres = (value) => {
  if (!Array.isArray(value)) return [];
  return value.map((genre) => typeof genre === "string" ? genre : genre?.name ?? genre?.id).filter((genre) => genre != null);
};

export const normalizeMedia = (item, provider) => {
  if (!item || typeof item !== "object") return null;
  const classification = classifyMedia(item, provider);
  if (classification.providerId == null) return null;

  const rawTitle = item.title;
  const title = rawTitle?.english || rawTitle?.userPreferred || rawTitle?.romaji ||
    (typeof rawTitle === "string" ? rawTitle : null) || item.name || item.original_title || item.original_name || "Untitled";

  const poster = normalizeImageUrl(
    item.poster_path,
    "w500"
  ) || normalizeImageUrl(
    imageValue(item.poster, item.image, item.coverImage?.extraLarge, item.coverImage?.large, item.cover),
    "w500"
  );

  const backdrop = normalizeImageUrl(
    imageValue(item.backdrop_path, item.backdrop, item.bannerImage, item.banner, item.imageAnime, item.image),
    "w1280"
  );

  return {
    id: `${classification.provider}:${classification.providerId}`,
    provider: classification.provider,
    providerId: classification.providerId,
    category: classification.category,
    format: classification.format,
    title,
    originalTitle: item.originalTitle || item.original_title || item.original_name || rawTitle?.native || item.jname || null,
    overview: item.overview || item.description || item.desc || item.descX || item.anidesc || "",
    poster,
    backdrop,
    releaseDate: normalizeReleaseDate(item),
    rating: Number(item.vote_average ?? item.averageScore ?? item.rating) || null,
    genres: normalizeGenres(item.genres ?? item.genre_ids ?? item.genre),
    originalLanguage: item.original_language || item.countryOfOrigin || null,
    status: item.status || "",
    raw: item,
  };
};

export const normalizeMediaList = (items = [], provider) => {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item) => {
    try {
      const normalized = normalizeMedia(item, provider);
      return normalized ? [normalized] : [];
    } catch {
      return [];
    }
  });
};
