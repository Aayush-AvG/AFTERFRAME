import { useEffect, useState } from "react";

export default function NonEmbedPlayer({ source, title }) {
  const [loadedUrl, setLoadedUrl] = useState("");

  useEffect(() => {
    setLoadedUrl("");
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
      {!loadedUrl && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-xs text-white/60">
          LOADING PLAYER...
        </div>
      )}

      <iframe
        key={source.url}
        src={source.url}
        title={`Watching ${title || "video"}`}
        className="relative z-0 aspect-video w-full border-0"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setLoadedUrl(source.url)}
      />
    </div>
  );
}