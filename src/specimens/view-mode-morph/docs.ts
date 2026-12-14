import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless dark View Mode Morph layout component where 4 items smoothly transform across three spatial formations — List (4 horizontal rows), Grid (2×2 square tiles), and Focus (1 large left hero card + 3 compact stacked right cards) — driving both outer card bounds (x, y, width, height, radius) and inner shared elements (icon badge, title/subtitle block, metric counter, and hero-only detail rows) via synchronized 2nd-order rAF springs with zero text distortion or parent reflow. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card/collection data, icon library, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the 3 built-in formations (List, 2×2 Grid, and 1+3 Focus) or limit to List ↔ Grid, and (b) whether view mode and focused item should be controlled (mode/onModeChange) or managed internally. Wait for my go-ahead.

1. Three Spatial Formations inside a Fixed Stage (260×162px)
- Top header bar (h-[28px] mb-[8px]): left item-count + active mode label, right segmented switcher (bg-[#191919], p-[3px], rounded-[9px]) with 3 icon buttons (w-[26px] h-[22px]) and a spring-animated active pill thumb (bg-[#2B2B2B], rounded-[6px], stiffness 430, dampingRatio 0.82).
- Fixed-bounds stage (relative h-[162px] w-[260px]) with 4 absolute-positioned card buttons so cards never trigger parent reflow or stretch text/radii during aspect-ratio changes:
  - List (4×1): x=0, y=slot*42, w=260, h=36, r=11; icon 22×22 at (7, 7), text at (37, 5.5), metric right=10 top=11.5.
  - Grid (2×2): x=(slot%2)*134, y=floor(slot/2)*85, w=126, h=77, r=13; icon 24×24 at (10, 10), text at (10, 42), metric right=10 top=15.
  - Focus (1+3): promoted hero (slot 0) takes x=0, y=0, w=132, h=162, r=14 with icon 28×28 at (12, 12), text at (12, 50), metric right=12 top=18, and detail spec footer fading in; slots 1..3 stack at x=140, y=(slot-1)*56.5, w=120, h=49, r=11 with icon 22×22 at (8, 13.5), text at (37, 11.5), metric faded out (opacity 0).

2. Cascaded 2nd-Order Spring Engine & Shared-Element Choreography
- Drive outer card bounds with per-slot cascaded stiffness [370, 342, 318, 296] (dampingRatio 0.81) so cards peel out and settle organically, while inner shared elements track at stiffness 400 (dampingRatio 0.84) inside one demand-driven rAF loop (dt clamped <= 32ms; stops completely when settled).
- Clicking any card sets focus; in Focus mode, clicking a right-column compact card swaps it into the left hero slot via live shared-element morphing.
- Use role="group" + native <button type="button" aria-pressed={isActive}> on the segmented mode switcher (since it rearranges the same collection rather than switching tabpanels), and listbox/option with roving tabIndex + arrow keys on cards. Snap immediately under prefers-reduced-motion: reduce.

3. Check
- Switching between List, Grid, and Focus continuously glides every card and its internal icon, title, and metric along smooth spring trajectories with zero text stretching, border clipping, or layout jitter.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Compass, Layers, LayoutGrid, List, PanelLeft, SlidersHorizontal, Sparkles } from "lucide-react";

export type ViewMorphMode = "list" | "grid" | "focus";

export interface ViewMorphItem {
  id: string;
  title: string;
  subtitle: string;
  metric: string;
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
    metric: "24",
    specLabel: "Palette",
    specValue: "Neutral",
    specSubLabel: "Scale",
    specSubValue: "4 steps",
    icon: <Layers className="h-[12px] w-[12px]" strokeWidth={1.85} />,
  },
  {
    id: "motion",
    title: "Motion",
    subtitle: "Spring curve",
    metric: "18",
    specLabel: "Model",
    specValue: "2nd-order",
    specSubLabel: "Damping",
    specSubValue: "0.80",
    icon: <Sparkles className="h-[12px] w-[12px]" strokeWidth={1.85} />,
  },
  {
    id: "layout",
    title: "Layout",
    subtitle: "Spatial grid",
    metric: "12",
    specLabel: "Engine",
    specValue: "Shared",
    specSubLabel: "Reflow",
    specSubValue: "0 ms",
    icon: <Compass className="h-[12px] w-[12px]" strokeWidth={1.85} />,
  },
  {
    id: "surface",
    title: "Surface",
    subtitle: "Tonal depth",
    metric: "09",
    specLabel: "Contrast",
    specValue: "Borderless",
    specSubLabel: "Layer",
    specSubValue: "GPU",
    icon: <SlidersHorizontal className="h-[12px] w-[12px]" strokeWidth={1.85} />,
  },
];

