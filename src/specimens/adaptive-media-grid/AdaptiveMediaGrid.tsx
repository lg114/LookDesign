"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";

export type MediaGridCount = 1 | 2 | 3 | 4;

export interface AdaptiveMediaTile {
  id: string;
  label: string;
  surface?: string;
  accent?: string;
  imageUrl?: string;
  imageAlt?: string;
  content?: React.ReactNode;
}

export interface AdaptiveMediaGridHandle {
  changeCount: (next: MediaGridCount, announce?: boolean) => void;
  promoteSlotToHero: (slotIndex: number, announce?: boolean) => void;
  reset: () => void;
}

export interface AdaptiveMediaGridProps {
  items?: readonly AdaptiveMediaTile[];
  count?: MediaGridCount;
  defaultCount?: MediaGridCount;
  onCountChange?: (count: MediaGridCount) => void;
  onHeroSwap?: (tile: AdaptiveMediaTile, previousSlot: number) => void;
  showControls?: boolean;
  showLabels?: boolean;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<AdaptiveMediaGridHandle>;
}

interface Spring {
  v: number;
  vel: number;
  t: number;
}

interface TilePhysics {
  x: Spring;
  y: Spring;
  w: Spring;
  h: Spring;
  scale: Spring;
  opacity: Spring;
  visible: boolean;
}

const DEFAULT_ITEMS: readonly AdaptiveMediaTile[] = [
  { id: "frame-1", label: "Frame 1", surface: "var(--amg-s1)", accent: "var(--amg-a1)" },
  { id: "frame-2", label: "Frame 2", surface: "var(--amg-s2)", accent: "var(--amg-a2)" },
  { id: "frame-3", label: "Frame 3", surface: "var(--amg-s3)", accent: "var(--amg-a3)" },
  { id: "frame-4", label: "Frame 4", surface: "var(--amg-s4)", accent: "var(--amg-a4)" },
];

const DEFAULT_W = 256, STAGE_H = 148, GRID_GAP = 6;
const COUNTS: readonly MediaGridCount[] = [1, 2, 3, 4];
const THEME_VARS =
  "[--amg-a1:#525252] [--amg-a2:#2563EB] [--amg-a3:#16A34A] [--amg-a4:#B4763E] [--amg-s1:#F0F0F0] [--amg-s2:#E8F0F8] [--amg-s3:#E7F3EC] [--amg-s4:#F3ECE4] dark:[--amg-a1:#E5E5E5] dark:[--amg-a2:#60A5FA] dark:[--amg-a3:#34D399] dark:[--amg-a4:#E2C9B0] dark:[--amg-s1:#232323] dark:[--amg-s2:#1E242B] dark:[--amg-s3:#1D2621] dark:[--amg-s4:#272220]";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const mkSp = (v: number): Spring => ({ v, vel: 0, t: v });
const snapSp = (sp: Spring, val = sp.t) => { sp.v = sp.t = val; sp.vel = 0; };
const isReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function stepSp(sp: Spring, k: number, c: number, dt: number, epsV: number, epsVel: number): boolean {
  sp.vel += ((sp.t - sp.v) * k - sp.vel * c) * dt;
  sp.v += sp.vel * dt;
  if (Math.abs(sp.v - sp.t) < epsV && Math.abs(sp.vel) < epsVel) {
    sp.v = sp.t;
    sp.vel = 0;
    return false;
  }
  return true;
}

