import { Film, Home, Clapperboard, Tv, Search } from "lucide-react";
import { navigate } from "@/utils/navigation";
import ShinyText from "@/components/ui/ShinyText";

const items = [
  { id: "home", label: "Home", path: "/home", icon: Home },
  { id: "movies", label: "Movies", path: "/movies", icon: Clapperboard },
  { id: "tv", label: "TV", path: "/tv", icon: Tv },
  { id: "anime", label: "Anime", path: "/anime", icon: Film },
];

export default function SiteNavigation({ active = "landing", onSearch }) {
  const renderItems = (mobile = false) => items.map(({ id, label, path, icon: Icon }) => (
    <button
      key={id}
      type="button"
      className={`${mobile ? "af-mobile-nav-link" : "af-nav-link"} ${active === id ? "is-active" : ""}`}
      onClick={() => navigate(path)}
      aria-current={active === id ? "page" : undefined}
    >
      <Icon size={mobile ? 19 : 17} strokeWidth={1.65} aria-hidden="true" />
      <span>{label}</span>
    </button>
  ));

  return (
    <>
      <header className="af-topbar">
        <button type="button" className="af-wordmark" onClick={() => navigate("/")} aria-label="Afterframe landing page">
          <ShinyText>AFTERFRAME</ShinyText>
        </button>
        <nav className="af-desktop-nav" aria-label="Main navigation">
          {renderItems()}
          <button type="button" className="af-nav-link" onClick={onSearch} aria-label="Search the catalogue">
            <Search size={17} strokeWidth={1.65} aria-hidden="true" /><span>Search</span>
          </button>
        </nav>
      </header>

      <nav className="af-mobile-nav" aria-label="Main navigation">
        {renderItems(true)}
        <button type="button" className="af-mobile-nav-link" onClick={onSearch} aria-label="Search the catalogue">
          <Search size={19} strokeWidth={1.65} aria-hidden="true" /><span>Search</span>
        </button>
      </nav>
    </>
  );
}