const MODES: readonly { id: ViewMorphMode; label: string; icon: React.ReactNode }[] = [
  { id: "list", label: "List", icon: <List className="h-[12px] w-[12px]" strokeWidth={1.9} /> },
  { id: "grid", label: "Grid", icon: <LayoutGrid className="h-[12px] w-[12px]" strokeWidth={1.9} /> },
  { id: "focus", label: "Focus", icon: <PanelLeft className="h-[12px] w-[12px]" strokeWidth={1.9} /> },
];

const STAGE_W = 260;
const STAGE_H = 162;
const CARD_STIFFNESS = [370, 342, 318, 296] as const;
const CARD_ZETA = 0.81;
const INNER_K = 400;
const INNER_DAMP = 2 * Math.sqrt(INNER_K) * 0.84;
const PILL_K = 430;
const PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.82;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const springDamp = (k: number, zeta: number) => 2 * Math.sqrt(k) * zeta;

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
  mrx: number;
  mry: number;
  mOp: number;
  heroOp: number;
}

interface CardSpring extends CardPose {
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  vr: number;
  vix: number;
  viy: number;
  visize: number;
  vtx: number;
  vty: number;
  vmrx: number;
  vmry: number;
  vmOp: number;
  vHeroOp: number;
}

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
      ix: 7,
      iy: 7,
      isize: 22,
      tx: 37,
      ty: 5.5,
      mrx: 10,
      mry: 11.5,
      mOp: 1,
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
      ix: 10,
      iy: 10,
      isize: 24,
      tx: 10,
      ty: 42,
      mrx: 10,
      mry: 15,
      mOp: 1,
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
      ty: 50,
      mrx: 12,
      mry: 18,
      mOp: 1,
      heroOp: 1,
    };
  }
  const stackIdx = slot - 1;
  return {
    x: 140,
    y: stackIdx * 56.5,
    w: 120,
    h: 49,
    r: 11,
    ix: 8,
    iy: 13.5,
    isize: 22,
    tx: 37,
    ty: 11.5,
    mrx: 8,
    mry: 17,
    mOp: 0,
    heroOp: 0,
  };
}

function makeSpring(p: CardPose): CardSpring {
  return {
    ...p,
    vx: 0,
    vy: 0,
    vw: 0,
    vh: 0,
    vr: 0,
    vix: 0,
    viy: 0,
    visize: 0,
    vtx: 0,
    vty: 0,
    vmrx: 0,
    vmry: 0,
    vmOp: 0,
    vHeroOp: 0,
  };
}

function snapSpring(s: CardSpring, p: CardPose) {
  Object.assign(s, p);
  s.vx = s.vy = s.vw = s.vh = s.vr = 0;
  s.vix = s.viy = s.visize = s.vtx = s.vty = 0;
  s.vmrx = s.vmry = s.vmOp = s.vHeroOp = 0;
}

