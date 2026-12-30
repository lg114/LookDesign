"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";

const LIKES_KEY = "lookdesign_likes_v1";
const MAX_LIKES = 256;

function parseIdSet(raw: string | null): Set<string> {
  const seen = new Set<string>();
  if (!raw) return seen;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return seen;
    for (const id of parsed) {
      if (typeof id === "string" && id.length > 0 && id.length <= 64) {
        seen.add(id);
        if (seen.size >= MAX_LIKES) break;
      }
    }
  } catch {
    // Ignore malformed storage payload
  }
  return seen;
}

export function useLikes() {
  const [likedSet, setLikedSet] = useState<ReadonlySet<string>>(() => new Set());

  useLayoutEffect(() => {
    try {
      const initial = parseIdSet(window.localStorage.getItem(LIKES_KEY));
      if (initial.size > 0) setLikedSet(initial);
    } catch {
      // Ignore restricted storage environments
    }
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LIKES_KEY) setLikedSet(parseIdSet(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggleLike = useCallback((specimenId: string) => {
    setLikedSet((prev) => {
      let next: Set<string>;
      if (prev.has(specimenId)) {
        next = new Set(prev);
        next.delete(specimenId);
      } else {
        next = new Set([specimenId, ...prev].slice(0, MAX_LIKES));
      }
      try {
        window.localStorage.setItem(LIKES_KEY, JSON.stringify([...next]));
      } catch {
        // Ignore quota / private-mode storage failures
      }
      return next;
    });
  }, []);

  const isLiked = useCallback((specimenId: string) => likedSet.has(specimenId), [likedSet]);

  return useMemo(
    () => ({ likedSet, isLiked, toggleLike, likedCount: likedSet.size }),
    [likedSet, isLiked, toggleLike]
  );
}
