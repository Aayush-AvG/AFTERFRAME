
export const getMediaPath = (media) => {
  if (!media?.category || media?.providerId == null) {
    return "/";
  }

  return `/${media.category}/${encodeURIComponent(media.providerId)}`;
};

export const navigate = (path) => {
  if (typeof window === "undefined" || !path) return;

  window.history.pushState({}, "", path);

  window.dispatchEvent(new PopStateEvent("popstate"));

  window.scrollTo({
    top: 0,
    behavior: "auto",
  });
};

export const parseAppRoute = (pathname = "/") => {
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) return { page: "home" };

  const [first, second, child] = segments;

  if (["home", "movies", "tv", "anime"].includes(first) && segments.length === 1) {
    return { page: "catalog", section: first };
  }

  if (first === "genre" && second) {
    return { page: "catalog", section: "genre", genreId: decodeURIComponent(second) };
  }

  if (["movie", "tv", "anime"].includes(first) && second) {
    return { page: "details", category: first, id: decodeURIComponent(second), child: child || null, childId: null };
  }

  if (first === "watch" && second) {
    return { page: "watch", category: second, id: child || null };
  }

  return { page: "not-found" };
};
