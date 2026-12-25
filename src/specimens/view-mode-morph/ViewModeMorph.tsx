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
  items?: readonly ViewMorphItem[];
  mode?: ViewMorphMode;
  defaultMode?: ViewMorphMode;
  onModeChange?: (mode: ViewMorphMode) => void;
  focusedIndex?: number;
  defaultFocusedIndex?: number;
  onFocusChange?: (index: number) => void;
  disabled?: boolean;
  className?: string;
}

interface CardPose {
  x: number; y: number; w: number; h: number; r: number;
  ix: number; iy: number; isize: number; tx: number; ty: number; heroOp: number;
}
type PoseKey = keyof CardPose;
interface SpringChannel { pos: number; vel: number; }
type CardSpring = Record<PoseKey, SpringChannel>;

const DEFAULT_ITEMS: readonly ViewMorphItem[] = [
  { id: "tokens", title: "Tokens", subtitle: "Color & type", specLabel: "Palette", specValue: "Neutral", specSubLabel: "Scale", specSubValue: "4 steps", icon: <Layers className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" /> },
  { id: "motion", title: "Motion", subtitle: "Spring curve", specLabel: "Model", specValue: "2nd-order", specSubLabel: "Damping", specSubValue: "0.80", icon: <Sparkles className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" /> },
  { id: "layout", title: "Layout", subtitle: "Spatial grid", specLabel: "Engine", specValue: "Shared", specSubLabel: "Reflow", specSubValue: "0 ms", icon: <Compass className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" /> },
  { id: "surface", title: "Surface", subtitle: "Tonal depth", specLabel: "Contrast", specValue: "Borderless", specSubLabel: "Layer", specSubValue: "GPU", icon: <SlidersHorizontal className="h-[12px] w-[12px]" strokeWidth={1.85} aria-hidden="true" /> },
];

const MODES: readonly { id: ViewMorphMode; label: string; icon: React.ReactNode }[] = [
  { id: "list", label: "List", icon: <List className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" /> },
  { id: "grid", label: "Grid", icon: <LayoutGrid className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" /> },
  { id: "focus", label: "Focus", icon: <PanelLeft className="h-[12px] w-[12px]" strokeWidth={1.9} aria-hidden="true" /> },
];

const STAGE_W = 260;
const STAGE_H = 162;
const TOTAL_H = 198;

const CARD_K = [370, 342, 318, 296] as const;
const CARD_ZETA = 0.81;
const CARD_C = CARD_K.map((k) => 2 * Math.sqrt(k) * CARD_ZETA);
const FALLBACK_K = 320;
const FALLBACK_C = 2 * Math.sqrt(FALLBACK_K) * CARD_ZETA;
const INNER_K = 400;
const INNER_C = 2 * Math.sqrt(INNER_K) * 0.84;
const PILL_K = 430;
const PILL_C = 2 * Math.sqrt(PILL_K) * 0.82;

const OUTER_KEYS: readonly PoseKey[] = ["x", "y", "w", "h"];
const INNER_KEYS: readonly PoseKey[] = ["ix", "iy", "isize", "tx", "ty"];
const POSE_KEYS: readonly PoseKey[] = [...OUTER_KEYS, "r", ...INNER_KEYS, "heroOp"];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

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
  if (mode === "list") return { x: 0, y: slot * 42, w: STAGE_W, h: 36, r: 11, ix: 8, iy: 7, isize: 22, tx: 39, ty: 5, heroOp: 0 };
  if (mode === "grid") return { x: (slot % 2) * 134, y: Math.floor(slot / 2) * 85, w: 126, h: 77, r: 13, ix: 11, iy: 10, isize: 24, tx: 11, ty: 41, heroOp: 0 };
  if (slot === 0) return { x: 0, y: 0, w: 132, h: STAGE_H, r: 14, ix: 12, iy: 12, isize: 28, tx: 12, ty: 52, heroOp: 1 };
  return { x: 140, y: (slot - 1) * 56, w: 120, h: 50, r: 11, ix: 9, iy: 14, isize: 22, tx: 38, ty: 12, heroOp: 0 };
}

const makeSpring = (p: CardPose): CardSpring =>
  Object.fromEntries(POSE_KEYS.map((k) => [k, { pos: p[k], vel: 0 }])) as CardSpring;

function snapSpring(s: CardSpring, p: CardPose) {
  for (const k of POSE_KEYS) { s[k].pos = p[k]; s[k].vel = 0; }
}

function stepCh(ch: SpringChannel, target: number, k: number, c: number, dt: number, posEps = 0.08, velEps = 0.4): boolean {
  const nv = ch.vel + ((target - ch.pos) * k - ch.vel * c) * dt;
  const np = ch.pos + nv * dt;
  if (Math.abs(target - np) < posEps && Math.abs(nv) < velEps) {
    ch.pos = target; ch.vel = 0; return true;
  }
  ch.pos = np; ch.vel = nv; return false;
}

function stepCardSpring(s: CardSpring, t: CardPose, outerK: number, outerC: number, dt: number): boolean {
  let ok = true;
  for (const k of OUTER_KEYS) if (!stepCh(s[k], t[k], outerK, outerC, dt)) ok = false;
  if (!stepCh(s.r, t.r, INNER_K, INNER_C, dt, 0.04, 0.2)) ok = false;
  for (const k of INNER_KEYS) if (!stepCh(s[k], t[k], INNER_K, INNER_C, dt)) ok = false;
  if (!stepCh(s.heroOp, t.heroOp, INNER_K, INNER_C, dt, 0.005, 0.04)) ok = false;
  return ok;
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
  const focusedIndex = clamp(controlledFocus !== undefined ? controlledFocus : internalFocus, 0, safeItems.length - 1);

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const dom = useRef({
    container: null as HTMLDivElement | null,
    modeBtns: [] as Array<HTMLButtonElement | null>,
    cardBtns: [] as Array<HTMLButtonElement | null>,
    pill: null as HTMLDivElement | null,
    icons: [] as Array<HTMLDivElement | null>,
    texts: [] as Array<HTMLDivElement | null>,
    heros: [] as Array<HTMLDivElement | null>,
  });

  const initModeIdx = Math.max(0, MODES.findIndex((m) => m.id === mode));
  const rt = useRef({
    mode,
    focused: focusedIndex,
    reduced: false,
    pill: { pos: initModeIdx * 26, vel: 0, target: initModeIdx * 26 },
    springs: safeItems.map((_, i) => makeSpring(getTargetPose(mode, getSlotIndex(i, mode, focusedIndex, safeItems.length)))),
    targets: safeItems.map((_, i) => getTargetPose(mode, getSlotIndex(i, mode, focusedIndex, safeItems.length))),
    wake: () => {},
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => { if (disabled) setHoveredIndex(null); }, [disabled]);

  useEffect(() => {
    const el = dom.current.container;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0) return;
      const wR = rect.width / STAGE_W;
      const hR = rect.height > 0 ? rect.height / TOTAL_H : 1;
      const next = Math.round(clamp(Math.min(1, wR, hR), 0.6, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paintAll = useCallback(() => {
    const { pill, cardBtns, icons, texts, heros } = dom.current;
    const r = rt.current;
    if (pill) pill.style.transform = `translate(${r.pill.pos.toFixed(2)}px, 0)`;

    for (let i = 0; i < safeItems.length; i++) {
      const s = r.springs[i];
      const cardEl = cardBtns[i];
      if (cardEl) {
        cardEl.style.transform = `translate(${s.x.pos.toFixed(2)}px, ${s.y.pos.toFixed(2)}px)`;
        cardEl.style.width = `${Math.max(24, s.w.pos).toFixed(2)}px`;
        cardEl.style.height = `${Math.max(24, s.h.pos).toFixed(2)}px`;
        cardEl.style.borderRadius = `${s.r.pos.toFixed(2)}px`;
      }
      const iconEl = icons[i];
      if (iconEl) {
        const sz = Math.max(18, s.isize.pos);
        iconEl.style.transform = `translate(${s.ix.pos.toFixed(2)}px, ${s.iy.pos.toFixed(2)}px)`;
        iconEl.style.width = `${sz.toFixed(2)}px`;
        iconEl.style.height = `${sz.toFixed(2)}px`;
        iconEl.style.borderRadius = `${(sz * 0.28).toFixed(2)}px`;
      }
      const textEl = texts[i];
      if (textEl) textEl.style.transform = `translate(${s.tx.pos.toFixed(2)}px, ${s.ty.pos.toFixed(2)}px)`;
      const heroEl = heros[i];
      if (heroEl) {
        const op = clamp(s.heroOp.pos, 0, 1);
        heroEl.style.opacity = op.toFixed(3);
        heroEl.style.transform = `translate(0, ${((1 - op) * 6).toFixed(2)}px)`;
      }
    }
  }, [safeItems.length]);

  const snapAll = useCallback(() => {
    const r = rt.current;
    r.pill.pos = r.pill.target; r.pill.vel = 0;
    for (let i = 0; i < safeItems.length; i++) snapSpring(r.springs[i], r.targets[i]);
    paintAll();
  }, [safeItems.length, paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  useEffect(() => {
    rt.current.reduced = reducedMotion;
    if (reducedMotion) snapAll();
  }, [reducedMotion, snapAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const r = rt.current;
      if (r.reduced) { snapAll(); lastTs = 0; return; }

      let settled = stepCh(r.pill, r.pill.target, PILL_K, PILL_C, dt);
      for (let i = 0; i < safeItems.length; i++) {
        const slot = getSlotIndex(i, r.mode, r.focused, safeItems.length);
        if (!stepCardSpring(r.springs[i], r.targets[i], CARD_K[slot] ?? FALLBACK_K, CARD_C[slot] ?? FALLBACK_C, dt)) {
          settled = false;
        }
      }
      paintAll();
      if (!settled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    rt.current.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    const r = rt.current;
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [safeItems.length, paintAll, snapAll]);

  useEffect(() => {
    const r = rt.current;
    r.mode = mode;
    r.focused = focusedIndex;
    r.pill.target = Math.max(0, MODES.findIndex((m) => m.id === mode)) * 26;
    for (let i = 0; i < safeItems.length; i++) {
      r.targets[i] = getTargetPose(mode, getSlotIndex(i, mode, focusedIndex, safeItems.length));
    }
    if (r.reduced) snapAll();
    else r.wake();
  }, [mode, focusedIndex, safeItems.length, snapAll]);

  const selectMode = (nextMode: ViewMorphMode, focusTab = false) => {
    if (disabled) return;
    if (controlledMode === undefined) setInternalMode(nextMode);
    onModeChange?.(nextMode);
    if (focusTab) dom.current.modeBtns[MODES.findIndex((m) => m.id === nextMode)]?.focus();
  };

  const selectFocus = (nextIdx: number, focusBtn = false) => {
    if (disabled) return;
    const bounded = clamp(nextIdx, 0, safeItems.length - 1);
    if (controlledFocus === undefined) setInternalFocus(bounded);
    onFocusChange?.(bounded);
    if (focusBtn) dom.current.cardBtns[bounded]?.focus();
  };

  const activeModeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];
  const activeItem = safeItems[focusedIndex] ?? safeItems[0];

  return (
    <div ref={(el) => { dom.current.container = el; }} className={`relative flex h-full w-full items-center justify-center overflow-hidden px-3 py-2 select-none ${className}`}>
      <div className="relative shrink-0" style={{ width: `${(STAGE_W * stageScale).toFixed(2)}px`, height: `${(TOTAL_H * stageScale).toFixed(2)}px` }}>
        <div className="flex w-[260px] flex-col" style={stageScale < 1 ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" } : undefined}>
          <div className="mb-[8px] flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div data-testid="view-mode-status" className="flex min-w-0 items-center gap-1.5 text-[11px] leading-none font-medium tracking-[-0.01em]">
              <span className="shrink-0 text-[#141414] dark:text-[#E0E0E0]">{activeModeMeta.label}</span>
              <span aria-hidden="true" className="shrink-0 text-[#B5B5B5] dark:text-[#575757]">·</span>
              <span className="truncate text-[#666666] dark:text-[#9C9C9C]">{activeItem.title}</span>
            </div>

            <div role="group" aria-label="View layout" data-testid="view-mode-switcher" className="relative flex shrink-0 items-center rounded-[9px] bg-[#F0F0F0] p-[3px] dark:bg-[#1A1A1A]">
              <div
                ref={(el) => { dom.current.pill = el; }}
                aria-hidden="true"
                className="pointer-events-none absolute top-[3px] left-[3px] h-[22px] w-[26px] rounded-[6px] bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2D2D2D] dark:ring-0 dark:shadow-none"
              />
              {MODES.map((m, idx) => {
                const isActive = mode === m.id;
                const modeLabel = `${m.label} view`;
                return (
                  <button
                    key={m.id}
                    ref={(el) => { dom.current.modeBtns[idx] = el; }}
                    type="button"
                    data-testid={`view-mode-${m.id}`}
                    title={modeLabel}
                    aria-label={modeLabel}
                    aria-pressed={isActive}
                    disabled={disabled}
                    tabIndex={disabled ? -1 : 0}
                    onClick={(e) => { if (!disabled) { e.stopPropagation(); selectMode(m.id); } }}
                    onKeyDown={(e) => {
                      if (disabled) return;
                      const next =
                        e.key === "ArrowRight" ? (idx + 1) % MODES.length
                          : e.key === "ArrowLeft" ? (idx - 1 + MODES.length) % MODES.length
                            : e.key === "Home" ? 0
                              : e.key === "End" ? MODES.length - 1
                                : -1;
                      if (next >= 0) { e.preventDefault(); selectMode(MODES[next].id, true); }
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
            onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredIndex(null); }}
            className="relative h-[162px] w-[260px]"
          >
            {safeItems.map((item, idx) => {
              const isFocused = idx === focusedIndex;
              const isHovered = !disabled && hoveredIndex === idx;
              const isHero = mode === "focus" && isFocused;

              const cardBg = isHero
                ? isHovered ? "bg-[#DEDEDE] dark:bg-[#303030]" : "bg-[#E4E4E4] dark:bg-[#2B2B2B]"
                : isFocused
                  ? isHovered ? "bg-[#E0E0E0] dark:bg-[#2D2D2D]" : "bg-[#E6E6E6] dark:bg-[#282828]"
                  : isHovered ? "bg-[#ECECEC] dark:bg-[#212121]" : "bg-[#F4F4F4] dark:bg-[#1A1A1A]";

              const iconWell = isHero
                ? "bg-[#D4D4D4] text-[#141414] dark:bg-[#3B3B3B] dark:text-[#FAFAFA]"
                : isFocused
                  ? "bg-[#D8D8D8] text-[#141414] dark:bg-[#373737] dark:text-[#F5F5F5]"
                  : isHovered
                    ? "bg-[#E0E0E0] text-[#333333] dark:bg-[#2B2B2B] dark:text-[#C2C2C2]"
                    : "bg-[#EAEAEA] text-[#666666] dark:bg-[#232323] dark:text-[#9E9E9E]";

              return (
                <button
                  key={item.id}
                  ref={(el) => { dom.current.cardBtns[idx] = el; }}
                  type="button"
                  role="option"
                  data-testid={`morph-item-${item.id}`}
                  aria-selected={isFocused}
                  aria-label={`${item.title}, ${item.subtitle}`}
                  disabled={disabled}
                  tabIndex={disabled ? -1 : isFocused ? 0 : -1}
                  onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHoveredIndex(idx); }}
                  onClick={(e) => { if (!disabled) { e.stopPropagation(); selectFocus(idx); } }}
                  onKeyDown={(e) => {
                    if (disabled) return;
                    const len = safeItems.length;
                    const next =
                      e.key === "ArrowRight" || e.key === "ArrowDown" ? (idx + 1) % len
                        : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (idx - 1 + len) % len
                          : e.key === "Home" ? 0
                            : e.key === "End" ? len - 1
                              : -1;
                    if (next >= 0) { e.preventDefault(); selectFocus(next, true); }
                  }}
                  className={`absolute top-0 left-0 overflow-hidden text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${cardBg} ${
                    disabled ? "pointer-events-none" : "cursor-pointer"
                  }`}
                  style={{ zIndex: isFocused ? 20 : 10 - idx }}
                >
                  <div ref={(el) => { dom.current.icons[idx] = el; }} aria-hidden="true" className={`pointer-events-none absolute top-0 left-0 flex items-center justify-center transition-colors duration-200 ${iconWell}`}>
                    {item.icon}
                  </div>
                  <div ref={(el) => { dom.current.texts[idx] = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 flex flex-col whitespace-nowrap">
                    <span className={`text-[11.5px] leading-[13px] font-medium tracking-[-0.015em] transition-colors duration-200 ${isFocused ? "text-[#141414] dark:text-[#F7F7F7]" : "text-[#333333] dark:text-[#CECECE]"}`}>
                      {item.title}
                    </span>
                    <span className={`mt-[2px] text-[9.5px] leading-[11px] font-normal tracking-[-0.005em] transition-colors duration-200 ${isFocused ? "text-[#575757] dark:text-[#B4B4B4]" : "text-[#666666] dark:text-[#949494]"}`}>
                      {item.subtitle}
                    </span>
                  </div>
                  <div ref={(el) => { dom.current.heros[idx] = el; }} aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-col gap-[7px]">
                    <div className="h-px w-full bg-black/[0.08] dark:bg-white/[0.08]" />
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#666666] dark:text-[#A8A8A8]">{item.specLabel}</span>
                      <span className="font-medium text-[#141414] dark:text-[#E5E5E5]">{item.specValue}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] leading-none">
                      <span className="text-[#666666] dark:text-[#A8A8A8]">{item.specSubLabel}</span>
                      <span className="font-medium tabular-nums text-[#141414] dark:text-[#E5E5E5]">{item.specSubValue}</span>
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
