import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless dark Depth Focus Rail horizontal card layout component where only the centered card stays full-scale and brightest while neighboring flanking cards progressively step back in width scale, luminance, Z-depth overlap, and opacity along a continuous 2nd-order spring index coordinate (pos in [0, N-1]), supporting click-to-focus, horizontal pointer drag with velocity projection snap, and roving tabIndex keyboard arrows. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card data/items, icons, reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) what items (title, optional subtitle/meta/icon) to populate inside the rail, and (b) whether selection should be controlled (selectedIndex/onSelect) or manage itself internally. Wait for my go-ahead.

1. Continuous Distance-Driven Spatial Rail (pure borderless tonal depth)
- Render items horizontally stacked inside a centered track (overflow-hidden container) using a single continuous spring index pos (initial center index 2 of 5 so both left and right flanking cards appear at rest):
  - For each item i, let d = i - pos and absD = Math.abs(d):
  - Non-linear X offset: sign(d) * (94 * min(absD, 1) + 72 * max(0, absD - 1)) px (for 118×144 cards, ±94px tucks flanking cards neatly behind the brighter center card while keeping all 3 primary cards inside a ~296px frame).
  - Depth scale: clamp(1 - 0.18 * min(absD, 1) - 0.12 * max(0, absD - 1), 0.64, 1) -> center 1.0, immediate neighbors 0.82, outer 0.70.
  - Opacity falloff: 1 - 0.44 * min(1, absD) within ±1.05, fading smoothly to 0 past absD = 1.70 (pointerEvents disabled when faded).
  - Pure-tonal flat Z-layering (zero borders or inset highlights): dynamically set zIndex = 30 - round(absD * 10) and interpolate surface lightness from #1E1E1E (flanking) up to #2A2A2A (center). Initialize card transforms imperatively inside useLayoutEffect before first paint so stacked cards never flash overlapping at x = 0.

2. 2nd-Order Spring Physics, Pointer Flick & Accessibility
- Drive pos inside a demand-driven rAF loop (stiffness 250, dampingRatio 0.78, dt clamped <= 32ms; stops cleanly when settled).
- Support thresholded pointer drag (> 5px before capture so normal clicks never get swallowed): map horizontal pointer delta to index units with 0.28x edge rubber-banding beyond ends, track filtered velocity, and project flick snap target round(pos + vel * 0.14). Clicking a flanking card focuses it directly; clicking the centered card advances sequentially.
- Use role="radiogroup" + role="radio" cards with aria-checked, roving tabIndex (only active card tabbable), and ArrowLeft / ArrowRight / ArrowUp / ArrowDown / Home / End keyboard support. Under prefers-reduced-motion: reduce, jump pos directly without oscillation.

3. Check
- Clicking or dragging any flanking card smoothly glides it forward in Z-index and luminance to center scale 1.0 while adjacent cards step down to 0.82 behind it with zero overlap jank or edge clipping.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Coffee, Compass, Mountain, Sparkles, Sun } from "lucide-react";

export interface DepthRailItem {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  icon?: React.ReactNode;
}

export interface DepthFocusRailProps {
  /** Cards rendered along the horizontal depth rail. */
  items?: readonly DepthRailItem[];
  /** Controlled active card index; omit to manage selection internally. */
  selectedIndex?: number;
  /** Initial center card index in uncontrolled mode. */
  defaultIndex?: number;
  /** Fired when active card changes. */
  onSelect?: (index: number, item: DepthRailItem) => void;
  /** Card dimensions (px). Default: 118x144. */
  cardWidth?: number;
  cardHeight?: number;
  /** Horizontal distance (px) between center and immediate neighbor. Default: 94. */
  primaryStep?: number;
  className?: string;
}

const DEFAULT_ITEMS: readonly DepthRailItem[] = [
  { id: "kyoto", title: "Kyoto", subtitle: "Autumn route", meta: "4 days", icon: <Compass className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} /> },
  { id: "zermatt", title: "Zermatt", subtitle: "Alpine trail", meta: "3 days", icon: <Mountain className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} /> },
  { id: "lisbon", title: "Lisbon", subtitle: "Coastal tram", meta: "5 days", icon: <Sun className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} /> },
  { id: "copenhagen", title: "Copenhagen", subtitle: "Harbor walk", meta: "3 days", icon: <Coffee className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} /> },
  { id: "reykjavik", title: "Reykjavik", subtitle: "North loop", meta: "6 days", icon: <Sparkles className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} /> },
];

