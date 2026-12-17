"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

type MediaCount = 1 | 2 | 3 | 4;

interface MediaTile {
  id: string;
  label: string;
  surface: string;
  accent: string;
  shape: "arch" | "planes" | "rings" | "horizon";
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

const TILES: readonly MediaTile[] = [
  {
    id: "studio",
    label: "Studio",
    surface: "#232323",
    accent: "#E5E5E5",
    shape: "horizon",
  },
  {
    id: "light",
    label: "Light",
    surface: "#1E242B",
    accent: "#60A5FA",
    shape: "planes",
  },
  {
    id: "form",
    label: "Form",
    surface: "#1D2621",
    accent: "#34D399",
    shape: "arch",
  },
  {
    id: "depth",
    label: "Depth",
    surface: "#272220",
    accent: "#E2C9B0",
    shape: "rings",
  },
];

const DEFAULT_W = 256;
const STAGE_H = 148;
const GRID_GAP = 6;
const COUNTS: readonly MediaCount[] = [1, 2, 3, 4];

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

/**
 * Computes exact pixel geometry for 1 / 2 / 3 (golden asymmetric hero + stacked pair) / 4 (2×2 quad) grids.
 */
function getLayoutRects(count: MediaCount, width: number, height: number): TileRect[] {
  const w = Math.max(120, width);
  const h = height;
  const g = GRID_GAP;

  if (count === 1) {
    return [{ x: 0, y: 0, w, h }];
  }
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

function createInitialPhysics(count: MediaCount, width: number): TilePhysics[] {
  const rects = getLayoutRects(count, width, STAGE_H);
  const fallback = getLayoutRects(4, width, STAGE_H);

  return TILES.map((_, idx) => {
    const visible = idx < count;
    const r = visible ? rects[idx] : fallback[idx];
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

function TileArtwork({ shape, accent }: { shape: MediaTile["shape"]; accent: string }) {
  if (shape === "horizon") {
    return (
      <svg
        viewBox="0 0 160 110"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
      >
        <circle cx="112" cy="36" r="14" fill={accent} fillOpacity="0.16" />
        <path d="M -10 86 Q 54 52 170 78 L 170 120 L -10 120 Z" fill="#FFFFFF" fillOpacity="0.06" />
        <path d="M -10 98 Q 92 68 170 92 L 170 120 L -10 120 Z" fill="#FFFFFF" fillOpacity="0.045" />
      </svg>
    );
  }
  if (shape === "planes") {
    return (
      <svg
        viewBox="0 0 160 110"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
      >
        <path d="M 88 -10 L 170 -10 L 170 120 L 42 120 Z" fill={accent} fillOpacity="0.08" />
        <path d="M 118 -10 L 170 -10 L 170 120 L 82 120 Z" fill={accent} fillOpacity="0.07" />
        <circle cx="44" cy="34" r="6" fill={accent} fillOpacity="0.35" />
      </svg>
    );
  }
  if (shape === "arch") {
    return (
      <svg
        viewBox="0 0 160 110"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
      >
        <path d="M 38 115 V 54 A 42 42 0 0 1 122 54 V 115 Z" fill={accent} fillOpacity="0.1" />
        <path d="M 56 115 V 62 A 24 24 0 0 1 104 62 V 115 Z" fill={accent} fillOpacity="0.09" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 160 110"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
    >
      <circle cx="106" cy="58" r="44" fill={accent} fillOpacity="0.075" />
      <circle cx="106" cy="58" r="24" fill={accent} fillOpacity="0.1" />
      <circle cx="106" cy="58" r="7" fill={accent} fillOpacity="0.28" />
    </svg>
  );
}

export function AdaptiveMediaGrid({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const countBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const countPillRef = useRef<HTMLSpanElement | null>(null);

  // Logical order of tile indices (slot 0 is always the Hero / primary slot)
  const [order, setOrder] = useState<number[]>([0, 1, 2, 3]);
  const orderRef = useRef<number[]>(order);
  const [count, setCount] = useState<MediaCount>(3);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const countRef = useRef<MediaCount>(count);
  const prevInteractiveRef = useRef(interactive);
  const promotedIdxRef = useRef<number>(-1);
  const stageWidthRef = useRef(DEFAULT_W);

  const physicsRef = useRef<TilePhysics[]>(createInitialPhysics(3, DEFAULT_W));
  const pillRef = useRef({
    x: 0,
    xVel: 0,
    targetX: 0,
    w: 28,
    wVel: 0,
    targetW: 28,
  });

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const demoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    countRef.current = count;
  }, [count]);

  const paintAll = useCallback(() => {
    const tiles = physicsRef.current;
    for (let i = 0; i < TILES.length; i++) {
      const p = tiles[i];
      const el = tileRefs.current[i];
      if (!el || !p) continue;

      el.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) scale(${p.scale.toFixed(4)})`;
      el.style.width = `${Math.max(1, p.w).toFixed(2)}px`;
      el.style.height = `${Math.max(1, p.h).toFixed(2)}px`;
      el.style.opacity = clamp(p.opacity, 0, 1).toFixed(3);
      el.style.zIndex =
        i === promotedIdxRef.current ? "30" : p.visible ? "15" : "5";
    }

    const pl = pillRef.current;
    if (countPillRef.current) {
      countPillRef.current.style.transform = `translate3d(${pl.x.toFixed(2)}px, 0, 0)`;
      countPillRef.current.style.width = `${Math.max(20, pl.w).toFixed(2)}px`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;

      const tiles = physicsRef.current;
      const pl = pillRef.current;

      if (reducedRef.current) {
        for (let i = 0; i < TILES.length; i++) {
          const p = tiles[i];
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

      for (let i = 0; i < TILES.length; i++) {
        const p = tiles[i];
        const k = 330;
        const c = 27;

        const nx = stepSpring(p.x, p.xVel, p.targetX, k, c, dt);
        p.x = nx[0];
        p.xVel = nx[1];

        const ny = stepSpring(p.y, p.yVel, p.targetY, k, c, dt);
        p.y = ny[0];
        p.yVel = ny[1];

        const nw = stepSpring(p.w, p.wVel, p.targetW, k, c, dt);
        p.w = nw[0];
        p.wVel = nw[1];

        const nh = stepSpring(p.h, p.hVel, p.targetH, k, c, dt);
        p.h = nh[0];
        p.hVel = nh[1];

        const ns = stepSpring(p.scale, p.scaleVel, p.targetScale, 360, 26, dt);
        p.scale = ns[0];
        p.scaleVel = ns[1];

        const no = stepSpring(p.opacity, p.opacityVel, p.targetOpacity, 310, 26, dt);
        p.opacity = no[0];
        p.opacityVel = no[1];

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

      const px = stepSpring(pl.x, pl.xVel, pl.targetX, 380, 28, dt);
      pl.x = px[0];
      pl.xVel = px[1];
      const pw = stepSpring(pl.w, pl.wVel, pl.targetW, 380, 28, dt);
      pl.w = pw[0];
      pl.wVel = pw[1];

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

  const applyLayoutTargets = useCallback(
    (nextCount: MediaCount, snapEntering = true) => {
      const w = stageWidthRef.current;
      const rects = getLayoutRects(nextCount, w, STAGE_H);
      const order = orderRef.current;
      const tiles = physicsRef.current;

      for (let slot = 0; slot < TILES.length; slot++) {
        const tileIdx = order[slot];
        const p = tiles[tileIdx];
        if (!p) continue;

        const willBeVisible = slot < nextCount;
        if (willBeVisible) {
          const r = rects[slot];
          // Newly entering tiles spawn cleanly at their destination bounds scaled slightly down
          if (!p.visible && snapEntering) {
            p.x = r.x;
            p.xVel = 0;
            p.y = r.y;
            p.yVel = 0;
            p.w = r.w;
            p.wVel = 0;
            p.h = r.h;
            p.hVel = 0;
            p.scale = reducedRef.current ? 1 : 0.86;
            p.scaleVel = 0;
            p.opacity = reducedRef.current ? 1 : 0;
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

      const btn = countBtnRefs.current[nextCount - 1];
      if (btn) {
        pillRef.current.targetX = btn.offsetLeft;
        pillRef.current.targetW = btn.offsetWidth;
      }
    },
    []
  );

  // Measure real stage width & count pill synchronously before first frame
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (el && el.clientWidth > 0) {
      stageWidthRef.current = el.clientWidth;
    }
    const rects = getLayoutRects(countRef.current, stageWidthRef.current, STAGE_H);
    const order = orderRef.current;
    for (let slot = 0; slot < countRef.current; slot++) {
      const p = physicsRef.current[order[slot]];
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

  // Keep layout responsive when stage width changes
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
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const changeCount = useCallback(
    (next: MediaCount, announce = false) => {
      countRef.current = next;
      setCount(next);
      applyLayoutTargets(next, true);
      if (announce) {
        setLiveStatus(`${next} ${next === 1 ? "tile" : "tiles"} layout`);
      }
      kickLoop();
    },
    [applyLayoutTargets, kickLoop]
  );

  const promoteTileToHero = useCallback(
    (tileIdx: number, announce = false) => {
      const order = orderRef.current;
      const slot = order.indexOf(tileIdx);
      if (slot <= 0 || slot >= countRef.current) return;

      const nextOrder = [...order];
      const prevHero = nextOrder[0];
      nextOrder[0] = tileIdx;
      nextOrder[slot] = prevHero;
      orderRef.current = nextOrder;
      setOrder(nextOrder);

      promotedIdxRef.current = tileIdx;
      applyLayoutTargets(countRef.current, false);
      if (announce) {
        setLiveStatus(`Focused ${TILES[tileIdx].label}`);
      }
      kickLoop();
    },
    [applyLayoutTargets, kickLoop]
  );

  // Reset cleanly when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setLiveStatus("");
      const resetOrder = [0, 1, 2, 3];
      orderRef.current = resetOrder;
      setOrder(resetOrder);
      changeCount(3, false);
    }
  }, [interactive, changeCount]);

  // Autonomous showcase: 1 -> 2 -> 3 -> promote tile to hero -> 4 -> 1
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        const resetOrder = [0, 1, 2, 3];
        orderRef.current = resetOrder;
        setOrder(resetOrder);
        changeCount(3, false);
      }
      return;
    }

    let active = true;
    let step = 0;

    const schedule = (waitMs: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }

        const beat = step % 6;
        step += 1;

        if (beat === 0) {
          changeCount(1, false);
          schedule(1050);
        } else if (beat === 1) {
          changeCount(2, false);
          schedule(1150);
        } else if (beat === 2) {
          changeCount(3, false);
          schedule(1150);
        } else if (beat === 3) {
          // Promote bottom-right tile straight into the tall left hero slot!
          const swapTarget = orderRef.current[2];
          promoteTileToHero(swapTarget, false);
          schedule(1250);
        } else if (beat === 4) {
          changeCount(4, false);
          schedule(1350);
        } else {
          changeCount(3, false);
          schedule(1200);
        }
      }, waitMs);
    };

    schedule(860);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl, changeCount, promoteTileToHero]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none">
      {/* Shared-Coordinate Adaptive Media Stage */}
      <div
        ref={stageRef}
        role="region"
        aria-label={`Adaptive media grid with ${count} ${count === 1 ? "tile" : "tiles"}. Click any secondary tile to swap it into the primary slot.`}
        className="relative h-[148px] w-[256px] max-w-full"
      >
        {TILES.map((tile, idx) => {
          const slot = order.indexOf(idx);
          const isVisible = slot < count;
          const isHero = idx === order[0];
          const canSwap = interactive && isVisible && count >= 2 && !isHero;

          return (
            <button
              key={tile.id}
              ref={(el) => {
                tileRefs.current[idx] = el;
              }}
              type="button"
              disabled={!interactive || !isVisible}
              tabIndex={interactive && isVisible ? 0 : -1}
              aria-hidden={!isVisible || undefined}
              aria-label={
                isHero
                  ? `${tile.label}, primary frame`
                  : `Promote ${tile.label} to primary frame`
              }
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive || !isVisible) return;
                stopAutoDemo();
                if (count >= 2 && !isHero) {
                  promoteTileToHero(idx, true);
                } else if (count < 4) {
                  changeCount((count + 1) as MediaCount, true);
                }
              }}
              className={`group absolute top-0 left-0 overflow-hidden rounded-[13px] text-left transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/80 motion-reduce:transition-none ${
                canSwap
                  ? "cursor-pointer"
                  : interactive && isVisible
                    ? "cursor-default"
                    : "pointer-events-none"
              }`}
              style={{ backgroundColor: tile.surface }}
            >
              <TileArtwork shape={tile.shape} accent={tile.accent} />

              {/* Subtle pure-flat hover brighten for swappable secondary tiles */}
              {canSwap ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-white/0 transition-colors duration-150 [@media(hover:hover)]:group-hover:bg-white/[0.04]"
                />
              ) : null}

              {/* Minimal bottom-left label + accent dot */}
              <span className="pointer-events-none absolute bottom-[8px] left-[9px] inline-flex items-center gap-[5px]">
                <span
                  className="h-[5px] w-[5px] shrink-0 rounded-full"
                  style={{ backgroundColor: tile.accent }}
                />
                <span className="text-[10.5px] leading-none font-medium tracking-[-0.01em] text-[#E8E8E8]">
                  {tile.label}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Pure-Flat Count Selector (1 / 2 / 3 / 4) */}
      <div
        role="tablist"
        aria-label="Number of media frames"
        className="relative mt-[12px] inline-flex items-center gap-[2px] rounded-full bg-[#1B1B1B] p-[3px]"
      >
        <span
          ref={countPillRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full bg-[#2E2E2E] will-change-transform"
        />
        {COUNTS.map((n, idx) => {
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
              disabled={!interactive}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                stopAutoDemo();
                changeCount(n, true);
              }}
              className={`relative z-10 h-[24px] w-[30px] rounded-full text-[11px] leading-none font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              } ${
                isActive
                  ? "text-[#FAFAFA]"
                  : "text-[#8A8A8A] [@media(hover:hover)]:hover:text-[#D4D4D4]"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
