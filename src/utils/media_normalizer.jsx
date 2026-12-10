
import { classifyMedia } from "@/utils/media_classifier";

const normalizeImageUrl = (path, size = "w500") => {
  if (!path) return null;

  if (/^https?:\/\//i.test(path)) return path;

  return `https://image.tmdb.org/t/p/${size}${
    path.startsWith("/") ? path : `/${path}`
  }`;
};

const normalizeReleaseDate = (item) => {
  const date =
    item.releaseDate ||
    item.release_date ||
    item.first_air_date ||
    item.startDate ||
    item.premiered ||
    item.release;

  if (!date) return null;
  if (typeof date === "string") return date;

  if (typeof date === "object") {
    const { year, month, day } = date;
    if (!year) return null;

    return [year, month, day]
      .filter(Boolean)
      .map((part, index) =>
        index === 0
          ? String(part)
          : String(part).padStart(2, "0")
      )
      .join("-");
  }

  return null;
};

export const normalizeMedia = (item, provider) => {
  if (!item) return null;

  const classification = classifyMedia(item, provider);

  const title =
    item.title?.english ||
    item.title?.userPreferred ||
    item.title?.romaji ||
    item.name ||
    item.title ||
    item.original_title ||
    item.original_name ||
    "Untitled";

  const poster = normalizeImageUrl(
    item.poster_path ||
      item.poster ||
      item.image ||
      item.coverImage?.extraLarge ||
      item.coverImage?.large ||
      item.image?.original ||
      item.image?.medium,
    "w500"
  );

  const backdrop = normalizeImageUrl(
    item.backdrop_path ||
      item.bannerImage ||
      item.banner ||
      item.imageAnime ||
      item.image?.original,
    "w1280"
  );

  return {
    id: `${classification.provider}:${classification.providerId}`,
    provider: classification.provider,
    providerId: classification.providerId,
    category: classification.category,
    format: classification.format,
    title,
    originalTitle:
      item.originalTitle ||
      item.original_title ||
      item.original_name ||
      item.title?.native ||
      item.jname ||
      null,
    overview:
      item.overview ||
      item.description ||
      item.desc ||
      item.descX ||
      item.anidesc ||
      "",
    poster,
    backdrop,
    releaseDate: normalizeReleaseDate(item),
    rating:
      item.vote_average ??
      item.averageScore ??
      item.rating ??
      null,
    genres: item.genres ?? item.genre_ids ?? item.genre ?? [],
    originalLanguage:
      item.original_language ||
      item.countryOfOrigin ||
      null,
    raw: item,
  };
};

export const normalizeMediaList = (items = [], provider) =>
  items.map((item) => normalizeMedia(item, provider)).filter(Boolean);
