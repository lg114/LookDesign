import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless dark View Mode Morph layout component where 4 items smoothly transform across three spatial formations — List (4 horizontal rows), Grid (2×2 tiles), and Focus (1 large left hero card + 3 compact stacked right cards) — driving both outer card bounds (x, y, width, height, radius) and inner shared elements (icon badge, title/subtitle block, and hero-only detail rows) via synchronized 2nd-order rAF springs with zero numeric clutter, zero text distortion, and zero parent reflow. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card/collection data, icon library, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the 3 built-in formations (List, 2×2 Grid, and 1+3 Focus) or limit to List ↔ Grid, and (b) whether view mode and focused item should be controlled (mode/onModeChange) or managed internally. Wait for my go-ahead.

1. Three Spatial Formations inside a Fixed Stage (260×162px) with Narrow-Container Scaling
- Top header bar (h-[28px] mb-[8px]): left live mode · focused-item indicator (e.g. List · Tokens, Grid · Motion, Focus · Layout — no numeric count), right segmented switcher (bg-[#191919], p-[3px], rounded-[9px]) with 3 icon buttons (w-[26px] h-[22px], lightweight title tooltips "List view" / "Grid view" / "Focus view") and a spring-animated active pill thumb (bg-[#2B2B2B], rounded-[6px], stiffness 430, dampingRatio 0.82).
- Fixed-bounds stage (relative h-[162px] w-[260px]) with 4 absolute-positioned card buttons so cards never trigger parent reflow or stretch text/radii during aspect-ratio changes, wrapped in a ResizeObserver proportional scaling fallback (scale clamped 0.6..1 only when container width < 260px, staying crisp 1:1 at normal card widths):
  - List (4×1): x=0, y=slot*42, w=260, h=36, r=11; icon 22×22 at (8, 7), text at (39, 5).
  - Grid (2×2): x=(slot%2)*134, y=floor(slot/2)*85, w=126, h=77, r=13; icon 24×24 at (11, 10), text at (11, 41).
  - Focus (1+3): promoted hero (slot 0) takes x=0, y=0, w=132, h=162, r=14 with icon 28×28 at (12, 12), text at (12, 52), and detail spec footer fading in; slots 1..3 stack at x=140, y=(slot-1)*56, w=120, h=50, r=11 with icon 22×22 at (9, 14), text at (38, 12).
- Clear focus hierarchy in dark monochrome: unselected cards sit recessed at #1A1A1A (subtle inset hairline rgba(255,255,255,0.025)), while the focused card lifts to #262626 (#292929 in Focus hero) with a crisp 1px inner hairline + top catchlight, brighter icon badge (#343434/#383838), and elevated title/subtitle contrast (WCAG AA >= 4.5:1 text, >= 3:1 icons).

2. Cascaded 2nd-Order Spring Engine & Shared-Element Choreography
- Drive outer card bounds (x, y, w, h) with per-slot cascaded stiffness [370, 342, 318, 296] (dampingRatio 0.81) so cards peel out and settle organically, while radius and inner shared elements (ix, iy, isize, tx, ty, heroOp) track at stiffness 400 (dampingRatio 0.84) inside one demand-driven rAF loop (dt clamped <= 32ms; stops completely when settled).
- Clicking any card sets focus and updates the header status immediately; in Focus mode, clicking a right-column compact card swaps it into the left hero slot via live shared-element morphing.
- Use role="group" + native <button type="button" aria-pressed={isActive} title="..."> on the segmented mode switcher (since it rearranges the same collection rather than switching tabpanels), and listbox/option with roving tabIndex + arrow keys on cards. Snap immediately under prefers-reduced-motion: reduce.

3. Check
- Switching between List, Grid, and Focus continuously glides every card and its internal icon and title/subtitle along smooth spring trajectories with clear selection feedback, zero text stretching or clipping (even in narrow containers), and zero layout jitter.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Compass, Layers, LayoutGrid, List, PanelLeft, SlidersHorizontal, Sparkles } from "lucide-react";

export type ViewMorphMode = "list" | "grid" | "focus";

export interface ViewMorphItem {
  id: string;
  title: string;
  subtitle: string;
  specLabel?: string;
  specValue?: string;
  specSubLabel?: string;
  specSubValue?: string;
  icon?: React.ReactNode;
}

export interface ViewModeMorphProps {
  /** Four items to morph across List, Grid, and Focus formations. */
  items?: readonly ViewMorphItem[];
  /** Controlled active view mode; omit to manage internally. */
  mode?: ViewMorphMode;
  /** Initial view mode in uncontrolled mode. */
  defaultMode?: ViewMorphMode;
  /** Fired when the user changes view mode. */
  onModeChange?: (mode: ViewMorphMode) => void;
  /** Initial focused item index. */
  defaultFocusedIndex?: number;
  className?: string;
}

const DEFAULT_ITEMS: readonly ViewMorphItem[] = [
  {
    id: "tokens",
    title: "Tokens",
    subtitle: "Color & type",
    specLabel: "Palette",
    specValue: "Neutral",
    specSubLabel: "Scale",
    specSubValue: "4 steps",
    icon: <Layers className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" />,
  },
  {
    id: "motion",
    title: "Motion",
    subtitle: "Spring curve",
    specLabel: "Model",
    specValue: "2nd-order",
    specSubLabel: "Damping",
    specSubValue: "0.80",
    icon: <Sparkles className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" />,
  },
  {
    id: "layout",
    title: "Layout",
    subtitle: "Spatial grid",
    specLabel: "Engine",
    specValue: "Shared",
    specSubLabel: "Reflow",
    specSubValue: "0 ms",
    icon: <Compass className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" />,
  },
  {
    id: "surface",
    title: "Surface",
    subtitle: "Tonal depth",
    specLabel: "Contrast",
    specValue: "Borderless",
    specSubLabel: "Layer",
    specSubValue: "GPU",
    icon: <SlidersHorizontal className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" />,
  },
];

const MODES: readonly { id: ViewMorphMode; label: string; icon: React.ReactNode }[] = [
  { id: "list", label: "List", icon: <List className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" /> },
  { id: "grid", label: "Grid", icon: <LayoutGrid className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" /> },
  { id: "focus", label: "Focus", icon: <PanelLeft className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" /> },
];

const STAGE_W = 260;
const STAGE_H = 162;
const TOTAL_H = 28 + 8 + STAGE_H;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const springDamp = (k: number, zeta: number) => 2 * Math.sqrt(k) * zeta;

const CARD_STIFFNESS = [370, 342, 318, 296] as const;
const CARD_ZETA = 0.81;
const CARD_DAMP = CARD_STIFFNESS.map((k) => springDamp(k, CARD_ZETA));
const FALLBACK_OUTER_K = 320;
const FALLBACK_OUTER_DAMP = springDamp(FALLBACK_OUTER_K, CARD_ZETA);
const INNER_K = 400;
const INNER_DAMP = springDamp(INNER_K, 0.84);
const PILL_K = 430;
const PILL_DAMP = springDamp(PILL_K, 0.82);

interface CardPose {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  ix: number;
  iy: number;
  isize: number;
  tx: number;
  ty: number;
  heroOp: number;
}

type PoseKey = keyof CardPose;

interface SpringChannel {
  pos: number;
  vel: number;
}

type CardSpring = Record<PoseKey, SpringChannel>;

const OUTER_KEYS: readonly PoseKey[] = ["x", "y", "w", "h"];
const INNER_KEYS: readonly PoseKey[] = ["ix", "iy", "isize", "tx", "ty"];
const POSE_KEYS: readonly PoseKey[] = [...OUTER_KEYS, "r", ...INNER_KEYS, "heroOp"];

function getSlotIndex(itemIndex: number, count: number, mode: ViewMorphMode, focusedIndex: number): number {
  if (mode !== "focus") return itemIndex;
  if (itemIndex === focusedIndex) return 0;
  let rank = 1;
  for (let i = 0; i < count; i++) {
    if (i === focusedIndex) continue;
    if (i === itemIndex) return rank;
    rank++;
  }
  return itemIndex;
}

function getTargetPose(mode: ViewMorphMode, slot: number): CardPose {
  if (mode === "list") {
    return {
      x: 0,
      y: slot * 42,
      w: STAGE_W,
      h: 36,
      r: 11,
      ix: 8,
      iy: 7,
      isize: 22,
      tx: 39,
      ty: 5,
      heroOp: 0,
    };
  }
  if (mode === "grid") {
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    return {
      x: col * 134,
      y: row * 85,
      w: 126,
      h: 77,
      r: 13,
      ix: 11,
      iy: 10,
      isize: 24,
      tx: 11,
      ty: 41,
      heroOp: 0,
    };
  }
  if (slot === 0) {
    return {
      x: 0,
      y: 0,
      w: 132,
      h: STAGE_H,
      r: 14,
      ix: 12,
      iy: 12,
      isize: 28,
      tx: 12,
      ty: 52,
      heroOp: 1,
    };
  }
  const stackIdx = slot - 1;
  return {
    x: 140,
    y: stackIdx * 56,
    w: 120,
    h: 50,
    r: 11,
    ix: 9,
    iy: 14,
    isize: 22,
    tx: 38,
    ty: 12,
    heroOp: 0,
  };
}

function makeSpring(p: CardPose): CardSpring {
  return {
    x: { pos: p.x, vel: 0 },
    y: { pos: p.y, vel: 0 },
    w: { pos: p.w, vel: 0 },
    h: { pos: p.h, vel: 0 },
    r: { pos: p.r, vel: 0 },
    ix: { pos: p.ix, vel: 0 },
    iy: { pos: p.iy, vel: 0 },
    isize: { pos: p.isize, vel: 0 },
    tx: { pos: p.tx, vel: 0 },
    ty: { pos: p.ty, vel: 0 },
    heroOp: { pos: p.heroOp, vel: 0 },
  };
}

function snapSpring(s: CardSpring, p: CardPose) {
  for (const key of POSE_KEYS) {
    s[key].pos = p[key];
    s[key].vel = 0;
  }
}

function stepChannel(
  ch: SpringChannel,
  target: number,
  k: number,
  damp: number,
  dt: number,
  posEps = 0.08,
  velEps = 0.4
): boolean {
  const nextVel = ch.vel + ((target - ch.pos) * k - ch.vel * damp) * dt;
  const nextPos = ch.pos + nextVel * dt;
  if (Math.abs(target - nextPos) < posEps && Math.abs(nextVel) < velEps) {
    ch.pos = target;
    ch.vel = 0;
    return true;
  }
  ch.pos = nextPos;
  ch.vel = nextVel;
  return false;
}

function stepCardSpring(
  s: CardSpring,
  t: CardPose,
  outerK: number,
  outerDamp: number,
  dt: number
): boolean {
  let settled = true;
  for (const key of OUTER_KEYS) {
    if (!stepChannel(s[key], t[key], outerK, outerDamp, dt)) settled = false;
  }
  if (!stepChannel(s.r, t.r, INNER_K, INNER_DAMP, dt, 0.04, 0.2)) settled = false;
  for (const key of INNER_KEYS) {
    if (!stepChannel(s[key], t[key], INNER_K, INNER_DAMP, dt)) settled = false;
  }
  if (!stepChannel(s.heroOp, t.heroOp, INNER_K, INNER_DAMP, dt, 0.005, 0.04)) {
    settled = false;
  }
  return settled;
}

export function ViewModeMorph({
  items = DEFAULT_ITEMS,
  mode: controlledMode,
  defaultMode = "list",
  onModeChange,
  defaultFocusedIndex = 0,
  className = "",
}: ViewModeMorphProps) {
  const safeItems = items.slice(0, 4);
  const [internalMode, setInternalMode] = useState<ViewMorphMode>(defaultMode);
  const activeMode = controlledMode ?? internalMode;
  const [focusedIndex, setFocusedIndex] = useState(() =>
    clamp(defaultFocusedIndex, 0, Math.max(0, safeItems.length - 1))
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stageScale, setStageScale] = useState(1);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<ViewMorphMode>(activeMode);
  const focusedRef = useRef(focusedIndex);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const modeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heroRefs = useRef<(HTMLDivElement | null)[]>([]);

  const initialPillX = Math.max(0, MODES.findIndex((m) => m.id === activeMode)) * 26;
  const pillPhys = useRef({ pos: initialPillX, vel: 0, target: initialPillX });
  const cardSprings = useRef<CardSpring[]>(
    safeItems.map((_, idx) =>
      makeSpring(getTargetPose(activeMode, getSlotIndex(idx, safeItems.length, activeMode, focusedIndex)))
    )
  );
  const targetsRef = useRef<CardPose[]>(
    safeItems.map((_, idx) =>
      getTargetPose(activeMode, getSlotIndex(idx, safeItems.length, activeMode, focusedIndex))
    )
  );
  const wakeRef = useRef<() => void>(() => {});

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
      const next = Math.round(clamp(w / STAGE_W, 0.6, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintCard = useCallback((idx: number, s: CardSpring) => {
    const cardEl = cardBtnRefs.current[idx];
    if (cardEl) {
      cardEl.style.transform = \`translate3d(\${s.x.pos.toFixed(2)}px, \${s.y.pos.toFixed(2)}px, 0)\`;
      cardEl.style.width = \`\${Math.max(24, s.w.pos).toFixed(2)}px\`;
      cardEl.style.height = \`\${Math.max(24, s.h.pos).toFixed(2)}px\`;
      cardEl.style.borderRadius = \`\${s.r.pos.toFixed(2)}px\`;
    }
    const iconEl = iconRefs.current[idx];
    if (iconEl) {
      const size = Math.max(18, s.isize.pos);
      iconEl.style.transform = \`translate3d(\${s.ix.pos.toFixed(2)}px, \${s.iy.pos.toFixed(2)}px, 0)\`;
      iconEl.style.width = \`\${size.toFixed(2)}px\`;
      iconEl.style.height = \`\${size.toFixed(2)}px\`;
      iconEl.style.borderRadius = \`\${(size * 0.28).toFixed(2)}px\`;
    }
    const textEl = textRefs.current[idx];
    if (textEl) {
      textEl.style.transform = \`translate3d(\${s.tx.pos.toFixed(2)}px, \${s.ty.pos.toFixed(2)}px, 0)\`;
    }
    const heroEl = heroRefs.current[idx];
    if (heroEl) {
      const op = clamp(s.heroOp.pos, 0, 1);
      heroEl.style.opacity = op.toFixed(3);
      heroEl.style.transform = \`translate3d(0, \${((1 - op) * 6).toFixed(2)}px, 0)\`;
    }
  }, []);

  const paintAll = useCallback(() => {
    if (pillRef.current) {
      pillRef.current.style.transform = \`translate3d(\${pillPhys.current.pos.toFixed(2)}px, 0, 0)\`;
    }
    for (let i = 0; i < safeItems.length; i++) {
      paintCard(i, cardSprings.current[i]);
    }
  }, [paintCard, safeItems.length]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        pillPhys.current.pos = pillPhys.current.target;
        pillPhys.current.vel = 0;
        for (let i = 0; i < safeItems.length; i++) {
          snapSpring(cardSprings.current[i], targetsRef.current[i]);
        }
        paintAll();
        lastTs = 0;
        return;
      }

      let allSettled = stepChannel(
        pillPhys.current,
        pillPhys.current.target,
        PILL_K,
        PILL_DAMP,
        dt
      );

      for (let i = 0; i < safeItems.length; i++) {
        const slot = getSlotIndex(i, safeItems.length, modeRef.current, focusedRef.current);
        const outerK = CARD_STIFFNESS[slot] ?? FALLBACK_OUTER_K;
        const outerDamp = CARD_DAMP[slot] ?? FALLBACK_OUTER_DAMP;
        if (!stepCardSpring(cardSprings.current[i], targetsRef.current[i], outerK, outerDamp, dt)) {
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

    paintAll();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintAll, safeItems.length]);

  useEffect(() => {
    modeRef.current = activeMode;
    focusedRef.current = focusedIndex;
    const modeIdx = MODES.findIndex((m) => m.id === activeMode);
    pillPhys.current.target = Math.max(0, modeIdx) * 26;

    for (let i = 0; i < safeItems.length; i++) {
      const slot = getSlotIndex(i, safeItems.length, activeMode, focusedIndex);
      targetsRef.current[i] = getTargetPose(activeMode, slot);
    }

    if (reducedRef.current) {
      pillPhys.current.pos = pillPhys.current.target;
      pillPhys.current.vel = 0;
      for (let i = 0; i < safeItems.length; i++) {
        snapSpring(cardSprings.current[i], targetsRef.current[i]);
      }
      paintAll();
    } else {
      wakeRef.current();
    }
  }, [activeMode, focusedIndex, paintAll, safeItems.length]);

  const setMode = (nextMode: ViewMorphMode, focusTab = false) => {
    if (controlledMode === undefined) setInternalMode(nextMode);
    onModeChange?.(nextMode);
    if (focusTab) {
      const idx = MODES.findIndex((m) => m.id === nextMode);
      modeBtnRefs.current[idx]?.focus();
    }
  };

  const activeModeMeta = MODES.find((m) => m.id === activeMode) ?? MODES[0];
  const activeItem = safeItems[focusedIndex] ?? safeItems[0];

  return (
    <div ref={hostRef} className={\`w-full max-w-[260px] select-none \${className}\`}>
      <div
        className="relative overflow-hidden"
        style={{ height: \`\${(TOTAL_H * stageScale).toFixed(2)}px\` }}
      >
        <div
          className="flex w-[260px] flex-col"
          style={
            stageScale < 1
              ? {
                  transform: \`scale(\${stageScale.toFixed(4)})\`,
                  transformOrigin: "top left",
                }
              : undefined
          }
        >
          <div className="mb-[8px] flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] leading-none font-medium tracking-[-0.01em]">
              <span className="shrink-0 text-[#E0E0E0]">{activeModeMeta.label}</span>
              {activeItem && (
                <>
                  <span aria-hidden="true" className="shrink-0 text-[#575757]">·</span>
                  <span className="truncate text-[#9C9C9C]">{activeItem.title}</span>
                </>
              )}
            </div>

            <div
              role="group"
              aria-label="View layout"
              className="relative flex shrink-0 items-center rounded-[9px] bg-[#191919] p-[3px]"
              style={{ boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03)" }}
            >
              <div
                ref={pillRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-[3px] left-[3px] h-[22px] w-[26px] rounded-[6px] bg-[#2B2B2B]"
                style={{ boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.08)" }}
              />
              {MODES.map((m, idx) => {
                const isActive = activeMode === m.id;
                const modeLabel = \`\${m.label} view\`;
                return (
                  <button
                    key={m.id}
                    ref={(el) => { modeBtnRefs.current[idx] = el; }}
                    type="button"
                    title={modeLabel}
                    aria-label={modeLabel}
                    aria-pressed={isActive}
                    onClick={() => setMode(m.id)}
                    onKeyDown={(e) => {
                      let nextIdx: number | null = null;
                      if (e.key === "ArrowRight") nextIdx = (idx + 1) % MODES.length;
                      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + MODES.length) % MODES.length;
                      else if (e.key === "Home") nextIdx = 0;
                      else if (e.key === "End") nextIdx = MODES.length - 1;
                      if (nextIdx !== null) {
                        e.preventDefault();
                        setMode(MODES[nextIdx].id, true);
                      }
                    }}
                    className={\`relative z-10 flex h-[22px] w-[26px] cursor-pointer items-center justify-center rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 \${
                      isActive
                        ? "text-[#F5F5F5]"
                        : "text-[#8E8E8E] [@media(hover:hover)]:hover:text-[#CCCCCC]"
                    }\`}
                  >
                    {m.icon}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            role="listbox"
            aria-label="Collection items"
            onPointerLeave={(e) => {
              if (e.pointerType !== "touch") setHoveredIndex(null);
            }}
            className="relative h-[162px] w-[260px]"
          >
            {safeItems.map((item, idx) => {
              const isFocused = idx === focusedIndex;
              const isHovered = hoveredIndex === idx;
              const isHero = activeMode === "focus" && isFocused;
              const bg = isHero
                ? isHovered ? "#2C2C2C" : "#292929"
                : isFocused
                  ? isHovered ? "#2A2A2A" : "#262626"
                  : isHovered ? "#202020" : "#1A1A1A";
              const boxShadow = isHero
                ? "inset 0 1px 0 rgba(255, 255, 255, 0.13), inset 0 0 0 1px rgba(255, 255, 255, 0.12)"
                : isFocused
                  ? "inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.11)"
                  : isHovered
                    ? "inset 0 1px 0 rgba(255, 255, 255, 0.055), inset 0 0 0 1px rgba(255, 255, 255, 0.05)"
                    : "inset 0 1px 0 rgba(255, 255, 255, 0.03), inset 0 0 0 1px rgba(255, 255, 255, 0.025)";

              return (
                <button
                  key={item.id}
                  ref={(el) => { cardBtnRefs.current[idx] = el; }}
                  type="button"
                  role="option"
                  aria-selected={isFocused}
                  aria-label={\`\${item.title}, \${item.subtitle}\`}
                  tabIndex={isFocused ? 0 : -1}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "touch") setHoveredIndex(idx);
                  }}
                  onClick={() => setFocusedIndex(idx)}
                  onKeyDown={(e) => {
                    let next: number | null = null;
                    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % safeItems.length;
                    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + safeItems.length) % safeItems.length;
                    else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = safeItems.length - 1;
                    if (next !== null) {
                      e.preventDefault();
                      setFocusedIndex(next);
                      cardBtnRefs.current[next]?.focus();
                    }
                  }}
                  className="absolute top-0 left-0 cursor-pointer overflow-hidden text-left transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40"
                  style={{
                    zIndex: isFocused ? 20 : 10 - idx,
                    backgroundColor: bg,
                    boxShadow,
                  }}
                >
                  <div
                    ref={(el) => { iconRefs.current[idx] = el; }}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 flex items-center justify-center transition-colors duration-200"
                    style={{
                      backgroundColor: isHero ? "#383838" : isFocused ? "#343434" : isHovered ? "#282828" : "#222222",
                      color: isHero ? "#FAFAFA" : isFocused ? "#F5F5F5" : isHovered ? "#BDBDBD" : "#9E9E9E",
                    }}
                  >
                    {item.icon}
                  </div>

                  <div
                    ref={(el) => { textRefs.current[idx] = el; }}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 flex flex-col whitespace-nowrap"
                  >
                    <span
                      className="text-[11.5px] leading-[13px] font-medium tracking-[-0.015em] transition-colors duration-200"
                      style={{ color: isFocused ? "#F7F7F7" : "#CECECE" }}
                    >
                      {item.title}
                    </span>
                    <span
                      className="mt-[2px] text-[9.5px] leading-[11px] font-normal tracking-[-0.005em] transition-colors duration-200"
                      style={{ color: isFocused ? "#B0B0B0" : "#929292" }}
                    >
                      {item.subtitle}
                    </span>
                  </div>

                  {(item.specLabel || item.specSubLabel) && (
                    <div
                      ref={(el) => { heroRefs.current[idx] = el; }}
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col gap-[7px]"
                    >
                      <div className="h-px w-full bg-white/[0.08]" />
                      {item.specLabel && (
                        <div className="flex items-center justify-between text-[10px] leading-none">
                          <span className="text-[#A3A3A3]">{item.specLabel}</span>
                          <span className="font-medium text-[#E0E0E0]">{item.specValue}</span>
                        </div>
                      )}
                      {item.specSubLabel && (
                        <div className="flex items-center justify-between text-[10px] leading-none">
                          <span className="text-[#A3A3A3]">{item.specSubLabel}</span>
                          <span className="font-medium tabular-nums text-[#E0E0E0]">{item.specSubValue}</span>
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
`,
};