function getLayoutRects(count: MediaGridCount, width: number, height: number) {
  const w = Math.max(120, width);
  const g = GRID_GAP;
  if (count === 1) return [{ x: 0, y: 0, w, h: height }];
  if (count === 2) {
    const hw = (w - g) * 0.5;
    return [{ x: 0, y: 0, w: hw, h: height }, { x: hw + g, y: 0, w: hw, h: height }];
  }
  const hh = (height - g) * 0.5;
  if (count === 3) {
    const heroW = Math.round((w - g) * 0.58);
    const sideW = w - g - heroW;
    return [
      { x: 0, y: 0, w: heroW, h: height },
      { x: heroW + g, y: 0, w: sideW, h: hh },
      { x: heroW + g, y: hh + g, w: sideW, h: hh },
    ];
  }
  const hw = (w - g) * 0.5;
  return [
    { x: 0, y: 0, w: hw, h: hh },
    { x: hw + g, y: 0, w: hw, h: hh },
    { x: 0, y: hh + g, w: hw, h: hh },
    { x: hw + g, y: hh + g, w: hw, h: hh },
  ];
}

function createInitialPhysics(count: MediaGridCount, width: number, tileCount: number): TilePhysics[] {
  const rects = getLayoutRects(count, width, STAGE_H);
  const fallback = getLayoutRects(tileCount as MediaGridCount, width, STAGE_H);
  return Array.from({ length: tileCount }, (_, idx) => {
    const visible = idx < count;
    const r = visible ? rects[idx] : (fallback[idx] ?? rects[0]);
    return {
      x: mkSp(r.x), y: mkSp(r.y), w: mkSp(r.w), h: mkSp(r.h),
      scale: mkSp(visible ? 1 : 0.84),
      opacity: mkSp(visible ? 1 : 0),
      visible,
    };
  });
}

