"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";

export interface AccordionItem {
  id: string;
  question: string;
  answer: string;
}

export interface DisclosureAccordionProps {
  items?: readonly AccordionItem[];
  openIds?: readonly string[];
  defaultOpenIds?: readonly string[];
  exclusive?: boolean;
  onOpenChange?: (nextOpenIds: string[]) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_ITEMS: readonly AccordionItem[] = [
  { id: "lookdesign", question: "What is LookDesign?", answer: "Tactile UI components built to inspect and copy directly." },
  { id: "self-contained", question: "Zero external CSS?", answer: "Single-file React components with pure tonal tokens." },
  { id: "accessible", question: "Accessible by default?", answer: "Keyboard focus, ARIA states, and reduced-motion built in." },
];

const SPRING_K = 380;
const SPRING_DAMP = 2 * Math.sqrt(SPRING_K) * 0.88;
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

interface HeightSpring {
  val: number;
  vel: number;
  target: number;
  isAuto: boolean;
}

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

export function DisclosureAccordion({
  items = DEFAULT_ITEMS,
  openIds: controlledOpenIds,
  defaultOpenIds,
  exclusive = false,
  onOpenChange,
  disabled = false,
  className = "w-[276px] max-w-full",
}: DisclosureAccordionProps) {
  const baseId = useId();
  const [initialOpenSet] = useState<Set<string>>(() => {
    const src = controlledOpenIds ?? defaultOpenIds ?? (items[0] ? [items[0].id] : []);
    return new Set(exclusive ? src.slice(0, 1) : src);
  });
  const [internalOpenIds, setInternalOpenIds] = useState<string[]>(() => Array.from(initialOpenSet));
  const openIds = controlledOpenIds !== undefined ? controlledOpenIds : internalOpenIds;

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pressedId, setPressedId] = useState<string | null>(null);

  const dom = useRef({
    triggers: [] as (HTMLButtonElement | null)[],
    panels: {} as Record<string, HTMLDivElement | null>,
    contents: {} as Record<string, HTMLDivElement | null>,
  });
  const rt = useRef({
    springs: {} as Record<string, HeightSpring>,
    wake: () => {},
    reduced: false,
    lastOpenIds: openIds as readonly string[],
  });

  const snapPanels = useCallback(
    (activeIds: readonly string[]) => {
      const openSet = new Set(activeIds);
      for (const item of items) {
        const panelEl = dom.current.panels[item.id];
        if (!panelEl) continue;
        const open = openSet.has(item.id);
        const h = dom.current.contents[item.id]?.offsetHeight ?? 0;
        rt.current.springs[item.id] = { val: open ? h : 0, vel: 0, target: open ? h : 0, isAuto: open };
        panelEl.style.height = open ? "auto" : "0px";
      }
    },
    [items]
  );

  useLayoutEffect(() => { snapPanels(rt.current.lastOpenIds); }, [snapPanels]);

