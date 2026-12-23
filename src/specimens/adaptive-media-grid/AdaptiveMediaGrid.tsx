"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type MediaGridCount = 1 | 2 | 3 | 4;

export interface AdaptiveMediaTile {
  id: string;
  label: string;
  /** Optional tile background CSS color (default `#232323`). */
  surface?: string;
  /** Optional accent dot color (default `#E5E5E5`). */
  accent?: string;
  /** Optional photo or artwork URL rendered full-bleed inside the tile. */
  imageUrl?: string;
  /** Accessible alt text when `imageUrl` is provided (defaults to `label`). */
  imageAlt?: string;
  /** Optional custom foreground or visual layer rendered inside the tile. */
  content?: React.ReactNode;
}

export interface AdaptiveMediaGridHandle {
  changeCount: (next: MediaGridCount, announce?: boolean) => void;
  promoteSlotToHero: (slotIndex: number, announce?: boolean) => void;
  reset: () => void;
}

export interface AdaptiveMediaGridProps {
  /** 1 to 4 media tiles rendered across adaptive grid compositions. */
  items?: readonly AdaptiveMediaTile[];
  /** Controlled active tile count (`1..4`). */
  count?: MediaGridCount;
  /** Initial uncontrolled tile count (default `3`, clamped to `items.length`). */
  defaultCount?: MediaGridCount;
  onCountChange?: (count: MediaGridCount) => void;
  /** Fired when a secondary tile is promoted into the primary slot. */
  onHeroSwap?: (tile: AdaptiveMediaTile, previousSlot: number) => void;
  /** Show the compact count selector pill bar beneath the stage (default `true`). */
  showControls?: boolean;
  /** Show the bottom-left accent dot and label inside each tile (default `true`). */
  showLabels?: boolean;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<AdaptiveMediaGridHandle>;
}

interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TilePhysics {
  x: number;
  xVel: number;
  targetX: number;
  y: number;
  yVel: number;
  targetY: number;
  w: number;
  wVel: number;
  targetW: number;
  h: number;
  hVel: number;
  targetH: number;
  scale: number;
  scaleVel: number;
  targetScale: number;
  opacity: number;
  opacityVel: number;
  targetOpacity: number;
  visible: boolean;
}

const DEFAULT_ITEMS: readonly AdaptiveMediaTile[] = [
  { id: "frame-1", label: "Frame 1", surface: "var(--amg-s1)", accent: "var(--amg-a1)" },
  { id: "frame-2", label: "Frame 2", surface: "var(--amg-s2)", accent: "var(--amg-a2)" },
  { id: "frame-3", label: "Frame 3", surface: "var(--amg-s3)", accent: "var(--amg-a3)" },
  { id: "frame-4", label: "Frame 4", surface: "var(--amg-s4)", accent: "var(--amg-a4)" },
];

const DEFAULT_W = 256;
const STAGE_H = 148;
const GRID_GAP = 6;
const COUNTS: readonly MediaGridCount[] = [1, 2, 3, 4];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function getLayoutRects(count: MediaGridCount, width: number, height: number): TileRect[] {
  const w = Math.max(120, width);
  const h = height;
  const g = GRID_GAP;

  if (count === 1) return [{ x: 0, y: 0, w, h }];
  if (count === 2) {
    const halfW = (w - g) * 0.5;
    return [
      { x: 0, y: 0, w: halfW, h },
      { x: halfW + g, y: 0, w: halfW, h },
    ];
  }
  if (count === 3) {
    const heroW = Math.round((w - g) * 0.58);
    const sideW = w - g - heroW;
    const halfH = (h - g) * 0.5;
    return [
      { x: 0, y: 0, w: heroW, h },
      { x: heroW + g, y: 0, w: sideW, h: halfH },
      { x: heroW + g, y: halfH + g, w: sideW, h: halfH },
    ];
  }
  const halfW = (w - g) * 0.5;
  const halfH = (h - g) * 0.5;
  return [
    { x: 0, y: 0, w: halfW, h: halfH },
    { x: halfW + g, y: 0, w: halfW, h: halfH },
    { x: 0, y: halfH + g, w: halfW, h: halfH },
    { x: halfW + g, y: halfH + g, w: halfW, h: halfH },
  ];
}

