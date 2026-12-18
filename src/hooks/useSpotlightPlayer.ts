"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
  const autoPlaySetRef = useRef(autoPlaySet);

  const cards = useRef(new Map<string, HTMLElement>());
  const visible = useRef(new Set<string>());
  const ioRef = useRef<IntersectionObserver | null>(null);
  const graceUntil = useRef(0);
  const isScrolling = useRef(false);
  const scrollIdleTimer = useRef<number | null>(null);
  const scrollTimer = useRef<number | null>(null);
  const idleRef = useRef<string | null>(null);

  useEffect(() => {
    autoPlaySetRef.current = autoPlaySet;
  }, [autoPlaySet]);

  useEffect(() => {
    idleRef.current = idleId;
  }, [idleId]);

  useEffect(() => {
    const mq = window.matchMedia("(hover: none), (pointer: coarse)");
    const sync = () => setIsTouch(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const pickNext = useCallback((exclude?: string | null) => {
    const cands = [...visible.current].filter((id) => autoPlaySetRef.current.has(id));
    if (!cands.length) return null;
    const pool = cands.length > 1 && exclude ? cands.filter((id) => id !== exclude) : cands;
    return pool[Math.floor(Math.random() * pool.length)];
  }, []);

  const pickCenter = useCallback(() => {
    const vh = window.innerHeight || 800;
    const mid = vh / 2;
    let best: string | null = null;
    let bestDist = Infinity;
    visible.current.forEach((id) => {
      if (!autoPlaySetRef.current.has(id)) return;
      const r = cards.current.get(id)?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > vh) return;
      const d = Math.abs((r.top + r.bottom) / 2 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = id;
      }
    });
    return best;
  }, []);

  const syncIdle = useCallback(() => {
    if (suspended || document.hidden) return;
    setIdleId((p) =>
      isTouch
        ? pickCenter()
        : p && visible.current.has(p) && autoPlaySetRef.current.has(p)
          ? p
          : pickNext(null)
    );
  }, [suspended, isTouch, pickCenter, pickNext]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.specimenId;
          if (!id) continue;
          if (e.isIntersecting && e.intersectionRatio >= 0.45) visible.current.add(id);
          else visible.current.delete(id);
        }
        syncIdle();
      },
      { root: scrollContainerRef?.current ?? null, threshold: [0, 0.45, 0.75] }
    );
    ioRef.current = io;
    cards.current.forEach((el) => io.observe(el));

    const onVisible = () => {
      if (!document.hidden) syncIdle();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      io.disconnect();
      ioRef.current = null;
    };
  }, [scrollContainerRef, syncIdle]);

  useEffect(() => {
    setHoveredId((prev) => (prev && !autoPlaySet.has(prev) ? null : prev));
    setIdleId((p) => (p && autoPlaySet.has(p) ? p : suspended ? null : isTouch ? pickCenter() : pickNext(null)));
  }, [autoPlaySet, suspended, isTouch, pickCenter, pickNext]);

  useEffect(() => {
    if (suspended || isTouch || autoPlayIds.length <= 1) return;
    const t = window.setInterval(() => {
      if (document.hidden || performance.now() < graceUntil.current) return;
      const next = pickNext(idleRef.current);
      if (next && next !== idleRef.current) setIdleId(next);
    }, 6500);
    return () => window.clearInterval(t);
  }, [suspended, isTouch, autoPlayIds.length, pickNext]);

  useEffect(() => {
    if (suspended) {
      isScrolling.current = false;
      return;
    }
    const scroller = scrollContainerRef?.current ?? window;
    const onScroll = () => {
      isScrolling.current = true;
      graceUntil.current = performance.now() + 1500;
      if (scrollIdleTimer.current) window.clearTimeout(scrollIdleTimer.current);
      scrollIdleTimer.current = window.setTimeout(() => {
        isScrolling.current = false;
      }, 140);

      if (isTouch) {
        if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
        scrollTimer.current = window.setTimeout(() => setIdleId(pickCenter()), 300);
      }
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (scrollIdleTimer.current) window.clearTimeout(scrollIdleTimer.current);
      if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
      isScrolling.current = false;
    };
  }, [suspended, isTouch, scrollContainerRef, pickCenter]);

  return {
    activeId: suspended ? null : hoveredId ?? idleId,
    registerCard: useCallback((id: string, node: HTMLElement | null) => {
      const prev = cards.current.get(id);
      if (prev) ioRef.current?.unobserve(prev);
      if (node) {
        node.dataset.specimenId = id;
        cards.current.set(id, node);
        ioRef.current?.observe(node);
      } else {
        cards.current.delete(id);
        visible.current.delete(id);
      }
    }, []),
    onCardEnter: useCallback((id: string) => {
      if (!isTouch && !isScrolling.current) {
        graceUntil.current = performance.now() + 2000;
        setHoveredId(id);
      }
    }, [isTouch]),
    onCardLeave: useCallback((id: string) => {
      if (!isTouch) {
        graceUntil.current = performance.now() + 2000;
        setHoveredId((p) => (p === id ? null : p));
      }
    }, [isTouch]),
  };
}
