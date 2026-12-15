"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Aperture, Compass, Layers, Waves, X, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface GridCardItem {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  tags: readonly [string, string];
  Icon: LucideIcon;
  row: 0 | 1;
  col: 0 | 1;
}

const ITEMS: readonly GridCardItem[] = [
  {
    id: "optics",
    title: "Optics",
    subtitle: "Focal depth",
    body: "Balance contrast and scale so primary surfaces step forward cleanly without hard outlines.",
    tags: ["Surface", "Tonal"],
    Icon: Aperture,
    row: 0,
    col: 0,
  },
  {
    id: "rhythm",
    title: "Rhythm",
    subtitle: "Spatial pace",
    body: "Keep margins and anchors consistent so overview and detail read as one continuous space.",
    tags: ["Grid", "Continuity"],
    Icon: Compass,
    row: 0,
    col: 1,
  },
  {
    id: "inertia",
    title: "Inertia",
    subtitle: "Spring decay",
    body: "Carry momentum across interruptions so opening or closing responds immediately mid-flight.",
    tags: ["Motion", "Damped"],
    Icon: Waves,
    row: 1,
    col: 0,
  },
  {
    id: "hierarchy",
    title: "Hierarchy",
    subtitle: "Quiet focus",
    body: "Recede surrounding peers gently in scale and luminance while the chosen card claims space.",
    tags: ["Depth", "Shared"],
    Icon: Layers,
    row: 1,
    col: 1,
  },
] as const;

const STAGE_W = 256;
const STAGE_H = 196;
const GRID_GAP = 8;
const CELL_W = (STAGE_W - GRID_GAP) / 2; // 124
const CELL_H = (STAGE_H - GRID_GAP) / 2; // 94

const ZOOM_K = 320;
const ZOOM_DAMP = springDamp(ZOOM_K, 0.84);
const PEER_K = 280;
const PEER_DAMP = springDamp(PEER_K, 0.86);

