import { useCallback, useEffect, useState } from "react";
import LandingPage from "./components/landing";
import CatalogPage from "./components/catalogPage";
import SiteNavigation from "./components/siteNavigation";
import WatchPage from "./pages/watch";
import SearchOverlay from "./components/search";
import { Toaster } from "./components/ui/toast";
import { parseAppRoute } from "@/utils/navigation";
import MediaDetailsPage from "./details/MediaDetailsPage";

const currentLocation = () => `${window.location.pathname}${window.location.search}`;

export default function App() {
  const [location, setLocation] = useState(currentLocation);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    const syncLocation = () => setLocation(currentLocation());
    window.addEventListener("popstate", syncLocation);
    return () => window.removeEventListener("popstate", syncLocation);
  }, []);

  const route = parseAppRoute(location);
  const isPlayer = route.page === "watch";
  const isDetails = route.page === "details";
  const activeSection = route.page === "catalog" ? route.section : route.page === "home" ? "home" : "";
  const openSearch = useCallback(() => setIsSearchOpen(true), []);
  const closeSearch = useCallback(() => setIsSearchOpen(false), []);

  let page;
  if (route.page === "home") {
    page = <LandingPage onOpenSearch={openSearch} />;
  } else if (route.page === "catalog") {
    page = <CatalogPage key={`${route.section}-${route.genreId || ""}`} section={route.section} genreId={route.genreId} />;
  } else if (isDetails) {
    page = <MediaDetailsPage category={route.category} id={route.id} provider={route.provider} onOpenSearch={openSearch} />;
  } else if (isPlayer) {
    page = ["movie", "tv", "anime"].includes(route.category) && route.id ? (
      <WatchPage id={route.id} category={route.category} provider={route.provider} onOpenSearch={openSearch} />
    ) : (
      <main className="af-state-page">
        <p className="af-eyebrow">AFTERFRAME / PLAYER</p>
        <h1>This media type isn't supported.</h1>
        <button type="button" onClick={() => { window.history.pushState({}, "", "/"); window.dispatchEvent(new PopStateEvent("popstate")); }}>Return home</button>
      </main>
    );
  } else {
    page = (
      <main className="af-state-page">
        <p className="af-eyebrow">AFTERFRAME / 404</p>
        <h1>This frame doesn't exist.</h1>
        <button type="button" onClick={() => { window.history.pushState({}, "", "/"); window.dispatchEvent(new PopStateEvent("popstate")); }}>Return to landing</button>
      </main>
    );
  }

  return (
    <>
      <Toaster />
      {!isPlayer && !isDetails && <SiteNavigation active={activeSection} onSearch={openSearch} />}
      {page}
      <SearchOverlay isOpen={isSearchOpen} onClose={closeSearch} />
    </>
  );
}
