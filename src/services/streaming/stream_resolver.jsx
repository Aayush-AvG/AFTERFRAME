
const BINGEAPI_BASE = "https://bingeapi.st/embed";
const YOUTUBE_EMBED_BASE = "https://www.youtube.com/embed";

const getTitle = (media) =>
  (typeof media.title === "string" ? media.title : null) ||
  media.title?.english ||
  media.title?.userPreferred ||
  media.title?.romaji ||
  media.name ||
  media.original_title ||
  "Untitled";

const makeResult = (media, embed, status, message) => ({
  media: {
    provider: media.provider,
    providerId: String(media.providerId ?? media.id),
    category: media.category,
    title: getTitle(media),
  },
  available: Boolean(embed),
  embed,
  streams: [],
  diagnostics: { status, message },
});

const addBingeTheme = (url) => {
  url.searchParams.set("theme", "dark");
  url.searchParams.set("autoplay", "0");
  url.searchParams.set("color", "ffffff");
  return url;
};

export const getMediaStreamOptions = async (media, options = {}) => {
  if (!media) {
    throw new Error("Media information is required.");
  }

  const provider = media.provider;
  const providerId = media.providerId ?? media.id;
  const category = String(media.category || "").toLowerCase();

  if (!provider || !providerId) {
    throw new Error("Media provider information is missing.");
  }

  // MOVIES — BingeAPI
  if (
    category === "movie" &&
    ["tmdb", "tmdb-movie"].includes(provider)
  ) {
    const url = addBingeTheme(
      new URL(
        `${BINGEAPI_BASE}/movie/${encodeURIComponent(providerId)}`
      )
    );

    return makeResult(
      media,
      { provider: "bingeapi", type: "iframe", url: url.toString() },
      "embed-ready",
      "BingeAPI movie embed URL constructed."
    );
  }

  // TV — BingeAPI
  if (category === "tv") {
    const tmdbId = options.tmdbId;
    const season = Number(options.seasonNumber);
    const episode = Number(options.episodeNumber);

    if (!tmdbId) {
      return makeResult(
        media,
        null,
        "tmdb-id-required",
        "A matching TMDB series ID could not be resolved for this show."
      );
    }

    if (
      !Number.isInteger(season) ||
      season < 0 ||
      !Number.isInteger(episode) ||
      episode < 1
    ) {
      return makeResult(
        media,
        null,
        "episode-selection-required",
        "Select a season and episode to continue."
      );
    }

    const url = addBingeTheme(
      new URL(
        `${BINGEAPI_BASE}/tv/${encodeURIComponent(tmdbId)}/${season}/${episode}`
      )
    );

    return makeResult(
      media,
      {
        provider: "bingeapi",
        type: "iframe",
        url: url.toString(),
        season,
        episode,
      },
      "embed-ready",
      `BingeAPI TV embed constructed for season ${season}, episode ${episode}.`
    );
  }

  // ANIME — official YouTube source
  if (category === "anime") {
    const videoId = options.youtubeVideoId;
    const playlistId = options.youtubePlaylistId;

    if (!videoId && !playlistId) {
      return makeResult(
        media,
        null,
        "official-source-required",
        "An official distributor video or playlist ID is required."
      );
    }

    const url = videoId
      ? new URL(`${YOUTUBE_EMBED_BASE}/${encodeURIComponent(videoId)}`)
      : new URL(YOUTUBE_EMBED_BASE);

    if (playlistId && !videoId) {
      url.searchParams.set("listType", "playlist");
      url.searchParams.set("list", playlistId);
    }

    url.searchParams.set("autoplay", "0");

    return makeResult(
      media,
      { provider: "youtube", type: "iframe", url: url.toString() },
      "embed-ready",
      "YouTube embed URL constructed. Playback and regional availability still need checking."
    );
  }

  throw new Error(
    `Unsupported playback category: ${category || "unknown"}`
  );
};

export const getMovieStreamOptions = getMediaStreamOptions;