const RAIL_STIFFNESS = 250;
const RAIL_DAMP = 2 * Math.sqrt(RAIL_STIFFNESS) * 0.78;

function clamp(v: number, min: number, max: number) {
  return v < min ? min : v > max ? max : v;
}

export function DepthFocusRail({
  items = DEFAULT_ITEMS,
  selectedIndex,
  defaultIndex = 2,
  onSelect,
  cardWidth = 118,
  cardHeight = 144,
  primaryStep = 94,
  className = "",
}: DepthFocusRailProps) {
  const safeItems = items.length > 0 ? items : DEFAULT_ITEMS;
  const maxIndex = safeItems.length - 1;
  const initial = clamp(selectedIndex ?? defaultIndex, 0, maxIndex);
  const outerStep = Math.round(primaryStep * 0.76);

  const [internalIndex, setInternalIndex] = useState(initial);
  const [reducedMotion, setReducedMotion] = useState(false);

  const activeIndex = clamp(selectedIndex ?? internalIndex, 0, maxIndex);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndexRef = useRef(activeIndex);
  const prevIndexRef = useRef(activeIndex);
  const reducedRef = useRef(reducedMotion);

  const wakeRef = useRef<() => void>(() => {});
  const didDragRef = useRef(false);
  const phys = useRef({ pos: activeIndex, vel: 0 });
  const dragRef = useRef({
    tracking: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startPos: activeIndex,
    lastX: 0,
    lastTs: 0,
    velIdx: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintRail = useCallback(
    (pos: number) => {
      for (let i = 0; i < safeItems.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const d = i - pos;
        const absD = Math.abs(d);
        const sign = d < 0 ? -1 : 1;

        const x = sign * (primaryStep * Math.min(absD, 1) + outerStep * Math.max(0, absD - 1));
        const scale = clamp(1 - 0.18 * Math.min(absD, 1) - 0.12 * Math.max(0, absD - 1), 0.64, 1);
        const visibility =
          absD <= 1.05 ? 1 - 0.44 * Math.min(1, absD) : clamp(0.56 * (1 - (absD - 1.05) / 0.65), 0, 0.56);

        const focusT = Math.max(0, 1 - Math.min(1, absD));
        const lum = Math.round(30 + 12 * focusT);

        el.style.transform = \`translate3d(\${x.toFixed(2)}px, 0, 0) scale(\${scale.toFixed(4)})\`;
        el.style.opacity = visibility.toFixed(3);
        el.style.zIndex = String(30 - Math.round(absD * 10));
        el.style.backgroundColor = \`rgb(\${lum}, \${lum}, \${lum})\`;
        el.style.pointerEvents = visibility > 0.12 ? "auto" : "none";
      }
    },
    [safeItems.length, primaryStep, outerStep]
  );

  useLayoutEffect(() => {
    paintRail(phys.current.pos);
  }, [paintRail]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      phys.current.pos = activeIndexRef.current;
      phys.current.vel = 0;
      paintRail(activeIndexRef.current);
    }
  }, [reducedMotion, paintRail]);

  const selectIndex = useCallback(
    (nextIdx: number, focusCard = false) => {
      const bounded = clamp(nextIdx, 0, maxIndex);
      activeIndexRef.current = bounded;
      if (selectedIndex === undefined) setInternalIndex(bounded);
      onSelect?.(bounded, safeItems[bounded]);

      if (reducedRef.current) {
        phys.current.pos = bounded;
        phys.current.vel = 0;
        paintRail(bounded);
      } else {
        wakeRef.current();
      }

      if (focusCard) {
        requestAnimationFrame(() => cardRefs.current[bounded]?.focus());
      }
    },
    [maxIndex, selectedIndex, onSelect, safeItems, paintRail]
  );

  useEffect(() => {
    const prev = prevIndexRef.current;
    prevIndexRef.current = activeIndex;
    activeIndexRef.current = activeIndex;

    if (prev !== activeIndex) {
      if (reducedRef.current) {
        phys.current.pos = activeIndex;
        phys.current.vel = 0;
        paintRail(activeIndex);
      } else {
        wakeRef.current();
      }
    }
  }, [activeIndex, paintRail]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (dragRef.current.dragging) {
        lastTs = 0;
        return;
      }

      const target = activeIndexRef.current;
      const s = phys.current;

      if (reducedRef.current) {
        s.pos = target;
        s.vel = 0;
        paintRail(target);
        lastTs = 0;
        return;
      }

      s.vel += ((target - s.pos) * RAIL_STIFFNESS - s.vel * RAIL_DAMP) * dt;
      s.pos += s.vel * dt;

      const settled = Math.abs(target - s.pos) < 0.0015 && Math.abs(s.vel) < 0.008;
      if (settled) {
        s.pos = target;
        s.vel = 0;
      }

      paintRail(s.pos);

      if (!settled) {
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
  }, [paintRail]);

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.tracking || d.pointerId !== e.pointerId) return;

      const wasDragging = d.dragging;
      d.tracking = false;
      d.dragging = false;

      if (wasDragging) {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
        const projected = Math.round(phys.current.pos + d.velIdx * 0.14);
        phys.current.vel = clamp(d.velIdx, -6, 6);
        selectIndex(clamp(projected, 0, maxIndex));
        requestAnimationFrame(() => {
          didDragRef.current = false;
        });
      }
    },
    [maxIndex, selectIndex]
  );

  return (
    <div
      role="radiogroup"
      aria-label="Depth focus rail"
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        didDragRef.current = false;
        const now = performance.now();
        dragRef.current = {
          tracking: true,
          dragging: false,
          pointerId: e.pointerId,
          startX: e.clientX,
          startPos: phys.current.pos,
          lastX: e.clientX,
          lastTs: now,
          velIdx: 0,
        };
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d.tracking || d.pointerId !== e.pointerId) return;
        const dx = e.clientX - d.startX;

        if (!d.dragging && Math.abs(dx) > 5) {
          d.dragging = true;
          didDragRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic capture errors
          }
        }
        if (!d.dragging) return;

        const now = performance.now();
        const dtSec = Math.max(0.001, (now - d.lastTs) / 1000);
        const rawPos = d.startPos - dx / primaryStep;
        const dampedPos =
          rawPos < 0
            ? rawPos * 0.28
            : rawPos > maxIndex
              ? maxIndex + (rawPos - maxIndex) * 0.28
              : rawPos;

        const instantVel = (d.lastX - e.clientX) / primaryStep / dtSec;
        d.velIdx = d.velIdx * 0.45 + instantVel * 0.55;
        d.lastX = e.clientX;
        d.lastTs = now;

        phys.current.pos = dampedPos;
        phys.current.vel = 0;
        paintRail(dampedPos);
      }}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      style={{ height: \`\${cardHeight}px\`, touchAction: "pan-y" }}
      className={\`relative flex w-full items-center justify-center overflow-hidden select-none \${className}\`}
    >
      {safeItems.map((item, idx) => {
        const isActive = idx === activeIndex;
        return (
          <button
            key={item.id}
            ref={(el) => {
              cardRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => {
              if (didDragRef.current) return;
              const next = idx === activeIndexRef.current ? (idx + 1) % safeItems.length : idx;
              selectIndex(next);
            }}
            onKeyDown={(e) => {
              let next: number | null = null;
              if (e.key === "ArrowRight" || e.key === "ArrowDown") next = Math.min(maxIndex, activeIndexRef.current + 1);
              else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = Math.max(0, activeIndexRef.current - 1);
              else if (e.key === "Home") next = 0;
              else if (e.key === "End") next = maxIndex;
              if (next !== null) {
                e.preventDefault();
                selectIndex(next, true);
              }
            }}
            style={{ width: \`\${cardWidth}px\`, height: \`\${cardHeight}px\` }}
            className="absolute flex cursor-pointer flex-col justify-between rounded-[16px] p-3 text-left transition-colors duration-200 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/50"
          >
            <div className="flex items-center justify-between gap-2">
              {item.icon ? (
                <span
                  aria-hidden="true"
                  className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] transition-colors duration-200"
                  style={{
                    backgroundColor: isActive ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.04)",
                    color: isActive ? "#FAFAFA" : "#8A8A8A",
                  }}
                >
                  {item.icon}
                </span>
              ) : (
                <span />
              )}
              {item.meta ? (
                <span
                  className="text-[10.5px] leading-none font-medium tabular-nums transition-colors duration-200"
                  style={{ color: isActive ? "#A0A0A0" : "#909090" }}
                >
                  {item.meta}
                </span>
              ) : null}
            </div>

            <div className="flex flex-col gap-[3px]">
              <span
                className="truncate text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] transition-colors duration-200"
                style={{ color: isActive ? "#FAFAFA" : "#C4C4C4" }}
              >
                {item.title}
              </span>
              {item.subtitle ? (
                <span
                  className="truncate text-[11px] leading-[1.25] transition-colors duration-200"
                  style={{ color: isActive ? "#9A9A9A" : "#909090" }}
                >
                  {item.subtitle}
                </span>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}`,
};
