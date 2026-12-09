/**
 * localStorage key for the persisted light/dark theme.
 *
 * Lives in a plain module (no "use client") so Server Components — the
 * root layout's pre-paint init script in particular — can import the
 * literal string. Importing it from `ThemeProvider.tsx` resolves to a
 * client-reference proxy during server rendering, which produced
 * invalid JavaScript in the inline script.
 */
export const THEME_STORAGE_KEY = "loop_neara.theme";