interface CardSpring {
  expand: number;
  expandVel: number;
  expandTarget: number;
  dim: number;
  dimVel: number;
  dimTarget: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function SharedBoundsGridZoom({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [topCardIndex, setTopCardIndex] = useState<number>(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [liveMessage, setLiveMessage] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const openBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const closeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const iconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const headerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const detailRefs = useRef<(HTMLDivElement | null)[]>([]);

  const reducedRef = useRef(reducedMotion);
  const wakeRef = useRef<() => void>(() => {});
  const springsRef = useRef<CardSpring[]>(
    ITEMS.map(() => ({
      expand: 0,
      expandVel: 0,
      expandTarget: 0,
      dim: 0,
      dimVel: 0,
      dimTarget: 0,
    }))
  );

  // Proportional scaling fallback for ultra-narrow or short cards; stays crisp 1:1 at normal card widths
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
    for (let i = 0; i < ITEMS.length; i++) {
      const item = ITEMS[i];
      const s = springs[i];
      const ex = clamp(s.expand, 0, 1.02);
      const exClamped = clamp(s.expand, 0, 1);
      const dm = clamp(s.dim, 0, 1);

      const gridX = item.col * (CELL_W + GRID_GAP);
      const gridY = item.row * (CELL_H + GRID_GAP);

      const x = lerp(gridX, 0, exClamped);
      const y = lerp(gridY, 0, exClamped);
      const w = lerp(CELL_W, STAGE_W, exClamped);
      const h = lerp(CELL_H, STAGE_H, exClamped);
      const r = lerp(14, 16, exClamped);
      const peerScale = 1 - 0.1 * dm;
      const opacity = 1 - dm;

      const cardEl = cardRefs.current[i];
      if (cardEl) {
        cardEl.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${peerScale.toFixed(4)})`;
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
        iconEl.style.transform = `translate3d(${ix.toFixed(2)}px, ${iy.toFixed(2)}px, 0)`;
        iconEl.style.width = `${size.toFixed(2)}px`;
        iconEl.style.height = `${size.toFixed(2)}px`;
        iconEl.style.borderRadius = `${(size * 0.3).toFixed(2)}px`;
      }

      const headerEl = headerRefs.current[i];
      if (headerEl) {
        const hx = lerp(12, 16, exClamped);
        const hy = lerp(52, 56, exClamped);
        headerEl.style.transform = `translate3d(${hx.toFixed(2)}px, ${hy.toFixed(2)}px, 0)`;
      }

      const detailEl = detailRefs.current[i];
      if (detailEl) {
        const detailVis = clamp((ex - 0.38) / 0.62, 0, 1);
        detailEl.style.opacity = detailVis.toFixed(3);
        detailEl.style.transform = `translate3d(0, ${((1 - detailVis) * 8).toFixed(2)}px, 0)`;
      }

      const closeEl = closeBtnRefs.current[i];
      if (closeEl) {
        const closeVis = clamp((ex - 0.42) / 0.58, 0, 1);
        closeEl.style.opacity = closeVis.toFixed(3);
        closeEl.style.transform = `scale(${(0.84 + 0.16 * closeVis).toFixed(3)})`;
      }
    }
  }, []);

  const snapAllToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < ITEMS.length; i++) {
      springs[i].expand = springs[i].expandTarget;
      springs[i].expandVel = 0;
      springs[i].dim = springs[i].dimTarget;
      springs[i].dimVel = 0;
    }
    paintAll();
  }, [paintAll]);

  // Initialize quadrant bounds imperatively before first paint so cards never flash stacked at (0, 0)
  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active springs immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapAllToTargets();
    }
  }, [reducedMotion, snapAllToTargets]);

  // Reset hover and manual screen-reader announcements when interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setHoveredIndex(null);
      setLiveMessage("");
    }
  }, [interactive]);

  // Demand-driven 2nd-order rAF spring loop for shared-bounds expansion and sibling depth recession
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

      for (let i = 0; i < ITEMS.length; i++) {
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
      if (!allSettled) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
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

  // Sync spring targets whenever expandedIndex changes
  useEffect(() => {
    const springs = springsRef.current;
    for (let i = 0; i < ITEMS.length; i++) {
      const isExpanded = expandedIndex === i;
      const isDimmed = expandedIndex !== null && expandedIndex !== i;
      springs[i].expandTarget = isExpanded ? 1 : 0;
      springs[i].dimTarget = isDimmed ? 1 : 0;
    }

    if (reducedMotion) {
      snapAllToTargets();
      return;
    }
    wakeRef.current();
  }, [expandedIndex, reducedMotion, snapAllToTargets]);

  // Autonomous gallery choreography: zoom diagonal quadrants in and out to showcase spatial origin continuity
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setExpandedIndex(null);
      }
      return;
    }

    const order = [0, 3, 1, 2] as const;
    let step = 0;
    let openPhase = true;
    let timerId: number | null = null;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        if (openPhase) {
          const nextIdx = order[step % order.length];
          setTopCardIndex(nextIdx);
          setExpandedIndex(nextIdx);
          openPhase = false;
          schedule(1750);
        } else {
          setExpandedIndex(null);
          openPhase = true;
          step += 1;
          schedule(850);
        }
      }, delayMs);
    };

    schedule(680);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  const openCard = (idx: number, { focusClose = false, announce = false } = {}) => {
    setTopCardIndex(idx);
    setExpandedIndex(idx);
    setHoveredIndex(null);
    if (announce) setLiveMessage(`Opened ${ITEMS[idx].title}`);
    if (focusClose) {
      requestAnimationFrame(() => closeBtnRefs.current[idx]?.focus());
    }
  };

  const closeCard = (restoreIdx: number, { restoreFocus = false, announce = false } = {}) => {
    setExpandedIndex(null);
    if (announce) setLiveMessage("Closed detail");
    if (restoreFocus) {
      requestAnimationFrame(() => openBtnRefs.current[restoreIdx]?.focus());
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none"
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
            if (!interactive || expandedIndex === null) return;
            if (e.key === "Escape") {
              e.preventDefault();
              stopAutoDemo();
              closeCard(expandedIndex, { restoreFocus: true, announce: true });
            }
          }}
          className="relative h-[196px] w-[256px]"
          style={
            stageScale < 1
              ? {
                  transform: `scale(${stageScale.toFixed(4)})`,
                  transformOrigin: "top left",
                }
              : undefined
          }
        >
          {ITEMS.map((item, idx) => {
            const isExpanded = expandedIndex === idx;
            const isPeerHidden = expandedIndex !== null && !isExpanded;
            const isHovered = interactive && hoveredIndex === idx && expandedIndex === null;
            const isTop = topCardIndex === idx;
            const Icon = item.Icon;

            const bgColor = isExpanded ? "#262626" : isHovered ? "#232323" : "#1C1C1C";
            const iconBg = isExpanded ? "#343434" : isHovered ? "#2E2E2E" : "#252525";
            const iconInk = isExpanded ? "#FAFAFA" : isHovered ? "#E2E2E2" : "#A0A0A0";

            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                data-testid={`zoom-card-${item.id}`}
                aria-hidden={isPeerHidden || undefined}
                onPointerEnter={(e) => {
                  if (interactive && expandedIndex === null && e.pointerType !== "touch") {
                    setHoveredIndex(idx);
                  }
                }}
                onClick={(e) => {
                  if (!interactive || !isExpanded) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  closeCard(idx, { announce: true });
                }}
                className={`absolute top-0 left-0 overflow-hidden transition-[background-color] duration-200 will-change-transform ${
                  isPeerHidden
                    ? "pointer-events-none"
                    : interactive && isExpanded
                      ? "cursor-pointer"
                      : ""
                }`}
                style={{
                  zIndex: isExpanded ? 30 : isTop ? 20 : 10 + idx,
                  backgroundColor: bgColor,
                }}
              >
                {/* Full-card button active in 2×2 grid state (no nested button inside expanded state) */}
                <button
                  ref={(el) => {
                    openBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  data-testid={`zoom-open-${item.id}`}
                  aria-expanded={isExpanded}
                  aria-label={`${item.title}, ${item.subtitle}. Expand detail.`}
                  disabled={!interactive || expandedIndex !== null}
                  tabIndex={interactive && expandedIndex === null ? 0 : -1}
                  onClick={(e) => {
                    if (!interactive || expandedIndex !== null) return;
                    e.stopPropagation();
                    stopAutoDemo();
                    openCard(idx, { focusClose: e.detail === 0, announce: true });
                  }}
                  onKeyDown={(e) => {
                    if (!interactive || expandedIndex !== null) return;
                    let next: number | null = null;
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                      next = item.row * 2 + ((item.col + 1) % 2);
                    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      next = ((item.row + 1) % 2) * 2 + item.col;
                    } else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = ITEMS.length - 1;
                    if (next !== null) {
                      e.preventDefault();
                      stopAutoDemo();
                      openBtnRefs.current[next]?.focus();
                    }
                  }}
                  className={`absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/45 ${
                    interactive && expandedIndex === null ? "cursor-pointer" : "pointer-events-none"
                  }`}
                />

                {/* Shared Icon Badge */}
                <span
                  ref={(el) => {
                    iconRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-20 inline-flex items-center justify-center transition-colors duration-200"
                  style={{ backgroundColor: iconBg, color: iconInk }}
                >
                  <Icon className="h-[13.5px] w-[13.5px]" strokeWidth={1.85} aria-hidden="true" />
                </span>

                {/* Expanded-only Close button (independent sibling of open button — valid HTML) */}
                <button
                  ref={(el) => {
                    closeBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  data-testid={`zoom-close-${item.id}`}
                  aria-label={`Close ${item.title} detail`}
                  title="Close"
                  disabled={!interactive || !isExpanded}
                  tabIndex={interactive && isExpanded ? 0 : -1}
                  onClick={(e) => {
                    if (!interactive || !isExpanded) return;
                    e.stopPropagation();
                    stopAutoDemo();
                    closeCard(idx, { restoreFocus: e.detail === 0, announce: true });
                  }}
                  className={`absolute top-4 right-4 z-30 inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-[#333333] text-[#E5E5E5] opacity-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/50 ${
                    interactive && isExpanded
                      ? "pointer-events-auto cursor-pointer [@media(hover:hover)]:hover:bg-[#3F3F3F] [@media(hover:hover)]:hover:text-white"
                      : "pointer-events-none"
                  }`}
                >
                  <X className="h-[13px] w-[13px]" strokeWidth={2.1} aria-hidden="true" />
                </button>

                {/* Shared Title + Subtitle */}
                <div
                  ref={(el) => {
                    headerRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col whitespace-nowrap"
                >
                  <span className="text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#F5F5F5]">
                    {item.title}
                  </span>
                  <span className="mt-[2px] text-[11px] leading-[1.2] font-normal text-[#8E8E8E]">
                    {item.subtitle}
                  </span>
                </div>

                {/* Expanded detail body & tags: fixed 224px inner width prevents line-wrap reflow while zooming */}
                <div
                  ref={(el) => {
                    detailRefs.current[idx] = el;
                  }}
                  aria-hidden={!isExpanded}
                  className="pointer-events-none absolute bottom-4 left-4 z-20 flex w-[224px] flex-col gap-3 opacity-0"
                >
                  <p className="m-0 text-[11.5px] leading-[1.52] font-normal tracking-[-0.01em] text-[#C8C8C8]">
                    {item.body}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex h-[20px] items-center rounded-[6px] bg-[#323232] px-2 text-[10.5px] leading-none font-medium text-[#BDBDBD]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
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
