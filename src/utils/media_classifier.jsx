
const normalizeText = (value = "") =>
  String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const getTitle = (item) =>
  item?.title?.english ||
  item?.title?.userPreferred ||
  item?.title?.romaji ||
  item?.name ||
  item?.original_name ||
  item?.original_title ||
  item?.title ||
  "";

export const classifyMedia = (item, provider) => {
  if (!item) {
    throw new Error("Cannot classify an empty media item.");
  }

  const source = provider || item.provider || item.source;

  if (["miruro", "anime-rapidapi", "anime-streaming-rapidapi"].includes(source) || item.category === "anime") {
    return {
      category: "anime",
      format:
        String(item.format).toLowerCase() === "movie"
          ? "movie"
          : "tv",
      provider: "miruro",
      providerId: item.providerId ?? item.id,
    };
  }

  if (source === "tvmaze" || item.category === "tv") {
    return {
      category: "tv",
      format: "tv",
      provider: "tvmaze",
      providerId: item.providerId ?? item.id,
    };
  }

  if (item.media_type === "movie" || source === "tmdb-movie") {
    return {
      category: "movie",
      format: "movie",
      provider: "tmdb",
      providerId: item.providerId ?? item.id,
    };
  }

  if (item.media_type === "tv" || source === "tmdb-tv") {
    return {
      category: "tv",
      format: "tv",
      provider: "tmdb",
      providerId: item.providerId ?? item.id,
    };
  }

  throw new Error(
    "Unknown media type. Supply a provider or media_type."
  );
};

export const getComparableTitle = (item) =>
  normalizeText(getTitle(item));

export const isLikelySameTitle = (left, right) => {
  const a = getComparableTitle(left);
  const b = getComparableTitle(right);

  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;

  const tokensA = new Set(a.split(" "));
  const tokensB = new Set(b.split(" "));
  const intersection = [...tokensA].filter((token) =>
    tokensB.has(token)
  );
  const union = new Set([...tokensA, ...tokensB]);

  return intersection.length / union.size >= 0.8;
};

export const getMediaTitle = getTitle;
