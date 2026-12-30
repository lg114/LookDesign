"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SPECIMENS, type Specimen } from "@/data/specimens";
import { type SidebarSection } from "@/lib/copy";

export interface GalleryFilterState {
  section: SidebarSection;
  tag: string | null;
  query: string;
}

const DEFAULT_SECTION: SidebarSection = "all";
const DEFAULT_FILTER: GalleryFilterState = {
  section: DEFAULT_SECTION,
  tag: null,
  query: "",
};

const VALID_SECTIONS = new Set<SidebarSection>([
  "all",
  "motion",
  "component",
  "layout",
  "typography",
  "liked",
]);

/** Pre-computed static search haystack per specimen (zero per-keystroke allocations). */
const SEARCH_HAYSTACK = new Map<string, string>(
  SPECIMENS.map((s) => {
    const text = [s.title, s.summary, s.slug, ...s.tags, ...s.categories]
      .join(" ")
      .toLowerCase();
    return [s.id, text];
  })
);

/** Static category counts computed once at module load (only `liked` is dynamic). */
const STATIC_CATEGORY_COUNTS: Readonly<Record<Exclude<SidebarSection, "liked">, number>> = (() => {
  const counts: Record<Exclude<SidebarSection, "liked">, number> = {
    all: SPECIMENS.length,
    motion: 0,
    component: 0,
    layout: 0,
    typography: 0,
  };
  for (const s of SPECIMENS) {
    for (const c of s.categories) counts[c] += 1;
  }
  return counts;
})();

const EMPTY_LIKED = new Set<string>();

function readFiltersFromUrl(): GalleryFilterState {
  if (typeof window === "undefined") return DEFAULT_FILTER;
  const params = new URLSearchParams(window.location.search);
  const rawSection = params.get("c");
  const section: SidebarSection =
    rawSection && VALID_SECTIONS.has(rawSection as SidebarSection)
      ? (rawSection as SidebarSection)
      : DEFAULT_SECTION;
  const rawTag = params.get("tag")?.trim().toLowerCase() ?? "";
  const tag = rawTag.length > 0 && rawTag.length <= 32 ? rawTag : null;
  const query = (params.get("q") ?? "").slice(0, 80);
  return { section, tag, query };
}

function writeFiltersToUrl(next: GalleryFilterState, mode: "push" | "replace"): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  if (next.section !== DEFAULT_SECTION) params.set("c", next.section);
  if (next.tag) params.set("tag", next.tag);
  if (next.query.trim()) params.set("q", next.query.trim());
  const qs = params.toString();
  const target = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (target === current) return;
  try {
    if (mode === "push") window.history.pushState(null, "", target);
    else window.history.replaceState(null, "", target);
  } catch {
    // Ignore restricted history contexts
  }
}

export function useGalleryFilters({
  likedSet,
  onBeforeTransition,
}: {
  likedSet: ReadonlySet<string>;
  onBeforeTransition: (mode: "filter" | "search") => void;
}) {
  const [filters, setFilters] = useState<GalleryFilterState>(DEFAULT_FILTER);
  const filtersRef = useRef(filters);
  const onBeforeRef = useRef(onBeforeTransition);

  useLayoutEffect(() => {
    filtersRef.current = filters;
    onBeforeRef.current = onBeforeTransition;
  }, [filters, onBeforeTransition]);

  useLayoutEffect(() => {
    const initial = readFiltersFromUrl();
    if (
      initial.section !== DEFAULT_SECTION ||
      initial.tag !== null ||
      initial.query !== ""
    ) {
      filtersRef.current = initial;
      setFilters(initial);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = readFiltersFromUrl();
      onBeforeRef.current("filter");
      filtersRef.current = next;
      setFilters(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const commit = useCallback(
    (next: GalleryFilterState, transition: "filter" | "search", historyMode: "push" | "replace") => {
      onBeforeRef.current(transition);
      filtersRef.current = next;
      setFilters(next);
      writeFiltersToUrl(next, historyMode);
    },
    []
  );

  const selectSection = useCallback(
    (nextSection: SidebarSection): boolean => {
      const cur = filtersRef.current;
      if (nextSection === cur.section) return false;
      commit({ ...cur, section: nextSection }, "filter", "push");
      return true;
    },
    [commit]
  );

  const toggleTag = useCallback(
    (tag: string) => {
      const cur = filtersRef.current;
      const nextTag = cur.tag === tag ? null : tag;
      commit({ ...cur, tag: nextTag }, "filter", "push");
    },
    [commit]
  );

  const setQuery = useCallback(
    (query: string) => {
      const cur = filtersRef.current;
      if (cur.query === query) return;
      commit({ ...cur, query }, "search", "replace");
    },
    [commit]
  );

  const resetAll = useCallback((): boolean => {
    const cur = filtersRef.current;
    if (cur.section === DEFAULT_SECTION && cur.tag === null && cur.query === "") return false;
    commit(DEFAULT_FILTER, "filter", "push");
    return true;
  }, [commit]);

  const counts = useMemo<Record<SidebarSection, number>>(
    () => ({ ...STATIC_CATEGORY_COUNTS, liked: likedSet.size }),
    [likedSet.size]
  );

  const normalizedQuery = filters.query.trim().toLowerCase();
  // Only depend on likedSet when viewing the Liked tab — toggling a heart on any other tab
  // never re-filters 71 cards or resets the spotlight player.
  const activeLikedScope = filters.section === "liked" ? likedSet : EMPTY_LIKED;

  const filteredSpecimens = useMemo<Specimen[]>(() => {
    let list = SPECIMENS;
    if (filters.section === "liked") {
      list = list.filter((s) => activeLikedScope.has(s.id));
    } else if (filters.section !== "all") {
      list = list.filter((s) => s.categories.includes(filters.section as Exclude<SidebarSection, "all" | "liked">));
    }
    if (filters.tag) {
      list = list.filter((s) => s.tags.includes(filters.tag!));
    }
    if (normalizedQuery) {
      list = list.filter((s) => (SEARCH_HAYSTACK.get(s.id) ?? "").includes(normalizedQuery));
    }
    return list;
  }, [filters.section, filters.tag, normalizedQuery, activeLikedScope]);

  const activeFilterCount =
    (filters.section !== DEFAULT_SECTION ? 1 : 0) +
    (filters.tag ? 1 : 0) +
    (normalizedQuery ? 1 : 0);

  return useMemo(
    () => ({
      section: filters.section,
      tag: filters.tag,
      query: filters.query,
      normalizedQuery,
      hasAnyFilter: activeFilterCount > 0,
      activeFilterCount,
      counts,
      filteredSpecimens,
      selectSection,
      toggleTag,
      setQuery,
      resetAll,
    }),
    [
      filters.section,
      filters.tag,
      filters.query,
      normalizedQuery,
      activeFilterCount,
      counts,
      filteredSpecimens,
      selectSection,
      toggleTag,
      setQuery,
      resetAll,
    ]
  );
}
