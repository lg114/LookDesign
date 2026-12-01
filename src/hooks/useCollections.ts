"use client";

import { useCallback, useEffect, useState } from "react";
import type { Specimen } from "@/data/specimens";

export interface CollectionFolder {
  id: string;
  name: string;
}

interface StoredCollectionsState {
  folders: CollectionFolder[];
  /** Map of specimenId -> folderId */
  saved: Record<string, string>;
  /** Liked specimen IDs */
  liked: string[];
}

const STORAGE_KEY = "lookdesign_collections_v1";

const DEFAULT_STATE: StoredCollectionsState = {
  folders: [
    { id: "default", name: "默认分组" },
    { id: "motion-ref", name: "动效参考" },
  ],
  saved: {},
  liked: [],
};

export function useCollections() {
  const [state, setState] = useState<StoredCollectionsState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredCollectionsState>;
        setState({
          folders:
            Array.isArray(parsed.folders) && parsed.folders.length > 0
              ? parsed.folders
              : DEFAULT_STATE.folders,
          saved: parsed.saved && typeof parsed.saved === "object" ? parsed.saved : {},
          liked: Array.isArray(parsed.liked) ? parsed.liked : [],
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
    (specimenId: string) => Boolean(state.saved[specimenId]),
    [state.saved]
  );

  const getFolderId = useCallback(
    (specimenId: string) => state.saved[specimenId] ?? null,
    [state.saved]
  );

  const isLiked = useCallback(
    (specimenId: string) => state.liked.includes(specimenId),
    [state.liked]
  );

  const saveToFolder = useCallback((specimenId: string, folderId = "default") => {
    setState((prev) => ({
      ...prev,
      saved: { ...prev.saved, [specimenId]: folderId },
    }));
  }, []);

  const removeSaved = useCallback((specimenId: string) => {
    setState((prev) => {
      const nextSaved = { ...prev.saved };
      delete nextSaved[specimenId];
      return { ...prev, saved: nextSaved };
    });
  }, []);

  const toggleSave = useCallback((specimenId: string, folderId = "default") => {
    setState((prev) => {
      const nextSaved = { ...prev.saved };
      if (nextSaved[specimenId]) {
        delete nextSaved[specimenId];
      } else {
        nextSaved[specimenId] = folderId;
      }
      return { ...prev, saved: nextSaved };
    });
  }, []);

  const toggleLike = useCallback((specimenId: string) => {
    setState((prev) => {
      const exists = prev.liked.includes(specimenId);
      return {
        ...prev,
        liked: exists
          ? prev.liked.filter((id) => id !== specimenId)
          : [...prev.liked, specimenId],
      };
    });
  }, []);

  const createFolder = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const id = `folder-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      folders: [...prev.folders, { id, name: trimmed }],
    }));
    return id;
  }, []);

  const buildCombinedSkillMarkdown = useCallback((items: Specimen[]) => {
    const withSkill = items.filter((item) => Boolean(item.skillMd));
    if (withSkill.length === 0) return "";
    return withSkill
      .map(
        (item) =>
          `<!-- ${item.id}: ${item.titleZh} / ${item.titleEn} -->\n${item.skillMd}`
      )
      .join("\n\n---\n\n");
  }, []);

  const totalSaved = Object.keys(state.saved).length;

  return {
    folders: state.folders,
    savedMap: state.saved,
    likedIds: state.liked,
    totalSaved,
    hydrated,
    isSaved,
    getFolderId,
    isLiked,
    saveToFolder,
    removeSaved,
    toggleSave,
    toggleLike,
    createFolder,
    buildCombinedSkillMarkdown,
  };
}
