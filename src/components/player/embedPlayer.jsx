
import { useEffect, useRef, useState } from "react";

const BINGEAPI_ORIGIN = "https://bingeapi.st";

export default function EmbedPlayer({ source, title }) {
  const iframeRef = useRef(null);

  const [statusState, setStatusState] = useState({
    sourceUrl: source?.url,
    status: "loading",
  });

  const status =
    statusState.sourceUrl === source?.url
      ? statusState.status
      : "loading";

  const updateStatus = (nextStatus) => {
    setStatusState({
      sourceUrl: source?.url,
      status: nextStatus,
    });
  };

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== BINGEAPI_ORIGIN) return;
      if (event.source !== iframeRef.current?.contentWindow) return;

      const data = event.data;

      if (!data || data.source !== "bingeapi_player") return;

      if (data.event === "play") {
        setStatusState({
          sourceUrl: source?.url,
          status: "playing",
        });
      }

      if (data.event === "error") {
        setStatusState({
          sourceUrl: source?.url,
          status: "error",
        });
      }
    };

    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [source?.url]);

  if (!source?.url) {
    return (
      <div className="flex aspect-video items-center justify-center bg-black text-sm text-white/50">
        Embed source unavailable.
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden bg-black">
      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-xs text-white/60">
          LOADING PLAYER...
        </div>
      )}

      {status === "error" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 text-center text-xs text-white/70">
          The embedded player reported a playback error.
        </div>
      )}

      <iframe
        ref={iframeRef}
        key={source.url}
        src={source.url}
        title={`Watching ${title || "video"}`}
        className="relative z-0 aspect-video w-full border-0"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => updateStatus("ready")}
      />
    </div>
  );
}
