import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Shared-Bounds Grid Zoom layout component where clicking any card in a 2×2 grid smoothly springs that card from its exact quadrant bounds (x, y, width, height, radius) to fill the entire container as a detail view while sibling cards gently recede in scale (1 -> 0.90) and opacity (1 -> 0). Shared inner elements (icon badge and title/subtitle block) glide continuously to their expanded positions while expanded body copy & tags stay locked to a fixed inner width (zero line-wrap reflow) and fade in only after the card passes 38% expansion. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card data/items, icons, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) what 4 items (title, subtitle, detail body, optional tags/icons) and container dimensions to use, and (b) whether expandedIndex should be controlled (expandedIndex/onExpandedChange) or managed internally. Wait for my go-ahead.

1. Spatial Geometry & Pure-Flat Surface Hierarchy (zero borders or inset highlights)
- Fixed logical stage (256×196px with ResizeObserver proportional scaling clamped 0.65..1 only for narrow containers):
  - 2×2 grid cells: gap 8px -> w = 124px, h = 94px, r = 14px, positioned at x = col * 132, y = row * 102.
  - Expanded detail card: x = 0, y = 0, w = 256px, h = 196px, r = 16px, z-index stays elevated (topCardIndex) throughout both open and collapse flights so a closing card never pops behind returning peers.
- Pure-flat neutral surfaces: #1C1C1C idle -> #232323 desktop hover -> #262626 expanded; icon badge #252525 -> #2E2E2E -> #343434; close button #333333 (hover #3F3F3F).
- Shared inner choreography:
  - Icon badge interpolates (12, 12, 26px) -> (16, 16, 30px); title/subtitle interpolates (12, 52) -> (16, 56).
  - Detail body & tags sit inside a fixed w-[224px] block at bottom-4 left-4 so lines never reflow while card width springs 124px -> 256px; opacity ramps smoothly via clamp((expand - 0.38) / 0.62, 0, 1) with an 8px vertical settle.

2. 2nd-Order Spring Engine & Valid Accessibility
- Drive each card's expand (stiffness 320, dampingRatio 0.84) and sibling peerDim (stiffness 280, dampingRatio 0.86) in one demand-driven rAF loop (dt clamped <= 32ms; stops completely when settled). Initialize bounds imperatively inside useLayoutEffect (zero JSX inline transform/width/height on cards) so React re-renders never flash live rAF frames.
- Never nest <button> inside <button>: render an inset full-card open <button> active only in grid mode and an independent sibling Close (X) <button> active only in expanded mode. Support 2D grid arrow keys, Escape to close with focus restoration, a dedicated sr-only role="status" aria-live="polite" region, and instant snapping under prefers-reduced-motion: reduce.

