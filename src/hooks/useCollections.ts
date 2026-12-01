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

export function useCollections() {
  const [state, setState] = useState<StoredCollectionsState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          savedIds?: string[];
          likedIds?: string[];
          /** Legacy v1 map format migration */
          saved?: Record<string, string>;
          liked?: string[];
        };
        const migratedSaved = Array.isArray(parsed.savedIds)
          ? parsed.savedIds
          : parsed.saved && typeof parsed.saved === "object"
            ? Object.keys(parsed.saved)
            : [];
        const migratedLiked = Array.isArray(parsed.likedIds)
          ? parsed.likedIds
          : Array.isArray(parsed.liked)
            ? parsed.liked
            : [];
        setState({
          savedIds: migratedSaved,
          likedIds: migratedLiked,
        });
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
