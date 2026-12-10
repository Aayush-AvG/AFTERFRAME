import { useEffect, useState } from "react";
import LandingPage from "./components/landing";
import CatalogPage from "./components/catalogPage";
import SiteNavigation from "./components/siteNavigation";
import WatchPage from "./pages/watch";
import SearchOverlay from "./components/search";
import { Toaster } from "./components/ui/toast";
import { parseAppRoute, navigate } from "@/utils/navigation";
import MediaDetailsPage from "./details/MediaDetailsPage";

const App = () => {
  const [pathname, setPathname] = useState(window.location.pathname);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, []);

  const route = parseAppRoute(pathname);
  const isPlayer = route.page === "watch";
  const isDetails = route.page === "details";
  const activeSection = route.page === "catalog" ? route.section : route.page === "home" ? "landing" : "";

  let page;
  if (route.page === "home") {
    page = <LandingPage onOpenSearch={() => setIsSearchOpen(true)} />;
  } else if (route.page === "catalog") {
    page = <CatalogPage key={`${route.section}-${route.genreId || ""}`} section={route.section} genreId={route.genreId} />;
  } else if (isDetails) {
    page = <MediaDetailsPage category={route.category} id={route.id} onOpenSearch={() => setIsSearchOpen(true)} />;
  } else if (isPlayer) {
    page = ["movie", "tv", "anime"].includes(route.category) && route.id ? (
      <WatchPage id={route.id} category={route.category} onOpenSearch={() => setIsSearchOpen(true)} />
    ) : (
      <main className="flex min-h-svh items-center justify-center bg-[#090909] px-6 text-center text-[#eee]">
        <div><p className="font-mono text-[9px] uppercase tracking-[.3em] text-[#77716a]">AFTERFRAME / PLAYER</p><h1 className="mt-4 text-3xl font-semibold">This media type isn't supported yet.</h1><button onClick={() => navigate("/")} className="mt-8 border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest">Return home</button></div>
      </main>
    );
  } else {
    page = <main className="flex min-h-svh items-center justify-center bg-[#090909] px-6 text-center text-[#eee]"><div><p className="font-mono text-[9px] uppercase tracking-[.3em] text-[#77716a]">AFTERFRAME / 404</p><h1 className="mt-4 text-3xl font-semibold">This frame doesn't exist.</h1><button onClick={() => navigate("/")} className="mt-8 border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest">Return to landing</button></div></main>;
  }

  return (
    <>
      <Toaster />
      {!isPlayer && !isDetails && <SiteNavigation active={activeSection} onSearch={() => setIsSearchOpen(true)} />}
      {page}
      <SearchOverlay isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </>
  );
};

export default App;