3. Check
- Clicking any of the 4 quadrants blooms that card seamlessly from its exact corner to fill the stage while peers step back; clicking Close, clicking the expanded surface, or pressing Escape glides it smoothly back into its original grid slot with zero reflow or flicker.`,
  code: `"use client";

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
  className = "",
}: SharedBoundsGridZoomProps) {
  const safeItems = items.slice(0, 4);

  const [internalExpanded, setInternalExpanded] = useState<number | null>(null);
  const expandedIndex = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const [topCardIndex, setTopCardIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [liveMessage, setLiveMessage] = useState("");

  const hostRef = useRef<HTMLDivElement | null>(null);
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
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w <= 0) return;
      const next = Math.round(clamp(w / STAGE_W, 0.65, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintAll = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < safeItems.length; i++) {
      const s = springs[i];
      if (!s) continue;
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ex = clamp(s.expand, 0, 1.02);
      const exClamped = clamp(s.expand, 0, 1);
      const dm = clamp(s.dim, 0, 1);

      const x = lerp(col * (CELL_W + GRID_GAP), 0, exClamped);
      const y = lerp(row * (CELL_H + GRID_GAP), 0, exClamped);
      const w = lerp(CELL_W, STAGE_W, exClamped);
      const h = lerp(CELL_H, STAGE_H, exClamped);
      const r = lerp(14, 16, exClamped);
      const peerScale = 1 - 0.1 * dm;

      const cardEl = cardRefs.current[i];
      if (cardEl) {
        cardEl.style.transform = \`translate3d(\${x.toFixed(2)}px, \${y.toFixed(2)}px, 0) scale(\${peerScale.toFixed(4)})\`;
        cardEl.style.width = \`\${w.toFixed(2)}px\`;
        cardEl.style.height = \`\${h.toFixed(2)}px\`;
        cardEl.style.borderRadius = \`\${r.toFixed(2)}px\`;
        cardEl.style.opacity = (1 - dm).toFixed(3);
      }

      const iconEl = iconRefs.current[i];
      if (iconEl) {
        const size = lerp(26, 30, exClamped);
        iconEl.style.transform = \`translate3d(\${lerp(12, 16, exClamped).toFixed(2)}px, \${lerp(12, 16, exClamped).toFixed(2)}px, 0)\`;
        iconEl.style.width = \`\${size.toFixed(2)}px\`;
        iconEl.style.height = \`\${size.toFixed(2)}px\`;
        iconEl.style.borderRadius = \`\${(size * 0.3).toFixed(2)}px\`;
      }

      const headerEl = headerRefs.current[i];
      if (headerEl) {
        headerEl.style.transform = \`translate3d(\${lerp(12, 16, exClamped).toFixed(2)}px, \${lerp(52, 56, exClamped).toFixed(2)}px, 0)\`;
      }

      const detailEl = detailRefs.current[i];
      if (detailEl) {
        const detailVis = clamp((ex - 0.38) / 0.62, 0, 1);
        detailEl.style.opacity = detailVis.toFixed(3);
        detailEl.style.transform = \`translate3d(0, \${((1 - detailVis) * 8).toFixed(2)}px, 0)\`;
      }

      const closeEl = closeBtnRefs.current[i];
      if (closeEl) {
        const closeVis = clamp((ex - 0.42) / 0.58, 0, 1);
        closeEl.style.opacity = closeVis.toFixed(3);
        closeEl.style.transform = \`scale(\${(0.84 + 0.16 * closeVis).toFixed(3)})\`;
      }
    }
  }, [safeItems.length]);

  const snapAllToTargets = useCallback(() => {
    for (const s of springsRef.current) {
      s.expand = s.expandTarget;
      s.expandVel = 0;
      s.dim = s.dimTarget;
      s.dimVel = 0;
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
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        snapAllToTargets();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      for (const s of springsRef.current) {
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
    if (expandedIndex !== null) setTopCardIndex(expandedIndex);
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

  const openCard = (idx: number, focusClose = false) => {
    setTopCardIndex(idx);
    setExpanded(idx);
    setHoveredIndex(null);
    setLiveMessage(\`Opened \${safeItems[idx].title}\`);
    if (focusClose) requestAnimationFrame(() => closeBtnRefs.current[idx]?.focus());
  };

  const closeCard = (restoreIdx: number, restoreFocus = false) => {
    setExpanded(null);
    setLiveMessage("Closed detail");
    if (restoreFocus) requestAnimationFrame(() => openBtnRefs.current[restoreIdx]?.focus());
  };

  return (
    <div ref={hostRef} className={\`w-full max-w-[256px] select-none \${className}\`}>
      <div
        className="relative"
        style={{
          width: \`\${(STAGE_W * stageScale).toFixed(2)}px\`,
          height: \`\${(STAGE_H * stageScale).toFixed(2)}px\`,
        }}
      >
        <div
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setHoveredIndex(null);
          }}
          onKeyDown={(e) => {
            if (expandedIndex !== null && e.key === "Escape") {
              e.preventDefault();
              closeCard(expandedIndex, true);
            }
          }}
          className="relative h-[196px] w-[256px]"
          style={
            stageScale < 1
              ? { transform: \`scale(\${stageScale.toFixed(4)})\`, transformOrigin: "top left" }
              : undefined
          }
        >
          {safeItems.map((item, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const isExpanded = expandedIndex === idx;
            const isPeerHidden = expandedIndex !== null && !isExpanded;
            const isHovered = hoveredIndex === idx && expandedIndex === null;
            const isTop = topCardIndex === idx;

            return (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                aria-hidden={isPeerHidden || undefined}
                onPointerEnter={(e) => {
                  if (expandedIndex === null && e.pointerType !== "touch") setHoveredIndex(idx);
                }}
                onClick={() => {
                  if (isExpanded) closeCard(idx);
                }}
                className={\`absolute top-0 left-0 overflow-hidden transition-[background-color] duration-200 will-change-transform \${
                  isPeerHidden ? "pointer-events-none" : isExpanded ? "cursor-pointer" : ""
                }\`}
                style={{
                  zIndex: isExpanded ? 30 : isTop ? 20 : 10 + idx,
                  backgroundColor: isExpanded ? "#262626" : isHovered ? "#232323" : "#1C1C1C",
                }}
              >
                <button
                  ref={(el) => {
                    openBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  aria-expanded={isExpanded}
                  aria-label={\`\${item.title}, \${item.subtitle}. Expand detail.\`}
                  disabled={expandedIndex !== null}
                  tabIndex={expandedIndex === null ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    openCard(idx, e.detail === 0);
                  }}
                  onKeyDown={(e) => {
                    if (expandedIndex !== null) return;
                    let next: number | null = null;
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") next = row * 2 + ((col + 1) % 2);
                    else if (e.key === "ArrowDown" || e.key === "ArrowUp") next = ((row + 1) % 2) * 2 + col;
                    else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = safeItems.length - 1;
                    if (next !== null && next < safeItems.length) {
                      e.preventDefault();
                      openBtnRefs.current[next]?.focus();
                    }
                  }}
                  className={\`absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/45 \${
                    expandedIndex === null ? "cursor-pointer" : "pointer-events-none"
                  }\`}
                />

                <span
                  ref={(el) => {
                    iconRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-20 inline-flex items-center justify-center transition-colors duration-200"
                  style={{
                    backgroundColor: isExpanded ? "#343434" : isHovered ? "#2E2E2E" : "#252525",
                    color: isExpanded ? "#FAFAFA" : isHovered ? "#E2E2E2" : "#A0A0A0",
                  }}
                >
                  {item.icon}
                </span>

                <button
                  ref={(el) => {
                    closeBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  aria-label={\`Close \${item.title} detail\`}
                  title="Close"
                  disabled={!isExpanded}
                  tabIndex={isExpanded ? 0 : -1}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeCard(idx, e.detail === 0);
                  }}
                  className={\`absolute top-4 right-4 z-30 inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-[#333333] text-[#E5E5E5] opacity-0 transition-colors duration-150 hover:bg-[#3F3F3F] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/50 \${
                    isExpanded ? "pointer-events-auto cursor-pointer" : "pointer-events-none"
                  }\`}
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
                  <span className="text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] text-[#F5F5F5]">
                    {item.title}
                  </span>
                  <span className="mt-[2px] text-[11px] leading-[1.2] font-normal text-[#8E8E8E]">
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
                  <p className="m-0 text-[11.5px] leading-[1.52] font-normal tracking-[-0.01em] text-[#C8C8C8]">
                    {item.body}
                  </p>
                  {item.tags && item.tags.length > 0 ? (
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
}`,
};