function createInitialPhysics(
  count: MediaGridCount,
  width: number,
  tileCount: number
): TilePhysics[] {
  const rects = getLayoutRects(count, width, STAGE_H);
  const fallback = getLayoutRects(tileCount as MediaGridCount, width, STAGE_H);

  return Array.from({ length: tileCount }, (_, idx) => {
    const visible = idx < count;
    const r = visible ? rects[idx] : (fallback[idx] ?? rects[0]);
    return {
      x: r.x,
      xVel: 0,
      targetX: r.x,
      y: r.y,
      yVel: 0,
      targetY: r.y,
      w: r.w,
      wVel: 0,
      targetW: r.w,
      h: r.h,
      hVel: 0,
      targetH: r.h,
      scale: visible ? 1 : 0.84,
      scaleVel: 0,
      targetScale: visible ? 1 : 0.84,
      opacity: visible ? 1 : 0,
      opacityVel: 0,
      targetOpacity: visible ? 1 : 0,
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
  const tiles = useMemo(
    () => (items && items.length > 0 ? items.slice(0, 4) : DEFAULT_ITEMS),
    [items]
  );
  const maxCount = tiles.length as MediaGridCount;
  const clampedDefaultCount = clamp(defaultCount, 1, maxCount) as MediaGridCount;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const countBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const countPillRef = useRef<HTMLSpanElement | null>(null);

  const [order, setOrder] = useState<number[]>(() => tiles.map((_, idx) => idx));
  const orderRef = useRef<number[]>(order);
  const [internalCount, setInternalCount] = useState<MediaGridCount>(clampedDefaultCount);
  const count = clamp(
    controlledCount !== undefined ? controlledCount : internalCount,
    1,
    maxCount
  ) as MediaGridCount;

  const [liveStatus, setLiveStatus] = useState("");

  const tilesRef = useRef(tiles);
  const countRef = useRef<MediaGridCount>(count);
  const prevControlledCountRef = useRef(controlledCount);
  const onCountChangeRef = useRef(onCountChange);
  const onHeroSwapRef = useRef(onHeroSwap);
  const prevDisabledRef = useRef(disabled);
  const promotedIdxRef = useRef(-1);
  const stageWidthRef = useRef(DEFAULT_W);

  const physicsRef = useRef<TilePhysics[]>(
    createInitialPhysics(count, DEFAULT_W, tiles.length)
  );
  const pillRef = useRef({ x: 0, xVel: 0, targetX: 0, w: 28, wVel: 0, targetW: 28 });

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  useEffect(() => {
    tilesRef.current = tiles;
    countRef.current = count;
    onCountChangeRef.current = onCountChange;
    onHeroSwapRef.current = onHeroSwap;
  }, [tiles, count, onCountChange, onHeroSwap]);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const paintAll = useCallback(() => {
    const physics = physicsRef.current;
    const total = tilesRef.current.length;
    for (let i = 0; i < total; i++) {
      const p = physics[i];
      const el = tileRefs.current[i];
      if (!el || !p) continue;

      el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${p.scale.toFixed(4)})`;
      el.style.width = `${Math.max(1, p.w).toFixed(2)}px`;
      el.style.height = `${Math.max(1, p.h).toFixed(2)}px`;
      el.style.opacity = clamp(p.opacity, 0, 1).toFixed(3);
      el.style.zIndex = i === promotedIdxRef.current ? "30" : p.visible ? "15" : "5";
    }

    const pl = pillRef.current;
    if (countPillRef.current) {
      countPillRef.current.style.transform = `translate(${pl.x.toFixed(2)}px, 0)`;
      countPillRef.current.style.width = `${Math.max(20, pl.w).toFixed(2)}px`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;

      const physics = physicsRef.current;
      const total = physics.length;
      const pl = pillRef.current;

      if (isReducedMotion()) {
        for (let i = 0; i < total; i++) {
          const p = physics[i];
          p.x = p.targetX;
          p.xVel = 0;
          p.y = p.targetY;
          p.yVel = 0;
          p.w = p.targetW;
          p.wVel = 0;
          p.h = p.targetH;
          p.hVel = 0;
          p.scale = p.targetScale;
          p.scaleVel = 0;
          p.opacity = p.targetOpacity;
          p.opacityVel = 0;
        }
        pl.x = pl.targetX;
        pl.xVel = 0;
        pl.w = pl.targetW;
        pl.wVel = 0;
        promotedIdxRef.current = -1;
        paintAll();
        rafRef.current = 0;
        return;
      }

      let anyMoving = false;

      for (let i = 0; i < total; i++) {
        const p = physics[i];
        [p.x, p.xVel] = stepSpring(p.x, p.xVel, p.targetX, 330, 27, dt);
        [p.y, p.yVel] = stepSpring(p.y, p.yVel, p.targetY, 330, 27, dt);
        [p.w, p.wVel] = stepSpring(p.w, p.wVel, p.targetW, 330, 27, dt);
        [p.h, p.hVel] = stepSpring(p.h, p.hVel, p.targetH, 330, 27, dt);
        [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.targetScale, 360, 26, dt);
        [p.opacity, p.opacityVel] = stepSpring(p.opacity, p.opacityVel, p.targetOpacity, 310, 26, dt);

        const settled =
          Math.abs(p.x - p.targetX) < 0.12 &&
          Math.abs(p.xVel) < 0.6 &&
          Math.abs(p.y - p.targetY) < 0.12 &&
          Math.abs(p.yVel) < 0.6 &&
          Math.abs(p.w - p.targetW) < 0.12 &&
          Math.abs(p.wVel) < 0.6 &&
          Math.abs(p.h - p.targetH) < 0.12 &&
          Math.abs(p.hVel) < 0.6 &&
          Math.abs(p.scale - p.targetScale) < 0.002 &&
          Math.abs(p.scaleVel) < 0.01 &&
          Math.abs(p.opacity - p.targetOpacity) < 0.008 &&
          Math.abs(p.opacityVel) < 0.04;

        if (!settled) {
          anyMoving = true;
        } else {
          p.x = p.targetX;
          p.xVel = 0;
          p.y = p.targetY;
          p.yVel = 0;
          p.w = p.targetW;
          p.wVel = 0;
          p.h = p.targetH;
          p.hVel = 0;
          p.scale = p.targetScale;
          p.scaleVel = 0;
          p.opacity = p.targetOpacity;
          p.opacityVel = 0;
          if (i === promotedIdxRef.current) {
            promotedIdxRef.current = -1;
          }
        }
      }

      [pl.x, pl.xVel] = stepSpring(pl.x, pl.xVel, pl.targetX, 380, 28, dt);
      [pl.w, pl.wVel] = stepSpring(pl.w, pl.wVel, pl.targetW, 380, 28, dt);

      if (
        Math.abs(pl.x - pl.targetX) > 0.1 ||
        Math.abs(pl.xVel) > 0.4 ||
        Math.abs(pl.w - pl.targetW) > 0.1 ||
        Math.abs(pl.wVel) > 0.4
      ) {
        anyMoving = true;
      } else {
        pl.x = pl.targetX;
        pl.xVel = 0;
        pl.w = pl.targetW;
        pl.wVel = 0;
      }

      paintAll();

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const applyLayoutTargets = useCallback((nextCount: MediaGridCount, snapEntering = true) => {
    const w = stageWidthRef.current;
    const total = tilesRef.current.length;
    const clampedNext = clamp(nextCount, 1, total) as MediaGridCount;
    const rects = getLayoutRects(clampedNext, w, STAGE_H);
    const currentOrder = orderRef.current;
    const physics = physicsRef.current;
    const reduced = isReducedMotion();

    for (let slot = 0; slot < total; slot++) {
      const tileIdx = currentOrder[slot];
      const p = physics[tileIdx];
      if (!p) continue;

      if (slot < clampedNext) {
        const r = rects[slot];
        if (!p.visible && snapEntering) {
          p.x = r.x;
          p.xVel = 0;
          p.y = r.y;
          p.yVel = 0;
          p.w = r.w;
          p.wVel = 0;
          p.h = r.h;
          p.hVel = 0;
          p.scale = reduced ? 1 : 0.86;
          p.scaleVel = 0;
          p.opacity = reduced ? 1 : 0;
          p.opacityVel = 0;
        }
        p.visible = true;
        p.targetX = r.x;
        p.targetY = r.y;
        p.targetW = r.w;
        p.targetH = r.h;
        p.targetScale = 1;
        p.targetOpacity = 1;
      } else {
        p.visible = false;
        p.targetScale = 0.86;
        p.targetOpacity = 0;
      }
    }

    const btn = countBtnRefs.current[clampedNext - 1];
    if (btn) {
      pillRef.current.targetX = btn.offsetLeft;
      pillRef.current.targetW = btn.offsetWidth;
    }
  }, []);

  useEffect(() => {
    if (physicsRef.current.length !== tiles.length) {
      const nextOrder = tiles.map((_, idx) => idx);
      orderRef.current = nextOrder;
      setOrder(nextOrder);
      physicsRef.current = createInitialPhysics(countRef.current, stageWidthRef.current, tiles.length);
      applyLayoutTargets(countRef.current, false);
      paintAll();
    }
  }, [tiles, applyLayoutTargets, paintAll]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (el && el.clientWidth > 0) {
      stageWidthRef.current = el.clientWidth;
    }
    const rects = getLayoutRects(countRef.current, stageWidthRef.current, STAGE_H);
    const currentOrder = orderRef.current;
    for (let slot = 0; slot < countRef.current; slot++) {
      const p = physicsRef.current[currentOrder[slot]];
      const r = rects[slot];
      if (p && r) {
        p.x = r.x;
        p.targetX = r.x;
        p.y = r.y;
        p.targetY = r.y;
        p.w = r.w;
        p.targetW = r.w;
        p.h = r.h;
        p.targetH = r.h;
      }
    }
    const btn = countBtnRefs.current[countRef.current - 1];
    if (btn) {
      pillRef.current.x = btn.offsetLeft;
      pillRef.current.targetX = btn.offsetLeft;
      pillRef.current.w = btn.offsetWidth;
      pillRef.current.targetW = btn.offsetWidth;
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && Math.abs(w - stageWidthRef.current) > 0.5) {
        stageWidthRef.current = w;
        applyLayoutTargets(countRef.current, false);
        kickLoop();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [applyLayoutTargets, kickLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const changeCount = useCallback(
    (next: MediaGridCount, announce = true) => {
      const clampedNext = clamp(next, 1, tilesRef.current.length) as MediaGridCount;
      countRef.current = clampedNext;
      if (controlledCount === undefined) setInternalCount(clampedNext);
      applyLayoutTargets(clampedNext, true);
      if (announce) setLiveStatus(`${clampedNext} ${clampedNext === 1 ? "tile" : "tiles"} layout`);
      onCountChangeRef.current?.(clampedNext);
      kickLoop();
    },
    [controlledCount, applyLayoutTargets, kickLoop]
  );

  useEffect(() => {
    if (controlledCount !== undefined && controlledCount !== prevControlledCountRef.current) {
      prevControlledCountRef.current = controlledCount;
      const clamped = clamp(controlledCount, 1, tilesRef.current.length) as MediaGridCount;
      countRef.current = clamped;
      applyLayoutTargets(clamped, true);
      kickLoop();
    }
  }, [controlledCount, applyLayoutTargets, kickLoop]);

  const promoteTileToHero = useCallback(
    (tileIdx: number, announce = true) => {
      const currentOrder = orderRef.current;
      const slot = currentOrder.indexOf(tileIdx);
      if (slot <= 0 || slot >= countRef.current) return;

      const nextOrder = [...currentOrder];
      const prevHero = nextOrder[0];
      nextOrder[0] = tileIdx;
      nextOrder[slot] = prevHero;
      orderRef.current = nextOrder;
      setOrder(nextOrder);

      promotedIdxRef.current = tileIdx;
      applyLayoutTargets(countRef.current, false);
      const promoted = tilesRef.current[tileIdx];
      if (promoted) {
        if (announce) setLiveStatus(`Focused ${promoted.label}`);
        onHeroSwapRef.current?.(promoted, slot);
      }
      kickLoop();
    },
    [applyLayoutTargets, kickLoop]
  );

  const resetGrid = useCallback(() => {
    setLiveStatus("");
    const resetOrder = tilesRef.current.map((_, idx) => idx);
    orderRef.current = resetOrder;
    setOrder(resetOrder);
    changeCount(clampedDefaultCount, false);
  }, [changeCount, clampedDefaultCount]);

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) {
      resetGrid();
    }
  }, [disabled, resetGrid]);

  useImperativeHandle(
    ref,
    () => ({
      changeCount: (next, announce = false) => changeCount(next, announce),
      promoteSlotToHero: (slotIndex: number, announce = false) => {
        const targetIdx = orderRef.current[slotIndex];
        if (targetIdx !== undefined) promoteTileToHero(targetIdx, announce);
      },
      reset: resetGrid,
    }),
    [changeCount, promoteTileToHero, resetGrid]
  );

  const availableCounts = COUNTS.slice(0, maxCount);

  return (
    <div
      className={`relative flex flex-col items-center select-none [--amg-a1:#525252] [--amg-a2:#2563EB] [--amg-a3:#16A34A] [--amg-a4:#B4763E] [--amg-s1:#F0F0F0] [--amg-s2:#E8F0F8] [--amg-s3:#E7F3EC] [--amg-s4:#F3ECE4] dark:[--amg-a1:#E5E5E5] dark:[--amg-a2:#60A5FA] dark:[--amg-a3:#34D399] dark:[--amg-a4:#E2C9B0] dark:[--amg-s1:#232323] dark:[--amg-s2:#1E242B] dark:[--amg-s3:#1D2621] dark:[--amg-s4:#272220] ${className}`}
    >
      <div
        ref={stageRef}
        role="region"
        aria-label={`Adaptive media grid with ${count} ${count === 1 ? "tile" : "tiles"}. Click any secondary tile to swap it into the primary slot.`}
        className="relative h-[148px] w-full"
      >
        {tiles.map((tile, idx) => {
          const slot = order.indexOf(idx);
          const isVisible = slot >= 0 && slot < count;
          const isHero = idx === order[0];
          const canSwap = !disabled && isVisible && count >= 2 && !isHero;
          const surface = tile.surface ?? "var(--amg-s1)";
          const accent = tile.accent ?? "var(--amg-a1)";

          return (
            <button
              key={tile.id}
              ref={(el) => {
                tileRefs.current[idx] = el;
              }}
              type="button"
              disabled={disabled || !isVisible}
              tabIndex={!disabled && isVisible ? 0 : -1}
              aria-hidden={!isVisible || undefined}
              aria-label={
                isHero ? `${tile.label}, primary frame` : `Promote ${tile.label} to primary frame`
              }
              onClick={(e) => {
                e.stopPropagation();
                if (disabled || !isVisible) return;
                if (count >= 2 && !isHero) promoteTileToHero(idx, true);
                else if (count < maxCount) changeCount((count + 1) as MediaGridCount, true);
              }}
              className={`group absolute top-0 left-0 overflow-hidden rounded-[13px] text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/40 motion-reduce:transition-none dark:focus-visible:outline-white/80 ${
                canSwap
                  ? "cursor-pointer"
                  : !disabled && isVisible
                    ? "cursor-default"
                    : "pointer-events-none"
              }`}
              style={{ backgroundColor: surface }}
            >
              {tile.imageUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tile.imageUrl}
                    alt={tile.imageAlt ?? tile.label}
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  />
                  {showLabels ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[36px] bg-gradient-to-t from-black/55 to-transparent"
                    />
                  ) : null}
                </>
              ) : null}

              {tile.content}

              {canSwap ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-150 [@media(hover:hover)]:group-hover:bg-black/[0.04] dark:bg-white/0 dark:[@media(hover:hover)]:group-hover:bg-white/[0.04]"
                />
              ) : null}

              {showLabels ? (
                <span className="pointer-events-none absolute bottom-[8px] left-[9px] inline-flex items-center gap-[5px]">
                  <span className="h-[5px] w-[5px] shrink-0 rounded-full" style={{ backgroundColor: accent }} />
                  <span
                    className={`text-[10.5px] leading-none font-medium tracking-[-0.01em] ${
                      tile.imageUrl ? "text-[#FAFAFA]" : "text-[#141414] dark:text-[#E8E8E8]"
                    }`}
                  >
                    {tile.label}
                  </span>
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {showControls && maxCount > 1 ? (
        <div
          role="tablist"
          aria-label="Number of media frames"
          className="relative mt-[12px] inline-flex items-center gap-[2px] rounded-full bg-[#F2F2F2] p-[3px] dark:bg-[#1B1B1B]"
        >
          <span
            ref={countPillRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2E2E2E] dark:ring-0 dark:shadow-none"
          />
          {availableCounts.map((n, idx) => {
            const isActive = n === count;
            return (
              <button
                key={n}
                ref={(el) => {
                  countBtnRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${n} ${n === 1 ? "frame" : "frames"}`}
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  changeCount(n, true);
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
      ) : null}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
