import { Film, Home, Clapperboard, Tv, Search } from "lucide-react";
import { navigate } from "@/utils/navigation";

const items = [
  { id: "home", label: "Home", path: "/home", icon: Home },
  { id: "movies", label: "Movies", path: "/movies", icon: Clapperboard },
  { id: "tv", label: "TV", path: "/tv", icon: Tv },
  { id: "anime", label: "Anime", path: "/anime", icon: Film },
];

export default function SiteNavigation({ active = "landing", onSearch }) {
  return (
    <>
      <header className="af-topbar">
        <button className="af-wordmark" onClick={() => navigate("/")} aria-label="Afterframe landing page">
          AFTERFRAME
        </button>
        <nav className="af-desktop-nav" aria-label="Main navigation">
          {items.map(({ id, label, path, icon: Icon }) => (
            <button key={id} type="button" className={`af-nav-link ${active === id ? "is-active" : ""}`} onClick={() => navigate(path)} aria-current={active === id ? "page" : undefined}>
              <Icon size={16} strokeWidth={1.7} />
              <span>{label}</span>
            </button>
          ))}
          <button type="button" className="af-nav-link" onClick={onSearch} aria-label="Search">
            <Search size={16} strokeWidth={1.7} /><span>Search</span>
          </button>
        </nav>
      </header>

      <nav className="af-mobile-nav" aria-label="Main navigation">
        {items.map(({ id, label, path, icon: Icon }) => (
          <button key={id} type="button" className={`af-mobile-nav-link ${active === id ? "is-active" : ""}`} onClick={() => navigate(path)} aria-current={active === id ? "page" : undefined}>
            <Icon size={19} strokeWidth={1.7} /><span>{label}</span>
          </button>
        ))}
        <button type="button" className="af-mobile-nav-link" onClick={onSearch}>
          <Search size={19} strokeWidth={1.7} /><span>Search</span>
        </button>
      </nav>
    </>
  );
}
