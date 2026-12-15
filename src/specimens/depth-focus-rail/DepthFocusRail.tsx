"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Coffee, Compass, Mountain, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { capturePointer, clamp, releasePointer, springDamp, stepDt } from "@/lib/motion";

interface RailItem {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  Icon: LucideIcon;
}

const ITEMS: readonly RailItem[] = [
  { id: "kyoto", title: "Kyoto", subtitle: "Autumn route", meta: "4 days", Icon: Compass },
  { id: "zermatt", title: "Zermatt", subtitle: "Alpine trail", meta: "3 days", Icon: Mountain },
  { id: "lisbon", title: "Lisbon", subtitle: "Coastal tram", meta: "5 days", Icon: Sun },
  { id: "copenhagen", title: "Copenhagen", subtitle: "Harbor walk", meta: "3 days", Icon: Coffee },
  { id: "reykjavik", title: "Reykjavik", subtitle: "North loop", meta: "6 days", Icon: Sparkles },
] as const;

const INITIAL_INDEX = 2; // Center card so both left and right flanking cards appear at rest
const CARD_WIDTH = 118;
const CARD_HEIGHT = 144;
const PRIMARY_STEP = 94;
const OUTER_STEP = 72;

const RAIL_STIFFNESS = 250;
const RAIL_DAMP = springDamp(RAIL_STIFFNESS, 0.78);

