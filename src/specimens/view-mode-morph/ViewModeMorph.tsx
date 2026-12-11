"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Compass,
  Layers,
  LayoutGrid,
  List,
  PanelLeft,
  SlidersHorizontal,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

type ViewMode = "list" | "grid" | "focus";

interface CollectionItem {
  id: string;
  title: string;
  subtitle: string;
  metric: string;
  specLabel: string;
  specValue: string;
  specSubLabel: string;
  specSubValue: string;
  Icon: LucideIcon;
}

const ITEMS: readonly CollectionItem[] = [
  {
    id: "tokens",
    title: "Tokens",
    subtitle: "Color & type",
    metric: "24",
    specLabel: "Palette",
    specValue: "Neutral",
    specSubLabel: "Scale",
    specSubValue: "4 steps",
    Icon: Layers,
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
    Icon: Sparkles,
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
    Icon: Compass,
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
    Icon: SlidersHorizontal,
  },
] as const;

const MODES: readonly { id: ViewMode; label: string; Icon: LucideIcon }[] = [
  { id: "list", label: "List", Icon: List },
  { id: "grid", label: "Grid", Icon: LayoutGrid },
  { id: "focus", label: "Focus", Icon: PanelLeft },
] as const;

const STAGE_W = 260;
const STAGE_H = 162;

// Per-slot stiffness cascade gives cards an organic peel-and-settle cadence
const CARD_STIFFNESS = [370, 342, 318, 296] as const;
const CARD_ZETA = 0.81;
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
  mrx: number;
  mry: number;
  mOp: number;
  heroOp: number;
}

interface CardSpring {
  x: number;
  vx: number;
  y: number;
  vy: number;
  w: number;
  vw: number;
  h: number;
  vh: number;
  r: number;
  vr: number;
  ix: number;
  vix: number;
  iy: number;
  viy: number;
  isize: number;
  visize: number;
  tx: number;
  vtx: number;
  ty: number;
  vty: number;
  mrx: number;
  vmrx: number;
  mry: number;
  vmry: number;
  mOp: number;
  vmOp: number;
  heroOp: number;
  vHeroOp: number;
}

function getSlotIndex(itemIndex: number, mode: ViewMode, focusedIndex: number): number {
  if (mode !== "focus") return itemIndex;
  if (itemIndex === focusedIndex) return 0;
  let rank = 1;
  for (let i = 0; i < ITEMS.length; i++) {
    if (i === focusedIndex) continue;
    if (i === itemIndex) return rank;
    rank++;
  }
  return itemIndex;
}

function getTargetPose(mode: ViewMode, slot: number): CardPose {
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
    x: p.x,
    vx: 0,
    y: p.y,
    vy: 0,
    w: p.w,
    vw: 0,
    h: p.h,
    vh: 0,
    r: p.r,
    vr: 0,
    ix: p.ix,
    vix: 0,
    iy: p.iy,
    viy: 0,
    isize: p.isize,
    visize: 0,
    tx: p.tx,
    vtx: 0,
    ty: p.ty,
    vty: 0,
    mrx: p.mrx,
    vmrx: 0,
    mry: p.mry,
    vmry: 0,
    mOp: p.mOp,
    vmOp: 0,
    heroOp: p.heroOp,
    vHeroOp: 0,
  };
}

