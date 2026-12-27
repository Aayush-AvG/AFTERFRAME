import {
  Clapperboard,
  Film,
  Home,
  Moon,
  Search,
  Sun,
  Tv,
} from "lucide-react";

import { navigate } from "@/utils/navigation";

const items = [
  { id: "home", label: "Discover", path: "/", icon: Home },
  { id: "movies", label: "Films", path: "/movies", icon: Clapperboard },
  { id: "tv", label: "Series", path: "/tv", icon: Tv },
  { id: "anime", label: "Anime", path: "/anime", icon: Film },
];

export default function SiteNavigation({
  active = "",
  theme = "light",
  onToggleTheme,
  onSearch,
}) {
  const ThemeIcon = theme === "dark" ? Sun : Moon;

  const themeLabel =
    theme === "dark"
      ? "Switch to light mode"
      : "Switch to dark mode";

  return (
    <>
      <header className="af-topbar">
        <button
          className="af-wordmark"
          type="button"
          onClick={() => navigate("/")}
          aria-label="Afterframe home"
        >
          <span className="af-brand-mark" aria-hidden="true">
            AF
          </span>

          <span className="af-brand-copy">
            <span className="af-brand-name">AFTERFRAME</span>
          </span>
        </button>

        <nav
          className="af-desktop-nav"
          aria-label="Main navigation"
        >
          {items.map(({ id, label, path }) => (
            <button
              key={id}
              type="button"
              className={`af-nav-link${active === id ? " is-active" : ""}`}
              onClick={() => navigate(path)}
              aria-current={active === id ? "page" : undefined}
            >
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="af-nav-actions">
          <button
            type="button"
            className="af-nav-search"
            onClick={onSearch}
            aria-label="Search"
          >
            <Search size={17} strokeWidth={1.8} aria-hidden="true" />
            <span>Search</span>
            <kbd>/</kbd>
          </button>

          <button
            type="button"
            className="af-theme-toggle"
            onClick={onToggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            aria-pressed={theme === "dark"}
          >
            <ThemeIcon size={17} strokeWidth={1.8} aria-hidden="true" />
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
        </div>
      </header>

      <nav
        className="af-mobile-nav"
        aria-label="Main navigation"
      >
        {items.map(({ id, label, path, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`af-mobile-nav-link${active === id ? " is-active" : ""}`}
            onClick={() => navigate(path)}
            aria-current={active === id ? "page" : undefined}
          >
            <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}

        <button
          type="button"
          className="af-mobile-nav-link"
          onClick={onSearch}
          aria-label="Search"
        >
          <Search size={18} strokeWidth={1.7} aria-hidden="true" />
          <span>Search</span>
        </button>
      </nav>
    </>
  );
}