export function DepthFocusRail({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [activeIndex, setActiveIndex] = useState(INITIAL_INDEX);

  const railRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndexRef = useRef(INITIAL_INDEX);
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);

  const wakeRef = useRef<() => void>(() => {});
  const didDragRef = useRef(false);
  const dragRef = useRef<{
    tracking: boolean;
    dragging: boolean;
    pointerId: number;
    startX: number;
    startPos: number;
    lastX: number;
    lastTs: number;
    velIdx: number;
  }>({
    tracking: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startPos: INITIAL_INDEX,
    lastX: 0,
    lastTs: 0,
    velIdx: 0,
  });

  const phys = useRef({
    pos: INITIAL_INDEX,
    vel: 0,
  });

  const paintRail = useCallback((pos: number) => {
    for (let i = 0; i < ITEMS.length; i++) {
      const el = cardRefs.current[i];
      if (!el) continue;

      const d = i - pos;
      const absD = Math.abs(d);
      const sign = d < 0 ? -1 : 1;

      const x = sign * (PRIMARY_STEP * Math.min(absD, 1) + OUTER_STEP * Math.max(0, absD - 1));
      const scale = clamp(
        1 - 0.18 * Math.min(absD, 1) - 0.12 * Math.max(0, absD - 1),
        0.64,
        1
      );
      const visibility =
        absD <= 1.05 ? 1 - 0.44 * Math.min(1, absD) : clamp(0.56 * (1 - (absD - 1.05) / 0.65), 0, 0.56);

      const focusT = Math.max(0, 1 - Math.min(1, absD));
      const lum = Math.round(30 + 12 * focusT); // #1E1E1E flanking -> #2A2A2A center

      el.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
      el.style.opacity = visibility.toFixed(3);
      el.style.zIndex = String(30 - Math.round(absD * 10));
      el.style.backgroundColor = `rgb(${lum}, ${lum}, ${lum})`;
      el.style.pointerEvents = interactiveRef.current && visibility > 0.12 ? "auto" : "none";
    }
  }, []);

  // Initialize card transforms, opacity, and layering before first paint so cards never flash stacked at x=0
  useLayoutEffect(() => {
    paintRail(phys.current.pos);
  }, [paintRail]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle rail immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      phys.current.pos = activeIndexRef.current;
      phys.current.vel = 0;
      paintRail(activeIndexRef.current);
    }
  }, [reducedMotion, paintRail]);

  // Sync interactivity ref, abort any in-flight drag when disabled, and refresh card pointerEvents
  useEffect(() => {
    interactiveRef.current = interactive;
    if (!interactive) {
      const d = dragRef.current;
      if (d.tracking || d.dragging) {
        if (d.dragging && railRef.current) {
          releasePointer(railRef.current, d.pointerId);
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
  }, [interactive, paintRail]);

  const selectIndex = useCallback(
    (nextIndex: number, focusBtn = false) => {
      const bounded = clamp(nextIndex, 0, ITEMS.length - 1);
      activeIndexRef.current = bounded;
      setActiveIndex(bounded);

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
    [paintRail]
  );

  // Demand-driven 2nd-order rAF spring loop driving continuous horizontal depth rail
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

  // Autonomous gallery choreography: glide calmly left/right around centered card
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        activeIndexRef.current = INITIAL_INDEX;
        setActiveIndex(INITIAL_INDEX);
        phys.current = { pos: INITIAL_INDEX, vel: 0 };
        paintRail(INITIAL_INDEX);
      }
      return;
    }

    const demoOrder = [3, 1, 2];
    let step = 0;
    let timerId: number | null = null;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        selectIndex(demoOrder[step % demoOrder.length]);
        step += 1;
        schedule(1950);
      }, delayMs);
    };

    schedule(680);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, selectIndex, paintRail]);

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.tracking || d.pointerId !== e.pointerId) return;

      const wasDragging = d.dragging;
      d.tracking = false;
      d.dragging = false;

      if (wasDragging) {
        releasePointer(e.currentTarget, e.pointerId);
        const projected = Math.round(phys.current.pos + d.velIdx * 0.14);
        phys.current.vel = clamp(d.velIdx, -6, 6);
        selectIndex(clamp(projected, 0, ITEMS.length - 1));
        requestAnimationFrame(() => {
          didDragRef.current = false;
        });
      }
    },
    [selectIndex]
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden select-none">
      <div
        ref={railRef}
        role="radiogroup"
        aria-label="Curated travel focus rail"
        data-testid="depth-focus-rail"
        data-active-index={activeIndex}
        data-active-id={ITEMS[activeIndex].id}
        onPointerDown={(e) => {
          if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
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
            stopAutoDemo();
            capturePointer(e.currentTarget, e.pointerId);
          }
          if (!d.dragging) return;

          const now = performance.now();
          const dtSec = Math.max(0.001, (now - d.lastTs) / 1000);
          const rawPos = d.startPos - dx / PRIMARY_STEP;
          const minPos = 0;
          const maxPos = ITEMS.length - 1;
          const dampedPos =
            rawPos < minPos
              ? minPos + (rawPos - minPos) * 0.28
              : rawPos > maxPos
                ? maxPos + (rawPos - maxPos) * 0.28
                : rawPos;

          const instantVel = ((d.lastX - e.clientX) / PRIMARY_STEP) / dtSec;
          d.velIdx = d.velIdx * 0.45 + instantVel * 0.55;
          d.lastX = e.clientX;
          d.lastTs = now;

          phys.current.pos = dampedPos;
          phys.current.vel = 0;
          paintRail(dampedPos);
        }}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{ height: `${CARD_HEIGHT}px`, touchAction: "pan-y" }}
        className="relative flex w-full items-center justify-center"
      >
        {ITEMS.map((item, idx) => {
          const isActive = idx === activeIndex;
          const Icon = item.Icon;

          return (
            <button
              key={item.id}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={`${item.title} — ${item.subtitle}, ${item.meta}`}
              data-testid={`depth-rail-card-${item.id}`}
              disabled={!interactive}
              tabIndex={interactive && isActive ? 0 : -1}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                if (didDragRef.current) return;
                stopAutoDemo();
                const targetIdx = idx === activeIndexRef.current ? (idx + 1) % ITEMS.length : idx;
                selectIndex(targetIdx);
              }}
              onKeyDown={(e) => {
                if (!interactive) return;
                let next: number | null = null;
                if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                  next = Math.min(ITEMS.length - 1, activeIndexRef.current + 1);
                } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                  next = Math.max(0, activeIndexRef.current - 1);
                } else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = ITEMS.length - 1;
                if (next !== null) {
                  e.preventDefault();
                  stopAutoDemo();
                  selectIndex(next, true);
                }
              }}
              style={{
                width: `${CARD_WIDTH}px`,
                height: `${CARD_HEIGHT}px`,
              }}
              className={`absolute flex flex-col justify-between rounded-[16px] p-3 text-left transition-colors duration-200 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/50 ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  aria-hidden="true"
                  className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-[8px] transition-colors duration-200"
                  style={{
                    backgroundColor: isActive ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.04)",
                    color: isActive ? "#FAFAFA" : "#8A8A8A",
                  }}
                >
                  <Icon className="h-[13.5px] w-[13.5px]" strokeWidth={1.9} />
                </span>
                <span
                  className="text-[10.5px] leading-none font-medium tabular-nums transition-colors duration-200"
                  style={{ color: isActive ? "#A0A0A0" : "#909090" }}
                >
                  {item.meta}
                </span>
              </div>

              <div className="flex flex-col gap-[3px]">
                <span
                  className="truncate text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] transition-colors duration-200"
                  style={{ color: isActive ? "#FAFAFA" : "#C4C4C4" }}
                >
                  {item.title}
                </span>
                <span
                  className="truncate text-[11px] leading-[1.25] transition-colors duration-200"
                  style={{ color: isActive ? "#9A9A9A" : "#909090" }}
                >
                  {item.subtitle}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
