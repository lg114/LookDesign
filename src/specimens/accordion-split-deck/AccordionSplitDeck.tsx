"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloudRain, Headphones, Moon } from "lucide-react";

export interface SplitPanelItem<T extends string = string> {
  id: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

export interface AccordionSplitDeckProps<T extends string = string> {
  items?: readonly SplitPanelItem<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (nextId: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

const ic = "h-[14px] w-[14px]";
const DEFAULT_PANELS: readonly SplitPanelItem[] = [
  { id: "design", label: "Focus", description: "Soft binaural flow", icon: <Headphones className={ic} strokeWidth={1.8} aria-hidden="true" /> },
  { id: "motion", label: "Rain", description: "Window drizzle", icon: <CloudRain className={ic} strokeWidth={1.8} aria-hidden="true" /> },
  { id: "layout", label: "Night", description: "Warm ambient drift", icon: <Moon className={ic} strokeWidth={1.8} aria-hidden="true" /> },
];

const ACTIVE_W = 156, IDLE_W = 46, HOVER_BOOST = 7;
const SPLIT_K = 380, SPLIT_D = 2 * Math.sqrt(SPLIT_K) * 0.78;
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

const getTargets = (count: number, activeIdx: number, hoveredIdx: number | null) => {
  const hoverOther = hoveredIdx !== null && hoveredIdx !== activeIdx;
  return Array.from({ length: count }, (_, i) =>
    i === activeIdx ? (hoverOther ? ACTIVE_W - HOVER_BOOST : ACTIVE_W) : hoverOther && i === hoveredIdx ? IDLE_W + HOVER_BOOST : IDLE_W
  );
};

export function AccordionSplitDeck<T extends string = string>({
  items,
  value: controlledValue,
  defaultValue,
  onChange,
  ariaLabel = "Accordion split deck",
  disabled = false,
  className = "",
}: AccordionSplitDeckProps<T>) {
  const panels = (items && items.length > 0 ? items : DEFAULT_PANELS) as readonly SplitPanelItem<T>[];
  const [internalValue, setInternalValue] = useState<T>(() => defaultValue ?? panels[0].id);
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;
  const activeIndex = Math.max(0, panels.findIndex((item) => item.id === currentValue));
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const panelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const rt = useRef({
    springs: getTargets(panels.length, activeIndex, null).map((w) => ({ val: w, vel: 0, target: w })),
    wake: () => {},
    reduced: false,
  });

  const totalW = ACTIVE_W + Math.max(0, panels.length - 1) * IDLE_W;
  const rawCopyW = `max(0px, calc((100cqi - ${Math.max(0, panels.length - 1) * 8}px) * ${ACTIVE_W} / ${totalW} - 32px))`;
  const copyWidth = panels.length === 3 ? `min(124px, ${rawCopyW})` : rawCopyW;

  const applyWidths = useCallback(() => {
    rt.current.springs.forEach((sp, i) => {
      const el = panelRefs.current[i];
      if (el) el.style.flexGrow = Math.max(1, sp.val).toFixed(3);
    });
  }, []);

  const snapToTargets = useCallback(() => {
    for (const sp of rt.current.springs) { sp.val = sp.target; sp.vel = 0; }
    applyWidths();
  }, [applyWidths]);

  useLayoutEffect(applyWidths, [applyWidths]);

  useEffect(() => {
    if (disabled) setHoveredIndex(null);
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) snapToTargets();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [snapToTargets]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      let moving = false;

      for (const sp of rt.current.springs) {
        if (rt.current.reduced) { sp.val = sp.target; sp.vel = 0; continue; }
        sp.vel += ((sp.target - sp.val) * SPLIT_K - sp.vel * SPLIT_D) * dt;
        sp.val += sp.vel * dt;
        if (Math.abs(sp.target - sp.val) < 0.08 && Math.abs(sp.vel) < 0.25) { sp.val = sp.target; sp.vel = 0; }
        else moving = true;
      }
      applyWidths();
      if (moving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const state = rt.current;
    state.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { state.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [applyWidths]);

  useEffect(() => {
    const targets = getTargets(panels.length, activeIndex, disabled ? null : hoveredIndex);
    if (rt.current.springs.length !== panels.length) {
      rt.current.springs = targets.map((w) => ({ val: w, vel: 0, target: w }));
    } else {
      targets.forEach((t, i) => { rt.current.springs[i].target = t; });
    }
    if (rt.current.reduced) snapToTargets();
    else rt.current.wake();
  }, [panels.length, activeIndex, hoveredIndex, disabled, snapToTargets]);

  const selectIndex = (nextIdx: number, focus = false) => {
    if (disabled) return;
    const i = Math.max(0, Math.min(panels.length - 1, nextIdx));
    if (focus) panelRefs.current[i]?.focus();
    const next = panels[i];
    if (!next || next.id === currentValue) return;
    if (controlledValue === undefined) setInternalValue(next.id);
    onChange?.(next.id);
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid="accordion-split-deck"
      onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredIndex(null); }}
      className={`flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px] select-none ${className}`}
      style={{ containerType: "inline-size" }}
    >
      {panels.map((panel, index) => {
        const isActive = index === activeIndex;
        const isHovered = !disabled && hoveredIndex === index && !isActive;

        return (
          <button
            key={panel.id}
            ref={(el) => { panelRefs.current[index] = el; }}
            type="button"
            role="radio"
            data-testid={`split-panel-${panel.id}`}
            aria-checked={isActive}
            aria-label={panel.description ? `${panel.label} — ${panel.description}` : panel.label}
            tabIndex={disabled || !isActive ? -1 : 0}
            disabled={disabled}
            onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHoveredIndex(index); }}
            onClick={(e) => { if (!disabled) { e.stopPropagation(); selectIndex(index); } }}
            onKeyDown={(e) => {
              if (disabled) return;
              const n = panels.length;
              const keys: Record<string, number> = {
                ArrowRight: (activeIndex + 1) % n, ArrowDown: (activeIndex + 1) % n,
                ArrowLeft: (activeIndex - 1 + n) % n, ArrowUp: (activeIndex - 1 + n) % n,
                Home: 0, End: n - 1,
              };
              if (e.key in keys) { e.preventDefault(); selectIndex(keys[e.key], true); }
            }}
            className={`relative min-w-0 overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
              isActive ? "bg-[#E7E7E7] dark:bg-[#282828]" : isHovered ? "bg-[#EFEFEF] dark:bg-[#222222]" : "bg-[#F5F5F5] dark:bg-[#1C1C1C]"
            } ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
            style={{ flexShrink: 1, flexBasis: "0%" }}
          >
            {panel.icon && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-4 left-4 flex h-[14px] w-[14px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none ${
                  isActive ? "text-[#141414] dark:text-[#E5E5E5]" : isHovered ? "text-[#555555] dark:text-[#A8A8A8]" : "text-[#767676] dark:text-[#8E8E8E]"
                }`}
              >
                {panel.icon}
              </span>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-4 left-4 motion-reduce:!transition-none"
              style={{
                width: copyWidth,
                opacity: isActive ? 1 : 0,
                transform: isActive ? "translate(0px, 0px)" : "translate(0px, 6px)",
                transition: isActive
                  ? `opacity 220ms ${EASE_OUT} 85ms, transform 280ms ${EASE_OUT} 65ms`
                  : "opacity 100ms ease-out 0ms, transform 140ms ease-out 0ms",
              }}
            >
              <div className="truncate text-[15px] leading-none font-medium tracking-[-0.02em] text-[#141414] dark:text-[#FAFAFA]">{panel.label}</div>
              {panel.description && <p className="mt-[6px] truncate text-[11px] leading-none text-[#5C5C5C] dark:text-[#969696]">{panel.description}</p>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
