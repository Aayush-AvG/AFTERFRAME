import { createMemoryCache } from "./memory-cache.js";

const ANILIST_URL = "https://graphql.anilist.co";
const cache = createMemoryCache({ maxEntries: 120 });

// AniList is currently operating below its normal published limit.
// Keep headroom below 30 requests/minute and rely on cache/deduplication.
const MAX_REQUESTS_PER_MINUTE = 20;
const MIN_REQUEST_SPACING_MS = 400;
const requestStarts = [];
let lastRequestStartedAt = 0;
let rateLimitResetAt = 0;

const CARD_FIELDS = `
  id idMal
  title { romaji english native userPreferred }
  format status
  description(asHtml: false)
  startDate { year month day }
  season seasonYear episodes duration countryOfOrigin source
  averageScore popularity
  coverImage { extraLarge large medium color }
  bannerImage genres
  nextAiringEpisode { airingAt episode timeUntilAiring }
`;

const SEARCH_QUERY = `
query SearchAnime($search: String!, $page: Int!, $perPage: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { currentPage hasNextPage total }
    media(search: $search, type: ANIME, sort: SEARCH_MATCH, isAdult: false) {
      ${CARD_FIELDS}
    }
  }
}`;

const TRENDING_QUERY = `
query TrendingAnime($page: Int!, $perPage: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { currentPage hasNextPage total }
    media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
      ${CARD_FIELDS}
    }
  }
}`;

const AIRING_QUERY = `
query AiringAnime($page: Int!, $perPage: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { currentPage hasNextPage total }
    media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) {
      ${CARD_FIELDS}
    }
  }
}`;

const RECENT_QUERY = `
query RecentlyUpdatedAnime($page: Int!, $perPage: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { currentPage hasNextPage total }
    media(type: ANIME, sort: UPDATED_AT_DESC, isAdult: false) {
      ${CARD_FIELDS}
      updatedAt
    }
  }
}`;

const DETAILS_QUERY = `
query AnimeDetails($id: Int!) {
  Media(id: $id, type: ANIME) {
    id idMal
    title { romaji english native userPreferred }
    format status
    description(asHtml: false)
    startDate { year month day }
    endDate { year month day }
    season seasonYear episodes duration countryOfOrigin source
    trailer { id site }
    coverImage { extraLarge large medium color }
    bannerImage genres synonyms averageScore meanScore popularity favourites siteUrl
    nextAiringEpisode { airingAt episode timeUntilAiring }
    studios(isMain: true) { nodes { id name isAnimationStudio } }
    characters(sort: ROLE, page: 1, perPage: 25) {
      edges {
        role
        node { id name { full native } image { large medium } }
        japaneseVoiceActors: voiceActors(language: JAPANESE) {
          id name { full native } languageV2 image { large medium }
        }
        englishVoiceActors: voiceActors(language: ENGLISH) {
          id name { full native } languageV2 image { large medium }
        }
      }
    }
    staff(sort: RELEVANCE, page: 1, perPage: 30) {
      edges {
        role
        node { id name { full native } image { large medium } }
      }
    }
    relations {
      edges {
        relationType
        node {
          id type format title { romaji english native userPreferred }
          coverImage { extraLarge large medium }
          startDate { year month day }
          averageScore
        }
      }
    }
    recommendations(sort: RATING, page: 1, perPage: 12) {
      nodes {
        rating
        mediaRecommendation {
          id type format title { romaji english native userPreferred }
          coverImage { extraLarge large medium }
          startDate { year month day }
          averageScore
        }
      }
    }
  }
}`;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function acquireAniListSlot() {
  while (true) {
    const now = Date.now();
    while (requestStarts.length && now - requestStarts[0] >= 60_000) {
      requestStarts.shift();
    }

    const resetWait = Math.max(0, rateLimitResetAt - now);
    const spacingWait = Math.max(0, MIN_REQUEST_SPACING_MS - (now - lastRequestStartedAt));
    const windowWait = requestStarts.length >= MAX_REQUESTS_PER_MINUTE
      ? Math.max(250, 60_050 - (now - requestStarts[0]))
      : 0;

    if (!resetWait && !spacingWait && !windowWait) {
      requestStarts.push(now);
      lastRequestStartedAt = now;
      return;
    }

    await wait(Math.min(5_000, Math.max(resetWait, spacingWait, windowWait, 100)));
  }
}

const cacheRequest = (key, loader, ttlMs, staleMs) =>
  cache.getOrLoad(key, loader, { ttlMs, staleMs });

