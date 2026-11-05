"use client";

/**
 * Compact light/dark switch for the site header.
 * Icon-only Phosphor button — no settings UI.
 */

import { Moon, Sun } from "@phosphor-icons/react";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-surface-muted text-foreground transition-colors hover:border-border-strong hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {/* CSS-driven by html[data-theme] (set pre-paint by the init script)
          so the icon is correct even during hydration — no flash of the
          wrong icon. Sun shows in dark mode ("switch to light"), Moon in
          light mode ("switch to dark"). */}
      <Sun
        size={18}
        weight="duotone"
        aria-hidden="true"
        className="light:hidden"
      />
      <Moon
        size={18}
        weight="duotone"
        aria-hidden="true"
        className="hidden light:block"
      />
    </button>
  );
}