  useEffect(() => {
    const alive = new Set(items.map((it) => it.id));
    for (const k of Object.keys(rt.current.springs)) {
      if (!alive.has(k)) delete rt.current.springs[k];
    }
  }, [items]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) snapPanels(rt.current.lastOpenIds);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [snapPanels]);

  const clearPress = useCallback(() => setPressedId(null), []);

  useEffect(() => {
    if (disabled) { setHoveredId(null); setPressedId(null); }
  }, [disabled]);

  useEffect(() => {
    if (pressedId === null) return;
    window.addEventListener("pointerup", clearPress);
    window.addEventListener("pointercancel", clearPress);
    window.addEventListener("blur", clearPress);
    return () => {
      window.removeEventListener("pointerup", clearPress);
      window.removeEventListener("pointercancel", clearPress);
      window.removeEventListener("blur", clearPress);
    };
  }, [pressedId, clearPress]);

  const syncTargets = useCallback(
    (nextOpenIds: readonly string[]) => {
      const openSet = new Set(nextOpenIds);
      const { springs, reduced } = rt.current;

      for (const item of items) {
        const sp = (springs[item.id] ??= { val: 0, vel: 0, target: 0, isAuto: false });
        const panelEl = dom.current.panels[item.id];
        const contentEl = dom.current.contents[item.id];
        if (!panelEl || !contentEl) continue;

        const measured = contentEl.offsetHeight;
        const shouldOpen = openSet.has(item.id);
        if (sp.isAuto) { sp.val = measured; sp.isAuto = false; }
        sp.target = shouldOpen ? measured : 0;

        if (reduced) {
          sp.val = sp.target;
          sp.vel = 0;
          sp.isAuto = shouldOpen;
          panelEl.style.height = shouldOpen ? "auto" : "0px";
        } else {
          panelEl.style.height = `${Math.max(0, sp.val).toFixed(2)}px`;
        }
      }
      if (!reduced) rt.current.wake();
    },
    [items]
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const { springs, reduced } = rt.current;
      let moving = false;

      for (const item of items) {
        const sp = springs[item.id];
        const panelEl = dom.current.panels[item.id];
        const contentEl = dom.current.contents[item.id];
        if (!sp || !panelEl || sp.isAuto) continue;
        if (sp.target > 0 && contentEl) sp.target = contentEl.offsetHeight;

        if (reduced) {
          sp.val = sp.target; sp.vel = 0; sp.isAuto = sp.target > 0;
          panelEl.style.height = sp.target > 0 ? "auto" : "0px";
          continue;
        }

        sp.vel += ((sp.target - sp.val) * SPRING_K - sp.vel * SPRING_DAMP) * dt;
        sp.val += sp.vel * dt;
        if (Math.abs(sp.target - sp.val) < 0.25 && Math.abs(sp.vel) < 0.8) {
          sp.val = sp.target;
          sp.vel = 0;
          sp.isAuto = sp.target > 0;
          panelEl.style.height = sp.target > 0 ? "auto" : "0px";
        } else {
          panelEl.style.height = `${Math.max(0, sp.val).toFixed(2)}px`;
          moving = true;
        }
      }
      if (moving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const state = rt.current;
    state.wake = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    return () => {
      state.wake = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [items]);

  useEffect(() => {
    if (sameIds(rt.current.lastOpenIds, openIds)) return;
    rt.current.lastOpenIds = [...openIds];
    syncTargets(openIds);
  }, [openIds, syncTargets]);

  return (
    <div data-testid="disclosure-accordion" className={`flex max-w-full flex-col gap-[8px] select-none ${className}`}>
      {items.map((item, index) => {
        const isOpen = openIds.includes(item.id);
        const isHovered = !disabled && hoveredId === item.id;
        const isPressed = !disabled && pressedId === item.id;
        const panelId = `${baseId}-panel-${item.id}`;
        const triggerId = `${baseId}-trigger-${item.id}`;

        return (
          <div
            key={item.id}
            data-testid={`accordion-card-${item.id}`}
            data-open={isOpen ? "true" : "false"}
            className={`overflow-hidden rounded-[14px] transition-[background-color] duration-200 ease-out motion-reduce:transition-none ${
              isOpen
                ? "bg-[#EAEAEA] dark:bg-[#252525]"
                : isHovered
                  ? "bg-[#EFEFEF] dark:bg-[#222222]"
                  : "bg-[#F4F4F4] dark:bg-[#1D1D1D]"
            }`}
          >
            <button
              id={triggerId}
              ref={(el) => { dom.current.triggers[index] = el; }}
              type="button"
              data-testid={`accordion-trigger-${item.id}`}
              disabled={disabled}
              tabIndex={disabled ? -1 : 0}
              aria-expanded={isOpen}
              aria-controls={panelId}
              onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHoveredId(item.id); }}
              onPointerLeave={(e) => {
                setPressedId((cur) => (cur === item.id ? null : cur));
                if (e.pointerType !== "touch") setHoveredId((cur) => (cur === item.id ? null : cur));
              }}
              onPointerDown={(e) => {
                if (!disabled && (e.pointerType !== "mouse" || e.button === 0)) setPressedId(item.id);
              }}
              onPointerUp={clearPress}
              onPointerCancel={clearPress}
              onBlur={clearPress}
              onKeyDown={(e) => {
                if (disabled) return;
                const n = items.length;
                const map: Record<string, number> = {
                  ArrowDown: (index + 1) % n,
                  ArrowUp: (index - 1 + n) % n,
                  Home: 0,
                  End: n - 1,
                };
                if (e.key in map) {
                  e.preventDefault();
                  dom.current.triggers[map[e.key]]?.focus();
                }
              }}
              onClick={(e) => {
                if (disabled) return;
                e.stopPropagation();
                const exists = openIds.includes(item.id);
                const next = exclusive ? (exists ? [] : [item.id]) : exists ? openIds.filter((id) => id !== item.id) : [...openIds, item.id];
                if (controlledOpenIds === undefined) setInternalOpenIds(next);
                onOpenChange?.(next);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-[14px] px-[15px] py-[12px] text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
                disabled ? "pointer-events-none" : "cursor-pointer"
              }`}
            >
              <span
                className={`min-w-0 flex-1 truncate text-[13px] leading-[1.35] font-medium tracking-[-0.015em] transition-colors duration-200 motion-reduce:transition-none ${
                  isOpen || isHovered ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#333333] dark:text-[#D8D8D8]"
                }`}
              >
                {item.question}
              </span>

              <span
                aria-hidden="true"
                className={`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? "bg-[#DCDCDC] dark:bg-[#363636]"
                    : isHovered
                      ? "bg-[#E2E2E2] dark:bg-[#323232]"
                      : "bg-[#E8E8E8] dark:bg-[#2A2A2A]"
                }`}
                style={{ transform: isPressed ? "scale(0.9)" : isHovered && !isOpen ? "scale(1.04)" : "scale(1)" }}
              >
                <Plus
                  className={`h-[13px] w-[13px] motion-reduce:!transition-none ${
                    isOpen ? "text-[#141414] dark:text-[#F0F0F0]" : isHovered ? "text-[#262626] dark:text-[#E8E8E8]" : "text-[#666666] dark:text-[#9A9A9A]"
                  }`}
                  strokeWidth={2.1}
                  aria-hidden="true"
                  style={{
                    transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                    transition: "transform 280ms cubic-bezier(0.34, 1.45, 0.64, 1), color 180ms ease-out",
                  }}
                />
              </span>
            </button>

            <div
              id={panelId}
              role="region"
              ref={(el) => { dom.current.panels[item.id] = el; }}
              aria-labelledby={triggerId}
              aria-hidden={!isOpen}
              inert={!isOpen}
              className={`overflow-hidden ${initialOpenSet.has(item.id) ? "h-auto" : "h-0"}`}
              style={{ contain: "layout" }}
            >
              <div ref={(el) => { dom.current.contents[item.id] = el; }} className="px-[15px] pt-[1px] pr-[44px] pb-[14px]">
                <p
                  className="m-0 text-[12px] leading-[1.52] text-[#666666] motion-reduce:!transition-none dark:text-[#9A9A9A]"
                  style={{
                    opacity: isOpen ? 1 : 0,
                    transform: isOpen ? "translate(0px, 0px)" : "translate(0px, -4px)",
                    transition: isOpen
                      ? `opacity 220ms ${EASE_OUT} 45ms, transform 260ms ${EASE_OUT} 35ms`
                      : "opacity 110ms ease-out 0ms, transform 130ms ease-out 0ms",
                  }}
                >
                  {item.answer}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
