"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";

export type ThemeMode = "dark" | "light";

const THEME_KEY = "lookdesign_theme_v1";
const SIDEBAR_KEY = "lookdesign_sidebar_v1";

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore private-mode / quota errors
  }
}

function syncThemeDom(next: ThemeMode): void {
  document.documentElement.classList.toggle("dark", next === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", next === "light" ? "#f5f5f5" : "#0a0a0a");
}

/**
 * Single source of truth for persisted UI preferences (theme, sidebar state),
 * hydrated in a single batched pass and synced across browser tabs.
 */
export function useAppPreferences() {
  const [prefs, setPrefs] = useState<{
    theme: ThemeMode;
    sidebarCollapsed: boolean;
  }>({
    theme: "dark",
    sidebarCollapsed: false,
  });

  useLayoutEffect(() => {
    const theme: ThemeMode = document.documentElement.classList.contains("dark") ? "dark" : "light";
    const sidebarCollapsed = safeStorageGet(SIDEBAR_KEY) === "collapsed";

    syncThemeDom(theme);
    setPrefs((prev) =>
      prev.theme === theme && prev.sidebarCollapsed === sidebarCollapsed
        ? prev
        : { theme, sidebarCollapsed }
    );
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) {
        const next: ThemeMode = e.newValue === "light" ? "light" : "dark";
        syncThemeDom(next);
        setPrefs((prev) => (prev.theme === next ? prev : { ...prev, theme: next }));
      } else if (e.key === SIDEBAR_KEY) {
        const collapsed = e.newValue === "collapsed";
        setPrefs((prev) =>
          prev.sidebarCollapsed === collapsed ? prev : { ...prev, sidebarCollapsed: collapsed }
        );
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setTheme = useCallback((nextIsLight: boolean) => {
    const next: ThemeMode = nextIsLight ? "light" : "dark";
    syncThemeDom(next);
    safeStorageSet(THEME_KEY, next);
    setPrefs((prev) => (prev.theme === next ? prev : { ...prev, theme: next }));
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setPrefs((prev) => {
      const next = !prev.sidebarCollapsed;
      safeStorageSet(SIDEBAR_KEY, next ? "collapsed" : "expanded");
      return { ...prev, sidebarCollapsed: next };
    });
  }, []);

  return {
    theme: prefs.theme,
    sidebarCollapsed: prefs.sidebarCollapsed,
    setTheme,
    toggleSidebarCollapsed,
  };
}
