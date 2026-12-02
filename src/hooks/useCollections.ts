"use client";

import { useCallback, useEffect, useState } from "react";

interface StoredCollectionsState {
  savedIds: string[];
  likedIds: string[];
}

const STORAGE_KEY = "lookdesign_collections_v1";

const DEFAULT_STATE: StoredCollectionsState = {
  savedIds: [],
  likedIds: [],
};

/** Parse persisted payload, migrating the legacy `saved` / `liked` shapes. */
function parseStoredState(raw: string | null): StoredCollectionsState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      savedIds?: string[];
      likedIds?: string[];
      /** Legacy v1 map format migration */
      saved?: Record<string, string>;
      liked?: string[];
    };
    const saved = Array.isArray(parsed.savedIds)
      ? parsed.savedIds
      : parsed.saved && typeof parsed.saved === "object"
        ? Object.keys(parsed.saved)
        : [];
    const liked = Array.isArray(parsed.likedIds)
      ? parsed.likedIds
      : Array.isArray(parsed.liked)
        ? parsed.liked
        : [];
    return { savedIds: saved, likedIds: liked };
  } catch {
    return null;
  }
}

export function useCollections() {
  const [state, setState] = useState<StoredCollectionsState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const parsed = parseStoredState(window.localStorage.getItem(STORAGE_KEY));
      if (parsed) setState(parsed);
    } catch {
      // Ignore storage read errors
    } finally {
      setHydrated(true);
    }
  }, []);

  // Cross-tab sync: another tab writing collections updates this one and vice versa.
  // (storage only fires in *other* documents, so same-tab writes just persist normally.)
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next =
        event.newValue === null ? DEFAULT_STATE : parseStoredState(event.newValue);
      if (next) setState(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      // Skip no-op writes so the storage event doesn't bounce between tabs.
      const serialized = JSON.stringify(state);
      if (window.localStorage.getItem(STORAGE_KEY) === serialized) return;
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  const isSaved = useCallback(
    (specimenId: string) => state.savedIds.includes(specimenId),
    [state.savedIds]
  );

  const isLiked = useCallback(
    (specimenId: string) => state.likedIds.includes(specimenId),
    [state.likedIds]
  );

  const removeSaved = useCallback((specimenId: string) => {
    setState((prev) => ({
      ...prev,
      savedIds: prev.savedIds.filter((id) => id !== specimenId),
    }));
  }, []);

  const toggleSave = useCallback((specimenId: string) => {
    setState((prev) => {
      const exists = prev.savedIds.includes(specimenId);
      return {
        ...prev,
        savedIds: exists
          ? prev.savedIds.filter((id) => id !== specimenId)
          : [...prev.savedIds, specimenId],
      };
    });
  }, []);

  const toggleLike = useCallback((specimenId: string) => {
    setState((prev) => {
      const exists = prev.likedIds.includes(specimenId);
      return {
        ...prev,
        likedIds: exists
          ? prev.likedIds.filter((id) => id !== specimenId)
          : [...prev.likedIds, specimenId],
      };
    });
  }, []);

  return {
    savedIds: state.savedIds,
    likedIds: state.likedIds,
    totalSaved: state.savedIds.length,
    hydrated,
    isSaved,
    isLiked,
    removeSaved,
    toggleSave,
    toggleLike,
  };
}
