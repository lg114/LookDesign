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

const DEFAULT_PANELS: readonly SplitPanelItem[] = [
  {
    id: "design",
    label: "Focus",
    description: "Soft binaural flow",
    icon: <Headphones className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "motion",
    label: "Rain",
    description: "Window drizzle",
    icon: <CloudRain className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "layout",
    label: "Night",
    description: "Warm ambient drift",
    icon: <Moon className="h-[14px] w-[14px]" strokeWidth={1.8} aria-hidden="true" />,
  },
];

const ACTIVE_WEIGHT = 156;
const IDLE_WEIGHT = 46;
const HOVER_BOOST = 7;

const SPLIT_STIFFNESS = 380;
const SPLIT_DAMP = 2 * Math.sqrt(SPLIT_STIFFNESS) * 0.78;

interface PanelSpring {
  val: number;
  vel: number;
  target: number;
}

function getTargetWeights(count: number, activeIndex: number, hoveredIndex: number | null): number[] {
  const hoveringInactive = hoveredIndex !== null && hoveredIndex !== activeIndex;
  return Array.from({ length: count }, (_, i) => {
    if (i === activeIndex) return hoveringInactive ? ACTIVE_WEIGHT - HOVER_BOOST : ACTIVE_WEIGHT;
    if (hoveringInactive && i === hoveredIndex) return IDLE_WEIGHT + HOVER_BOOST;
    return IDLE_WEIGHT;
  });
}

