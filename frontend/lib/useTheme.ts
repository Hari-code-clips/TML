"use client";

/**
 * useTheme — EV/default theme switcher.
 *
 * Sets data-theme="ev" or data-theme="default" on <html>.
 * Components use Tailwind's [data-theme="ev"] selectors to adopt the dark palette.
 *
 * Usage:
 *   const { theme, setTheme } = useTheme();
 *   setTheme("ev");      // switches to EV dark theme
 *   setTheme("default"); // switches back to light theme
 */

import { useState, useCallback, useEffect } from "react";

export type Theme = "default" | "ev";

const STORAGE_KEY = "tata-theme";

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "default";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "ev" ? "ev" : "default";
}

function applyThemeToDocument(theme: Theme): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
}

/**
 * React hook that returns the current theme and a setter function.
 *
 * The theme is persisted to localStorage so it survives page refreshes,
 * but can be overridden programmatically (e.g., when an EV model is shown).
 */
export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>("default");

  // Hydrate from localStorage on first client render
  useEffect(() => {
    const stored = readStoredTheme();
    setThemeState(stored);
    applyThemeToDocument(stored);
  }, []);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
    applyThemeToDocument(newTheme);
    try {
      window.localStorage.setItem(STORAGE_KEY, newTheme);
    } catch {
      // localStorage may be unavailable in some environments
    }
  }, []);

  return { theme, setTheme };
}
