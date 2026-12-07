"use client";

import { useCallback, useEffect, useState } from "react";

const LIKES_KEY = "lookdesign_likes_v1";

function parseIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === "string");
    }
  } catch {
    // Ignore corrupted storage payloads
  }
  return [];
}

function readStoredLikes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return parseIds(window.localStorage.getItem(LIKES_KEY));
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
