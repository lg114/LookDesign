"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const LIKES_KEY = "lookdesign_likes_v1";
const MAX_LIKES = 256;

function parseIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    for (const id of parsed) {
      if (typeof id === "string" && id.length > 0 && id.length <= 64) {
        seen.add(id);
        if (seen.size >= MAX_LIKES) break;
      }
    }
    return [...seen];
  } catch {
    return [];
  }
}

export function useLikes() {
  // Empty during SSR to avoid hydration mismatch; hydrated on mount.
  const [likedIds, setLikedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      setLikedIds(parseIds(window.localStorage.getItem(LIKES_KEY)));
    } catch {
      // Ignore restricted storage environments
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === LIKES_KEY) setLikedIds(parseIds(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const likedSet = useMemo(() => new Set(likedIds), [likedIds]);

  const toggleLike = useCallback((specimenId: string) => {
    setLikedIds((prev) => {
      const next = prev.includes(specimenId)
        ? prev.filter((id) => id !== specimenId)
        : [specimenId, ...prev].slice(0, MAX_LIKES);
      try {
        window.localStorage.setItem(LIKES_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota / private-mode storage failures
      }
      return next;
    });
  }, []);

  const isLiked = useCallback((specimenId: string) => likedSet.has(specimenId), [likedSet]);

  return { likedIds, isLiked, toggleLike };
}