export function AdaptiveMediaGrid({
  items,
  count: controlledCount,
  defaultCount = 3,
  onCountChange,
  onHeroSwap,
  showControls = true,
  showLabels = true,
  disabled = false,
  className = "w-[256px] max-w-full",
  ref,
}: AdaptiveMediaGridProps) {
  const tiles = useMemo(() => (items && items.length > 0 ? items.slice(0, 4) : DEFAULT_ITEMS), [items]);
  const maxCount = tiles.length as MediaGridCount;
  const clampedDefault = clamp(defaultCount, 1, maxCount) as MediaGridCount;

  const [order, setOrder] = useState<number[]>(() => tiles.map((_, i) => i));
  const [internalCount, setInternalCount] = useState<MediaGridCount>(clampedDefault);
  const [liveStatus, setLiveStatus] = useState("");
  const count = clamp(controlledCount ?? internalCount, 1, maxCount) as MediaGridCount;

  const dom = useRef({
    stage: null as HTMLDivElement | null,
    tiles: [] as Array<HTMLButtonElement | null>,
    countBtns: [] as Array<HTMLButtonElement | null>,
    countPill: null as HTMLSpanElement | null,
  });

  const rt = useRef({
    tiles,
    order,
    count,
    prevControlled: controlledCount,
    prevDisabled: disabled,
    onCountChange,
    onHeroSwap,
    promotedIdx: -1,
    stageWidth: DEFAULT_W,
    physics: createInitialPhysics(count, DEFAULT_W, tiles.length),
    pillX: mkSp(0),
    pillW: mkSp(28),
    rafId: 0,
    lastTime: 0,
  });

  useEffect(() => {
    const s = rt.current;
    s.tiles = tiles;
    s.count = count;
    s.onCountChange = onCountChange;
    s.onHeroSwap = onHeroSwap;
  }, [tiles, count, onCountChange, onHeroSwap]);

  const paintAll = useCallback(() => {
    const s = rt.current;
    for (let i = 0; i < s.tiles.length; i++) {
      const p = s.physics[i];
      const el = dom.current.tiles[i];
      if (!el || !p) continue;
      el.style.transform = `translate(${p.x.v.toFixed(2)}px, ${p.y.v.toFixed(2)}px) scale(${p.scale.v.toFixed(4)})`;
      el.style.width = `${Math.max(1, p.w.v).toFixed(2)}px`;
      el.style.height = `${Math.max(1, p.h.v).toFixed(2)}px`;
      el.style.opacity = clamp(p.opacity.v, 0, 1).toFixed(3);
      el.style.zIndex = i === s.promotedIdx ? "30" : p.visible ? "15" : "5";
    }
    if (dom.current.countPill) {
      dom.current.countPill.style.transform = `translate(${s.pillX.v.toFixed(2)}px, 0)`;
      dom.current.countPill.style.width = `${Math.max(20, s.pillW.v).toFixed(2)}px`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const s = rt.current;
    if (s.rafId !== 0) return;
    s.lastTime = 0;

    const tick = (now: number) => {
      const dt = s.lastTime ? Math.min(0.032, (now - s.lastTime) / 1000) : 0.016;
      s.lastTime = now;

      if (isReducedMotion()) {
        for (const p of s.physics) {
          snapSp(p.x); snapSp(p.y); snapSp(p.w); snapSp(p.h); snapSp(p.scale); snapSp(p.opacity);
        }
        snapSp(s.pillX); snapSp(s.pillW);
        s.promotedIdx = -1;
        paintAll();
        s.rafId = 0;
        return;
      }

      let anyMoving = false;
      for (let i = 0; i < s.physics.length; i++) {
        const p = s.physics[i];
        const m =
          Number(stepSp(p.x, 330, 27, dt, 0.12, 0.6)) |
          Number(stepSp(p.y, 330, 27, dt, 0.12, 0.6)) |
          Number(stepSp(p.w, 330, 27, dt, 0.12, 0.6)) |
          Number(stepSp(p.h, 330, 27, dt, 0.12, 0.6)) |
          Number(stepSp(p.scale, 360, 26, dt, 0.002, 0.01)) |
          Number(stepSp(p.opacity, 310, 26, dt, 0.008, 0.04));
        if (m) anyMoving = true;
        else if (i === s.promotedIdx) s.promotedIdx = -1;
      }

      const pm = Number(stepSp(s.pillX, 380, 28, dt, 0.1, 0.4)) | Number(stepSp(s.pillW, 380, 28, dt, 0.1, 0.4));
      if (pm) anyMoving = true;

      paintAll();
      if (!anyMoving) { s.rafId = 0; return; }
      s.rafId = window.requestAnimationFrame(tick);
    };

    s.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const applyLayoutTargets = useCallback((nextCount: MediaGridCount, snapEntering = true) => {
    const s = rt.current;
    const total = s.tiles.length;
    const clampedNext = clamp(nextCount, 1, total) as MediaGridCount;
    const rects = getLayoutRects(clampedNext, s.stageWidth, STAGE_H);
    const reduced = isReducedMotion();

    for (let slot = 0; slot < total; slot++) {
      const p = s.physics[s.order[slot]];
      if (!p) continue;
      if (slot < clampedNext) {
        const r = rects[slot];
        if (!p.visible && snapEntering) {
          snapSp(p.x, r.x); snapSp(p.y, r.y); snapSp(p.w, r.w); snapSp(p.h, r.h);
          snapSp(p.scale, reduced ? 1 : 0.86);
          snapSp(p.opacity, reduced ? 1 : 0);
        }
        p.visible = true;
        p.x.t = r.x; p.y.t = r.y; p.w.t = r.w; p.h.t = r.h;
        p.scale.t = 1; p.opacity.t = 1;
      } else {
        p.visible = false;
        p.scale.t = 0.86;
        p.opacity.t = 0;
      }
    }

    const btn = dom.current.countBtns[clampedNext - 1];
    if (btn && btn.offsetWidth > 0) {
      s.pillX.t = btn.offsetLeft;
      s.pillW.t = btn.offsetWidth;
    }
  }, []);

  useEffect(() => {
    const s = rt.current;
    if (s.physics.length !== tiles.length) {
      const nextOrder = tiles.map((_, i) => i);
      s.order = nextOrder;
      setOrder(nextOrder);
      s.physics = createInitialPhysics(s.count, s.stageWidth, tiles.length);
      applyLayoutTargets(s.count, false);
      paintAll();
    }
  }, [tiles, applyLayoutTargets, paintAll]);

  useLayoutEffect(() => {
    const s = rt.current;
    if (dom.current.stage && dom.current.stage.clientWidth > 0) {
      s.stageWidth = dom.current.stage.clientWidth;
    }
    const rects = getLayoutRects(s.count, s.stageWidth, STAGE_H);
    for (let slot = 0; slot < s.count; slot++) {
      const p = s.physics[s.order[slot]];
      const r = rects[slot];
      if (p && r) { snapSp(p.x, r.x); snapSp(p.y, r.y); snapSp(p.w, r.w); snapSp(p.h, r.h); }
    }
    const btn = dom.current.countBtns[s.count - 1];
    if (btn && btn.offsetWidth > 0) {
      snapSp(s.pillX, btn.offsetLeft);
      snapSp(s.pillW, btn.offsetWidth);
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = dom.current.stage;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0 && Math.abs(w - rt.current.stageWidth) > 0.5) {
        rt.current.stageWidth = w;
        applyLayoutTargets(rt.current.count, false);
        kickLoop();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [applyLayoutTargets, kickLoop]);

  useEffect(() => {
    const s = rt.current;
    return () => {
      if (s.rafId !== 0) { window.cancelAnimationFrame(s.rafId); s.rafId = 0; }
    };
  }, []);

  const changeCount = useCallback(
    (next: MediaGridCount, announce = true) => {
      const s = rt.current;
      const clampedNext = clamp(next, 1, s.tiles.length) as MediaGridCount;
      s.count = clampedNext;
      if (controlledCount === undefined) setInternalCount(clampedNext);
      applyLayoutTargets(clampedNext, true);
      if (announce) setLiveStatus(`${clampedNext} ${clampedNext === 1 ? "tile" : "tiles"} layout`);
      s.onCountChange?.(clampedNext);
      kickLoop();
    },
    [controlledCount, applyLayoutTargets, kickLoop]
  );

  useEffect(() => {
    if (controlledCount !== undefined && controlledCount !== rt.current.prevControlled) {
      rt.current.prevControlled = controlledCount;
      const clamped = clamp(controlledCount, 1, rt.current.tiles.length) as MediaGridCount;
      rt.current.count = clamped;
      applyLayoutTargets(clamped, true);
      kickLoop();
    }
  }, [controlledCount, applyLayoutTargets, kickLoop]);

  const promoteTileToHero = useCallback(
    (tileIdx: number, announce = true) => {
      const s = rt.current;
      const slot = s.order.indexOf(tileIdx);
      if (slot <= 0 || slot >= s.count) return;
      const nextOrder = [...s.order];
      nextOrder[slot] = nextOrder[0];
      nextOrder[0] = tileIdx;
      s.order = nextOrder;
      setOrder(nextOrder);
      s.promotedIdx = tileIdx;
      applyLayoutTargets(s.count, false);
      const promoted = s.tiles[tileIdx];
      if (promoted) {
        if (announce) setLiveStatus(`Focused ${promoted.label}`);
        s.onHeroSwap?.(promoted, slot);
      }
      kickLoop();
    },
    [applyLayoutTargets, kickLoop]
  );

  const resetGrid = useCallback(() => {
    setLiveStatus("");
    const resetOrder = rt.current.tiles.map((_, i) => i);
    rt.current.order = resetOrder;
    setOrder(resetOrder);
    changeCount(clampedDefault, false);
  }, [changeCount, clampedDefault]);

  useEffect(() => {
    const wasDisabled = rt.current.prevDisabled;
    rt.current.prevDisabled = disabled;
    if (!wasDisabled && disabled) resetGrid();
  }, [disabled, resetGrid]);

  useImperativeHandle(
    ref,
    () => ({
      changeCount: (next, announce = false) => changeCount(next, announce),
      promoteSlotToHero: (slotIndex: number, announce = false) => {
        const targetIdx = rt.current.order[slotIndex];
        if (targetIdx !== undefined) promoteTileToHero(targetIdx, announce);
      },
      reset: resetGrid,
    }),
    [changeCount, promoteTileToHero, resetGrid]
  );

  return (
    <div className={`relative flex flex-col items-center select-none ${THEME_VARS} ${className}`}>
      <div
        ref={(el) => { dom.current.stage = el; }}
        role="region"
        aria-label={`Adaptive media grid with ${count} ${count === 1 ? "tile" : "tiles"}. Click any secondary tile to swap it into the primary slot.`}
        className="relative h-[148px] w-full"
      >
        {tiles.map((tile, idx) => {
          const slot = order.indexOf(idx);
          const isVisible = slot >= 0 && slot < count;
          const isHero = idx === order[0];
          const canSwap = !disabled && isVisible && count >= 2 && !isHero;

          return (
            <button
              key={tile.id}
              ref={(el) => { dom.current.tiles[idx] = el; }}
              type="button"
              disabled={disabled || !isVisible}
              tabIndex={!disabled && isVisible ? 0 : -1}
              aria-hidden={!isVisible || undefined}
              aria-label={isHero ? `${tile.label}, primary frame` : `Promote ${tile.label} to primary frame`}
              onClick={(e) => {
                e.stopPropagation();
                if (disabled || !isVisible) return;
                if (count >= 2 && !isHero) promoteTileToHero(idx, true);
                else if (count < maxCount) changeCount((count + 1) as MediaGridCount, true);
              }}
              className={`group absolute top-0 left-0 overflow-hidden rounded-[13px] text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/40 motion-reduce:transition-none dark:focus-visible:outline-white/80 ${
                canSwap ? "cursor-pointer" : !disabled && isVisible ? "cursor-default" : "pointer-events-none"
              }`}
              style={{ backgroundColor: tile.surface ?? "var(--amg-s1)" }}
            >
              {tile.imageUrl && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tile.imageUrl} alt={tile.imageAlt ?? tile.label} draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
                  {showLabels && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[36px] bg-gradient-to-t from-black/55 to-transparent" />}
                </>
              )}
              {tile.content}
              {canSwap && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-150 [@media(hover:hover)]:group-hover:bg-black/[0.04] dark:bg-white/0 dark:[@media(hover:hover)]:group-hover:bg-white/[0.04]" />
              )}
              {showLabels && (
                <span className="pointer-events-none absolute bottom-[8px] left-[9px] inline-flex items-center gap-[5px]">
                  <span className="h-[5px] w-[5px] shrink-0 rounded-full" style={{ backgroundColor: tile.accent ?? "var(--amg-a1)" }} />
                  <span className={`text-[10.5px] leading-none font-medium tracking-[-0.01em] ${tile.imageUrl ? "text-[#FAFAFA]" : "text-[#141414] dark:text-[#E8E8E8]"}`}>
                    {tile.label}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {showControls && maxCount > 1 && (
        <div
          role="tablist"
          aria-label="Number of media frames"
          className="relative mt-[12px] inline-flex items-center gap-[2px] rounded-full bg-[#F2F2F2] p-[3px] dark:bg-[#1B1B1B]"
        >
          <span
            ref={(el) => { dom.current.countPill = el; }}
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2E2E2E] dark:ring-0 dark:shadow-none"
          />
          {COUNTS.slice(0, maxCount).map((n, idx) => {
            const isActive = n === count;
            return (
              <button
                key={n}
                ref={(el) => { dom.current.countBtns[idx] = el; }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${n} ${n === 1 ? "frame" : "frames"}`}
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!disabled) changeCount(n, true);
                }}
                className={`relative z-10 h-[24px] w-[30px] rounded-full text-[11px] leading-none font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:focus-visible:outline-white/75 ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                } ${
                  isActive
                    ? "text-[#141414] dark:text-[#FAFAFA]"
                    : "text-[#666666] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#8A8A8A] dark:[@media(hover:hover)]:hover:text-[#D4D4D4]"
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      )}

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
