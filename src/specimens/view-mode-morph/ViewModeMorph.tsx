"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  /** Controlled focused item index; omit to manage internally. */
  focusedIndex?: number;
  /** Initial focused item index. */
  defaultFocusedIndex?: number;
  /** Fired when focused item changes. */
  onFocusChange?: (index: number) => void;
  disabled?: boolean;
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

const CARD_STIFFNESS = [370, 342, 318, 296] as const;
const CARD_ZETA = 0.81;
const CARD_DAMP = CARD_STIFFNESS.map((k) => 2 * Math.sqrt(k) * CARD_ZETA);
const FALLBACK_OUTER_K = 320;
const FALLBACK_OUTER_DAMP = 2 * Math.sqrt(FALLBACK_OUTER_K) * CARD_ZETA;
const INNER_K = 400;
const INNER_DAMP = 2 * Math.sqrt(INNER_K) * 0.84;
const PILL_K = 430;
const PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.82;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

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

function getSlotIndex(itemIndex: number, mode: ViewMorphMode, focusedIndex: number, count: number): number {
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
    return { x: 0, y: slot * 42, w: STAGE_W, h: 36, r: 11, ix: 8, iy: 7, isize: 22, tx: 39, ty: 5, heroOp: 0 };
  }
  if (mode === "grid") {
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    return { x: col * 134, y: row * 85, w: 126, h: 77, r: 13, ix: 11, iy: 10, isize: 24, tx: 11, ty: 41, heroOp: 0 };
  }
  if (slot === 0) {
    return { x: 0, y: 0, w: 132, h: STAGE_H, r: 14, ix: 12, iy: 12, isize: 28, tx: 12, ty: 52, heroOp: 1 };
  }
  const stackIdx = slot - 1;
  return { x: 140, y: stackIdx * 56, w: 120, h: 50, r: 11, ix: 9, iy: 14, isize: 22, tx: 38, ty: 12, heroOp: 0 };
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

function stepCardSpring(s: CardSpring, t: CardPose, outerK: number, outerDamp: number, dt: number): boolean {
  let settled = true;
  for (const key of OUTER_KEYS) {
    if (!stepChannel(s[key], t[key], outerK, outerDamp, dt)) settled = false;
  }
  if (!stepChannel(s.r, t.r, INNER_K, INNER_DAMP, dt, 0.04, 0.2)) settled = false;
  for (const key of INNER_KEYS) {
    if (!stepChannel(s[key], t[key], INNER_K, INNER_DAMP, dt)) settled = false;
  }
  if (!stepChannel(s.heroOp, t.heroOp, INNER_K, INNER_DAMP, dt, 0.005, 0.04)) settled = false;
  return settled;
}

