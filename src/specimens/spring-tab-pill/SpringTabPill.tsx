"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export interface SpringTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface SpringTabPillProps<T extends string = string> {
  items?: readonly SpringTabItem<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (nextId: T) => void;
  onInteract?: () => void;
  ariaLabel?: string;
  tabPaddingPx?: number;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_TABS: readonly SpringTabItem[] = [
  { id: "all", label: "All" },
  { id: "design", label: "Design" },
  { id: "motion", label: "Motion" },
  { id: "code", label: "Code" },
];

const PILL_K = 460;
const PILL_C = 2 * Math.sqrt(PILL_K) * 0.8;
const SHELL_K = 380;
const SHELL_C = 2 * Math.sqrt(SHELL_K) * 0.82;
const PRESS_K = 520;
const PRESS_C = 2 * Math.sqrt(PRESS_K) * 0.86;
const GHOST_TRANSITION =
  "opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nv = vel + ((target - v) * k - vel * c) * dt;
  return [v + nv * dt, nv];
}

export function SpringTabPill<T extends string = string>({
  items = DEFAULT_TABS as unknown as readonly SpringTabItem<T>[],
  value: controlledValue,
  defaultValue,
  onChange,
  onInteract,
  ariaLabel = "Tabs",
  tabPaddingPx,
  disabled = false,
  className = "",
}: SpringTabPillProps<T>) {
  const groupId = useId();
  const [internalValue, setInternalValue] = useState<T>(() => (defaultValue ?? items[0]?.id) as T);
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === currentValue));

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);
  const [measured, setMeasured] = useState(false);

  const dom = useRef({
    shell: null as HTMLDivElement | null,
    track: null as HTMLDivElement | null,
    ghost: null as HTMLDivElement | null,
    clip: null as HTMLDivElement | null,
    tabs: [] as Array<HTMLButtonElement | null>,
  });

  const rt = useRef({
    metrics: { tabs: [] as Array<{ left: number; width: number }>, trackWidth: 0 },
    activeIndex,
    hoveredIndex: null as number | null,
    reduced: false,
    ghostEngaged: false,
    onChange,
    onInteract,
    wake: () => {},
  });

  const phys = useRef({
    ready: false,
    x: 0, xVel: 0, targetX: 0,
    w: 0, wVel: 0, targetW: 0,
    shellX: 0, shellVel: 0,
    press: 0, pressVel: 0, targetPress: 0,
  });

  const applyVisuals = useCallback((x: number, w: number, xVel: number, shellX: number, press: number) => {
    const trackW = rt.current.metrics.trackWidth;
    const { clip, shell } = dom.current;
    if (trackW > 0 && clip) {
      const red = rt.current.reduced;
      const stretch = red ? 0 : Math.min(15, Math.abs(xVel) * 0.0085);
      const leftExp = xVel >= 0 ? stretch * 0.6 : stretch * 0.4;
      const rightExp = xVel >= 0 ? stretch * 0.4 : stretch * 0.6;
      const pressX = red ? 0 : Math.max(0, press) * 2;
      const pressY = red ? 0 : Math.max(0, press) * 1.5;
      const lx = clamp(x - leftExp + pressX, 0, trackW - 1);
      const rx = clamp(x + w + rightExp - pressX, lx + 1, trackW);
      clip.style.clipPath = `inset(${pressY.toFixed(2)}px ${(trackW - rx).toFixed(2)}px ${pressY.toFixed(2)}px ${lx.toFixed(2)}px round 999px)`;
    }
    if (shell) shell.style.transform = `translate(${shellX.toFixed(2)}px, 0)`;
  }, []);

  useEffect(() => {
    rt.current.activeIndex = activeIndex;
    rt.current.hoveredIndex = hoveredIndex;
    rt.current.onChange = onChange;
    rt.current.onInteract = onInteract;
  }, [activeIndex, hoveredIndex, onChange, onInteract]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      const p = phys.current;
      if (mq.matches && p.ready) {
        p.x = p.targetX; p.w = p.targetW;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = p.targetPress = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [applyVisuals]);

  const syncGhost = useCallback((index: number | null) => {
    const el = dom.current.ghost;
    if (!el) return;
    const tr = rt.current.reduced ? "none" : GHOST_TRANSITION;
    if (index === null) {
      rt.current.ghostEngaged = false;
      el.style.transition = tr;
      el.style.opacity = "0";
      return;
    }
    const m = rt.current.metrics.tabs[index];
    if (!m) return;
    if (!rt.current.ghostEngaged) {
      el.style.transition = "none";
      el.style.transform = `translate(${m.left}px, 0)`;
      el.style.width = `${m.width}px`;
      void el.offsetWidth;
      rt.current.ghostEngaged = true;
    } else {
      el.style.transition = tr;
      el.style.transform = `translate(${m.left}px, 0)`;
      el.style.width = `${m.width}px`;
    }
    el.style.transition = tr;
    el.style.opacity = index === rt.current.activeIndex ? "0" : "1";
  }, []);

  const measureTabs = useCallback(
    (snap = false) => {
      const track = dom.current.track;
      if (!track) return;
      const tabs = items.map((_, i) => {
        const el = dom.current.tabs[i];
        return el ? { left: el.offsetLeft, width: el.offsetWidth } : { left: 0, width: 0 };
      });
      const trackWidth = track.offsetWidth;
      if (trackWidth <= 0 || tabs.some((m) => m.width <= 0)) return;

      rt.current.metrics = { tabs, trackWidth };
      const target = tabs[rt.current.activeIndex] ?? tabs[0];
      const p = phys.current;

      if (!p.ready || snap || rt.current.reduced) {
        p.ready = true;
        p.x = p.targetX = target.left;
        p.w = p.targetW = target.width;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
        setMeasured(true);
      } else {
        p.targetX = target.left;
        p.targetW = target.width;
        rt.current.wake();
      }

      const hi = rt.current.hoveredIndex;
      if (rt.current.ghostEngaged && hi !== null && dom.current.ghost && tabs[hi]) {
        dom.current.ghost.style.transition = "none";
        dom.current.ghost.style.transform = `translate(${tabs[hi].left}px, 0)`;
        dom.current.ghost.style.width = `${tabs[hi].width}px`;
      }
    },
    [items, applyVisuals]
  );

  useLayoutEffect(() => {
    measureTabs(true);
    const track = dom.current.track;
    if (!track) return;
    const ro = new ResizeObserver(() => measureTabs(true));
    ro.observe(track);
    let cancelled = false;
    document.fonts?.ready.then(() => { if (!cancelled) measureTabs(true); });
    return () => { cancelled = true; ro.disconnect(); };
  }, [measureTabs, tabPaddingPx]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      if (!p.ready) return;

      if (rt.current.reduced) {
        p.x = p.targetX; p.w = p.targetW;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
        lastTs = 0;
        return;
      }

      [p.x, p.xVel] = stepSpring(p.x, p.xVel, p.targetX, PILL_K, PILL_C, dt);
      [p.w, p.wVel] = stepSpring(p.w, p.wVel, p.targetW, PILL_K, PILL_C, dt);
      [p.shellX, p.shellVel] = stepSpring(p.shellX, p.shellVel, 0, SHELL_K, SHELL_C, dt);
      [p.press, p.pressVel] = stepSpring(p.press, p.pressVel, p.targetPress, PRESS_K, PRESS_C, dt);

      const xDone = Math.abs(p.targetX - p.x) < 0.05 && Math.abs(p.xVel) < 0.2;
      const wDone = Math.abs(p.targetW - p.w) < 0.05 && Math.abs(p.wVel) < 0.2;
      const sDone = Math.abs(p.shellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const pDone = Math.abs(p.targetPress - p.press) < 0.004 && Math.abs(p.pressVel) < 0.02;

      if (xDone) { p.x = p.targetX; p.xVel = 0; }
      if (wDone) { p.w = p.targetW; p.wVel = 0; }
      if (sDone) { p.shellX = 0; p.shellVel = 0; }
      if (pDone) { p.press = p.targetPress; p.pressVel = 0; }

      applyVisuals(p.x, p.w, p.xVel, p.shellX, p.press);
      if (!xDone || !wDone || !sDone || !pDone) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    rt.current.wake = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    const r = rt.current;
    return () => {
      r.wake = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyVisuals]);

  useEffect(() => {
    rt.current.activeIndex = activeIndex;
    if (rt.current.ghostEngaged) syncGhost(rt.current.hoveredIndex);
    const target = rt.current.metrics.tabs[activeIndex];
    const p = phys.current;
    if (!target || !p.ready || (target.left === p.targetX && target.width === p.targetW)) return;

    if (rt.current.reduced) {
      p.x = p.targetX = target.left; p.w = p.targetW = target.width;
      p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
      applyVisuals(p.x, p.w, 0, 0, 0);
      return;
    }

    const dx = target.left - p.x;
    p.targetX = target.left;
    p.targetW = target.width;
    p.targetPress = 0;
    p.shellVel += Math.sign(dx) * Math.min(30, Math.abs(dx) * 0.19);
    rt.current.wake();
  }, [activeIndex, applyVisuals, syncGhost]);

  const setPressTarget = useCallback(
    (pressed: boolean) => {
      const next = pressed ? 1 : 0;
      const p = phys.current;
      if (p.targetPress === next && p.press === next && p.pressVel === 0) return;
      p.targetPress = next;
      if (rt.current.reduced) {
        p.press = next; p.pressVel = 0;
        applyVisuals(p.x, p.w, p.xVel, p.shellX, 0);
      } else {
        rt.current.wake();
      }
    },
    [applyVisuals]
  );

  const clearPress = useCallback(() => {
    setPressedIndex(null);
    setPressTarget(false);
  }, [setPressTarget]);

  useEffect(() => {
    if (!disabled) return;
    rt.current.hoveredIndex = null;
    setHoveredIndex(null);
    clearPress();
    syncGhost(null);
  }, [disabled, clearPress, syncGhost]);

  useEffect(() => {
    if (pressedIndex === null) return;
    const evs = ["pointerup", "pointercancel", "blur"] as const;
    evs.forEach((ev) => window.addEventListener(ev, clearPress));
    return () => evs.forEach((ev) => window.removeEventListener(ev, clearPress));
  }, [pressedIndex, clearPress]);

  const selectIndex = useCallback(
    (nextIndex: number, focusTab = false) => {
      const clamped = clamp(nextIndex, 0, items.length - 1);
      if (focusTab) dom.current.tabs[clamped]?.focus();
      const nextItem = items[clamped];
      if (!nextItem || nextItem.id === currentValue) return;
      if (controlledValue === undefined) setInternalValue(nextItem.id);
      rt.current.onChange?.(nextItem.id);
    },
    [items, currentValue, controlledValue]
  );

  const effHover = disabled ? null : hoveredIndex;
  const effPress = disabled ? null : pressedIndex;
  const tabStyle = tabPaddingPx !== undefined ? { paddingInline: `${tabPaddingPx}px` } : undefined;
  const tabPadCls = tabPaddingPx !== undefined ? "" : "px-[clamp(10px,3.5vw,15px)]";
  const labelBaseCls = `inline-flex h-[38px] items-center justify-center rounded-full text-[13.5px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap ${tabPadCls}`;

  return (
    <div
      ref={(el) => { dom.current.shell = el; }}
      role="radiogroup"
      aria-label={ariaLabel}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={(e) => {
        clearPress();
        if (e.pointerType === "touch") return;
        rt.current.hoveredIndex = null;
        setHoveredIndex(null);
        syncGhost(null);
      }}
      className={`relative inline-flex max-w-full shrink-0 items-center rounded-full bg-[#EAEAEA] p-[4px] select-none dark:bg-[#0C0C0C] ${className}`}
    >
      <div ref={(el) => { dom.current.track = el; }} className="relative isolate flex items-center">
        <div
          ref={(el) => { dom.current.ghost = el; }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-full bg-black/[0.055] opacity-0 dark:bg-white/[0.045]"
        />

        <div className="flex items-center">
          {items.map((tab, index) => {
            const isSelected = index === activeIndex;
            const isHovered = index === effHover;
            const isPressed = index === effPress;
            return (
              <button
                key={tab.id}
                ref={(el) => { dom.current.tabs[index] = el; }}
                id={`${groupId}-option-${tab.id}`}
                type="button"
                role="radio"
                data-testid={`spring-tab-${tab.id}`}
                aria-checked={isSelected}
                tabIndex={disabled ? -1 : isSelected ? 0 : -1}
                disabled={disabled}
                onPointerEnter={(e) => {
                  if (disabled || e.pointerType === "touch") return;
                  rt.current.hoveredIndex = index;
                  setHoveredIndex(index);
                  syncGhost(index);
                }}
                onPointerLeave={() => { if (pressedIndex === index) clearPress(); }}
                onPointerDown={(e) => {
                  if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
                  e.stopPropagation();
                  setPressedIndex(index);
                  if (index === rt.current.activeIndex) setPressTarget(true);
                }}
                onPointerUp={clearPress}
                onPointerCancel={clearPress}
                onClick={(e) => {
                  if (disabled) return;
                  e.stopPropagation();
                  rt.current.onInteract?.();
                  clearPress();
                  selectIndex(index);
                }}
                onKeyDown={(e) => {
                  if (disabled) return;
                  const len = items.length;
                  const cur = rt.current.activeIndex;
                  const target =
                    e.key === "ArrowRight" || e.key === "ArrowDown" ? (cur + 1) % len
                      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (cur - 1 + len) % len
                        : e.key === "Home" ? 0
                          : e.key === "End" ? len - 1
                            : -1;
                  if (target < 0) return;
                  e.preventDefault();
                  rt.current.onInteract?.();
                  selectIndex(target, true);
                }}
                style={tabStyle}
                className={`group/tab relative ${labelBaseCls} transition-colors duration-150 focus-visible:outline-none ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                } ${
                  !measured && isSelected
                    ? "bg-[#FFFFFF] text-[#141414] dark:bg-[#282828] dark:text-[#FAFAFA]"
                    : isHovered
                      ? "text-black/[0.84] dark:text-white/[0.78]"
                      : "text-black/[0.56] dark:text-white/[0.52]"
                }`}
              >
                <span className={`relative z-10 inline-flex items-center justify-center transition-transform duration-150 ${isPressed ? "scale-[0.97]" : ""}`}>
                  {tab.label}
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 rounded-full group-focus-visible/tab:outline-2 group-focus-visible/tab:outline-offset-2 group-focus-visible/tab:outline-black/35 dark:group-focus-visible/tab:outline-white/45"
                />
              </button>
            );
          })}
        </div>

        <div
          ref={(el) => { dom.current.clip = el; }}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 flex items-center transition-[background-color,opacity] duration-150 ${
            measured ? "opacity-100" : "opacity-0"
          } ${effPress === activeIndex ? "bg-[#F6F6F6] dark:bg-[#303030]" : "bg-[#FFFFFF] dark:bg-[#282828]"}`}
        >
          {items.map((tab, index) => (
            <span key={tab.id} style={tabStyle} className={`${labelBaseCls} text-[#141414] dark:text-[#FAFAFA]`}>
              <span className={`inline-flex items-center justify-center transition-transform duration-150 ${effPress === index ? "scale-[0.97]" : ""}`}>
                {tab.label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
