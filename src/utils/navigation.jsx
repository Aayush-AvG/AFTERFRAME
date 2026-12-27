const defaultProviderFor = (category) => ({
  movie: "tmdb",
  tv: "tvmaze",
  anime: "miruro",
}[category] || "");

export const getMediaPath = (media) => {
  if (!media?.category || media?.providerId == null) return "/";

  const provider = media.provider || defaultProviderFor(media.category);

  const path = `/${media.category}/${encodeURIComponent(media.providerId)}`;

  return provider
    ? `${path}?provider=${encodeURIComponent(provider)}`
    : path;
};

export const getWatchPath = (media) => {
  if (!media?.category || media?.providerId == null) return "/";

  const provider = media.provider || defaultProviderFor(media.category);

  const path = `/watch/${media.category}/${encodeURIComponent(media.providerId)}`;

  return provider
    ? `${path}?provider=${encodeURIComponent(provider)}`
    : path;
};

export const navigate = (path) => {
  if (typeof window === "undefined" || !path) return;

  const target = String(path);

  if (`${window.location.pathname}${window.location.search}` === target) {
    return;
  }

  window.history.pushState({}, "", target);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "auto" });
};

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const parseAppRoute = (pathOrUrl = "/") => {
  const url = new URL(
    pathOrUrl,
    typeof window === "undefined"
      ? "https://afterframe.invalid"
      : window.location.origin
  );

  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map(safeDecode);

  const provider = url.searchParams.get("provider") || "";

  if (!segments.length) {
    return { page: "home" };
  }

  const [first, second, child] = segments;

  if (
    ["home", "movies", "tv", "anime"].includes(first) &&
    segments.length === 1
  ) {
    return {
      page: first === "home" ? "home" : "catalog",
      section: first,
    };
  }

  if (first === "genre" && second) {
    return {
      page: "catalog",
      section: "genre",
      genreId: second,
    };
  }

  if (
    ["movie", "tv", "anime"].includes(first) &&
    second &&
    segments.length === 2
  ) {
    return {
      page: "details",
      category: first,
      id: second,
      provider: provider || defaultProviderFor(first),
    };
  }

  if (
    first === "watch" &&
    ["movie", "tv", "anime"].includes(second) &&
    child
  ) {
    return {
      page: "watch",
      category: second,
      id: child,
      provider: provider || defaultProviderFor(second),
    };
  }

  return { page: "not-found" };
};