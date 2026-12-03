"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "lookdesign_likes_v1";
const LEGACY_STORAGE_KEY = "lookdesign_collections_v1";

function parseLikedIds(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as
      | string[]
      | { likedIds?: string[]; liked?: string[] };
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed.likedIds)) return parsed.likedIds;
    if (Array.isArray(parsed.liked)) return parsed.liked;
    return [];
  } catch {
    return null;
  }
}

export function useLikes() {
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const current = parseLikedIds(window.localStorage.getItem(STORAGE_KEY));
      if (current) {
        setLikedIds(current);
      } else {
        const legacy = parseLikedIds(window.localStorage.getItem(LEGACY_STORAGE_KEY));
        if (legacy && legacy.length > 0) setLikedIds(legacy);
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = event.newValue === null ? [] : parseLikedIds(event.newValue);
      if (next) setLikedIds(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const serialized = JSON.stringify(likedIds);
      if (window.localStorage.getItem(STORAGE_KEY) === serialized) return;
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }, [likedIds, hydrated]);

  const isLiked = useCallback(
    (specimenId: string) => likedIds.includes(specimenId),
    [likedIds]
  );

  const toggleLike = useCallback((specimenId: string) => {
    setLikedIds((prev) =>
      prev.includes(specimenId)
        ? prev.filter((id) => id !== specimenId)
        : [...prev, specimenId]
    );
  }, []);

  return {
    likedIds,
    isLiked,
    toggleLike,
  };
}
