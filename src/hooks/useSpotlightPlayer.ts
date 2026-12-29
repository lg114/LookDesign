"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

export function useSpotlightPlayer({
  suspended,
  autoPlayIds,
  scrollContainerRef,
}: {
  suspended: boolean;
  autoPlayIds: string[];
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [idleId, setIdleId] = useState<string | null>(null);
  const [isTouch, setIsTouch] = useState(false);

  const autoPlaySet = useMemo(() => new Set(autoPlayIds), [autoPlayIds]);

  const rt = useRef({
    suspended,
    isTouch,
    autoPlaySet,
    idleId: null as string | null,
    hoveredId: null as string | null,
    graceUntil: 0,
    isScrolling: false,
  });

  useLayoutEffect(() => {
    rt.current.suspended = suspended;
    rt.current.isTouch = isTouch;
    rt.current.autoPlaySet = autoPlaySet;
    rt.current.idleId = idleId;
    rt.current.hoveredId = hoveredId;
  }, [suspended, isTouch, autoPlaySet, idleId, hoveredId]);

  const cards = useRef(new Map<string, HTMLElement>());
  const visible = useRef(new Set<string>());
  const ioRef = useRef<IntersectionObserver | null>(null);
  const scrollIdleTimer = useRef<number | null>(null);
  const touchPickTimer = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(hover: none), (pointer: coarse)");
    const sync = () => setIsTouch(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const pickNext = useCallback((exclude?: string | null): string | null => {
    const set = rt.current.autoPlaySet;
    const cands: string[] = [];
    visible.current.forEach((id) => {
      if (set.has(id)) cands.push(id);
    });
    if (cands.length === 0) return null;
    const pool = cands.length > 1 && exclude ? cands.filter((id) => id !== exclude) : cands;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }, []);

  const pickCenter = useCallback((): string | null => {
    const set = rt.current.autoPlaySet;
    const container = scrollContainerRef?.current;
    const bounds = container?.getBoundingClientRect();
    const viewTop = bounds ? bounds.top : 0;
    const viewBottom = bounds ? bounds.bottom : window.innerHeight || 800;
    const mid = (viewTop + viewBottom) * 0.5;

    let best: string | null = null;
    let bestDist = Infinity;
    visible.current.forEach((id) => {
      if (!set.has(id)) return;
      const r = cards.current.get(id)?.getBoundingClientRect();
      if (!r || r.bottom < viewTop || r.top > viewBottom) return;
      const d = Math.abs((r.top + r.bottom) * 0.5 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = id;
      }
    });
    return best;
  }, [scrollContainerRef]);

  const syncIdle = useCallback(() => {
    const r = rt.current;
    if (r.suspended || document.hidden) return;
    // Clear stale hoveredId if the card scrolled out of view while pointer stayed still
    if (r.hoveredId && !visible.current.has(r.hoveredId)) {
      setHoveredId(null);
    }
    setIdleId((prev) =>
      r.isTouch
        ? pickCenter()
        : prev && visible.current.has(prev) && r.autoPlaySet.has(prev)
          ? prev
          : pickNext(null)
    );
  }, [pickCenter, pickNext]);

  // Single persistent IntersectionObserver per scroll container (never disconnects on state flips)
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.specimenId;
          if (!id) continue;
          const isVis = e.isIntersecting && e.intersectionRatio >= 0.45;
          if (isVis && !visible.current.has(id)) {
            visible.current.add(id);
            changed = true;
          } else if (!isVis && visible.current.has(id)) {
            visible.current.delete(id);
            changed = true;
          }
        }
        if (changed) syncIdle();
      },
      { root: scrollContainerRef?.current ?? null, threshold: [0, 0.45, 0.75] }
    );
    ioRef.current = io;
    cards.current.forEach((el) => io.observe(el));

    return () => {
      io.disconnect();
      ioRef.current = null;
    };
  }, [scrollContainerRef, syncIdle]);

  // Reconcile active selection when filtered catalog or suspension state changes
  useEffect(() => {
    setHoveredId((prev) => (prev && !autoPlaySet.has(prev) ? null : prev));
    if (suspended) {
      setIdleId(null);
      return;
    }
    setIdleId((prev) =>
      prev && autoPlaySet.has(prev) && visible.current.has(prev)
        ? prev
        : isTouch
          ? pickCenter()
          : pickNext(null)
    );
  }, [autoPlaySet, suspended, isTouch, pickCenter, pickNext]);

  // Visibility-aware rotation timer (0% CPU when tab is hidden)
  useEffect(() => {
    if (suspended || isTouch || autoPlayIds.length <= 1) return;
    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null || document.hidden) return;
      intervalId = window.setInterval(() => {
        const r = rt.current;
        if (document.hidden || r.hoveredId || performance.now() < r.graceUntil) return;
        const next = pickNext(r.idleId);
        if (next && next !== r.idleId) setIdleId(next);
      }, 6500);
    };

    const stop = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        syncIdle();
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [suspended, isTouch, autoPlayIds.length, pickNext, syncIdle]);

  useEffect(() => {
    const r = rt.current;
    if (suspended) {
      r.isScrolling = false;
      return;
    }
    const scroller = scrollContainerRef?.current ?? window;
    const onScroll = () => {
      r.isScrolling = true;
      r.graceUntil = performance.now() + 1500;
      if (scrollIdleTimer.current !== null) window.clearTimeout(scrollIdleTimer.current);
      scrollIdleTimer.current = window.setTimeout(() => {
        scrollIdleTimer.current = null;
        r.isScrolling = false;
      }, 140);

      if (r.isTouch) {
        if (touchPickTimer.current !== null) window.clearTimeout(touchPickTimer.current);
        touchPickTimer.current = window.setTimeout(() => {
          touchPickTimer.current = null;
          setIdleId(pickCenter());
        }, 300);
      }
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (scrollIdleTimer.current !== null) window.clearTimeout(scrollIdleTimer.current);
      if (touchPickTimer.current !== null) window.clearTimeout(touchPickTimer.current);
      scrollIdleTimer.current = null;
      touchPickTimer.current = null;
      r.isScrolling = false;
    };
  }, [suspended, scrollContainerRef, pickCenter]);

  const registerCard = useCallback((id: string, node: HTMLElement | null) => {
    const prev = cards.current.get(id);
    if (prev && prev !== node) ioRef.current?.unobserve(prev);
    if (node) {
      node.dataset.specimenId = id;
      cards.current.set(id, node);
      ioRef.current?.observe(node);
    } else {
      cards.current.delete(id);
      visible.current.delete(id);
    }
  }, []);

  const onCardEnter = useCallback((id: string) => {
    const r = rt.current;
    if (!r.isTouch && !r.isScrolling) {
      r.graceUntil = performance.now() + 2000;
      setHoveredId(id);
    }
  }, []);

  const onCardLeave = useCallback((id: string) => {
    const r = rt.current;
    if (!r.isTouch) {
      r.graceUntil = performance.now() + 2000;
      setHoveredId((p) => (p === id ? null : p));
    }
  }, []);

  return {
    activeId: suspended ? null : hoveredId ?? idleId,
    registerCard,
    onCardEnter,
    onCardLeave,
  };
}