export function AccordionSplitDeck<T extends string = string>({
  items,
  value: controlledValue,
  defaultValue,
  onChange,
  ariaLabel = "Accordion split deck",
  disabled = false,
  className = "",
}: AccordionSplitDeckProps<T>) {
  const resolvedItems = (items && items.length > 0 ? items : DEFAULT_PANELS) as readonly SplitPanelItem<T>[];
  const [internalValue, setInternalValue] = useState<T>(
    () => defaultValue ?? resolvedItems[0].id
  );
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;
  const activeIndex = Math.max(
    0,
    resolvedItems.findIndex((item) => item.id === currentValue)
  );
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const panelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const springsRef = useRef<PanelSpring[]>(
    getTargetWeights(resolvedItems.length, activeIndex, null).map((w) => ({
      val: w,
      vel: 0,
      target: w,
    }))
  );
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);

  const totalWeight = ACTIVE_WEIGHT + Math.max(0, resolvedItems.length - 1) * IDLE_WEIGHT;
  const totalGapPx = Math.max(0, resolvedItems.length - 1) * 8;
  const rawCopyWidth = `max(0px, calc((100cqi - ${totalGapPx}px) * ${ACTIVE_WEIGHT} / ${totalWeight} - 32px))`;
  const copyWidth = resolvedItems.length === 3 ? `min(124px, ${rawCopyWidth})` : rawCopyWidth;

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

  const applyPanelWidths = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      const el = panelRefs.current[i];
      if (el) el.style.flexGrow = Math.max(1, springs[i].val).toFixed(3);
    }
  }, []);

  const snapSpringsToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      springs[i].val = springs[i].target;
      springs[i].vel = 0;
    }
    applyPanelWidths();
  }, [applyPanelWidths]);

  useLayoutEffect(() => {
    applyPanelWidths();
  }, [applyPanelWidths]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapSpringsToTargets();
  }, [reducedMotion, snapSpringsToTargets]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const springs = springsRef.current;
      let anyMoving = false;

      for (let i = 0; i < springs.length; i++) {
        const sp = springs[i];
        if (reducedRef.current) {
          sp.val = sp.target;
          sp.vel = 0;
          continue;
        }
        sp.vel += ((sp.target - sp.val) * SPLIT_STIFFNESS - sp.vel * SPLIT_DAMP) * dt;
        sp.val += sp.vel * dt;

        const done = Math.abs(sp.target - sp.val) < 0.08 && Math.abs(sp.vel) < 0.25;
        if (done) {
          sp.val = sp.target;
          sp.vel = 0;
        } else {
          anyMoving = true;
        }
      }

      applyPanelWidths();
      if (anyMoving) rafId = requestAnimationFrame(tick);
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
  }, [applyPanelWidths]);

  useEffect(() => {
    const targets = getTargetWeights(resolvedItems.length, activeIndex, disabled ? null : hoveredIndex);
    if (springsRef.current.length !== resolvedItems.length) {
      springsRef.current = targets.map((w) => ({ val: w, vel: 0, target: w }));
    } else {
      for (let i = 0; i < targets.length; i++) {
        springsRef.current[i].target = targets[i];
      }
    }
    if (reducedMotion) {
      snapSpringsToTargets();
      return;
    }
    wakeRef.current();
  }, [resolvedItems.length, activeIndex, hoveredIndex, disabled, reducedMotion, snapSpringsToTargets]);

  const selectIndex = (nextIndex: number, focusPanel = false) => {
    if (disabled) return;
    const clamped = Math.max(0, Math.min(resolvedItems.length - 1, nextIndex));
    if (focusPanel) panelRefs.current[clamped]?.focus();
    const nextItem = resolvedItems[clamped];
    if (!nextItem || nextItem.id === currentValue) return;
    if (controlledValue === undefined) setInternalValue(nextItem.id);
    onChange?.(nextItem.id);
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid="accordion-split-deck"
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHoveredIndex(null);
      }}
      className={`flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px] select-none ${className}`}
      style={{ containerType: "inline-size" }}
    >
      {resolvedItems.map((panel, index) => {
        const isActive = index === activeIndex;
        const isHovered = !disabled && hoveredIndex === index && !isActive;

        return (
          <button
            key={panel.id}
            ref={(el) => {
              panelRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            data-testid={`split-panel-${panel.id}`}
            aria-checked={isActive}
            aria-label={panel.description ? `${panel.label} — ${panel.description}` : panel.label}
            tabIndex={disabled ? -1 : isActive ? 0 : -1}
            disabled={disabled}
            onPointerEnter={(e) => {
              if (!disabled && e.pointerType !== "touch") setHoveredIndex(index);
            }}
            onClick={(e) => {
              if (disabled) return;
              e.stopPropagation();
              selectIndex(index);
            }}
            onKeyDown={(e) => {
              if (disabled) return;
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                selectIndex((activeIndex + 1) % resolvedItems.length, true);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                selectIndex((activeIndex - 1 + resolvedItems.length) % resolvedItems.length, true);
              } else if (e.key === "Home") {
                e.preventDefault();
                selectIndex(0, true);
              } else if (e.key === "End") {
                e.preventDefault();
                selectIndex(resolvedItems.length - 1, true);
              }
            }}
            className={`relative min-w-0 overflow-hidden rounded-[14px] text-left transition-[background-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
              isActive
                ? "bg-[#E7E7E7] dark:bg-[#282828]"
                : isHovered
                  ? "bg-[#EFEFEF] dark:bg-[#222222]"
                  : "bg-[#F5F5F5] dark:bg-[#1C1C1C]"
            } ${
              disabled ? "pointer-events-none" : "cursor-pointer"
            }`}
            style={{
              flexShrink: 1,
              flexBasis: "0%",
            }}
          >
            {panel.icon ? (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-4 left-4 flex h-[14px] w-[14px] items-center justify-center transition-colors duration-200 motion-reduce:!transition-none ${
                  isActive
                    ? "text-[#141414] dark:text-[#E5E5E5]"
                    : isHovered
                      ? "text-[#555555] dark:text-[#A8A8A8]"
                      : "text-[#767676] dark:text-[#8E8E8E]"
                }`}
              >
                {panel.icon}
              </span>
            ) : null}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-4 left-4 motion-reduce:!transition-none"
              style={{
                width: copyWidth,
                opacity: isActive ? 1 : 0,
                transform: isActive ? "translate(0px, 0px)" : "translate(0px, 6px)",
                transition: isActive
                  ? "opacity 220ms cubic-bezier(0.22, 1, 0.36, 1) 85ms, transform 280ms cubic-bezier(0.22, 1, 0.36, 1) 65ms"
                  : "opacity 100ms ease-out 0ms, transform 140ms ease-out 0ms",
              }}
            >
              <div className="truncate text-[15px] leading-none font-medium tracking-[-0.02em] text-[#141414] dark:text-[#FAFAFA]">
                {panel.label}
              </div>
              {panel.description ? (
                <p className="mt-[6px] truncate text-[11px] leading-none text-[#5C5C5C] dark:text-[#969696]">
                  {panel.description}
                </p>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}
