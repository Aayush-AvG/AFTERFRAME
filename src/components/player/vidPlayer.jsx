import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

const getVideoUrl = (source) => {
  if (typeof source?.url === "string") return source.url;
  if (typeof source?.file === "string") return source.file;
  if (typeof source?.src === "string") return source.src;
  if (typeof source?.file?.url === "string") return source.file.url;
  return "";
};

const getSourceType = (source, url) => {
  const type = String(source?.type || "").toLowerCase();

  if (type === "embed" || type === "iframe") return "embed";

  if (/mpegurl|m3u8|vnd\.apple/i.test(type)) return "hls";
  if (/mp4/i.test(type)) return "mp4";

  if (/\.m3u8(?:$|[?#])/i.test(url)) return "hls";
  if (/\.mp4(?:$|[?#])/i.test(url)) return "mp4";

  return "unknown";
};

export default function VidPlayer({ source, title }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const sourceUrl = getVideoUrl(source);
  const sourceType = getSourceType(source, sourceUrl);


  console.log("[AFTERFRAME PLAYER SOURCE]", {
  server: source?.server,
  type: source?.type,
  detectedType: sourceType,
  hostname: (() => {
    try {
      return new URL(sourceUrl).hostname;
    } catch {
      return "invalid URL";
    }
  })(),
});

  useEffect(() => {
    const video = videoRef.current;

    setReady(false);
    setError("");

    if (!sourceUrl) {
      setError("No playable video URL was returned by the source.");
      return;
    }

    if (!video) return;

    let cancelled = false;
    let hls = null;

    const timeout = window.setTimeout(() => {
      if (!cancelled && !ready) {
        setError("The stream did not start. The source may be unavailable or blocking playback.");
      }
    }, 20000);

    const markReady = () => {
      if (!cancelled) {
        setReady(true);
        setError("");
      }
    };

    const handleError = () => {
      if (!cancelled) {
        const mediaError = video.error;
        setError(
          mediaError
            ? `Video playback failed (code ${mediaError.code}). Check the stream source.`
            : "The video source could not be loaded."
        );
      }
    };

    video.addEventListener("canplay", markReady);
    video.addEventListener("loadedmetadata", markReady);
    video.addEventListener("error", handleError);

    if (sourceType === "hls") {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          capLevelToPlayerSize: true,
          manifestLoadingMaxRetry: 2,
          levelLoadingMaxRetry: 2,
          fragLoadingMaxRetry: 2,
        });

        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, markReady);

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;

          console.error("AFTERFRAME STREAM DIAGNOSTICS", {
  type: data.type,
  details: data.details,
  fatal: data.fatal,
  url: data.url,
  response: data.response,
  networkStatus: data.networkDetails?.status,
});

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            setError("Unable to load the stream. Check the source URL or CORS access.");
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            setError("The stream has a media decoding error.");
          } else {
            setError("The HLS stream could not be played.");
          }
        });

        hls.loadSource(sourceUrl);
        hls.attachMedia(video);
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = sourceUrl;
        video.load();
      } else {
        setError("This browser does not support HLS playback.");
      }
    } else if (sourceType === "mp4") {
      video.src = sourceUrl;
      video.load();
    } else {
      setError(`Unsupported stream format: ${source?.type || "unknown"}`);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);

      video.removeEventListener("canplay", markReady);
      video.removeEventListener("loadedmetadata", markReady);
      video.removeEventListener("error", handleError);

      hls?.destroy();
      hlsRef.current = null;

      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [sourceUrl, sourceType, attempt]);

  const subtitles = Array.isArray(source?.subtitles)
    ? source.subtitles
    : [];

  return (
  <div className="af-video-frame relative w-full overflow-hidden bg-black">
    {sourceType === "embed" ? (
      sourceUrl ? (
        <iframe
          key={sourceUrl}
          src={sourceUrl}
          title={`Playing ${title || "video"}`}
          className="aspect-video w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div className="flex aspect-video items-center justify-center text-sm text-white">
          No embed URL was provided.
        </div>
      )
    ) : (
      <>
        {!ready && !error && (
          <div className="absolute inset-0 z-10 flex aspect-video items-center justify-center text-xs text-white/70">
            PREPARING STREAM...
          </div>
        )}

        {error ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="max-w-lg text-sm text-white">{error}</p>
            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              className="border border-white/30 px-5 py-3 font-mono text-[10px] uppercase tracking-widest text-white"
            >
              Reload Player
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            className="aspect-video w-full"
            controls
            playsInline
            preload="metadata"
            aria-label={`Playing ${title || "video"}`}
          >
            {subtitles.map((track, index) => {
              const url = track.url || track.file || track.src;
              if (!url) return null;

              return (
                <track
                  key={`${url}-${index}`}
                  kind="subtitles"
                  src={url}
                  srcLang={track.lang || track.language || "und"}
                  label={track.label || track.lang || `Subtitle ${index + 1}`}
                  default={track.default === true}
                />
              );
            })}
          </video>
        )}
      </>
    )}
  </div>
);
}





