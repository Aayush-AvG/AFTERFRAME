import { useEffect, useRef, useState } from "react";
import { navigate } from "@/utils/navigation";

const INTRO_STORAGE_KEY = "afterframe:intro-seen:v1";
const INTRO_GENRES = [
  "SCI-FI",
  "ACTION",
  "ROMANCE",
  "ANIME",
  "TRUE STORIES",
  "THRILLER",
  "HORROR",
];

export function AfterframeIntroSequence() {
  const [attemptIntro, setAttemptIntro] = useState(false);
  const [visible, setVisible] = useState(false);
  const [genreIndex, setGenreIndex] = useState(0);
  const videoRef = useRef(null);
  const durationRef = useRef(null);
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    try {
      if (window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1") return;
    } catch {
      // The intro may still play when session storage is unavailable.
    }

    setAttemptIntro(true);
  }, []);

  useEffect(() => {
    if (!visible) return undefined;

    const interval = window.setInterval(() => {
      setGenreIndex((current) => (current + 1) % INTRO_GENRES.length);
    }, 920);

    return () => window.clearInterval(interval);
  }, [visible]);

  useEffect(() => () => {
    if (durationRef.current) window.clearTimeout(durationRef.current);
  }, []);

  const dismiss = () => {
    if (durationRef.current) window.clearTimeout(durationRef.current);
    videoRef.current?.pause();
    setVisible(false);
  };

  const handleReady = () => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    setVisible(true);

    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
    } catch {
      // The intro remains limited to this mount when storage is unavailable.
    }

    durationRef.current = window.setTimeout(dismiss, 7000);
    videoRef.current?.play?.().catch?.(() => {});
  };

  if (!attemptIntro) return null;

  return (
    <div
      className={`af-intro-sequence${visible ? " is-visible" : ""}`}
      aria-hidden={!visible}
    >
      <video
        ref={videoRef}
        className="af-intro-video"
        src="/media/afterframe-opening.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onCanPlay={handleReady}
        onError={() => setAttemptIntro(false)}
      />
      <div className="af-intro-shade" aria-hidden="true" />
      <div className="af-intro-content">
        <p className="af-intro-mark">AFTERFRAME <span>PICTURES</span></p>
        <h1>SAIL INTO THE WORLD OF CINEMA.</h1>
        <div className="af-intro-genre-line" aria-live="off">
          <span>TONIGHT, FOLLOW THE FEELING:</span>
          <strong key={genreIndex} className="af-intro-genre-name">
            {INTRO_GENRES[genreIndex]}
          </strong>
        </div>
      </div>
      <button type="button" className="af-intro-skip" onClick={dismiss}>
        Skip intro <span aria-hidden="true">↗</span>
      </button>
    </div>
  );
}

export function AfterframeLoadingScene({
  label = "Preparing the frame",
  detail = "Finding the right place in the archive.",
  variant = "page",
  className = "",
}) {
  return (
    <section
      className={`af-media-scene-loader af-media-scene-loader--${variant} ${className}`.trim()}
      role="status"
      aria-live="polite"
    >
      <img
        className="af-media-scene-loader-image"
        src="/media/afterframe-loading.webp"
        alt=""
        aria-hidden="true"
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
      <video
        className="af-media-scene-loader-video"
        src="/media/afterframe-loading.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
      <div className="af-media-scene-loader-shade" aria-hidden="true" />
      <div className="af-media-scene-loader-copy">
        <span className="af-loader-emblem" aria-hidden="true">AF</span>
        <div className="af-loader-orbit" aria-hidden="true">
          <i />
          <b />
        </div>
        <p className="af-loader-overline">AFTERFRAME / THE PROJECTION ROOM</p>
        <h2>{label}</h2>
        <p className="af-loader-detail">{detail}</p>
      </div>
    </section>
  );
}

export function AfterframeNotFoundPage({ onHome }) {
  return (
    <main className="af-not-found-page">
      <video
        className="af-not-found-video"
        src="/media/afterframe-404-loop.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
      <div className="af-not-found-shade" aria-hidden="true" />
      <div className="af-not-found-content">
        <p className="af-not-found-kicker">AFTERFRAME / MISPLACED FRAME</p>
        <p className="af-not-found-number">404</p>
        <h1>This frame <em>doesn't exist.</em></h1>
        <p className="af-not-found-copy">
          The story took a turn. This address didn't make the final cut.
        </p>
        <button type="button" onClick={onHome || (() => navigate("/"))}>
          Return to the archive <span aria-hidden="true">↗</span>
        </button>
      </div>
      <span className="af-not-found-signature" aria-hidden="true">A.F. / OUT OF FRAME</span>
    </main>
  );
}