function stepScalar(
  val: number,
  vel: number,
  target: number,
  k: number,
  damp: number,
  dt: number,
  posEps = 0.08,
  velEps = 0.4
): [number, number, boolean] {
  const nextVel = vel + ((target - val) * k - vel * damp) * dt;
  const nextVal = val + nextVel * dt;
  if (Math.abs(target - nextVal) < posEps && Math.abs(nextVel) < velEps) {
    return [target, 0, true];
  }
  return [nextVal, nextVel, false];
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

  const modeRef = useRef<ViewMorphMode>(activeMode);
  const focusedRef = useRef(focusedIndex);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const modeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const metricRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const heroRefs = useRef<(HTMLDivElement | null)[]>([]);

  const pillPhys = useRef({
    x: Math.max(0, MODES.findIndex((m) => m.id === activeMode)) * 26,
    v: 0,
    target: Math.max(0, MODES.findIndex((m) => m.id === activeMode)) * 26,
  });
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

  const paintCard = useCallback((idx: number, s: CardSpring) => {
    const cardEl = cardBtnRefs.current[idx];
    if (cardEl) {
      cardEl.style.transform = \`translate3d(\${s.x.toFixed(2)}px, \${s.y.toFixed(2)}px, 0)\`;
      cardEl.style.width = \`\${Math.max(24, s.w).toFixed(2)}px\`;
      cardEl.style.height = \`\${Math.max(24, s.h).toFixed(2)}px\`;
      cardEl.style.borderRadius = \`\${s.r.toFixed(2)}px\`;
    }
    const iconEl = iconRefs.current[idx];
    if (iconEl) {
      const size = Math.max(18, s.isize);
      iconEl.style.transform = \`translate3d(\${s.ix.toFixed(2)}px, \${s.iy.toFixed(2)}px, 0)\`;
      iconEl.style.width = \`\${size.toFixed(2)}px\`;
      iconEl.style.height = \`\${size.toFixed(2)}px\`;
      iconEl.style.borderRadius = \`\${(size * 0.28).toFixed(2)}px\`;
    }
    const textEl = textRefs.current[idx];
    if (textEl) {
      textEl.style.transform = \`translate3d(\${s.tx.toFixed(2)}px, \${s.ty.toFixed(2)}px, 0)\`;
    }
    const metricEl = metricRefs.current[idx];
    if (metricEl) {
      metricEl.style.transform = \`translate3d(\${(-s.mrx).toFixed(2)}px, \${s.mry.toFixed(2)}px, 0)\`;
      metricEl.style.opacity = clamp(s.mOp, 0, 1).toFixed(3);
    }
    const heroEl = heroRefs.current[idx];
    if (heroEl) {
      const op = clamp(s.heroOp, 0, 1);
      heroEl.style.opacity = op.toFixed(3);
      heroEl.style.transform = \`translate3d(0, \${((1 - op) * 6).toFixed(2)}px, 0)\`;
    }
  }, []);

  const paintAll = useCallback(() => {
    if (pillRef.current) {
      pillRef.current.style.transform = \`translate3d(\${pillPhys.current.x.toFixed(2)}px, 0, 0)\`;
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
        pillPhys.current.x = pillPhys.current.target;
        pillPhys.current.v = 0;
        for (let i = 0; i < safeItems.length; i++) {
          snapSpring(cardSprings.current[i], targetsRef.current[i]);
        }
        paintAll();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      const [px, pv, pDone] = stepScalar(
        pillPhys.current.x,
        pillPhys.current.v,
        pillPhys.current.target,
        PILL_K,
        PILL_DAMP,
        dt
      );
      pillPhys.current.x = px;
      pillPhys.current.v = pv;
      if (!pDone) allSettled = false;

      for (let i = 0; i < safeItems.length; i++) {
        const s = cardSprings.current[i];
        const t = targetsRef.current[i];
        const slot = getSlotIndex(i, safeItems.length, modeRef.current, focusedRef.current);
        const outerK = CARD_STIFFNESS[slot] ?? 320;
        const outerDamp = springDamp(outerK, CARD_ZETA);

        let d: boolean;
        [s.x, s.vx, d] = stepScalar(s.x, s.vx, t.x, outerK, outerDamp, dt);
        if (!d) allSettled = false;
        [s.y, s.vy, d] = stepScalar(s.y, s.vy, t.y, outerK, outerDamp, dt);
        if (!d) allSettled = false;
        [s.w, s.vw, d] = stepScalar(s.w, s.vw, t.w, outerK, outerDamp, dt);
        if (!d) allSettled = false;
        [s.h, s.vh, d] = stepScalar(s.h, s.vh, t.h, outerK, outerDamp, dt);
        if (!d) allSettled = false;
        [s.r, s.vr, d] = stepScalar(s.r, s.vr, t.r, INNER_K, INNER_DAMP, dt, 0.04, 0.2);
        if (!d) allSettled = false;

        [s.ix, s.vix, d] = stepScalar(s.ix, s.vix, t.ix, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;
        [s.iy, s.viy, d] = stepScalar(s.iy, s.viy, t.iy, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;
        [s.isize, s.visize, d] = stepScalar(s.isize, s.visize, t.isize, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;

        [s.tx, s.vtx, d] = stepScalar(s.tx, s.vtx, t.tx, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;
        [s.ty, s.vty, d] = stepScalar(s.ty, s.vty, t.ty, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;

        [s.mrx, s.vmrx, d] = stepScalar(s.mrx, s.vmrx, t.mrx, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;
        [s.mry, s.vmry, d] = stepScalar(s.mry, s.vmry, t.mry, INNER_K, INNER_DAMP, dt);
        if (!d) allSettled = false;
        [s.mOp, s.vmOp, d] = stepScalar(s.mOp, s.vmOp, t.mOp, INNER_K, INNER_DAMP, dt, 0.005, 0.04);
        if (!d) allSettled = false;
        [s.heroOp, s.vHeroOp, d] = stepScalar(
          s.heroOp,
          s.vHeroOp,
          t.heroOp,
          INNER_K,
          INNER_DAMP,
          dt,
          0.005,
          0.04
        );
        if (!d) allSettled = false;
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
      pillPhys.current.x = pillPhys.current.target;
      pillPhys.current.v = 0;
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

  return (
    <div className={\`flex w-[260px] max-w-full flex-col select-none \${className}\`}>
      <div className="mb-[8px] flex h-[28px] items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5 text-[11px] leading-none font-medium tracking-[-0.01em]">
          <span className="text-[#8E8E8E]">{safeItems.length} items</span>
          <span aria-hidden="true" className="text-[#4A4A4A]">·</span>
          <span className="text-[#D4D4D4]">{activeModeMeta.label}</span>
        </div>

        <div
          role="group"
          aria-label="View layout"
          className="relative flex items-center rounded-[9px] bg-[#191919] p-[3px]"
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
            return (
              <button
                key={m.id}
                ref={(el) => { modeBtnRefs.current[idx] = el; }}
                type="button"
                aria-label={\`\${m.label} view\`}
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
                className="relative z-10 flex h-[22px] w-[26px] cursor-pointer items-center justify-center rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
                style={{ color: isActive ? "#F2F2F2" : "#888888" }}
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
            ? "#282828"
            : isFocused
              ? isHovered ? "#272727" : "#242424"
              : isHovered ? "#212121" : "#1B1B1B";
          const catchlight = isHero
            ? "rgba(255, 255, 255, 0.095)"
            : isFocused ? "rgba(255, 255, 255, 0.065)" : "rgba(255, 255, 255, 0.035)";

          return (
            <button
              key={item.id}
              ref={(el) => { cardBtnRefs.current[idx] = el; }}
              type="button"
              role="option"
              aria-selected={isFocused}
              aria-label={\`\${item.title}, \${item.subtitle}, \${item.metric}\`}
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
                boxShadow: \`inset 0 1px 0 \${catchlight}\`,
              }}
            >
              <div
                ref={(el) => { iconRefs.current[idx] = el; }}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 flex items-center justify-center transition-colors duration-200"
                style={{
                  backgroundColor: isHero ? "#343434" : isFocused ? "#2E2E2E" : "#252525",
                  color: isFocused ? "#EDEDED" : "#A3A3A3",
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
                  style={{ color: isFocused ? "#F5F5F5" : "#E2E2E2" }}
                >
                  {item.title}
                </span>
                <span className="mt-[2px] text-[9.5px] leading-[11px] font-normal tracking-[-0.005em] text-[#9A9A9A]">
                  {item.subtitle}
                </span>
              </div>

              <span
                ref={(el) => { metricRefs.current[idx] = el; }}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 text-[10.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200"
                style={{ color: isFocused ? "#B5B5B5" : "#949494" }}
              >
                {item.metric}
              </span>

              {(item.specLabel || item.specSubLabel) && (
                <div
                  ref={(el) => { heroRefs.current[idx] = el; }}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col gap-1.5"
                >
                  <div className="h-px w-full bg-white/[0.06]" />
                  {item.specLabel && (
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#9A9A9A]">{item.specLabel}</span>
                      <span className="font-medium text-[#C8C8C8]">{item.specValue}</span>
                    </div>
                  )}
                  {item.specSubLabel && (
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#9A9A9A]">{item.specSubLabel}</span>
                      <span className="font-medium tabular-nums text-[#C8C8C8]">{item.specSubValue}</span>
                    </div>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
`,
};
