import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Adaptive Media Grid layout (X / iMessage photo composer & FaceTime / Zoom call grid feel) where switching between 1, 2, 3, and 4 frames continuously morphs every tile's (x, y, width, height) using shared-coordinate 2nd-order springs rather than reflowing or remounting DOM nodes: 1 frame fills full-bleed, 2 splits evenly 50/50, 3 forms the iconic asymmetric golden composition (58% tall left hero + 2 stacked right tiles), and 4 forms a balanced 2×2 quad grid. Clicking any secondary tile promotes it directly into the primary hero slot with smooth cross-morph choreography, paired with a compact 1/2/3/4 pill selector underneath. Zero external CSS or icon libraries required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing photo gallery / video participant / media attachment data, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind to real image/video media items (passed via prop) or keep built-in abstract preview tiles, and (b) whether clicking a secondary tile should swap it into the hero slot or open a lightbox. Wait for my go-ahead.

1. Shared-Coordinate Media Stage & 4 Golden Compositions (zero borders or drop shadows)
- Stage container (w-[256px] max-w-full, h-[148px], relative, measured live via ResizeObserver, GRID_GAP = 6px):
  - All 4 tiles stay stably mounted (position: absolute; top: 0; left: 0; rounded-[13px]) with matte dark architectural tones (#232323 Studio, #1E242B Light, #1D2621 Form, #272220 Depth), subtle geometric SVG artwork, and a quiet bottom-left accent dot + label (#E8E8E8).
  - Exact layout targets:
    - count = 1: full bleed [0, 0, W, H]
    - count = 2: 50/50 vertical split
    - count = 3: 58% tall left hero + 42% right column split vertically into 2 tiles
    - count = 4: equal 2×2 quad grid
- Compact count selector bar below (mt-[12px], rounded-full bg-[#1B1B1B] p-[3px]) with 4 tabs (1 / 2 / 3 / 4) and an imperative sliding pure-flat active pill (bg-[#2E2E2E], x & width driven by 2nd-order spring k=380 c=28).

2. Interruptible Shared-Bounds Spring Physics & Hero Swap Accessibility
- Single demand-driven rAF loop drives every tile's x, y, width, height (k=330, c=27), scale (k=360, c=26), and opacity (k=310, c=26), plus the count selector pill (k=380, c=28; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative geometry synchronously in useLayoutEffect with zero JSX inline style conflicts.
- Entering tiles spawn at their exact destination bounds scaled 0.86 / opacity 0 and spring cleanly into full view while existing tiles smoothly glide aside; exiting tiles fade and scale down (zIndex 5) as remaining tiles expand across the vacated space.
- Clicking any visible secondary tile (slot > 0 when count >= 2) swaps its logical slot with slot 0 and temporarily elevates zIndex to 30 until settled so it crosses cleanly in front of the old hero.
- Keyboard & a11y: hidden tiles receive tabIndex=-1 and aria-hidden, count bar uses role="tablist"/role="tab", dedicated sr-only role="status" aria-live="polite" announces layout and focus changes, and prefers-reduced-motion snaps instantly.

3. Check
- Switching across 1 / 2 / 3 / 4 smoothly morphs all existing tiles into the new composition without remounting or jumping; clicking either right-hand tile in 3-tile mode springs it cleanly into the tall left hero slot while the previous hero shrinks into the vacated slot.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export type MediaGridCount = 1 | 2 | 3 | 4;

export interface AdaptiveMediaGridProps {
  defaultCount?: MediaGridCount;
  onCountChange?: (count: MediaGridCount) => void;
  className?: string;
}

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
  { id: "studio", label: "Studio", surface: "#232323", accent: "#E5E5E5", shape: "horizon" },
  { id: "light", label: "Light", surface: "#1E242B", accent: "#60A5FA", shape: "planes" },
  { id: "form", label: "Form", surface: "#1D2621", accent: "#34D399", shape: "arch" },
  { id: "depth", label: "Depth", surface: "#272220", accent: "#E2C9B0", shape: "rings" },
];

const DEFAULT_W = 256;
const STAGE_H = 148;
const GRID_GAP = 6;
const COUNTS: readonly MediaGridCount[] = [1, 2, 3, 4];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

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

function createInitialPhysics(count: MediaGridCount, width: number): TilePhysics[] {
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
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
        <circle cx="112" cy="36" r="14" fill={accent} fillOpacity="0.16" />
        <path d="M -10 86 Q 54 52 170 78 L 170 120 L -10 120 Z" fill="#FFFFFF" fillOpacity="0.06" />
        <path d="M -10 98 Q 92 68 170 92 L 170 120 L -10 120 Z" fill="#FFFFFF" fillOpacity="0.045" />
      </svg>
    );
  }
  if (shape === "planes") {
    return (
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
        <path d="M 88 -10 L 170 -10 L 170 120 L 42 120 Z" fill={accent} fillOpacity="0.08" />
        <path d="M 118 -10 L 170 -10 L 170 120 L 82 120 Z" fill={accent} fillOpacity="0.07" />
        <circle cx="44" cy="34" r="6" fill={accent} fillOpacity="0.35" />
      </svg>
    );
  }
  if (shape === "arch") {
    return (
      <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
        <path d="M 38 115 V 54 A 42 42 0 0 1 122 54 V 115 Z" fill={accent} fillOpacity="0.1" />
        <path d="M 56 115 V 62 A 24 24 0 0 1 104 62 V 115 Z" fill={accent} fillOpacity="0.09" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-90">
      <circle cx="106" cy="58" r="44" fill={accent} fillOpacity="0.075" />
      <circle cx="106" cy="58" r="24" fill={accent} fillOpacity="0.1" />
      <circle cx="106" cy="58" r="7" fill={accent} fillOpacity="0.28" />
    </svg>
  );
}

export function AdaptiveMediaGrid({
  defaultCount = 3,
  onCountChange,
  className = "",
}: AdaptiveMediaGridProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const countBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const countPillRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [order, setOrder] = useState<number[]>([0, 1, 2, 3]);
  const [count, setCount] = useState<MediaGridCount>(defaultCount);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const orderRef = useRef<number[]>(order);
  const countRef = useRef<MediaGridCount>(count);
  const promotedIdxRef = useRef<number>(-1);
  const stageWidthRef = useRef(DEFAULT_W);

  const physicsRef = useRef<TilePhysics[]>(createInitialPhysics(defaultCount, DEFAULT_W));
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

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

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

      el.style.transform = \`translate3d(\${p.x.toFixed(2)}px, \${p.y.toFixed(2)}px, 0) scale(\${p.scale.toFixed(4)})\`;
      el.style.width = \`\${Math.max(1, p.w).toFixed(2)}px\`;
      el.style.height = \`\${Math.max(1, p.h).toFixed(2)}px\`;
      el.style.opacity = clamp(p.opacity, 0, 1).toFixed(3);
      el.style.zIndex = i === promotedIdxRef.current ? "30" : p.visible ? "15" : "5";
    }

    const pl = pillRef.current;
    if (countPillRef.current) {
      countPillRef.current.style.transform = \`translate3d(\${pl.x.toFixed(2)}px, 0, 0)\`;
      countPillRef.current.style.width = \`\${Math.max(20, pl.w).toFixed(2)}px\`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt =
        lastTimeRef.current === 0 ? 1 / 60 : Math.min((now - lastTimeRef.current) / 1000, 0.032);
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
        const nx = stepSpring(p.x, p.xVel, p.targetX, 330, 27, dt);
        p.x = nx[0];
        p.xVel = nx[1];

        const ny = stepSpring(p.y, p.yVel, p.targetY, 330, 27, dt);
        p.y = ny[0];
        p.yVel = ny[1];

        const nw = stepSpring(p.w, p.wVel, p.targetW, 330, 27, dt);
        p.w = nw[0];
        p.wVel = nw[1];

        const nh = stepSpring(p.h, p.hVel, p.targetH, 330, 27, dt);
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
          if (i === promotedIdxRef.current) promotedIdxRef.current = -1;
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

  const applyLayoutTargets = useCallback((nextCount: MediaGridCount, snapEntering = true) => {
    const rects = getLayoutRects(nextCount, stageWidthRef.current, STAGE_H);
    const curOrder = orderRef.current;
    const tiles = physicsRef.current;

    for (let slot = 0; slot < TILES.length; slot++) {
      const tileIdx = curOrder[slot];
      const p = tiles[tileIdx];
      if (!p) continue;

      const willBeVisible = slot < nextCount;
      if (willBeVisible) {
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
  }, []);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (el && el.clientWidth > 0) stageWidthRef.current = el.clientWidth;
    const rects = getLayoutRects(countRef.current, stageWidthRef.current, STAGE_H);
    const curOrder = orderRef.current;
    for (let slot = 0; slot < countRef.current; slot++) {
      const p = physicsRef.current[curOrder[slot]];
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
    (next: MediaGridCount) => {
      countRef.current = next;
      setCount(next);
      applyLayoutTargets(next, true);
      setLiveStatus(\`\${next} \${next === 1 ? "tile" : "tiles"} layout\`);
      onCountChange?.(next);
      kickLoop();
    },
    [applyLayoutTargets, kickLoop, onCountChange]
  );

  const promoteTileToHero = useCallback(
    (tileIdx: number) => {
      const curOrder = orderRef.current;
      const slot = curOrder.indexOf(tileIdx);
      if (slot <= 0 || slot >= countRef.current) return;

      const nextOrder = [...curOrder];
      const prevHero = nextOrder[0];
      nextOrder[0] = tileIdx;
      nextOrder[slot] = prevHero;
      orderRef.current = nextOrder;
      setOrder(nextOrder);

      promotedIdxRef.current = tileIdx;
      applyLayoutTargets(countRef.current, false);
      setLiveStatus(\`Focused \${TILES[tileIdx].label}\`);
      kickLoop();
    },
    [applyLayoutTargets, kickLoop]
  );

  return (
    <div className={\`relative inline-flex flex-col items-center select-none \${className}\`}>
      <div
        ref={stageRef}
        role="region"
        aria-label={\`Adaptive media grid with \${count} \${count === 1 ? "tile" : "tiles"}. Click any secondary tile to swap it into the primary slot.\`}
        className="relative h-[148px] w-[256px] max-w-full"
      >
        {TILES.map((tile, idx) => {
          const slot = order.indexOf(idx);
          const isVisible = slot < count;
          const isHero = idx === order[0];
          const canSwap = isVisible && count >= 2 && !isHero;

          return (
            <button
              key={tile.id}
              ref={(el) => {
                tileRefs.current[idx] = el;
              }}
              type="button"
              disabled={!isVisible}
              tabIndex={isVisible ? 0 : -1}
              aria-hidden={!isVisible || undefined}
              aria-label={
                isHero
                  ? \`\${tile.label}, primary frame\`
                  : \`Promote \${tile.label} to primary frame\`
              }
              onClick={() => {
                if (!isVisible) return;
                if (count >= 2 && !isHero) promoteTileToHero(idx);
                else if (count < 4) changeCount((count + 1) as MediaGridCount);
              }}
              className={\`group absolute top-0 left-0 overflow-hidden rounded-[13px] text-left transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/80 motion-reduce:transition-none \${
                canSwap ? "cursor-pointer" : isVisible ? "cursor-default" : "pointer-events-none"
              }\`}
              style={{ backgroundColor: tile.surface }}
            >
              <TileArtwork shape={tile.shape} accent={tile.accent} />

              {canSwap ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-white/0 transition-colors duration-150 [@media(hover:hover)]:group-hover:bg-white/[0.04]"
                />
              ) : null}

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
              aria-label={\`\${n} \${n === 1 ? "frame" : "frames"}\`}
              onClick={() => changeCount(n)}
              className={\`relative z-10 h-[24px] w-[30px] cursor-pointer rounded-full text-[11px] leading-none font-medium tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
                isActive
                  ? "text-[#FAFAFA]"
                  : "text-[#8A8A8A] [@media(hover:hover)]:hover:text-[#D4D4D4]"
              }\`}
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
`,
};
