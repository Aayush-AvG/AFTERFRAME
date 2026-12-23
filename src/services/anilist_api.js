import { normalizeAnime } from "@/services/anime_api";
import { requestJson } from "@/services/http";

const ANILIST_URL = "https://graphql.anilist.co";

const ANIME_DETAILS_QUERY = `
query AnimeDetails($id: Int) {
  Media(id: $id, type: ANIME) {
    id idMal
    title { romaji english native userPreferred }
    type format status description(asHtml: false)
    startDate { year month day }
    endDate { year month day }
    season seasonYear episodes duration countryOfOrigin source
    trailer { id site }
    coverImage { extraLarge large medium color }
    bannerImage genres synonyms averageScore meanScore popularity favourites siteUrl
    studios { nodes { id name isAnimationStudio } }
    characters(sort: ROLE, perPage: 20) {
      edges {
        role
        node { id name { full native } image { large medium } }
        voiceActors(language: JAPANESE) {
          id name { full native } language image { large medium }
        }
      }
    }
    staff(perPage: 20) {
      edges { role node { id name { full native } image { large medium } } }
    }
    relations {
      edges {
        relationType
        node { id type format title { romaji english native userPreferred } coverImage { extraLarge large medium } startDate { year } averageScore }
      }
    }
    recommendations(sort: RATING, perPage: 10) {
      nodes {
        rating
        mediaRecommendation { id type format title { romaji english native userPreferred } coverImage { extraLarge large medium } startDate { year } averageScore }
      }
    }
  }
}`;

export const getAniListAnimeInfo = async (id, { signal } = {}) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("A valid AniList ID is required.");
  }

  const payload = await requestJson(ANILIST_URL, {
    provider: "AniList",
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: ANIME_DETAILS_QUERY, variables: { id: numericId } }),
    signal,
    timeoutMs: 10_000,
    retries: 0,
  });

  if (payload?.errors?.length || !payload?.data?.Media) {
    throw new Error(payload?.errors?.[0]?.message || "AniList did not return metadata for this title.");
  }

  return normalizeAnime(payload.data.Media);
};
