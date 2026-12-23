"use client";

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
  disabled?: boolean;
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

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

export function DepthFocusRail({
  items = DEFAULT_ITEMS,
  selectedIndex,
  defaultIndex = 2,
  onSelect,
  cardWidth = 118,
  cardHeight = 144,
  primaryStep = 94,
  disabled = false,
  className = "",
}: DepthFocusRailProps) {
  const safeItems = items.length > 0 ? items : DEFAULT_ITEMS;
  const maxIndex = safeItems.length - 1;
  const initial = clamp(selectedIndex ?? defaultIndex, 0, maxIndex);
  const outerStep = primaryStep === 94 ? 72 : Math.round(primaryStep * 0.76);

  const [internalIndex, setInternalIndex] = useState(initial);
  const [reducedMotion, setReducedMotion] = useState(false);

  const activeIndex = clamp(selectedIndex ?? internalIndex, 0, maxIndex);
  const railRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndexRef = useRef(activeIndex);
  const prevIndexRef = useRef(activeIndex);
  const disabledRef = useRef(disabled);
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
        const scale = clamp(
          1 - 0.18 * Math.min(absD, 1) - 0.12 * Math.max(0, absD - 1),
          0.64,
          1
        );
        const visibility =
          absD <= 1.05
            ? 1 - 0.44 * Math.min(1, absD)
            : clamp(0.56 * (1 - (absD - 1.05) / 0.65), 0, 0.56);

        const focusT = Math.max(0, 1 - Math.min(1, absD));
        const focusPct = (focusT * 100).toFixed(1);

        el.style.transform = `translate(${x.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        el.style.opacity = visibility.toFixed(3);
        el.style.zIndex = String(30 - Math.round(absD * 10));
        el.style.backgroundColor = `color-mix(in srgb, var(--rail-card-focus) ${focusPct}%, var(--rail-card-idle))`;
        el.style.pointerEvents = !disabledRef.current && visibility > 0.12 ? "auto" : "none";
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

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      const d = dragRef.current;
      if (d.tracking || d.dragging) {
        if (d.dragging && railRef.current) {
          try {
            if (railRef.current.hasPointerCapture(d.pointerId)) {
              railRef.current.releasePointerCapture(d.pointerId);
            }
          } catch {}
        }
        d.tracking = false;
        d.dragging = false;
        d.pointerId = -1;
        didDragRef.current = false;
        if (reducedRef.current) {
          phys.current.pos = activeIndexRef.current;
          phys.current.vel = 0;
        } else {
          wakeRef.current();
        }
      }
    }
    paintRail(phys.current.pos);
  }, [disabled, paintRail]);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
    if (prevIndexRef.current !== activeIndex) {
      prevIndexRef.current = activeIndex;
      if (reducedRef.current) {
        phys.current.pos = activeIndex;
        phys.current.vel = 0;
        paintRail(activeIndex);
      } else {
        wakeRef.current();
      }
    }
  }, [activeIndex, paintRail]);

  const selectIndex = useCallback(
    (nextIndex: number, focusBtn = false) => {
      if (disabledRef.current) return;
      const bounded = clamp(nextIndex, 0, maxIndex);
      activeIndexRef.current = bounded;
      prevIndexRef.current = bounded;
      if (selectedIndex === undefined) setInternalIndex(bounded);
      onSelect?.(bounded, safeItems[bounded]);

      if (reducedRef.current) {
        phys.current.pos = bounded;
        phys.current.vel = 0;
        paintRail(bounded);
      } else {
        wakeRef.current();
      }

      if (focusBtn) {
        requestAnimationFrame(() => cardRefs.current[bounded]?.focus());
      }
    },
    [maxIndex, selectedIndex, onSelect, safeItems, paintRail]
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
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
        } catch {}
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
      ref={railRef}
      role="radiogroup"
      aria-label="Curated travel focus rail"
      data-testid="depth-focus-rail"
      data-active-index={activeIndex}
      data-active-id={safeItems[activeIndex]?.id}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        didDragRef.current = false;
        dragRef.current = {
          tracking: true,
          dragging: false,
          pointerId: e.pointerId,
          startX: e.clientX,
          startPos: phys.current.pos,
          lastX: e.clientX,
          lastTs: performance.now(),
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
          } catch {}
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
      style={{ height: `${cardHeight}px`, touchAction: "pan-y" }}
      className={`relative flex w-full items-center justify-center overflow-hidden select-none [--rail-card-focus:#E6E6E6] [--rail-card-idle:#F3F3F3] dark:[--rail-card-focus:#2A2A2A] dark:[--rail-card-idle:#1E1E1E] ${className}`}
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
            aria-label={
              item.subtitle || item.meta
                ? `${item.title} — ${[item.subtitle, item.meta].filter(Boolean).join(", ")}`
                : item.title
            }
            data-testid={`depth-rail-card-${item.id}`}
            disabled={disabled}
            tabIndex={!disabled && isActive ? 0 : -1}
            onClick={(e) => {
              if (disabled) return;
              e.stopPropagation();
              if (didDragRef.current) return;
              const next = idx === activeIndexRef.current ? (idx + 1) % safeItems.length : idx;
              selectIndex(next);
            }}
            onKeyDown={(e) => {
              if (disabled) return;
              let next: number | null = null;
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                next = Math.min(maxIndex, activeIndexRef.current + 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                next = Math.max(0, activeIndexRef.current - 1);
              } else if (e.key === "Home") next = 0;
              else if (e.key === "End") next = maxIndex;
              if (next !== null) {
                e.preventDefault();
                selectIndex(next, true);
              }
            }}
            style={{ width: `${cardWidth}px`, height: `${cardHeight}px` }}
            className={`absolute flex flex-col justify-between rounded-[16px] p-3 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/50 ${
              disabled ? "pointer-events-none" : "cursor-pointer"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              {item.icon ? (
                <span
                  aria-hidden="true"
                  className={`inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] transition-colors duration-200 ${
                    isActive
                      ? "bg-black/[0.07] text-[#141414] dark:bg-white/[0.08] dark:text-[#FAFAFA]"
                      : "bg-black/[0.04] text-[#666666] dark:bg-white/[0.04] dark:text-[#8A8A8A]"
                  }`}
                >
                  {item.icon}
                </span>
              ) : (
                <span />
              )}
              {item.meta ? (
                <span
                  className={`text-[10.5px] leading-none font-medium tabular-nums transition-colors duration-200 ${
                    isActive ? "text-[#595959] dark:text-[#A0A0A0]" : "text-[#737373] dark:text-[#909090]"
                  }`}
                >
                  {item.meta}
                </span>
              ) : null}
            </div>

            <div className="flex flex-col gap-[3px]">
              <span
                className={`truncate text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] transition-colors duration-200 ${
                  isActive ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#333333] dark:text-[#C4C4C4]"
                }`}
              >
                {item.title}
              </span>
              {item.subtitle ? (
                <span
                  className={`truncate text-[11px] leading-[1.25] transition-colors duration-200 ${
                    isActive ? "text-[#636363] dark:text-[#9A9A9A]" : "text-[#737373] dark:text-[#909090]"
                  }`}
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
}
