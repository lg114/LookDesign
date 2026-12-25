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
  items?: readonly DepthRailItem[];
  selectedIndex?: number;
  defaultIndex?: number;
  onSelect?: (index: number, item: DepthRailItem) => void;
  cardWidth?: number;
  cardHeight?: number;
  primaryStep?: number;
  disabled?: boolean;
  className?: string;
}

const ic = "h-[13.5px] w-[13.5px]";
const DEFAULT_ITEMS: readonly DepthRailItem[] = [
  { id: "kyoto", title: "Kyoto", subtitle: "Autumn route", meta: "4 days", icon: <Compass className={ic} strokeWidth={1.9} /> },
  { id: "zermatt", title: "Zermatt", subtitle: "Alpine trail", meta: "3 days", icon: <Mountain className={ic} strokeWidth={1.9} /> },
  { id: "lisbon", title: "Lisbon", subtitle: "Coastal tram", meta: "5 days", icon: <Sun className={ic} strokeWidth={1.9} /> },
  { id: "copenhagen", title: "Copenhagen", subtitle: "Harbor walk", meta: "3 days", icon: <Coffee className={ic} strokeWidth={1.9} /> },
  { id: "reykjavik", title: "Reykjavik", subtitle: "North loop", meta: "6 days", icon: <Sparkles className={ic} strokeWidth={1.9} /> },
];

