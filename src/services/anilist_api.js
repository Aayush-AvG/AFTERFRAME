import { normalizeAnime } from "@/services/anime_api";

const ANILIST_URL = "https://graphql.anilist.co";

const ANIME_DETAILS_QUERY = `
query AnimeDetails($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    idMal
    title { romaji english native userPreferred }
    type
    format
    status
    description(asHtml: false)
    startDate { year month day }
    endDate { year month day }
    season
    seasonYear
    episodes
    duration
    countryOfOrigin
    source
    trailer { id site }
    coverImage { extraLarge large medium color }
    bannerImage
    genres
    synonyms
    averageScore
    meanScore
    popularity
    favourites
    siteUrl
    studios { nodes { id name isAnimationStudio } }
    characters(sort: ROLE, perPage: 20) {
      edges {
        role
        node { id name { full native } image { large medium } }
        voiceActors(language: JAPANESE) {
          id
          name { full native }
          language
          image { large medium }
        }
      }
    }
    staff(perPage: 20) {
      edges {
        role
        node { id name { full native } image { large medium } }
      }
    }
    relations {
      edges {
        relationType
        node {
          id
          type
          format
          title { romaji english native userPreferred }
          coverImage { extraLarge large medium }
          startDate { year }
          averageScore
        }
      }
    }
    recommendations(sort: RATING, perPage: 10) {
      nodes {
        rating
        mediaRecommendation {
          id
          type
          format
          title { romaji english native userPreferred }
          coverImage { extraLarge large medium }
          startDate { year }
          averageScore
        }
      }
    }
  }
}`;

export const getAniListAnimeInfo = async (id, { signal } = {}) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("A valid AniList ID is required.");
  }

  const response = await fetch(ANILIST_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: ANIME_DETAILS_QUERY,
      variables: { id: numericId },
    }),
    signal,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.errors?.length || !payload?.data?.Media) {
    const message = payload?.errors?.[0]?.message;
    throw new Error(message || `AniList request failed (${response.status}).`);
  }

  return normalizeAnime(payload.data.Media);
};
