"use client";

/**
 * Global light/dark theme.
 *
 * The choice is persisted in localStorage under `loop_neara.theme` and
 * applied as `data-theme` on <html>; globals.css maps that attribute to
 * the light token palette (:root stays dark by default). An inline
 * script in the root layout applies the stored theme before first paint
 * so there is no flash; this provider just keeps React state in sync and
 * exposes the toggle.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { THEME_STORAGE_KEY } from "./theme-key";

// Re-exported so existing client imports keep working. Server Components
// must import from "./theme-key" directly — this module is client-only.
export { THEME_STORAGE_KEY };

export type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Matches the inline init script's default before hydration.
  const [theme, setThemeState] = useState<Theme>("dark");

  useEffect(() => {
    // Defer so the state update doesn't run synchronously in the effect
    // (react-hooks/set-state-in-effect). The init script has already
    // applied data-theme pre-paint, so a one-tick delay is invisible.
    const timer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      const initial: Theme = stored === "light" ? "light" : "dark";
      applyTheme(initial);
      setThemeState(initial);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    applyTheme(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next: Theme = current === "dark" ? "light" : "dark";
      applyTheme(next);
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within <ThemeProvider>");
  }
  return ctx;
}
