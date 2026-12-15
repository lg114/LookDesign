"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
const HEADER_H = 28;
const HEADER_GAP = 8;
const TOTAL_H = HEADER_H + HEADER_GAP + STAGE_H;

// Per-slot stiffness cascade gives cards an organic peel-and-settle cadence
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
  const [stageScale, setStageScale] = useState(1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<ViewMode>("list");
  const focusedRef = useRef(0);
  const reducedRef = useRef(reducedMotion);

  const modeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heroRefs = useRef<(HTMLDivElement | null)[]>([]);

  const pillPhys = useRef({ pos: 0, vel: 0, target: 0 });
  const cardSprings = useRef<CardSpring[]>(
    ITEMS.map((_, idx) => makeSpring(getTargetPose("list", idx)))
  );
  const targetsRef = useRef<CardPose[]>(
    ITEMS.map((_, idx) => getTargetPose("list", idx))
  );
  const wakeRef = useRef<() => void>(() => {});

  // Smooth proportional fallback for ultra-narrow or short containers; stays crisp 1:1 at normal card widths
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateScale = (availW: number, availH: number) => {
      if (availW <= 0) return;
      const widthRatio = availW / STAGE_W;
      const heightRatio = availH > 0 ? availH / TOTAL_H : 1;
      const next = Math.round(clamp(Math.min(1, widthRatio, heightRatio), 0.6, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    };

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      updateScale(entry.contentRect.width, entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintCard = useCallback((idx: number, s: CardSpring) => {
    const cardEl = cardBtnRefs.current[idx];
    if (cardEl) {
      cardEl.style.transform = `translate3d(${s.x.pos.toFixed(2)}px, ${s.y.pos.toFixed(2)}px, 0)`;
      cardEl.style.width = `${Math.max(24, s.w.pos).toFixed(2)}px`;
      cardEl.style.height = `${Math.max(24, s.h.pos).toFixed(2)}px`;
      cardEl.style.borderRadius = `${s.r.pos.toFixed(2)}px`;
    }

    const iconEl = iconRefs.current[idx];
    if (iconEl) {
      const size = Math.max(18, s.isize.pos);
      iconEl.style.transform = `translate3d(${s.ix.pos.toFixed(2)}px, ${s.iy.pos.toFixed(2)}px, 0)`;
      iconEl.style.width = `${size.toFixed(2)}px`;
      iconEl.style.height = `${size.toFixed(2)}px`;
      iconEl.style.borderRadius = `${(size * 0.28).toFixed(2)}px`;
    }

    const textEl = textRefs.current[idx];
    if (textEl) {
      textEl.style.transform = `translate3d(${s.tx.pos.toFixed(2)}px, ${s.ty.pos.toFixed(2)}px, 0)`;
    }

    const heroEl = heroRefs.current[idx];
    if (heroEl) {
      const op = clamp(s.heroOp.pos, 0, 1);
      heroEl.style.opacity = op.toFixed(3);
      heroEl.style.transform = `translate3d(0, ${((1 - op) * 6).toFixed(2)}px, 0)`;
    }
  }, []);

  const paintAll = useCallback(() => {
    if (pillRef.current) {
      pillRef.current.style.transform = `translate3d(${pillPhys.current.pos.toFixed(2)}px, 0, 0)`;
    }
    for (let i = 0; i < ITEMS.length; i++) {
      paintCard(i, cardSprings.current[i]);
    }
  }, [paintCard]);

  // Initialize card bounds and inner shared-element transforms before first paint so cards never flash stacked at (0, 0)
  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and snap springs immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      pillPhys.current.pos = pillPhys.current.target;
      pillPhys.current.vel = 0;
      for (let i = 0; i < ITEMS.length; i++) {
        snapSpring(cardSprings.current[i], targetsRef.current[i]);
      }
      paintAll();
    }
  }, [reducedMotion, paintAll]);

  // Reset hover highlight whenever interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setHoveredIndex(null);
    }
  }, [interactive]);

  // Demand-driven 2nd-order rAF spring loop for cards, shared inner elements, and mode pill
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        pillPhys.current.pos = pillPhys.current.target;
        pillPhys.current.vel = 0;
        for (let i = 0; i < ITEMS.length; i++) {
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

      for (let i = 0; i < ITEMS.length; i++) {
        const slot = getSlotIndex(i, modeRef.current, focusedRef.current);
        const outerK = CARD_STIFFNESS[slot] ?? FALLBACK_OUTER_K;
        const outerDamp = CARD_DAMP[slot] ?? FALLBACK_OUTER_DAMP;
        if (!stepCardSpring(cardSprings.current[i], targetsRef.current[i], outerK, outerDamp, dt)) {
          allSettled = false;
        }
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
        pillPhys.current.pos = pillPhys.current.target;
        pillPhys.current.vel = 0;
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
  const activeItem = ITEMS[focusedIndex] ?? ITEMS[0];

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none"
    >
      <div
        className="relative shrink-0"
        style={{
          width: `${(STAGE_W * stageScale).toFixed(2)}px`,
          height: `${(TOTAL_H * stageScale).toFixed(2)}px`,
        }}
      >
        <div
          className="flex w-[260px] flex-col"
          style={
            stageScale < 1
              ? {
                  transform: `scale(${stageScale.toFixed(4)})`,
                  transformOrigin: "top left",
                }
              : undefined
          }
        >
          {/* Header bar with live mode · focus indicator and spring segmented switcher */}
          <div className="mb-[8px] flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div
              data-testid="view-mode-status"
              className="flex min-w-0 items-center gap-1.5 text-[11px] leading-none font-medium tracking-[-0.01em]"
            >
              <span className="shrink-0 text-[#E0E0E0]">{activeModeMeta.label}</span>
              <span aria-hidden="true" className="shrink-0 text-[#575757]">
                ·
              </span>
              <span className="truncate text-[#9C9C9C]">{activeItem.title}</span>
            </div>

            <div
              role="group"
              aria-label="View layout"
              data-testid="view-mode-switcher"
              className="relative flex shrink-0 items-center rounded-[9px] bg-[#1A1A1A] p-[3px]"
            >
              <div
                ref={pillRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-[3px] left-[3px] h-[22px] w-[26px] rounded-[6px] bg-[#2D2D2D]"
              />

              {MODES.map((m, idx) => {
                const isActive = mode === m.id;
                const Icon = m.Icon;
                const modeLabel = `${m.label} view`;
                return (
                  <button
                    key={m.id}
                    ref={(el) => {
                      modeBtnRefs.current[idx] = el;
                    }}
                    type="button"
                    data-testid={`view-mode-${m.id}`}
                    title={modeLabel}
                    aria-label={modeLabel}
                    aria-pressed={isActive}
                    disabled={!interactive}
                    tabIndex={interactive ? 0 : -1}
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
                      isActive
                        ? "text-[#F5F5F5]"
                        : "text-[#8E8E8E] [@media(hover:hover)]:hover:text-[#CCCCCC]"
                    } ${interactive ? "cursor-pointer" : "pointer-events-none"}`}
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
              const isHovered = interactive && hoveredIndex === idx;
              const isHero = mode === "focus" && isFocused;
              const Icon = item.Icon;

              const bg = isHero
                ? isHovered
                  ? "#303030"
                  : "#2B2B2B"
                : isFocused
                  ? isHovered
                    ? "#2D2D2D"
                    : "#282828"
                  : isHovered
                    ? "#212121"
                    : "#1A1A1A";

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
                  aria-label={`${item.title}, ${item.subtitle}`}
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
                  className={`absolute top-0 left-0 overflow-hidden text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
                    interactive ? "cursor-pointer" : "pointer-events-none"
                  }`}
                  style={{
                    zIndex: isFocused ? 20 : 10 - idx,
                    backgroundColor: bg,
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
                      backgroundColor: isHero
                        ? "#3B3B3B"
                        : isFocused
                          ? "#373737"
                          : isHovered
                            ? "#2B2B2B"
                            : "#232323",
                      color: isHero
                        ? "#FAFAFA"
                        : isFocused
                          ? "#F5F5F5"
                          : isHovered
                            ? "#C2C2C2"
                            : "#9E9E9E",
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
                      style={{ color: isFocused ? "#F7F7F7" : "#CECECE" }}
                    >
                      {item.title}
                    </span>
                    <span
                      className="mt-[2px] text-[9.5px] leading-[11px] font-normal tracking-[-0.005em] transition-colors duration-200"
                      style={{ color: isFocused ? "#B4B4B4" : "#949494" }}
                    >
                      {item.subtitle}
                    </span>
                  </div>

                  {/* Hero-only expanded detail spec rows */}
                  <div
                    ref={(el) => {
                      heroRefs.current[idx] = el;
                    }}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col gap-[7px]"
                  >
                    <div className="h-px w-full bg-white/[0.08]" />
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#A8A8A8]">{item.specLabel}</span>
                      <span className="font-medium text-[#E5E5E5]">{item.specValue}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#A8A8A8]">{item.specSubLabel}</span>
                      <span className="font-medium tabular-nums text-[#E5E5E5]">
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
    </div>
  );
}
