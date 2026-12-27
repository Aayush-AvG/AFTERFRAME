import { useEffect, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

import LandingPage from "./components/landing";
import CatalogPage from "./components/catalogPage";
import SiteNavigation from "./components/siteNavigation";
import WatchPage from "./pages/watch";
import SearchOverlay from "./components/search";
import { Toaster } from "./components/ui/toast";

import { parseAppRoute, navigate } from "@/utils/navigation";
import MediaDetailsPage from "./details/MediaDetailsPage";

import {
  AfterframeIntroSequence,
  AfterframeNotFoundPage,
} from "./components/AfterframeMediaScenes";

const THEME_STORAGE_KEY = "afterframe:theme";

const THEME_WIPE_DIRECTIONS = [
  "ltr",
  "rtl",
  "ttb",
  "btt",
  "diag-tl-br",
  "diag-tr-bl",
  "diag-bl-tr",
  "diag-br-tl",
];

let themeWipeBag = [];
let lastThemeWipeDirection = null;

function getNextThemeWipeDirection() {
  if (themeWipeBag.length === 0) {
    themeWipeBag = [...THEME_WIPE_DIRECTIONS];

    for (let index = themeWipeBag.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));

      [themeWipeBag[index], themeWipeBag[randomIndex]] = [
        themeWipeBag[randomIndex],
        themeWipeBag[index],
      ];
    }

    if (themeWipeBag[0] === lastThemeWipeDirection) {
      const swapIndex =
        1 + Math.floor(Math.random() * (themeWipeBag.length - 1));

      [themeWipeBag[0], themeWipeBag[swapIndex]] = [
        themeWipeBag[swapIndex],
        themeWipeBag[0],
      ];
    }
  }

  const [direction] = themeWipeBag.splice(0, 1);
  lastThemeWipeDirection = direction;

  return direction;
}

function getInitialTheme() {
  if (typeof window === "undefined") return "light";

  try {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    return savedTheme === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function AppShell() {
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine
  );

  const [pathname, setPathname] = useState(
    () => typeof window !== "undefined" ? window.location.pathname : "/"
  );

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    const updateConnection = () => {
      setIsOnline(navigator.onLine);
    };

    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);

    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;

    root.dataset.theme = theme;
    root.style.colorScheme = theme;

    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        theme === "dark" ? "#11100f" : "#eee9dd"
      );

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme switching remains available for this session.
    }
  }, [theme]);

  useEffect(() => {
    const syncPath = () => {
      setPathname(window.location.pathname);
    };

    const handleSearchShortcut = (event) => {
      const target = event.target;

      const isTyping =
        target instanceof HTMLElement &&
        (
          target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
        );

      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTyping
      ) {
        event.preventDefault();
        setIsSearchOpen(true);
      }
    };

    window.addEventListener("popstate", syncPath);
    window.addEventListener("keydown", handleSearchShortcut);

    return () => {
      window.removeEventListener("popstate", syncPath);
      window.removeEventListener("keydown", handleSearchShortcut);
    };
  }, []);

  const route = parseAppRoute(pathname);

  const isPlayer = route.page === "watch";
  const isDetails = route.page === "details";

  const activeSection =
    route.page === "catalog"
      ? route.section === "genre"
        ? route.genreId === "anime"
          ? "anime"
          : "movies"
        : route.section
      : route.page === "home"
        ? "home"
        : route.page === "details"
          ? route.category === "movie"
            ? "movies"
            : route.category === "tv"
              ? "tv"
              : "anime"
          : "";

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    const root = document.documentElement;

    const reducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const applyTheme = () => flushSync(() => setTheme(nextTheme));

    if (reducedMotion) {
      setTheme(nextTheme);
      return;
    }

    const applyFallbackTheme = () => {
      root.classList.add("af-theme-color-fallback");
      setTheme(nextTheme);

      window.setTimeout(
        () => root.classList.remove("af-theme-color-fallback"),
        900
      );
    };

    if (typeof document.startViewTransition !== "function") {
      applyFallbackTheme();
      return;
    }

    root.dataset.themeWipeDirection = getNextThemeWipeDirection();
    root.classList.add("af-theme-view-transition");

    const cleanup = () => {
      root.classList.remove("af-theme-view-transition");
      delete root.dataset.themeWipeDirection;
    };

    try {
      const transition = document.startViewTransition(applyTheme);
      transition.finished.then(cleanup, cleanup);
    } catch {
      cleanup();
      applyFallbackTheme();
    }
  };

  let page;

  if (route.page === "home") {
    page = (
      <LandingPage
        theme={theme}
        onOpenSearch={() => setIsSearchOpen(true)}
      />
    );
  } else if (route.page === "catalog") {
    page = (
      <CatalogPage
        key={`${route.section}-${route.genreId || ""}`}
        section={route.section}
        genreId={route.genreId}
      />
    );
  } else if (isDetails) {
    page = (
      <MediaDetailsPage
        category={route.category}
        id={route.id}
      />
    );
  } else if (route.page === "watch") {
    page = ["movie", "tv", "anime"].includes(route.category) && route.id ? (
      <WatchPage
        id={route.id}
        category={route.category}
        onOpenSearch={() => setIsSearchOpen(true)}
      />
    ) : (
      <main className="af-state-page">
        <div>
          <h1 className="mt-4 text-3xl font-semibold">
            This media type isn't supported yet.
          </h1>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-8 border border-white/25 px-5 py-3 font-mono text-[10px] uppercase tracking-widest"
          >
            Return home
          </button>
        </div>
      </main>
    );
  } else {
    page = <AfterframeNotFoundPage onHome={() => navigate("/")} />;
  }

  return (
    <>
      <Toaster />

      {!isPlayer && (
        <SiteNavigation
          active={activeSection}
          theme={theme}
          onToggleTheme={toggleTheme}
          onSearch={() => setIsSearchOpen(true)}
        />
      )}

      {page}

      <SearchOverlay
        isOpen={isSearchOpen && isOnline && !isPlayer}
        onClose={() => setIsSearchOpen(false)}
      />

      <AfterframeIntroSequence />
    </>
  );
}

export default function App() {
  return <AppShell />;
}