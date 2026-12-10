
const SEARCH_URL = "https://archive.org/advancedsearch.php";
const METADATA_URL = "https://archive.org/metadata";

const LICENSES = [
  {
    pattern: /creativecommons\.org\/publicdomain\/zero\/1\.0/i,
    name: "CC0 1.0",
  },
  {
    pattern: /creativecommons\.org\/licenses\/by\/4\.0/i,
    name: "CC BY 4.0",
  },
  {
    pattern: /creativecommons\.org\/licenses\/by-sa\/4\.0/i,
    name: "CC BY-SA 4.0",
  },
];

const normalizeTitle = (value = "") =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const getTitleScore = (first = "", second = "") => {
  const a = normalizeTitle(first);
  const b = normalizeTitle(second);

  if (!a || !b) return 0;
  if (a === b) return 1;

  const aWords = new Set(a.split(" "));
  const bWords = new Set(b.split(" "));

  const intersection = [...aWords].filter((word) =>
    bWords.has(word)
  ).length;

  const union = new Set([...aWords, ...bWords]).size;

  return union ? intersection / union : 0;
};

const getLicense = (url = "") =>
  LICENSES.find((license) => license.pattern.test(url)) || null;

const hasReviewOnlyLicense = (url = "") =>
  /creativecommons\.org\/publicdomain\/mark\/1\.0/i.test(url);

const getPlayableFile = (files = []) => {
  const candidates = files.filter((file) => {
    const name = file.name || "";

    return (
      /\.(m3u8|mp4)$/i.test(name) &&
      !/(sample|preview|trailer|thumb|thumbnail)/i.test(name)
    );
  });

  return (
    candidates.find((file) => /\.m3u8$/i.test(file.name)) ||
    candidates.find((file) => /\.mp4$/i.test(file.name)) ||
    null
  );
};

const getArchiveFileUrl = (identifier, filename) => {
  const safeFilename = filename
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  return `https://archive.org/download/${encodeURIComponent(
    identifier
  )}/${safeFilename}`;
};

const searchArchive = async (title, signal) => {
  const cleanTitle = title.replace(/["\\]/g, " ").trim();

  const params = new URLSearchParams({
    q: `mediatype:movies AND title:("${cleanTitle}")`,
    fl: "identifier,title,year",
    rows: "30",
    page: "1",
    output: "json",
  });

  const response = await fetch(
    `${SEARCH_URL}?${params.toString()}`,
    { signal }
  );

  if (!response.ok) {
    throw new Error(
      `Internet Archive search failed (${response.status}).`
    );
  }

  const data = await response.json();

  return data.response?.docs || [];
};

export const searchInternetArchiveMovies = async ({
  title,
  year,
  signal,
}) => {
  if (!title?.trim()) {
    return {
      streams: [],
      diagnostics: {
        status: "missing-title",
        searched: 0,
        rejected: 0,
        message: "A title is required to search for a source.",
      },
    };
  }

  const documents = await searchArchive(title, signal);

  if (!documents.length) {
    return {
      streams: [],
      diagnostics: {
        status: "no-results",
        searched: 0,
        rejected: 0,
        message: "Internet Archive returned no matching titles.",
      },
    };
  }

  const checked = await Promise.allSettled(
    documents.map(async (document) => {
      const response = await fetch(
        `${METADATA_URL}/${encodeURIComponent(document.identifier)}`,
        { signal }
      );

      if (!response.ok) {
        return { status: "metadata-unavailable" };
      }

      const metadata = await response.json();
      const item = metadata.metadata || {};

      const archiveTitle = item.title || document.title || "";
      const archiveYear = String(
        item.year || document.year || ""
      ).slice(0, 4);

      const score = getTitleScore(title, archiveTitle);

      // Reject weak title matches instead of guessing.
      if (score < 0.65) {
        return { status: "title-mismatch" };
      }

      // A known conflicting year is a rejection.
      if (
        year &&
        archiveYear &&
        String(year) !== archiveYear
      ) {
        return { status: "year-mismatch" };
      }

      const licenseUrl = item.licenseurl || "";
      const license = getLicense(licenseUrl);
      const reviewOnly = hasReviewOnlyLicense(licenseUrl);

      const file = getPlayableFile(metadata.files || []);

     if (!file) {
  return {
    status: "no-playable-file",
    title: archiveTitle,
    identifier: document.identifier,
    detailsUrl: `https://archive.org/details/${document.identifier}`,
  };
}

      if (!license) {
        return {
          status: reviewOnly
            ? "rights-review-required"
            : "unrecognized-license",
          title: archiveTitle,
          identifier: document.identifier,
          detailsUrl: `https://archive.org/details/${document.identifier}`,
        };
      }

      return {
        status: "playable-candidate",
        score,
        stream: {
          provider: "internet-archive",
          identifier: document.identifier,
          title: archiveTitle,
          year: archiveYear,
          license: license.name,
          licenseUrl,
          rightsStatement: item.rights || "",
          attribution: {
            creator: item.creator || "Unknown creator",
            source: `https://archive.org/details/${document.identifier}`,
            license: licenseUrl,
          },
          file: {
            name: file.name,
            type: /\.m3u8$/i.test(file.name) ? "hls" : "mp4",
            url: getArchiveFileUrl(
              document.identifier,
              file.name
            ),
          },
          detailsUrl: `https://archive.org/details/${document.identifier}`,
        },
      };
    })
  );


const results = checked.map((result) => {
  if (result.status === "fulfilled") {
    return result.value;
  }

  return {
    status:
      result.reason?.name === "AbortError"
        ? "aborted"
        : "metadata-request-failed",
    error: result.reason?.message || "Unknown metadata error",
  };
});


  const streams = results
    .filter((result) => result.status === "playable-candidate")
    .sort((a, b) => b.score - a.score)
    .map((result) => result.stream);


const statuses = results.map((result) => result.status);

const counts = statuses.reduce((acc, status) => {
  acc[status] = (acc[status] || 0) + 1;
  return acc;
}, {});

console.table(counts);


  let status = "no-usable-source";
  let message = "No source passed the matching and license checks.";

  if (streams.length) {
    status = "candidate-found";
    message =
      "A matching source with a recognized license was found. Verify the original item and uploader rights before relying on it.";
  } else if (statuses.includes("rights-review-required")) {
    status = "rights-review-required";
    message =
      "A possible match was found, but its rights status needs manual review.";
  } else if (statuses.includes("unrecognized-license")) {
    status = "unrecognized-license";
    message =
      "Possible matches were found, but none had a recognized license.";
  } else if (statuses.includes("no-playable-file")) {
    status = "no-playable-file";
    message =
      "Matching items were found, but no supported MP4 or HLS file was available.";
  }

 return {
  streams,
  diagnostics: {
    status,
    searched: documents.length,
    rejected: results.filter(
      (result) => result.status !== "playable-candidate"
    ).length,
    message,

    counts,

    reviewCandidates: results
      .filter((result) =>
        [
          "rights-review-required",
          "unrecognized-license",
        ].includes(result.status)
      )
      .map((result) => ({
        title: result.title,
        identifier: result.identifier,
        status: result.status,
        detailsUrl: result.detailsUrl,
      })),

    noPlayableCandidates: results
      .filter((result) => result.status === "no-playable-file")
      .map((result) => ({
        title: result.title,
        identifier: result.identifier,
        detailsUrl: result.detailsUrl,
      })),
  },
};
};
