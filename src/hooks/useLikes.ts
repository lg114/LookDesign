"use client";

import { useCallback, useEffect, useState } from "react";

const LIKES_KEY = "lookdesign_likes_v1";
const LEGACY_COLLECTIONS_KEY = "lookdesign_collections_v1";

function parseIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === "string");
    }
    // Migrate legacy { savedIds } / { collections: [{ items }] } payloads once
    if (parsed && typeof parsed === "object") {
      const legacy = parsed as { savedIds?: unknown; collections?: { items?: unknown }[] };
      const out = new Set<string>();
      if (Array.isArray(legacy.savedIds)) {
        legacy.savedIds.forEach((id) => typeof id === "string" && out.add(id));
      }
      legacy.collections?.forEach((c) => {
        if (Array.isArray(c.items)) {
          c.items.forEach((id) => typeof id === "string" && out.add(id));
        }
      });
      return [...out];
    }
  } catch {
    // Ignore corrupted storage payloads
  }
  return [];
}

function readStoredLikes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const current = window.localStorage.getItem(LIKES_KEY);
    if (current !== null) return parseIds(current);
    const migrated = parseIds(window.localStorage.getItem(LEGACY_COLLECTIONS_KEY));
    if (migrated.length > 0) {
      window.localStorage.setItem(LIKES_KEY, JSON.stringify(migrated));
    }
    return migrated;
  } catch {
    return [];
  }
}

export function useLikes() {
  // Empty during SSR to avoid hydration mismatch; hydrated on mount.
  const [likedIds, setLikedIds] = useState<string[]>([]);

  useEffect(() => {
    setLikedIds(readStoredLikes());
    const onStorage = (e: StorageEvent) => {
      if (e.key === LIKES_KEY) setLikedIds(parseIds(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggleLike = useCallback((specimenId: string) => {
    setLikedIds((prev) => {
      const next = prev.includes(specimenId)
        ? prev.filter((id) => id !== specimenId)
        : [specimenId, ...prev];
      try {
        window.localStorage.setItem(LIKES_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota / private-mode storage failures
      }
      return next;
    });
  }, []);

  const isLiked = useCallback(
    (specimenId: string) => likedIds.includes(specimenId),
    [likedIds]
  );

  return { likedIds, isLiked, toggleLike };
}
