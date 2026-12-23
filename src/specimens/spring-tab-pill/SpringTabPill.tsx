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

interface TabMetrics {
  left: number;
  width: number;
}

const DEFAULT_TABS: readonly SpringTabItem[] = [
  { id: "all", label: "All" },
  { id: "design", label: "Design" },
  { id: "motion", label: "Motion" },
  { id: "code", label: "Code" },
];

const PILL_STIFFNESS = 460;
const PILL_DAMP = 2 * Math.sqrt(PILL_STIFFNESS) * 0.8;
const SHELL_STIFFNESS = 380;
const SHELL_DAMP = 2 * Math.sqrt(SHELL_STIFFNESS) * 0.82;
const PRESS_STIFFNESS = 520;
const PRESS_DAMP = 2 * Math.sqrt(PRESS_STIFFNESS) * 0.86;

const GHOST_TRANSITION =
  "opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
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
  const [internalValue, setInternalValue] = useState<T>(
    () => (defaultValue ?? items[0]?.id) as T
  );
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === currentValue)
  );

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);
  const [measured, setMeasured] = useState(false);

  const shellElRef = useRef<HTMLDivElement | null>(null);
  const trackElRef = useRef<HTMLDivElement | null>(null);
  const ghostElRef = useRef<HTMLDivElement | null>(null);
  const clipElRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const metricsRef = useRef<{ tabs: TabMetrics[]; trackWidth: number }>({
    tabs: [],
    trackWidth: 0,
  });
  const activeIndexRef = useRef(activeIndex);
  const hoveredIndexRef = useRef<number | null>(null);
  const reducedRef = useRef(false);
  const ghostEngagedRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onInteractRef = useRef(onInteract);

  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({
    ready: false,
    x: 0,
    xVel: 0,
    targetX: 0,
    w: 0,
    wVel: 0,
    targetW: 0,
    shellX: 0,
    shellVel: 0,
    press: 0,
    pressVel: 0,
    targetPress: 0,
  });

  const applyVisuals = useCallback(
    (x: number, w: number, xVel: number, shellX: number, press: number) => {
      const trackW = metricsRef.current.trackWidth;
      if (trackW > 0 && clipElRef.current) {
        // Velocity-driven capsule elongation (pure clip-path window; text stays 1:1 undistorted)
        const stretch = reducedRef.current ? 0 : Math.min(15, Math.abs(xVel) * 0.0085);
        const leftExpand = xVel >= 0 ? stretch * 0.6 : stretch * 0.4;
        const rightExpand = xVel >= 0 ? stretch * 0.4 : stretch * 0.6;

        const pressX = reducedRef.current ? 0 : Math.max(0, press) * 2;
        const pressY = reducedRef.current ? 0 : Math.max(0, press) * 1.5;

        const lx = clamp(x - leftExpand + pressX, 0, trackW - 1);
        const rx = clamp(x + w + rightExpand - pressX, lx + 1, trackW);
        const rightInset = trackW - rx;

        clipElRef.current.style.clipPath = `inset(${pressY.toFixed(2)}px ${rightInset.toFixed(2)}px ${pressY.toFixed(2)}px ${lx.toFixed(2)}px round 999px)`;
      }
      if (shellElRef.current) {
        shellElRef.current.style.transform = `translate(${shellX.toFixed(2)}px, 0)`;
      }
    },
    []
  );

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    hoveredIndexRef.current = hoveredIndex;
  }, [hoveredIndex]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
      if (mq.matches && phys.current.ready) {
        const p = phys.current;
        p.x = p.targetX;
        p.w = p.targetW;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = p.targetPress = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [applyVisuals]);

  // Ghost hover: fade in cleanly in-place on first entry, glide between tabs inside track, fade out in-place on exit
  const syncGhost = useCallback((index: number | null) => {
    const el = ghostElRef.current;
    if (!el) return;

    if (index === null) {
      ghostEngagedRef.current = false;
      el.style.transition = reducedRef.current ? "none" : GHOST_TRANSITION;
      el.style.opacity = "0";
      return;
    }

    const m = metricsRef.current.tabs[index];
    if (!m) return;
    const isActive = index === activeIndexRef.current;

    if (!ghostEngagedRef.current) {
      el.style.transition = "none";
      el.style.transform = `translate(${m.left}px, 0)`;
      el.style.width = `${m.width}px`;
      void el.offsetWidth;
      ghostEngagedRef.current = true;
    } else {
      el.style.transition = reducedRef.current ? "none" : GHOST_TRANSITION;
      el.style.transform = `translate(${m.left}px, 0)`;
      el.style.width = `${m.width}px`;
    }

    el.style.transition = reducedRef.current ? "none" : GHOST_TRANSITION;
    el.style.opacity = isActive ? "0" : "1";
  }, []);

  const measureTabs = useCallback(
    (snap = false) => {
      const track = trackElRef.current;
      if (!track) return;
      const tabs: TabMetrics[] = items.map((_, i) => {
        const el = tabRefs.current[i];
        return el ? { left: el.offsetLeft, width: el.offsetWidth } : { left: 0, width: 0 };
      });
      const trackWidth = track.offsetWidth;
      if (trackWidth <= 0 || tabs.some((m) => m.width <= 0)) return;

      metricsRef.current = { tabs, trackWidth };
      const target = tabs[activeIndexRef.current] ?? tabs[0];
      const p = phys.current;

      if (!p.ready || snap || reducedRef.current) {
        p.ready = true;
        p.x = p.targetX = target.left;
        p.w = p.targetW = target.width;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
        setMeasured(true);
      } else {
        p.targetX = target.left;
        p.targetW = target.width;
        wakeRef.current();
      }

      if (ghostEngagedRef.current && hoveredIndexRef.current !== null && ghostElRef.current) {
        const gm = tabs[hoveredIndexRef.current];
        if (gm) {
          ghostElRef.current.style.transition = "none";
          ghostElRef.current.style.transform = `translate(${gm.left}px, 0)`;
          ghostElRef.current.style.width = `${gm.width}px`;
        }
      }
    },
    [items, applyVisuals]
  );

  useLayoutEffect(() => {
    measureTabs(true);
    const track = trackElRef.current;
    if (!track) return;

    const ro = new ResizeObserver(() => measureTabs(true));
    ro.observe(track);
    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measureTabs(true);
      });
    }
    return () => {
      cancelled = true;
      ro.disconnect();
    };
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

      if (reducedRef.current) {
        p.x = p.targetX;
        p.w = p.targetW;
        p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
        applyVisuals(p.x, p.w, 0, 0, 0);
        lastTs = 0;
        return;
      }

      [p.x, p.xVel] = stepSpring(p.x, p.xVel, p.targetX, PILL_STIFFNESS, PILL_DAMP, dt);
      [p.w, p.wVel] = stepSpring(p.w, p.wVel, p.targetW, PILL_STIFFNESS, PILL_DAMP, dt);
      [p.shellX, p.shellVel] = stepSpring(p.shellX, p.shellVel, 0, SHELL_STIFFNESS, SHELL_DAMP, dt);
      [p.press, p.pressVel] = stepSpring(
        p.press,
        p.pressVel,
        p.targetPress,
        PRESS_STIFFNESS,
        PRESS_DAMP,
        dt
      );

      const xDone = Math.abs(p.targetX - p.x) < 0.05 && Math.abs(p.xVel) < 0.2;
      const wDone = Math.abs(p.targetW - p.w) < 0.05 && Math.abs(p.wVel) < 0.2;
      const sDone = Math.abs(p.shellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const pDone = Math.abs(p.targetPress - p.press) < 0.004 && Math.abs(p.pressVel) < 0.02;

      if (xDone) {
        p.x = p.targetX;
        p.xVel = 0;
      }
      if (wDone) {
        p.w = p.targetW;
        p.wVel = 0;
      }
      if (sDone) {
        p.shellX = 0;
        p.shellVel = 0;
      }
      if (pDone) {
        p.press = p.targetPress;
        p.pressVel = 0;
      }

      applyVisuals(p.x, p.w, p.xVel, p.shellX, p.press);

      if (!xDone || !wDone || !sDone || !pDone) {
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
  }, [applyVisuals]);

  // Trigger spring whenever activeIndex changes (supports both controlled and uncontrolled usage)
  useEffect(() => {
    activeIndexRef.current = activeIndex;
    if (ghostEngagedRef.current) syncGhost(hoveredIndexRef.current);

    const target = metricsRef.current.tabs[activeIndex];
    const p = phys.current;
    if (!target || !p.ready) return;
    if (target.left === p.targetX && target.width === p.targetW) return;

    if (reducedRef.current) {
      p.x = p.targetX = target.left;
      p.w = p.targetW = target.width;
      p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = 0;
      applyVisuals(p.x, p.w, 0, 0, 0);
      return;
    }

    const dx = target.left - p.x;
    p.targetX = target.left;
    p.targetW = target.width;
    p.targetPress = 0;
    // Subtle coupled outer-track inertia scaled by travel distance
    p.shellVel += Math.sign(dx) * Math.min(30, Math.abs(dx) * 0.19);
    wakeRef.current();
  }, [activeIndex, applyVisuals, syncGhost]);

  const setPressTarget = useCallback(
    (pressed: boolean) => {
      const nextTarget = pressed ? 1 : 0;
      const p = phys.current;
      if (p.targetPress === nextTarget && p.press === nextTarget && p.pressVel === 0) return;
      p.targetPress = nextTarget;
      if (reducedRef.current) {
        p.press = nextTarget;
        p.pressVel = 0;
        applyVisuals(p.x, p.w, p.xVel, p.shellX, 0);
      } else {
        wakeRef.current();
      }
    },
    [applyVisuals]
  );

  const clearPress = useCallback(() => {
    setPressedIndex(null);
    setPressTarget(false);
  }, [setPressTarget]);

  // Clear hover, press, and ghost capsule cleanly whenever interactivity turns off
  useEffect(() => {
    if (!disabled) return;
    hoveredIndexRef.current = null;
    setHoveredIndex(null);
    clearPress();
    syncGhost(null);
  }, [disabled, clearPress, syncGhost]);

  // Guarantee press state resets if pointer is released or cancelled outside the pill
  useEffect(() => {
    if (pressedIndex === null) return;
    window.addEventListener("pointerup", clearPress);
    window.addEventListener("pointercancel", clearPress);
    window.addEventListener("blur", clearPress);
    return () => {
      window.removeEventListener("pointerup", clearPress);
      window.removeEventListener("pointercancel", clearPress);
      window.removeEventListener("blur", clearPress);
    };
  }, [pressedIndex, clearPress]);

  const selectIndex = useCallback(
    (nextIndex: number, focusTab = false) => {
      const clamped = clamp(nextIndex, 0, items.length - 1);
      if (focusTab) tabRefs.current[clamped]?.focus();
      const nextItem = items[clamped];
      if (!nextItem || nextItem.id === currentValue) return;
      if (controlledValue === undefined) setInternalValue(nextItem.id);
      onChangeRef.current?.(nextItem.id);
    },
    [items, currentValue, controlledValue]
  );

  const effectiveHovered = disabled ? null : hoveredIndex;
  const effectivePressed = disabled ? null : pressedIndex;
  const activePressed = effectivePressed === activeIndex;
  const tabStyle = tabPaddingPx !== undefined ? { paddingInline: `${tabPaddingPx}px` } : undefined;
  const tabPaddingClass = tabPaddingPx !== undefined ? "" : "px-[clamp(10px,3.5vw,15px)]";

  return (
    <div
      ref={shellElRef}
      role="radiogroup"
      aria-label={ariaLabel}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={(e) => {
        clearPress();
        if (e.pointerType === "touch") return;
        hoveredIndexRef.current = null;
        setHoveredIndex(null);
        syncGhost(null);
      }}
      className={`relative inline-flex max-w-full shrink-0 items-center rounded-full bg-[#EAEAEA] p-[4px] select-none dark:bg-[#0C0C0C] ${className}`}
    >
      <div ref={trackElRef} className="relative isolate flex items-center">
        {/* Layer 1: In-Place Fade / Glide Ghost Hover Capsule */}
        <div
          ref={ghostElRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-full bg-black/[0.055] opacity-0 dark:bg-white/[0.045]"
        />

        {/* Layer 2: Interactive Tab Buttons (focus ring elevates to z-30 above Layer 3) */}
        <div className="flex items-center">
          {items.map((tab, index) => {
            const isSelected = index === activeIndex;
            const isHovered = index === effectiveHovered;
            const isPressed = index === effectivePressed;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`${groupId}-option-${tab.id}`}
                type="button"
                role="radio"
                data-testid={`spring-tab-${tab.id}`}
                aria-checked={isSelected}
                tabIndex={disabled ? -1 : isSelected ? 0 : -1}
                disabled={disabled}
                onPointerEnter={(e) => {
                  if (disabled || e.pointerType === "touch") return;
                  hoveredIndexRef.current = index;
                  setHoveredIndex(index);
                  syncGhost(index);
                }}
                onPointerLeave={() => {
                  if (pressedIndex === index) clearPress();
                }}
                onPointerDown={(e) => {
                  if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
                  e.stopPropagation();
                  setPressedIndex(index);
                  if (index === activeIndexRef.current) setPressTarget(true);
                }}
                onPointerUp={clearPress}
                onPointerCancel={clearPress}
                onClick={(e) => {
                  if (disabled) return;
                  e.stopPropagation();
                  onInteractRef.current?.();
                  clearPress();
                  selectIndex(index);
                }}
                onKeyDown={(e) => {
                  if (disabled) return;
                  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                    e.preventDefault();
                    onInteractRef.current?.();
                    selectIndex((activeIndexRef.current + 1) % items.length, true);
                  } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                    e.preventDefault();
                    onInteractRef.current?.();
                    selectIndex((activeIndexRef.current - 1 + items.length) % items.length, true);
                  } else if (e.key === "Home") {
                    e.preventDefault();
                    onInteractRef.current?.();
                    selectIndex(0, true);
                  } else if (e.key === "End") {
                    e.preventDefault();
                    onInteractRef.current?.();
                    selectIndex(items.length - 1, true);
                  }
                }}
                style={tabStyle}
                className={`group/tab relative inline-flex h-[38px] items-center justify-center rounded-full text-[13.5px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none ${tabPaddingClass} ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                } ${
                  !measured && isSelected
                    ? "bg-[#FFFFFF] text-[#141414] dark:bg-[#282828] dark:text-[#FAFAFA]"
                    : isHovered
                      ? "text-black/[0.84] dark:text-white/[0.78]"
                      : "text-black/[0.56] dark:text-white/[0.52]"
                }`}
              >
                <span
                  className={`relative z-10 inline-flex items-center justify-center transition-transform duration-150 ${
                    isPressed ? "scale-[0.97]" : ""
                  }`}
                >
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

        {/* Layer 3: Opaque Borderless Active Capsule + Luminous Ink (Velocity Stretch & Press Squeeze) */}
        <div
          ref={clipElRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 flex items-center transition-[background-color,opacity] duration-150 ${
            measured ? "opacity-100" : "opacity-0"
          } ${
            activePressed
              ? "bg-[#F6F6F6] dark:bg-[#303030]"
              : "bg-[#FFFFFF] dark:bg-[#282828]"
          }`}
        >
          {items.map((tab, index) => (
            <span
              key={tab.id}
              style={tabStyle}
              className={`inline-flex h-[38px] items-center justify-center rounded-full text-[13.5px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap text-[#141414] dark:text-[#FAFAFA] ${tabPaddingClass}`}
            >
              <span
                className={`inline-flex items-center justify-center transition-transform duration-150 ${
                  effectivePressed === index ? "scale-[0.97]" : ""
                }`}
              >
                {tab.label}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