async function fetchAniList(query, variables) {
  await acquireAniListSlot();

  const response = await fetch(ANILIST_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "AFTERFRAME/1.0 (anime metadata integration)",
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(18_000),
  });

  const payload = await response.json().catch(() => null);
  const resetHeader = Number(response.headers.get("x-ratelimit-reset"));
  const remainingHeader = Number(response.headers.get("x-ratelimit-remaining"));

  if (resetHeader > 0 && Number.isFinite(remainingHeader) && remainingHeader <= 2) {
    rateLimitResetAt = Math.max(rateLimitResetAt, resetHeader * 1000);
  }

  if (response.status === 429) {
    const retryAfterHeader = response.headers.get("retry-after");
    const retryAfterSeconds = Number(retryAfterHeader);
    const retryAfterDate = retryAfterHeader ? Date.parse(retryAfterHeader) : NaN;
    const retryAt = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
      ? Date.now() + retryAfterSeconds * 1000
      : Number.isFinite(retryAfterDate)
        ? retryAfterDate
        : Date.now() + 60_000;
    rateLimitResetAt = Math.max(rateLimitResetAt, resetHeader > 0 ? resetHeader * 1000 : retryAt);
  }

  if (!response.ok || payload?.errors?.length) {
    const graphStatus = Number(payload?.errors?.[0]?.status);
    const upstreamStatus = response.status >= 400
      ? response.status
      : graphStatus >= 400
        ? graphStatus
        : 502;
    const error = new Error(
      payload?.errors?.map((entry) => entry?.message).filter(Boolean).join("; ") ||
      payload?.message ||
      `AniList request failed (${upstreamStatus}).`
    );
    error.status = upstreamStatus;
    error.code = upstreamStatus === 429 ? "ANILIST_RATE_LIMITED" : "ANILIST_UPSTREAM_ERROR";
    error.retryAfterMs = rateLimitResetAt ? Math.max(1000, rateLimitResetAt - Date.now()) : 60_000;
    throw error;
  }

  if (!payload?.data) {
    const error = new Error("AniList returned an empty response.");
    error.status = 502;
    error.code = "ANILIST_EMPTY_RESPONSE";
    throw error;
  }

  return payload.data;
}

const pageValue = (value) => Math.min(20, Math.max(1, Number(value) || 1));
const perPageValue = (value) => Math.min(25, Math.max(1, Number(value) || 18));

export const searchAniListAnime = ({ query, page = 1, perPage = 20 }) => {
  const normalized = String(query || "").trim().replace(/\s+/g, " ");
  if (!normalized) {
    const error = new Error("A search query is required.");
    error.status = 400;
    throw error;
  }

  const variables = { search: normalized, page: pageValue(page), perPage: perPageValue(perPage) };
  const key = `search:${normalized.toLocaleLowerCase()}:${variables.page}:${variables.perPage}`;
  return cacheRequest(key, async () => {
    const data = await fetchAniList(SEARCH_QUERY, variables);
    return data.Page || { media: [], pageInfo: {} };
  }, 60_000, 3 * 60_000);
};

export const getAniListTrending = ({ page = 1, perPage = 18 } = {}) => {
  const variables = { page: pageValue(page), perPage: perPageValue(perPage) };
  const key = `trending:${variables.page}:${variables.perPage}`;
  return cacheRequest(key, async () => {
    const data = await fetchAniList(TRENDING_QUERY, variables);
    return data.Page || { media: [], pageInfo: {} };
  }, 2 * 60_000, 8 * 60_000);
};

export const getAniListAiring = ({ page = 1, perPage = 18 } = {}) => {
  const variables = { page: pageValue(page), perPage: perPageValue(perPage) };
  const key = `airing:${variables.page}:${variables.perPage}`;
  return cacheRequest(key, async () => {
    const data = await fetchAniList(AIRING_QUERY, variables);
    return data.Page || { media: [], pageInfo: {} };
  }, 3 * 60_000, 10 * 60_000);
};

export const getAniListRecentlyUpdated = ({ page = 1, perPage = 18 } = {}) => {
  const variables = { page: pageValue(page), perPage: perPageValue(perPage) };
  const key = `recent:${variables.page}:${variables.perPage}`;
  return cacheRequest(key, async () => {
    const data = await fetchAniList(RECENT_QUERY, variables);
    return data.Page || { media: [], pageInfo: {} };
  }, 5 * 60_000, 15 * 60_000);
};

export const getAniListAnimeDetails = (id) => {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    const error = new Error("A valid AniList anime ID is required.");
    error.status = 400;
    throw error;
  }

  return cacheRequest(`details:${numericId}`, async () => {
    const data = await fetchAniList(DETAILS_QUERY, { id: numericId });
    if (!data.Media) {
      const error = new Error("AniList could not find this anime title.");
      error.status = 404;
      throw error;
    }
    return data.Media;
  }, 15 * 60_000, 45 * 60_000);
};

export const getAniListCacheStats = () => cache.stats();