export function ViewModeMorph({
  items = DEFAULT_ITEMS,
  mode: controlledMode,
  defaultMode = "list",
  onModeChange,
  focusedIndex: controlledFocus,
  defaultFocusedIndex = 0,
  onFocusChange,
  disabled = false,
  className = "",
}: ViewModeMorphProps) {
  const safeItems = (items.length >= 4 ? items : DEFAULT_ITEMS).slice(0, 4);
  const [internalMode, setInternalMode] = useState<ViewMorphMode>(defaultMode);
  const [internalFocus, setInternalFocus] = useState(() => clamp(defaultFocusedIndex, 0, safeItems.length - 1));
  const mode = controlledMode !== undefined ? controlledMode : internalMode;
  const focusedIndex = clamp(
    controlledFocus !== undefined ? controlledFocus : internalFocus,
    0,
    safeItems.length - 1
  );

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<ViewMorphMode>(mode);
  const focusedRef = useRef(focusedIndex);
  const reducedRef = useRef(false);

  const modeBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const iconRefs = useRef<(HTMLDivElement | null)[]>([]);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heroRefs = useRef<(HTMLDivElement | null)[]>([]);

  const initModeIdx = Math.max(0, MODES.findIndex((m) => m.id === mode));
  const pillPhys = useRef({ pos: initModeIdx * 26, vel: 0, target: initModeIdx * 26 });
  const cardSprings = useRef<CardSpring[]>(
    safeItems.map((_, idx) =>
      makeSpring(getTargetPose(mode, getSlotIndex(idx, mode, focusedIndex, safeItems.length)))
    )
  );
  const targetsRef = useRef<CardPose[]>(
    safeItems.map((_, idx) =>
      getTargetPose(mode, getSlotIndex(idx, mode, focusedIndex, safeItems.length))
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
    if (disabled) setHoveredIndex(null);
  }, [disabled]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || entry.contentRect.width <= 0) return;
      const wRatio = entry.contentRect.width / STAGE_W;
      const hRatio = entry.contentRect.height > 0 ? entry.contentRect.height / TOTAL_H : 1;
      const next = Math.round(clamp(Math.min(1, wRatio, hRatio), 0.6, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintCard = useCallback((idx: number, s: CardSpring) => {
    const cardEl = cardBtnRefs.current[idx];
    if (cardEl) {
      cardEl.style.transform = `translate(${s.x.pos.toFixed(2)}px, ${s.y.pos.toFixed(2)}px)`;
      cardEl.style.width = `${Math.max(24, s.w.pos).toFixed(2)}px`;
      cardEl.style.height = `${Math.max(24, s.h.pos).toFixed(2)}px`;
      cardEl.style.borderRadius = `${s.r.pos.toFixed(2)}px`;
    }

    const iconEl = iconRefs.current[idx];
    if (iconEl) {
      const size = Math.max(18, s.isize.pos);
      iconEl.style.transform = `translate(${s.ix.pos.toFixed(2)}px, ${s.iy.pos.toFixed(2)}px)`;
      iconEl.style.width = `${size.toFixed(2)}px`;
      iconEl.style.height = `${size.toFixed(2)}px`;
      iconEl.style.borderRadius = `${(size * 0.28).toFixed(2)}px`;
    }

    const textEl = textRefs.current[idx];
    if (textEl) {
      textEl.style.transform = `translate(${s.tx.pos.toFixed(2)}px, ${s.ty.pos.toFixed(2)}px)`;
    }

    const heroEl = heroRefs.current[idx];
    if (heroEl) {
      const op = clamp(s.heroOp.pos, 0, 1);
      heroEl.style.opacity = op.toFixed(3);
      heroEl.style.transform = `translate(0, ${((1 - op) * 6).toFixed(2)}px)`;
    }
  }, []);

  const paintAll = useCallback(() => {
    if (pillRef.current) {
      pillRef.current.style.transform = `translate(${pillPhys.current.pos.toFixed(2)}px, 0)`;
    }
    for (let i = 0; i < safeItems.length; i++) {
      paintCard(i, cardSprings.current[i]);
    }
  }, [safeItems.length, paintCard]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      pillPhys.current.pos = pillPhys.current.target;
      pillPhys.current.vel = 0;
      for (let i = 0; i < safeItems.length; i++) {
        snapSpring(cardSprings.current[i], targetsRef.current[i]);
      }
      paintAll();
    }
  }, [reducedMotion, safeItems.length, paintAll]);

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
        for (let i = 0; i < safeItems.length; i++) {
          snapSpring(cardSprings.current[i], targetsRef.current[i]);
        }
        paintAll();
        lastTs = 0;
        return;
      }

      let allSettled = stepChannel(pillPhys.current, pillPhys.current.target, PILL_K, PILL_DAMP, dt);

      for (let i = 0; i < safeItems.length; i++) {
        const slot = getSlotIndex(i, modeRef.current, focusedRef.current, safeItems.length);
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

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [safeItems.length, paintAll]);

  useEffect(() => {
    modeRef.current = mode;
    focusedRef.current = focusedIndex;

    const modeIndex = MODES.findIndex((m) => m.id === mode);
    pillPhys.current.target = Math.max(0, modeIndex) * 26;

    for (let i = 0; i < safeItems.length; i++) {
      const slot = getSlotIndex(i, mode, focusedIndex, safeItems.length);
      targetsRef.current[i] = getTargetPose(mode, slot);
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
  }, [mode, focusedIndex, safeItems.length, paintAll]);

  const selectMode = (nextMode: ViewMorphMode, focusTab = false) => {
    if (disabled) return;
    if (controlledMode === undefined) setInternalMode(nextMode);
    onModeChange?.(nextMode);
    if (focusTab) {
      const idx = MODES.findIndex((m) => m.id === nextMode);
      modeBtnRefs.current[idx]?.focus();
    }
  };

  const selectFocus = (nextIdx: number, focusBtn = false) => {
    if (disabled) return;
    const bounded = clamp(nextIdx, 0, safeItems.length - 1);
    if (controlledFocus === undefined) setInternalFocus(bounded);
    onFocusChange?.(bounded);
    if (focusBtn) cardBtnRefs.current[bounded]?.focus();
  };

  const activeModeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];
  const activeItem = safeItems[focusedIndex] ?? safeItems[0];

  return (
    <div
      ref={containerRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}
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
              ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" }
              : undefined
          }
        >
          <div className="mb-[8px] flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div
              data-testid="view-mode-status"
              className="flex min-w-0 items-center gap-1.5 text-[11px] leading-none font-medium tracking-[-0.01em]"
            >
              <span className="shrink-0 text-[#141414] dark:text-[#E0E0E0]">{activeModeMeta.label}</span>
              <span aria-hidden="true" className="shrink-0 text-[#B5B5B5] dark:text-[#575757]">
                ·
              </span>
              <span className="truncate text-[#666666] dark:text-[#9C9C9C]">{activeItem.title}</span>
            </div>

            <div
              role="group"
              aria-label="View layout"
              data-testid="view-mode-switcher"
              className="relative flex shrink-0 items-center rounded-[9px] bg-[#F0F0F0] p-[3px] dark:bg-[#1A1A1A]"
            >
              <div
                ref={pillRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-[3px] left-[3px] h-[22px] w-[26px] rounded-[6px] bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2D2D2D] dark:ring-0 dark:shadow-none"
              />

              {MODES.map((m, idx) => {
                const isActive = mode === m.id;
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
                    disabled={disabled}
                    tabIndex={disabled ? -1 : 0}
                    onClick={(e) => {
                      if (disabled) return;
                      e.stopPropagation();
                      selectMode(m.id);
                    }}
                    onKeyDown={(e) => {
                      if (disabled) return;
                      let nextIdx: number | null = null;
                      if (e.key === "ArrowRight") nextIdx = (idx + 1) % MODES.length;
                      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + MODES.length) % MODES.length;
                      else if (e.key === "Home") nextIdx = 0;
                      else if (e.key === "End") nextIdx = MODES.length - 1;
                      if (nextIdx !== null) {
                        e.preventDefault();
                        selectMode(MODES[nextIdx].id, true);
                      }
                    }}
                    className={`relative z-10 flex h-[22px] w-[26px] items-center justify-center rounded-[6px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
                      isActive
                        ? "text-[#141414] dark:text-[#F5F5F5]"
                        : "text-[#737373] [@media(hover:hover)]:hover:text-[#333333] dark:text-[#8E8E8E] dark:[@media(hover:hover)]:hover:text-[#CCCCCC]"
                    } ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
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
            data-testid="view-mode-stage"
            data-mode={mode}
            data-focused-index={focusedIndex}
            onPointerLeave={(e) => {
              if (e.pointerType !== "touch") setHoveredIndex(null);
            }}
            className="relative h-[162px] w-[260px]"
          >
            {safeItems.map((item, idx) => {
              const isFocused = idx === focusedIndex;
              const isHovered = !disabled && hoveredIndex === idx;
              const isHero = mode === "focus" && isFocused;

              const cardBgClass = isHero
                ? isHovered
                  ? "bg-[#DEDEDE] dark:bg-[#303030]"
                  : "bg-[#E4E4E4] dark:bg-[#2B2B2B]"
                : isFocused
                  ? isHovered
                    ? "bg-[#E0E0E0] dark:bg-[#2D2D2D]"
                    : "bg-[#E6E6E6] dark:bg-[#282828]"
                  : isHovered
                    ? "bg-[#ECECEC] dark:bg-[#212121]"
                    : "bg-[#F4F4F4] dark:bg-[#1A1A1A]";

              const iconWellClass = isHero
                ? "bg-[#D4D4D4] text-[#141414] dark:bg-[#3B3B3B] dark:text-[#FAFAFA]"
                : isFocused
                  ? "bg-[#D8D8D8] text-[#141414] dark:bg-[#373737] dark:text-[#F5F5F5]"
                  : isHovered
                    ? "bg-[#E0E0E0] text-[#333333] dark:bg-[#2B2B2B] dark:text-[#C2C2C2]"
                    : "bg-[#EAEAEA] text-[#666666] dark:bg-[#232323] dark:text-[#9E9E9E]";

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
                  disabled={disabled}
                  tabIndex={disabled ? -1 : isFocused ? 0 : -1}
                  onPointerEnter={(e) => {
                    if (!disabled && e.pointerType !== "touch") setHoveredIndex(idx);
                  }}
                  onClick={(e) => {
                    if (disabled) return;
                    e.stopPropagation();
                    selectFocus(idx);
                  }}
                  onKeyDown={(e) => {
                    if (disabled) return;
                    let next: number | null = null;
                    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % safeItems.length;
                    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + safeItems.length) % safeItems.length;
                    else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = safeItems.length - 1;
                    if (next !== null) {
                      e.preventDefault();
                      selectFocus(next, true);
                    }
                  }}
                  className={`absolute top-0 left-0 overflow-hidden text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${cardBgClass} ${
                    disabled ? "pointer-events-none" : "cursor-pointer"
                  }`}
                  style={{
                    zIndex: isFocused ? 20 : 10 - idx,
                  }}
                >
                  <div
                    ref={(el) => {
                      iconRefs.current[idx] = el;
                    }}
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0 left-0 flex items-center justify-center transition-colors duration-200 ${iconWellClass}`}
                  >
                    {item.icon}
                  </div>

                  <div
                    ref={(el) => {
                      textRefs.current[idx] = el;
                    }}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 flex flex-col whitespace-nowrap"
                  >
                    <span
                      className={`text-[11.5px] leading-[13px] font-medium tracking-[-0.015em] transition-colors duration-200 ${
                        isFocused ? "text-[#141414] dark:text-[#F7F7F7]" : "text-[#333333] dark:text-[#CECECE]"
                      }`}
                    >
                      {item.title}
                    </span>
                    <span
                      className={`mt-[2px] text-[9.5px] leading-[11px] font-normal tracking-[-0.005em] transition-colors duration-200 ${
                        isFocused ? "text-[#575757] dark:text-[#B4B4B4]" : "text-[#666666] dark:text-[#949494]"
                      }`}
                    >
                      {item.subtitle}
                    </span>
                  </div>

                  <div
                    ref={(el) => {
                      heroRefs.current[idx] = el;
                    }}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col gap-[7px]"
                  >
                    <div className="h-px w-full bg-black/[0.08] dark:bg-white/[0.08]" />
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#666666] dark:text-[#A8A8A8]">{item.specLabel}</span>
                      <span className="font-medium text-[#141414] dark:text-[#E5E5E5]">{item.specValue}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#666666] dark:text-[#A8A8A8]">{item.specSubLabel}</span>
                      <span className="font-medium tabular-nums text-[#141414] dark:text-[#E5E5E5]">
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
