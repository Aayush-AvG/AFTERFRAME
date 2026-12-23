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
  if (/mpegurl|m3u8|vnd\.apple/i.test(type) || /\.m3u8(?:$|[?#])/i.test(url)) return "hls";
  if (/mp4/i.test(type) || /\.mp4(?:$|[?#])/i.test(url)) return "mp4";
  return "unknown";
};

export default function VidPlayer({ source, title }) {
  const videoRef = useRef(null);
  const timeoutRef = useRef(null);
  const recoveryRef = useRef({ network: 0, media: 0 });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const sourceUrl = getVideoUrl(source);
  const sourceType = getSourceType(source, sourceUrl);

  useEffect(() => {
    const video = videoRef.current;
    let cancelled = false;
    let hls = null;

    setReady(false);
    setError("");
    recoveryRef.current = { network: 0, media: 0 };

    if (!sourceUrl) {
      setError("This source did not return a playable video URL.");
      return undefined;
    }
    if (sourceType === "embed" || !video) return undefined;

    const clearStartTimeout = () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
    const markReady = () => {
      if (cancelled) return;
      clearStartTimeout();
      setReady(true);
      setError("");
    };
    const reportError = (message) => {
      if (cancelled) return;
      clearStartTimeout();
      setReady(false);
      setError(message);
    };
    const handleNativeError = () => {
      const mediaError = video.error;
      reportError(mediaError
        ? `Video playback failed (code ${mediaError.code}). Try another source.`
        : "The video source could not be loaded.");
    };

    video.addEventListener("canplay", markReady);
    video.addEventListener("playing", markReady);
    video.addEventListener("error", handleNativeError);
    timeoutRef.current = window.setTimeout(() => {
      reportError("The stream did not start in time. The selected host may be unavailable.");
    }, 25_000);

    if (sourceType === "hls") {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          capLevelToPlayerSize: true,
          manifestLoadingMaxRetry: 2,
          levelLoadingMaxRetry: 2,
          fragLoadingMaxRetry: 2,
          startFragPrefetch: true,
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && recoveryRef.current.network < 1) {
            recoveryRef.current.network += 1;
            hls.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && recoveryRef.current.media < 1) {
            recoveryRef.current.media += 1;
            hls.recoverMediaError();
            return;
          }
          reportError(data.type === Hls.ErrorTypes.NETWORK_ERROR
            ? "The stream host could not deliver the video. Try another server."
            : data.type === Hls.ErrorTypes.MEDIA_ERROR
              ? "This stream could not be decoded by the browser."
              : "The HLS source could not be played.");
        });
        hls.loadSource(sourceUrl);
        hls.attachMedia(video);
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = sourceUrl;
        video.load();
      } else {
        reportError("This browser does not support HLS playback.");
      }
    } else if (sourceType === "mp4") {
      video.src = sourceUrl;
      video.load();
    } else {
      reportError(`Unsupported stream format: ${source?.type || "unknown"}`);
    }

    return () => {
      cancelled = true;
      clearStartTimeout();
      video.removeEventListener("canplay", markReady);
      video.removeEventListener("playing", markReady);
      video.removeEventListener("error", handleNativeError);
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [sourceUrl, sourceType, attempt]);

  const subtitles = Array.isArray(source?.subtitles) ? source.subtitles : [];

  return (
    <div className="relative w-full overflow-hidden bg-black">
      {sourceType === "embed" ? (
        sourceUrl ? (
          <iframe key={sourceUrl} src={sourceUrl} title={`Playing ${title || "video"}`} className="aspect-video w-full" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        ) : <div className="flex aspect-video items-center justify-center text-sm text-white">No embed URL was provided.</div>
      ) : (
        <>
          {!ready && !error && <div className="absolute inset-0 z-10 flex aspect-video items-center justify-center bg-[#101010] text-[10px] font-light tracking-[.18em] text-white/65">PREPARING STREAM…</div>}
          {error ? (
            <div className="flex aspect-video flex-col items-center justify-center gap-4 px-6 text-center">
              <p role="alert" className="max-w-lg text-sm leading-6 text-white/80">{error}</p>
              <button type="button" onClick={() => setAttempt((value) => value + 1)} className="border border-white/30 px-5 py-3 font-light text-[10px] uppercase tracking-widest text-white transition-colors hover:border-white hover:bg-white hover:text-black">Reload player</button>
            </div>
          ) : (
            <video ref={videoRef} className="aspect-video w-full" controls playsInline preload="metadata" aria-label={`Playing ${title || "video"}`}>
              {subtitles.map((track, index) => {
                const url = track.url || track.file || track.src;
                if (!url) return null;
                return <track key={`${url}-${index}`} kind="subtitles" src={url} srcLang={track.lang || track.language || "und"} label={track.label || track.lang || `Subtitle ${index + 1}`} default={track.default === true} />;
              })}
            </video>
          )}
        </>
      )}
    </div>
  );
}
