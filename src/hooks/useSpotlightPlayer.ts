"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseSpotlightPlayerOptions {
  /** Pause all background grid playback when a modal/panel is open */
  suspended: boolean;
  /** List of currently rendered specimen IDs that support video playback */
  videoSpecimenIds: string[];
  /** Dedicated scroll container ref for the masonry area */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Global Single-Active Spotlight Video Coordinator:
 * - Desktop (hover: hover): idle picks 1 random visible card (rotates every ~6.5s);
 *   hovering any card immediately plays ONLY that card; leaving waits 800ms grace before resuming idle.
 * - Touch / Mobile (hover: none): pauses while scrolling; 300ms after scroll settles, plays the
 *   single visible card closest to the vertical center of the viewport.
 * - Honors prefers-reduced-motion: reduce (disables automatic idle playback).
 */
export function useSpotlightPlayer({
  suspended,
  videoSpecimenIds,
  scrollContainerRef,
}: UseSpotlightPlayerOptions) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [idleId, setIdleId] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isTouchPrimary, setIsTouchPrimary] = useState(false);

  const visibleIdsRef = useRef<Set<string>>(new Set());
  const elementMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const isScrollingRef = useRef(false);
  const [graceCooling, setGraceCooling] = useState(false);

  useEffect(() => {
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hoverNoneMq = window.matchMedia("(hover: none)");

    const sync = () => {
      setReducedMotion(motionMq.matches);
      setIsTouchPrimary(hoverNoneMq.matches);
    };
    sync();

    motionMq.addEventListener("change", sync);
    hoverNoneMq.addEventListener("change", sync);
    return () => {
      motionMq.removeEventListener("change", sync);
      hoverNoneMq.removeEventListener("change", sync);
    };
  }, []);

  const pickCenterVisibleId = useCallback((): string | null => {
    const vhMid = window.innerHeight / 2;
    let bestId: string | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    visibleIdsRef.current.forEach((id) => {
      if (!videoSpecimenIds.includes(id)) return;
      const el = elementMapRef.current.get(id);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - vhMid);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = id;
      }
    });
    return bestId;
  }, [videoSpecimenIds]);

  const pickRandomVisibleId = useCallback(
    (excludeId: string | null): string | null => {
      const candidates = Array.from(visibleIdsRef.current).filter((id) =>
        videoSpecimenIds.includes(id)
      );
      if (candidates.length === 0) return null;
      if (candidates.length === 1) return candidates[0];
      const pool = candidates.filter((id) => id !== excludeId);
      const list = pool.length > 0 ? pool : candidates;
      return list[Math.floor(Math.random() * list.length)];
    },
    [videoSpecimenIds]
  );

  // Set up IntersectionObserver
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.specimenId;
          if (!id) continue;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            visibleIdsRef.current.add(id);
          } else {
            visibleIdsRef.current.delete(id);
          }
        }
        // If current idle card scrolled out of view, immediately pick a visible one
        setIdleId((prev) => {
          if (prev && visibleIdsRef.current.has(prev)) return prev;
          return isTouchPrimary ? pickCenterVisibleId() : pickRandomVisibleId(prev);
        });
      },
      { threshold: [0, 0.35, 0.7] }
    );

    observerRef.current = io;
    elementMapRef.current.forEach((el) => io.observe(el));

    return () => {
      io.disconnect();
      observerRef.current = null;
    };
  }, [isTouchPrimary, pickCenterVisibleId, pickRandomVisibleId]);

  // Desktop idle random rotation (~6.5s)
  useEffect(() => {
    if (suspended || reducedMotion || hoveredId || graceCooling || isTouchPrimary) {
      return;
    }

    setIdleId((prev) => {
      if (prev && visibleIdsRef.current.has(prev) && videoSpecimenIds.includes(prev)) {
        return prev;
      }
      return pickRandomVisibleId(prev);
    });

    const interval = window.setInterval(() => {
      setIdleId((prev) => pickRandomVisibleId(prev));
    }, 6500);

    return () => window.clearInterval(interval);
  }, [
    suspended,
    reducedMotion,
    hoveredId,
    graceCooling,
    isTouchPrimary,
    pickRandomVisibleId,
    videoSpecimenIds,
  ]);

  // Touch / mobile scroll settle spotlight (300ms after scroll stops)
  useEffect(() => {
    if (!isTouchPrimary || suspended || reducedMotion) return;

    const handleScroll = () => {
      isScrollingRef.current = true;
      setIdleId(null);
      if (scrollTimerRef.current) {
        window.clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = window.setTimeout(() => {
        isScrollingRef.current = false;
        setIdleId(pickCenterVisibleId());
      }, 300);
    };

    // Initial pick on mount
    const initTimer = window.setTimeout(() => {
      if (!isScrollingRef.current) {
        setIdleId(pickCenterVisibleId());
      }
    }, 250);

    const scrollTarget: EventTarget = scrollContainerRef?.current ?? window;
    scrollTarget.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.clearTimeout(initTimer);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
      scrollTarget.removeEventListener("scroll", handleScroll);
    };
  }, [isTouchPrimary, suspended, reducedMotion, pickCenterVisibleId, scrollContainerRef]);

  const registerCard = useCallback((id: string, node: HTMLElement | null) => {
    const existing = elementMapRef.current.get(id);
    if (existing && observerRef.current) {
      observerRef.current.unobserve(existing);
    }
    if (node) {
      node.dataset.specimenId = id;
      elementMapRef.current.set(id, node);
      observerRef.current?.observe(node);
    } else {
      elementMapRef.current.delete(id);
      visibleIdsRef.current.delete(id);
    }
  }, []);

  const onCardEnter = useCallback((id: string) => {
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setGraceCooling(false);
    setHoveredId(id);
  }, []);

  const onCardLeave = useCallback((id: string) => {
    setHoveredId((prev) => (prev === id ? null : prev));
    setGraceCooling(true);
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
    }
    leaveTimerRef.current = window.setTimeout(() => {
      setGraceCooling(false);
      leaveTimerRef.current = null;
    }, 800);
  }, []);

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const activeId = suspended
    ? null
    : hoveredId
      ? hoveredId
      : reducedMotion || graceCooling
        ? null
        : idleId;

  return {
    activeId,
    registerCard,
    onCardEnter,
    onCardLeave,
    getCardElement: (id: string) => elementMapRef.current.get(id) ?? null,
  };
}