function snapSpring(s: CardSpring, p: CardPose) {
  s.x = p.x;
  s.vx = 0;
  s.y = p.y;
  s.vy = 0;
  s.w = p.w;
  s.vw = 0;
  s.h = p.h;
  s.vh = 0;
  s.r = p.r;
  s.vr = 0;
  s.ix = p.ix;
  s.vix = 0;
  s.iy = p.iy;
  s.viy = 0;
  s.isize = p.isize;
  s.visize = 0;
  s.tx = p.tx;
  s.vtx = 0;
  s.ty = p.ty;
  s.vty = 0;
  s.mrx = p.mrx;
  s.vmrx = 0;
  s.mry = p.mry;
  s.vmry = 0;
  s.mOp = p.mOp;
  s.vmOp = 0;
  s.heroOp = p.heroOp;
  s.vHeroOp = 0;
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
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [mode, setMode] = useState<ViewMode>("list");
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const modeRef = useRef<ViewMode>("list");
  const focusedRef = useRef(0);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const modeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const metricRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const heroRefs = useRef<(HTMLDivElement | null)[]>([]);

  const pillPhys = useRef({ x: 0, v: 0, target: 0 });
  const cardSprings = useRef<CardSpring[]>(
    ITEMS.map((_, idx) => makeSpring(getTargetPose("list", idx)))
  );
  const targetsRef = useRef<CardPose[]>(
    ITEMS.map((_, idx) => getTargetPose("list", idx))
  );
  const wakeRef = useRef<() => void>(() => {});

  const paintCard = useCallback((idx: number, s: CardSpring) => {
    const cardEl = cardBtnRefs.current[idx];
    if (cardEl) {
      cardEl.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0)`;
      cardEl.style.width = `${Math.max(24, s.w).toFixed(2)}px`;
      cardEl.style.height = `${Math.max(24, s.h).toFixed(2)}px`;
      cardEl.style.borderRadius = `${s.r.toFixed(2)}px`;
    }

    const iconEl = iconRefs.current[idx];
    if (iconEl) {
      const size = Math.max(18, s.isize);
      iconEl.style.transform = `translate3d(${s.ix.toFixed(2)}px, ${s.iy.toFixed(2)}px, 0)`;
      iconEl.style.width = `${size.toFixed(2)}px`;
      iconEl.style.height = `${size.toFixed(2)}px`;
      iconEl.style.borderRadius = `${(size * 0.28).toFixed(2)}px`;
    }

    const textEl = textRefs.current[idx];
    if (textEl) {
      textEl.style.transform = `translate3d(${s.tx.toFixed(2)}px, ${s.ty.toFixed(2)}px, 0)`;
    }

    const metricEl = metricRefs.current[idx];
    if (metricEl) {
      metricEl.style.transform = `translate3d(${(-s.mrx).toFixed(2)}px, ${s.mry.toFixed(2)}px, 0)`;
      metricEl.style.opacity = clamp(s.mOp, 0, 1).toFixed(3);
    }

    const heroEl = heroRefs.current[idx];
    if (heroEl) {
      const op = clamp(s.heroOp, 0, 1);
      heroEl.style.opacity = op.toFixed(3);
      heroEl.style.transform = `translate3d(0, ${((1 - op) * 6).toFixed(2)}px, 0)`;
    }
  }, []);

  const paintAll = useCallback(() => {
    if (pillRef.current) {
      pillRef.current.style.transform = `translate3d(${pillPhys.current.x.toFixed(2)}px, 0, 0)`;
    }
    for (let i = 0; i < ITEMS.length; i++) {
      paintCard(i, cardSprings.current[i]);
    }
  }, [paintCard]);

  // Demand-driven 2nd-order rAF spring loop for cards, shared inner elements, and mode pill
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        pillPhys.current.x = pillPhys.current.target;
        pillPhys.current.v = 0;
        for (let i = 0; i < ITEMS.length; i++) {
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

      for (let i = 0; i < ITEMS.length; i++) {
        const s = cardSprings.current[i];
        const t = targetsRef.current[i];
        const slot = getSlotIndex(i, modeRef.current, focusedRef.current);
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

      if (!allSettled) {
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

    paintAll();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintAll]);

  const applyLayoutState = useCallback(
    (nextMode: ViewMode, nextFocus: number) => {
      modeRef.current = nextMode;
      focusedRef.current = nextFocus;

      const modeIndex = MODES.findIndex((m) => m.id === nextMode);
      pillPhys.current.target = Math.max(0, modeIndex) * 26;

      for (let i = 0; i < ITEMS.length; i++) {
        const slot = getSlotIndex(i, nextMode, nextFocus);
        targetsRef.current[i] = getTargetPose(nextMode, slot);
      }

      if (reducedRef.current) {
        pillPhys.current.x = pillPhys.current.target;
        pillPhys.current.v = 0;
        for (let i = 0; i < ITEMS.length; i++) {
          snapSpring(cardSprings.current[i], targetsRef.current[i]);
        }
        paintAll();
      } else {
        wakeRef.current();
      }
    },
    [paintAll]
  );

  useEffect(() => {
    applyLayoutState(mode, focusedIndex);
  }, [mode, focusedIndex, applyLayoutState]);

  // Autonomous choreography: List -> Grid -> Focus (hero 0) -> Focus (promote 2) -> Grid -> List
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setMode("list");
        setFocusedIndex(0);
      }
      return;
    }

    const sequence: readonly { mode: ViewMode; focus: number }[] = [
      { mode: "grid", focus: 0 },
      { mode: "focus", focus: 0 },
      { mode: "focus", focus: 2 },
      { mode: "grid", focus: 2 },
      { mode: "list", focus: 0 },
    ];
    let step = -1;
    let intervalId: number | null = null;

    const advance = () => {
      if (document.hidden) return;
      step = (step + 1) % sequence.length;
      setMode(sequence[step].mode);
      setFocusedIndex(sequence[step].focus);
    };

    const startTimer = window.setTimeout(() => {
      advance();
      intervalId = window.setInterval(advance, 1650);
    }, 550);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  const selectMode = (nextMode: ViewMode, focusTab = false) => {
    setMode(nextMode);
    if (focusTab) {
      const idx = MODES.findIndex((m) => m.id === nextMode);
      modeBtnRefs.current[idx]?.focus();
    }
  };

  const activeModeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div className="flex w-[260px] max-w-full flex-col">
        {/* Header bar with live mode indicator and spring segmented switcher */}
        <div className="mb-[8px] flex h-[28px] items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 text-[11px] leading-none font-medium tracking-[-0.01em]">
            <span className="text-[#8E8E8E]">4 items</span>
            <span aria-hidden="true" className="text-[#4A4A4A]">
              ·
            </span>
            <span className="text-[#D4D4D4]">{activeModeMeta.label}</span>
          </div>

          <div
            role="tablist"
            aria-label="View layout"
            data-testid="view-mode-switcher"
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
              const isActive = mode === m.id;
              const Icon = m.Icon;
              return (
                <button
                  key={m.id}
                  ref={(el) => {
                    modeBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  data-testid={`view-mode-${m.id}`}
                  aria-label={`${m.label} view`}
                  aria-selected={isActive}
                  tabIndex={interactive ? (isActive ? 0 : -1) : -1}
                  onClick={(e) => {
                    if (!interactive) return;
                    e.stopPropagation();
                    stopAutoDemo();
                    selectMode(m.id);
                  }}
                  onKeyDown={(e) => {
                    if (!interactive) return;
                    let nextIdx: number | null = null;
                    if (e.key === "ArrowRight") nextIdx = (idx + 1) % MODES.length;
                    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + MODES.length) % MODES.length;
                    else if (e.key === "Home") nextIdx = 0;
                    else if (e.key === "End") nextIdx = MODES.length - 1;
                    if (nextIdx !== null) {
                      e.preventDefault();
                      stopAutoDemo();
                      selectMode(MODES[nextIdx].id, true);
                    }
                  }}
                  className={`relative z-10 flex h-[22px] w-[26px] items-center justify-center rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 ${
                    interactive ? "cursor-pointer" : "pointer-events-none"
                  }`}
                  style={{ color: isActive ? "#F2F2F2" : "#6E6E6E" }}
                >
                  <Icon className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Fixed-bounds stage: cards morph in absolute coordinates with zero parent reflow */}
        <div
          role="listbox"
          aria-label="Collection items"
          data-testid="view-mode-stage"
          data-mode={mode}
          data-focused-index={focusedIndex}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setHoveredIndex(null);
          }}
          className="relative h-[162px] w-[260px]"
        >
          {ITEMS.map((item, idx) => {
            const isFocused = idx === focusedIndex;
            const isHovered = hoveredIndex === idx;
            const isHero = mode === "focus" && isFocused;
            const Icon = item.Icon;

            const bg = isHero
              ? "#282828"
              : isFocused
                ? isHovered
                  ? "#272727"
                  : "#242424"
                : isHovered
                  ? "#212121"
                  : "#1B1B1B";

            const catchlight = isHero
              ? "rgba(255, 255, 255, 0.095)"
              : isFocused
                ? "rgba(255, 255, 255, 0.065)"
                : "rgba(255, 255, 255, 0.035)";

            return (
              <button
                key={item.id}
                ref={(el) => {
                  cardBtnRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                data-testid={`morph-item-${item.id}`}
                aria-selected={isFocused}
                aria-label={`${item.title}, ${item.subtitle}, ${item.metric}`}
                tabIndex={interactive ? (isFocused ? 0 : -1) : -1}
                onPointerEnter={(e) => {
                  if (interactive && e.pointerType !== "touch") setHoveredIndex(idx);
                }}
                onClick={(e) => {
                  if (!interactive) return;
                  e.stopPropagation();
                  stopAutoDemo();
                  setFocusedIndex(idx);
                }}
                onKeyDown={(e) => {
                  if (!interactive) return;
                  let next: number | null = null;
                  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                    next = (idx + 1) % ITEMS.length;
                  } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                    next = (idx - 1 + ITEMS.length) % ITEMS.length;
                  } else if (e.key === "Home") {
                    next = 0;
                  } else if (e.key === "End") {
                    next = ITEMS.length - 1;
                  }
                  if (next !== null) {
                    e.preventDefault();
                    stopAutoDemo();
                    setFocusedIndex(next);
                    cardBtnRefs.current[next]?.focus();
                  }
                }}
                className={`absolute top-0 left-0 overflow-hidden text-left transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
                  interactive ? "cursor-pointer" : "pointer-events-none"
                }`}
                style={{
                  zIndex: isFocused ? 20 : 10 - idx,
                  backgroundColor: bg,
                  boxShadow: `inset 0 1px 0 ${catchlight}`,
                }}
              >
                {/* Shared Icon Badge */}
                <div
                  ref={(el) => {
                    iconRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 flex items-center justify-center transition-colors duration-200"
                  style={{
                    backgroundColor: isHero ? "#343434" : isFocused ? "#2E2E2E" : "#252525",
                    color: isFocused ? "#EDEDED" : "#A3A3A3",
                  }}
                >
                  <Icon className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" />
                </div>

                {/* Shared Title + Subtitle */}
                <div
                  ref={(el) => {
                    textRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 flex flex-col whitespace-nowrap"
                >
                  <span
                    className="text-[11.5px] leading-[13px] font-medium tracking-[-0.015em] transition-colors duration-200"
                    style={{ color: isFocused ? "#F5F5F5" : "#E2E2E2" }}
                  >
                    {item.title}
                  </span>
                  <span className="mt-[2px] text-[9.5px] leading-[11px] font-normal tracking-[-0.005em] text-[#7A7A7A]">
                    {item.subtitle}
                  </span>
                </div>

                {/* Shared Metric Counter */}
                <span
                  ref={(el) => {
                    metricRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 right-0 text-[10.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200"
                  style={{ color: isFocused ? "#B5B5B5" : "#727272" }}
                >
                  {item.metric}
                </span>

                {/* Hero-only expanded detail spec rows */}
                <div
                  ref={(el) => {
                    heroRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col gap-1.5"
                >
                  <div className="h-px w-full bg-white/[0.06]" />
                  <div className="flex items-center justify-between text-[10px] leading-none">
                    <span className="text-[#727272]">{item.specLabel}</span>
                    <span className="font-medium text-[#C8C8C8]">{item.specValue}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] leading-none">
                    <span className="text-[#727272]">{item.specSubLabel}</span>
                    <span className="font-medium tabular-nums text-[#C8C8C8]">
                      {item.specSubValue}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
