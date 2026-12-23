"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Aperture, Compass, Layers, Waves, X } from "lucide-react";

export interface GridZoomItem {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  tags?: readonly string[];
  icon?: React.ReactNode;
}

export interface SharedBoundsGridZoomProps {
  /** Four items arranged in a 2×2 zoomable grid. */
  items?: readonly GridZoomItem[];
  /** Controlled expanded card index (null = grid overview). */
  expandedIndex?: number | null;
  /** Fired when a card expands or collapses. */
  onExpandedChange?: (index: number | null) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_ITEMS: readonly GridZoomItem[] = [
  {
    id: "optics",
    title: "Optics",
    subtitle: "Focal depth",
    body: "Balance contrast and scale so primary surfaces step forward cleanly without hard outlines.",
    tags: ["Surface", "Tonal"],
    icon: <Aperture className="h-[13.5px] w-[13.5px]" strokeWidth={1.85} aria-hidden="true" />,
  },
  {
    id: "rhythm",
    title: "Rhythm",
    subtitle: "Spatial pace",
    body: "Keep margins and anchors consistent so overview and detail read as one continuous space.",
    tags: ["Grid", "Continuity"],
    icon: <Compass className="h-[13.5px] w-[13.5px]" strokeWidth={1.85} aria-hidden="true" />,
  },
  {
    id: "inertia",
    title: "Inertia",
    subtitle: "Spring decay",
    body: "Carry momentum across interruptions so opening or closing responds immediately mid-flight.",
    tags: ["Motion", "Damped"],
    icon: <Waves className="h-[13.5px] w-[13.5px]" strokeWidth={1.85} aria-hidden="true" />,
  },
  {
    id: "hierarchy",
    title: "Hierarchy",
    subtitle: "Quiet focus",
    body: "Recede surrounding peers gently in scale and luminance while the chosen card claims space.",
    tags: ["Depth", "Shared"],
    icon: <Layers className="h-[13.5px] w-[13.5px]" strokeWidth={1.85} aria-hidden="true" />,
  },
];

const STAGE_W = 256;
const STAGE_H = 196;
const GRID_GAP = 8;
const CELL_W = (STAGE_W - GRID_GAP) / 2;
const CELL_H = (STAGE_H - GRID_GAP) / 2;

const ZOOM_K = 320;
const ZOOM_DAMP = 2 * Math.sqrt(ZOOM_K) * 0.84;
const PEER_K = 280;
const PEER_DAMP = 2 * Math.sqrt(PEER_K) * 0.86;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

interface CardSpring {
  expand: number;
  expandVel: number;
  expandTarget: number;
  dim: number;
  dimVel: number;
  dimTarget: number;
}

export function SharedBoundsGridZoom({
  items = DEFAULT_ITEMS,
  expandedIndex: controlledExpanded,
  onExpandedChange,
  disabled = false,
  className = "",
}: SharedBoundsGridZoomProps) {
  const safeItems = (items.length >= 4 ? items : DEFAULT_ITEMS).slice(0, 4);
  const [internalExpanded, setInternalExpanded] = useState<number | null>(null);
  const expandedIndex = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const [topCardIndex, setTopCardIndex] = useState<number>(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMessage, setLiveMessage] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const openBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const closeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const headerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const detailRefs = useRef<(HTMLDivElement | null)[]>([]);

  const reducedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const springsRef = useRef<CardSpring[]>(
    safeItems.map((_, idx) => ({
      expand: expandedIndex === idx ? 1 : 0,
      expandVel: 0,
      expandTarget: expandedIndex === idx ? 1 : 0,
      dim: expandedIndex !== null && expandedIndex !== idx ? 1 : 0,
      dimVel: 0,
      dimTarget: expandedIndex !== null && expandedIndex !== idx ? 1 : 0,
    }))
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0) return;
      const wRatio = rect.width / STAGE_W;
      const hRatio = rect.height > 0 ? rect.height / STAGE_H : 1;
      const next = Math.round(clamp(Math.min(1, wRatio, hRatio), 0.65, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintAll = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < safeItems.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const s = springs[i];
      if (!s) continue;

      const ex = clamp(s.expand, 0, 1.02);
      const exClamped = clamp(s.expand, 0, 1);
      const dm = clamp(s.dim, 0, 1);

      const gridX = col * (CELL_W + GRID_GAP);
      const gridY = row * (CELL_H + GRID_GAP);

      const x = lerp(gridX, 0, exClamped);
      const y = lerp(gridY, 0, exClamped);
      const w = lerp(CELL_W, STAGE_W, exClamped);
      const h = lerp(CELL_H, STAGE_H, exClamped);
      const r = lerp(14, 16, exClamped);
      const peerScale = 1 - 0.1 * dm;
      const opacity = 1 - dm;

      const cardEl = cardRefs.current[i];
      if (cardEl) {
        cardEl.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${peerScale.toFixed(4)})`;
        cardEl.style.width = `${w.toFixed(2)}px`;
        cardEl.style.height = `${h.toFixed(2)}px`;
        cardEl.style.borderRadius = `${r.toFixed(2)}px`;
        cardEl.style.opacity = opacity.toFixed(3);
      }

      const iconEl = iconRefs.current[i];
      if (iconEl) {
        const ix = lerp(12, 16, exClamped);
        const iy = lerp(12, 16, exClamped);
        const size = lerp(26, 30, exClamped);
        iconEl.style.transform = `translate(${ix.toFixed(2)}px, ${iy.toFixed(2)}px)`;
        iconEl.style.width = `${size.toFixed(2)}px`;
        iconEl.style.height = `${size.toFixed(2)}px`;
        iconEl.style.borderRadius = `${(size * 0.3).toFixed(2)}px`;
      }

      const headerEl = headerRefs.current[i];
      if (headerEl) {
        const hx = lerp(12, 16, exClamped);
        const hy = lerp(52, 56, exClamped);
        headerEl.style.transform = `translate(${hx.toFixed(2)}px, ${hy.toFixed(2)}px)`;
      }

      const detailEl = detailRefs.current[i];
      if (detailEl) {
        const detailVis = clamp((ex - 0.38) / 0.62, 0, 1);
        detailEl.style.opacity = detailVis.toFixed(3);
        detailEl.style.transform = `translate(0, ${((1 - detailVis) * 8).toFixed(2)}px)`;
      }

      const closeEl = closeBtnRefs.current[i];
      if (closeEl) {
        const closeVis = clamp((ex - 0.42) / 0.58, 0, 1);
        closeEl.style.opacity = closeVis.toFixed(3);
        closeEl.style.transform = `scale(${(0.84 + 0.16 * closeVis).toFixed(3)})`;
      }
    }
  }, [safeItems.length]);

  const snapAllToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      springs[i].expand = springs[i].expandTarget;
      springs[i].expandVel = 0;
      springs[i].dim = springs[i].dimTarget;
      springs[i].dimVel = 0;
    }
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapAllToTargets();
  }, [reducedMotion, snapAllToTargets]);

  useEffect(() => {
    if (disabled) {
      setHoveredIndex(null);
      setLiveMessage("");
    }
  }, [disabled]);

  useEffect(() => {
    if (expandedIndex !== null) {
      setTopCardIndex(expandedIndex);
    }
  }, [expandedIndex]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        snapAllToTargets();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      const springs = springsRef.current;

      for (let i = 0; i < springs.length; i++) {
        const s = springs[i];

        s.expandVel += ((s.expandTarget - s.expand) * ZOOM_K - s.expandVel * ZOOM_DAMP) * dt;
        s.expand += s.expandVel * dt;
        if (Math.abs(s.expandTarget - s.expand) < 0.0015 && Math.abs(s.expandVel) < 0.01) {
          s.expand = s.expandTarget;
          s.expandVel = 0;
        } else {
          allSettled = false;
        }

        s.dimVel += ((s.dimTarget - s.dim) * PEER_K - s.dimVel * PEER_DAMP) * dt;
        s.dim += s.dimVel * dt;
        if (Math.abs(s.dimTarget - s.dim) < 0.002 && Math.abs(s.dimVel) < 0.01) {
          s.dim = s.dimTarget;
          s.dimVel = 0;
        } else {
          allSettled = false;
        }
      }

      paintAll();
      if (!allSettled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintAll, snapAllToTargets]);

  useEffect(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      springs[i].expandTarget = expandedIndex === i ? 1 : 0;
      springs[i].dimTarget = expandedIndex !== null && expandedIndex !== i ? 1 : 0;
    }

    if (reducedMotion) {
      snapAllToTargets();
      return;
    }
    wakeRef.current();
  }, [expandedIndex, reducedMotion, snapAllToTargets]);

  const setExpanded = (next: number | null) => {
    if (controlledExpanded === undefined) setInternalExpanded(next);
    onExpandedChange?.(next);
  };

  const openCard = (idx: number, { focusClose = false, announce = true } = {}) => {
    if (disabled) return;
    setTopCardIndex(idx);
    setExpanded(idx);
    setHoveredIndex(null);
    if (announce) setLiveMessage(`Opened ${safeItems[idx].title}`);
    if (focusClose) {
      requestAnimationFrame(() => closeBtnRefs.current[idx]?.focus());
    }
  };

  const closeCard = (restoreIdx: number, { restoreFocus = false, announce = true } = {}) => {
    if (disabled) return;
    setExpanded(null);
    if (announce) setLiveMessage("Closed detail");
    if (restoreFocus) {
      requestAnimationFrame(() => openBtnRefs.current[restoreIdx]?.focus());
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}
    >
      <div
        className="relative shrink-0"
        style={{
          width: `${(STAGE_W * stageScale).toFixed(2)}px`,
          height: `${(STAGE_H * stageScale).toFixed(2)}px`,
        }}
      >
        <div
          data-testid="shared-bounds-grid-zoom"
          data-expanded-index={expandedIndex === null ? "none" : String(expandedIndex)}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setHoveredIndex(null);
          }}
          onKeyDown={(e) => {
            if (disabled || expandedIndex === null) return;
            if (e.key === "Escape") {
              e.preventDefault();
              closeCard(expandedIndex, { restoreFocus: true, announce: true });
            }
          }}
          className="relative h-[196px] w-[256px]"
          style={
            stageScale < 1
              ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" }
              : undefined
          }
        >
          {safeItems.map((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const isExpanded = expandedIndex === idx;
            const isPeerHidden = expandedIndex !== null && !isExpanded;
            const isHovered = !disabled && hoveredIndex === idx && expandedIndex === null;
            const isTop = topCardIndex === idx;

            const cardBgClass = isExpanded
              ? "bg-[#EFEFEF] dark:bg-[#262626]"
              : isHovered
                ? "bg-[#ECECEC] dark:bg-[#232323]"
                : "bg-[#F4F4F4] dark:bg-[#1C1C1C]";
            const iconToneClass = isExpanded
              ? "bg-[#E0E0E0] text-[#141414] dark:bg-[#343434] dark:text-[#FAFAFA]"
              : isHovered
                ? "bg-[#E2E2E2] text-[#262626] dark:bg-[#2E2E2E] dark:text-[#E2E2E2]"
                : "bg-[#E7E7E7] text-[#5C5C5C] dark:bg-[#252525] dark:text-[#A0A0A0]";

            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                data-testid={`zoom-card-${item.id}`}
                aria-hidden={isPeerHidden || undefined}
                onPointerEnter={(e) => {
                  if (!disabled && expandedIndex === null && e.pointerType !== "touch") {
                    setHoveredIndex(idx);
                  }
                }}
                onClick={(e) => {
                  if (disabled || !isExpanded) return;
                  e.stopPropagation();
                  closeCard(idx, { announce: true });
                }}
                className={`absolute top-0 left-0 overflow-hidden transition-[background-color] duration-200 ${cardBgClass} ${
                  isPeerHidden
                    ? "pointer-events-none"
                    : !disabled && isExpanded
                      ? "cursor-pointer"
                      : ""
                }`}
                style={{
                  zIndex: isExpanded ? 30 : isTop ? 20 : 10 + idx,
                }}
              >
                <button
                  ref={(el) => {
                    openBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  data-testid={`zoom-open-${item.id}`}
                  aria-expanded={isExpanded}
                  aria-label={`${item.title}, ${item.subtitle}. Expand detail.`}
                  disabled={disabled || expandedIndex !== null}
                  tabIndex={!disabled && expandedIndex === null ? 0 : -1}
                  onClick={(e) => {
                    if (disabled || expandedIndex !== null) return;
                    e.stopPropagation();
                    openCard(idx, { focusClose: e.detail === 0, announce: true });
                  }}
                  onKeyDown={(e) => {
                    if (disabled || expandedIndex !== null) return;
                    let next: number | null = null;
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") next = row * 2 + ((col + 1) % 2);
                    else if (e.key === "ArrowDown" || e.key === "ArrowUp") next = ((row + 1) % 2) * 2 + col;
                    else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = safeItems.length - 1;
                    if (next !== null) {
                      e.preventDefault();
                      openBtnRefs.current[next]?.focus();
                    }
                  }}
                  className={`absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                    !disabled && expandedIndex === null ? "cursor-pointer" : "pointer-events-none"
                  }`}
                />

                {item.icon ? (
                  <span
                    ref={(el) => {
                      iconRefs.current[idx] = el;
                    }}
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0 left-0 z-20 inline-flex items-center justify-center transition-colors duration-200 ${iconToneClass}`}
                  >
                    {item.icon}
                  </span>
                ) : null}

                <button
                  ref={(el) => {
                    closeBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  data-testid={`zoom-close-${item.id}`}
                  aria-label={`Close ${item.title} detail`}
                  title="Close"
                  disabled={disabled || !isExpanded}
                  tabIndex={!disabled && isExpanded ? 0 : -1}
                  onClick={(e) => {
                    if (disabled || !isExpanded) return;
                    e.stopPropagation();
                    closeCard(idx, { restoreFocus: e.detail === 0, announce: true });
                  }}
                  className={`absolute top-4 right-4 z-30 inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-[#E0E0E0] text-[#333333] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:bg-[#333333] dark:text-[#E5E5E5] dark:focus-visible:outline-white/50 ${
                    !disabled && isExpanded
                      ? "pointer-events-auto cursor-pointer [@media(hover:hover)]:hover:bg-[#D4D4D4] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#3F3F3F] dark:[@media(hover:hover)]:hover:text-white"
                      : "pointer-events-none"
                  }`}
                >
                  <X className="h-[13px] w-[13px]" strokeWidth={2.1} aria-hidden="true" />
                </button>

                <div
                  ref={(el) => {
                    headerRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col whitespace-nowrap"
                >
                  <span className="text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#F5F5F5]">
                    {item.title}
                  </span>
                  <span className="mt-[2px] text-[11px] leading-[1.2] font-normal text-[#666666] dark:text-[#8E8E8E]">
                    {item.subtitle}
                  </span>
                </div>

                <div
                  ref={(el) => {
                    detailRefs.current[idx] = el;
                  }}
                  aria-hidden={!isExpanded}
                  className="pointer-events-none absolute bottom-4 left-4 z-20 flex w-[224px] flex-col gap-3 opacity-0"
                >
                  <p className="m-0 text-[11.5px] leading-[1.52] font-normal tracking-[-0.01em] text-[#444444] dark:text-[#C8C8C8]">
                    {item.body}
                  </p>
                  {item.tags && item.tags.length > 0 ? (
                    <div className="flex items-center gap-1.5">
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex h-[20px] items-center rounded-[6px] bg-[#E2E2E2] px-2 text-[10.5px] leading-none font-medium text-[#4A4A4A] dark:bg-[#323232] dark:text-[#BDBDBD]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}