const RAIL_K = 250, RAIL_D = 2 * Math.sqrt(RAIL_K) * 0.78;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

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
  const outerStep = primaryStep === 94 ? 72 : Math.round(primaryStep * 0.76);

  const [internalIndex, setInternalIndex] = useState(() => clamp(selectedIndex ?? defaultIndex, 0, maxIndex));
  const activeIndex = clamp(selectedIndex ?? internalIndex, 0, maxIndex);

  const railRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const rt = useRef({
    pos: activeIndex, vel: 0, active: activeIndex, prev: activeIndex,
    disabled, reduced: false, didDrag: false, wake: () => {},
    drag: { tracking: false, dragging: false, pointerId: -1, startX: 0, startPos: activeIndex, lastX: 0, lastTs: 0, velIdx: 0 },
  });

  const paintRail = useCallback(
    (pos: number) => {
      for (let i = 0; i < safeItems.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const d = i - pos, absD = Math.abs(d);
        const x = (d < 0 ? -1 : 1) * (primaryStep * Math.min(absD, 1) + outerStep * Math.max(0, absD - 1));
        const scale = clamp(1 - 0.18 * Math.min(absD, 1) - 0.12 * Math.max(0, absD - 1), 0.64, 1);
        const vis = absD <= 1.05 ? 1 - 0.44 * Math.min(1, absD) : clamp(0.56 * (1 - (absD - 1.05) / 0.65), 0, 0.56);
        const focusPct = (Math.max(0, 1 - Math.min(1, absD)) * 100).toFixed(1);

        el.style.transform = `translate(${x.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        el.style.opacity = vis.toFixed(3);
        el.style.zIndex = String(30 - Math.round(absD * 10));
        el.style.backgroundColor = `color-mix(in srgb, var(--rail-card-focus) ${focusPct}%, var(--rail-card-idle))`;
        el.style.pointerEvents = !rt.current.disabled && vis > 0.12 ? "auto" : "none";
      }
    },
    [safeItems.length, primaryStep, outerStep]
  );

  const settleOrWake = useCallback(() => {
    const s = rt.current;
    if (s.reduced) { s.pos = s.active; s.vel = 0; paintRail(s.active); }
    else s.wake();
  }, [paintRail]);

  useLayoutEffect(() => { paintRail(rt.current.pos); }, [paintRail]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { rt.current.reduced = mq.matches; if (mq.matches) settleOrWake(); };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [settleOrWake]);

  useEffect(() => {
    const s = rt.current;
    s.disabled = disabled;
    if (disabled && (s.drag.tracking || s.drag.dragging)) {
      if (s.drag.dragging && railRef.current) {
        try { if (railRef.current.hasPointerCapture(s.drag.pointerId)) railRef.current.releasePointerCapture(s.drag.pointerId); } catch {}
      }
      s.drag.tracking = s.drag.dragging = false; s.drag.pointerId = -1; s.didDrag = false;
      settleOrWake();
    }
    paintRail(s.pos);
  }, [disabled, paintRail, settleOrWake]);

  useEffect(() => {
    rt.current.active = activeIndex;
    if (rt.current.prev !== activeIndex) { rt.current.prev = activeIndex; settleOrWake(); }
  }, [activeIndex, settleOrWake]);

  const selectIndex = useCallback(
    (nextIndex: number, focusBtn = false) => {
      if (rt.current.disabled) return;
      const bounded = clamp(nextIndex, 0, maxIndex);
      rt.current.active = rt.current.prev = bounded;
      if (selectedIndex === undefined) setInternalIndex(bounded);
      onSelect?.(bounded, safeItems[bounded]);
      settleOrWake();
      if (focusBtn) requestAnimationFrame(() => cardRefs.current[bounded]?.focus());
    },
    [maxIndex, selectedIndex, onSelect, safeItems, settleOrWake]
  );

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const s = rt.current;
      if (s.drag.dragging) { lastTs = 0; return; }
      if (s.reduced) { s.pos = s.active; s.vel = 0; paintRail(s.active); lastTs = 0; return; }

      s.vel += ((s.active - s.pos) * RAIL_K - s.vel * RAIL_D) * dt;
      s.pos += s.vel * dt;
      const settled = Math.abs(s.active - s.pos) < 0.0015 && Math.abs(s.vel) < 0.008;
      if (settled) { s.pos = s.active; s.vel = 0; }
      paintRail(s.pos);
      if (!settled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const state = rt.current;
    state.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { state.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [paintRail]);

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = rt.current.drag;
      if (!d.tracking || d.pointerId !== e.pointerId) return;
      const wasDragging = d.dragging;
      d.tracking = d.dragging = false;
      if (wasDragging) {
        try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
        rt.current.vel = clamp(d.velIdx, -6, 6);
        selectIndex(clamp(Math.round(rt.current.pos + d.velIdx * 0.14), 0, maxIndex));
        requestAnimationFrame(() => { rt.current.didDrag = false; });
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
        rt.current.didDrag = false;
        rt.current.drag = {
          tracking: true, dragging: false, pointerId: e.pointerId,
          startX: e.clientX, startPos: rt.current.pos, lastX: e.clientX, lastTs: performance.now(), velIdx: 0,
        };
      }}
      onPointerMove={(e) => {
        const d = rt.current.drag;
        if (!d.tracking || d.pointerId !== e.pointerId) return;
        const dx = e.clientX - d.startX;
        if (!d.dragging && Math.abs(dx) > 5) {
          d.dragging = rt.current.didDrag = true;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        }
        if (!d.dragging) return;

        const now = performance.now(), dtSec = Math.max(0.001, (now - d.lastTs) / 1000);
        const rawPos = d.startPos - dx / primaryStep;
        const damped = rawPos < 0 ? rawPos * 0.28 : rawPos > maxIndex ? maxIndex + (rawPos - maxIndex) * 0.28 : rawPos;
        d.velIdx = d.velIdx * 0.45 + ((d.lastX - e.clientX) / primaryStep / dtSec) * 0.55;
        d.lastX = e.clientX; d.lastTs = now;
        rt.current.pos = damped; rt.current.vel = 0;
        paintRail(damped);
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
            ref={(el) => { cardRefs.current[idx] = el; }}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={item.subtitle || item.meta ? `${item.title} — ${[item.subtitle, item.meta].filter(Boolean).join(", ")}` : item.title}
            data-testid={`depth-rail-card-${item.id}`}
            disabled={disabled}
            tabIndex={!disabled && isActive ? 0 : -1}
            onClick={(e) => {
              if (disabled) return;
              e.stopPropagation();
              if (!rt.current.didDrag) selectIndex(idx === rt.current.active ? (idx + 1) % safeItems.length : idx);
            }}
            onKeyDown={(e) => {
              if (disabled) return;
              const keys: Record<string, number> = {
                ArrowRight: Math.min(maxIndex, rt.current.active + 1), ArrowDown: Math.min(maxIndex, rt.current.active + 1),
                ArrowLeft: Math.max(0, rt.current.active - 1), ArrowUp: Math.max(0, rt.current.active - 1),
                Home: 0, End: maxIndex,
              };
              if (e.key in keys) { e.preventDefault(); selectIndex(keys[e.key], true); }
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
                    isActive ? "bg-black/[0.07] text-[#141414] dark:bg-white/[0.08] dark:text-[#FAFAFA]" : "bg-black/[0.04] text-[#666666] dark:bg-white/[0.04] dark:text-[#8A8A8A]"
                  }`}
                >
                  {item.icon}
                </span>
              ) : <span />}
              {item.meta && (
                <span className={`text-[10.5px] leading-none font-medium tabular-nums transition-colors duration-200 ${isActive ? "text-[#595959] dark:text-[#A0A0A0]" : "text-[#737373] dark:text-[#909090]"}`}>
                  {item.meta}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-[3px]">
              <span className={`truncate text-[13px] leading-[1.2] font-semibold tracking-[-0.015em] transition-colors duration-200 ${isActive ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#333333] dark:text-[#C4C4C4]"}`}>
                {item.title}
              </span>
              {item.subtitle && (
                <span className={`truncate text-[11px] leading-[1.25] transition-colors duration-200 ${isActive ? "text-[#636363] dark:text-[#9A9A9A]" : "text-[#737373] dark:text-[#909090]"}`}>
                  {item.subtitle}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
