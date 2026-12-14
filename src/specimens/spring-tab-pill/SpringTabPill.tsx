"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface TabItem {
  id: string;
  label: string;
}

const TABS: readonly TabItem[] = [
  { id: "all", label: "All" },
  { id: "design", label: "Design" },
  { id: "motion", label: "Motion" },
  { id: "code", label: "Code" },
] as const;

// Choreography showcasing both adjacent hops and cross-tab leaps
const DEMO_SEQUENCE = [0, 2, 3, 1, 3, 0] as const;

const PILL_STIFFNESS = 460;
const PILL_DAMP = springDamp(PILL_STIFFNESS, 0.8);
const SHELL_STIFFNESS = 380;
const SHELL_DAMP = springDamp(SHELL_STIFFNESS, 0.82);
const PRESS_STIFFNESS = 520;
const PRESS_DAMP = springDamp(PRESS_STIFFNESS, 0.86);

const BASE_TAB_PX = 15;
const MIN_TAB_PX = 10;
const NARROW_STAGE_THRESHOLD = 304;
const STAGE_MIN_INSET = 16; // 8px breathing room per side so focus ring never clips

const GHOST_TRANSITION =
  "opacity 160ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)";

interface TabMetrics {
  left: number;
  width: number;
}

function computeTabPx(stageWidth: number): number {
  if (stageWidth <= 0 || stageWidth >= NARROW_STAGE_THRESHOLD) return BASE_TAB_PX;
  return clamp(Math.floor((stageWidth - 184) / 8), MIN_TAB_PX, BASE_TAB_PX);
}

export function SpringTabPill({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const groupId = useId();

  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);
  const [measured, setMeasured] = useState(false);
  const [tabPx, setTabPx] = useState(BASE_TAB_PX);
  const [pillScale, setPillScale] = useState(1);

  const stageElRef = useRef<HTMLDivElement | null>(null);
  const shellElRef = useRef<HTMLDivElement | null>(null);
  const trackElRef = useRef<HTMLDivElement | null>(null);
  const ghostElRef = useRef<HTMLDivElement | null>(null);
  const clipElRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const metricsRef = useRef<{ tabs: TabMetrics[]; trackWidth: number }>({
    tabs: [],
    trackWidth: 0,
  });
  const activeIndexRef = useRef(0);
  const hoveredIndexRef = useRef<number | null>(null);
  const reducedRef = useRef(false);
  const ghostEngagedRef = useRef(false);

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
        shellElRef.current.style.transform = `translate3d(${shellX.toFixed(2)}px, 0, 0)`;
      }
    },
    []
  );

  // Sync mirror refs in effects (StrictMode-safe; never mutate refs during render)
  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    hoveredIndexRef.current = hoveredIndex;
  }, [hoveredIndex]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion && phys.current.ready) {
      const p = phys.current;
      p.x = p.targetX;
      p.w = p.targetW;
      p.xVel = p.wVel = p.shellX = p.shellVel = p.press = p.pressVel = p.targetPress = 0;
      applyVisuals(p.x, p.w, 0, 0, 0);
    }
  }, [reducedMotion, applyVisuals]);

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
      el.style.transform = `translate3d(${m.left}px, 0, 0)`;
      el.style.width = `${m.width}px`;
      void el.offsetWidth;
      ghostEngagedRef.current = true;
    } else {
      el.style.transition = reducedRef.current ? "none" : GHOST_TRANSITION;
      el.style.transform = `translate3d(${m.left}px, 0, 0)`;
      el.style.width = `${m.width}px`;
    }

    el.style.transition = reducedRef.current ? "none" : GHOST_TRANSITION;
    el.style.opacity = isActive ? "0" : "1";
  }, []);

  const updateContainerFit = useCallback(() => {
    const stage = stageElRef.current;
    if (!stage) return;
    const stageW = stage.clientWidth;
    if (stageW <= 0) return;

    const nextTabPx = computeTabPx(stageW);
    setTabPx((prev) => (prev === nextTabPx ? prev : nextTabPx));

    const shell = shellElRef.current;
    if (!shell) return;
    const shellW = shell.offsetWidth;
    if (shellW <= 0) return;

    const availW = Math.max(120, stageW - STAGE_MIN_INSET);
    const nextScale =
      availW >= shellW
        ? 1
        : Math.round(clamp(availW / shellW, 0.6, 1) * 1000) / 1000;
    setPillScale((prev) => (Math.abs(prev - nextScale) < 0.002 ? prev : nextScale));
  }, []);

  const measureTabs = useCallback(
    (snap = false) => {
      const track = trackElRef.current;
      if (!track) return;
      const tabs: TabMetrics[] = TABS.map((_, i) => {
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
          ghostElRef.current.style.transform = `translate3d(${gm.left}px, 0, 0)`;
          ghostElRef.current.style.width = `${gm.width}px`;
        }
      }
    },
    [applyVisuals]
  );

  // Measure before first paint and re-sync on container/track resize or font swap
  useLayoutEffect(() => {
    updateContainerFit();
    measureTabs(true);

    const stage = stageElRef.current;
    const track = trackElRef.current;
    if (!track) return;

    const ro = new ResizeObserver(() => {
      updateContainerFit();
      measureTabs(true);
    });
    ro.observe(track);
    if (stage) ro.observe(stage);

    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          updateContainerFit();
          measureTabs(true);
        }
      });
    }
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [measureTabs, updateContainerFit]);

  // Re-sync measurements and proportional fallback immediately when narrow padding updates
  useLayoutEffect(() => {
    measureTabs(true);
    updateContainerFit();
  }, [tabPx, measureTabs, updateContainerFit]);

  // Demand-driven 2nd-order spring simulation
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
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

      p.xVel += ((p.targetX - p.x) * PILL_STIFFNESS - p.xVel * PILL_DAMP) * dt;
      p.x += p.xVel * dt;

      p.wVel += ((p.targetW - p.w) * PILL_STIFFNESS - p.wVel * PILL_DAMP) * dt;
      p.w += p.wVel * dt;

      p.shellVel += (-p.shellX * SHELL_STIFFNESS - p.shellVel * SHELL_DAMP) * dt;
      p.shellX += p.shellVel * dt;

      p.pressVel += ((p.targetPress - p.press) * PRESS_STIFFNESS - p.pressVel * PRESS_DAMP) * dt;
      p.press += p.pressVel * dt;

      const xDone = Math.abs(p.targetX - p.x) < 0.05 && Math.abs(p.xVel) < 0.2;
      const wDone = Math.abs(p.targetW - p.w) < 0.05 && Math.abs(p.wVel) < 0.2;
      const sDone = Math.abs(p.shellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const pDone = Math.abs(p.targetPress - p.press) < 0.004 && Math.abs(p.pressVel) < 0.02;

      if (xDone) { p.x = p.targetX; p.xVel = 0; }
      if (wDone) { p.w = p.targetW; p.wVel = 0; }
      if (sDone) { p.shellX = 0; p.shellVel = 0; }
      if (pDone) { p.press = p.targetPress; p.pressVel = 0; }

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
    if (!interactive) {
      hoveredIndexRef.current = null;
      setHoveredIndex(null);
      clearPress();
      syncGhost(null);
    }
  }, [interactive, clearPress, syncGhost]);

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

  const selectTab = useCallback(
    (nextIndex: number, focusTab = false) => {
      const clamped = clamp(nextIndex, 0, TABS.length - 1);
      if (focusTab) tabRefs.current[clamped]?.focus();
      if (clamped === activeIndexRef.current) return;

      activeIndexRef.current = clamped;
      setActiveIndex(clamped);

      // Hide ghost softly if pointer is currently sitting on the newly selected tab
      if (ghostEngagedRef.current && ghostElRef.current) {
        syncGhost(hoveredIndexRef.current);
      }

      const target = metricsRef.current.tabs[clamped];
      if (!target) return;
      const p = phys.current;

      if (reducedRef.current || !p.ready) {
        p.ready = true;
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
    },
    [applyVisuals, syncGhost]
  );

  // Autonomous gallery showcase when idle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) selectTab(0);
      return;
    }

    let step = 0;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) {
        step = (step + 1) % DEMO_SEQUENCE.length;
        selectTab(DEMO_SEQUENCE[step]);
      }
      intervalId = window.setInterval(() => {
        if (document.hidden) return;
        step = (step + 1) % DEMO_SEQUENCE.length;
        selectTab(DEMO_SEQUENCE[step]);
      }, 1650);
    }, 450);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl, selectTab]);

  const effectiveHovered = interactive ? hoveredIndex : null;
  const effectivePressed = interactive ? pressedIndex : null;
  const activePressed = effectivePressed === activeIndex;
  const tabPaddingStyle = tabPx < BASE_TAB_PX ? { paddingInline: `${tabPx}px` } : undefined;

  return (
    <div
      ref={stageElRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-2 select-none"
    >
      <div
        className="inline-flex shrink-0 items-center justify-center"
        style={pillScale < 1 ? { transform: `scale(${pillScale})` } : undefined}
      >
        <div
          ref={shellElRef}
          role="radiogroup"
          aria-label="Spring tab pill"
          onPointerUp={clearPress}
          onPointerCancel={clearPress}
          onPointerLeave={(e) => {
            clearPress();
            if (e.pointerType === "touch") return;
            hoveredIndexRef.current = null;
            setHoveredIndex(null);
            syncGhost(null);
          }}
          className="relative inline-flex shrink-0 items-center rounded-full bg-[#0C0C0C] p-[4px]"
        >
          <div ref={trackElRef} className="relative isolate flex items-center">
            {/* Layer 1: In-Place Fade / Glide Ghost Hover Capsule */}
            <div
              ref={ghostElRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-full bg-white/[0.045] opacity-0"
            />

            {/* Layer 2: Interactive Tab Buttons (Muted Base Ink; focus ring elevates to z-30 above active capsule) */}
            <div className="flex items-center">
              {TABS.map((tab, index) => {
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
                    tabIndex={interactive ? (isSelected ? 0 : -1) : -1}
                    disabled={!interactive}
                    onPointerEnter={(e) => {
                      if (!interactive || e.pointerType === "touch") return;
                      hoveredIndexRef.current = index;
                      setHoveredIndex(index);
                      syncGhost(index);
                    }}
                    onPointerLeave={() => {
                      if (pressedIndex === index) clearPress();
                    }}
                    onPointerDown={(e) => {
                      if (!interactive) return;
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      e.stopPropagation();
                      setPressedIndex(index);
                      if (index === activeIndexRef.current) setPressTarget(true);
                    }}
                    onPointerUp={clearPress}
                    onPointerCancel={clearPress}
                    onClick={(e) => {
                      if (!interactive) return;
                      e.stopPropagation();
                      stopAutoDemo();
                      clearPress();
                      selectTab(index);
                    }}
                    onKeyDown={(e) => {
                      if (!interactive) return;
                      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                        e.preventDefault();
                        stopAutoDemo();
                        selectTab((activeIndexRef.current + 1) % TABS.length, true);
                      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                        e.preventDefault();
                        stopAutoDemo();
                        selectTab((activeIndexRef.current - 1 + TABS.length) % TABS.length, true);
                      } else if (e.key === "Home") {
                        e.preventDefault();
                        stopAutoDemo();
                        selectTab(0, true);
                      } else if (e.key === "End") {
                        e.preventDefault();
                        stopAutoDemo();
                        selectTab(TABS.length - 1, true);
                      }
                    }}
                    style={tabPaddingStyle}
                    className={`group/tab relative inline-flex h-[38px] items-center justify-center rounded-full px-[15px] text-[13.5px] font-medium leading-none tracking-[-0.015em] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none ${
                      interactive ? "cursor-pointer" : "pointer-events-none"
                    } ${
                      !measured && isSelected
                        ? "bg-[#282828] text-[#FAFAFA]"
                        : isHovered
                          ? "text-white/[0.78]"
                          : "text-white/[0.52]"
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
                      className="pointer-events-none absolute inset-0 z-30 rounded-full group-focus-visible/tab:outline-2 group-focus-visible/tab:outline-offset-2 group-focus-visible/tab:outline-white/45"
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
              }`}
              style={{
                backgroundColor: activePressed ? "#303030" : "#282828",
              }}
            >
              {TABS.map((tab, index) => (
                <span
                  key={tab.id}
                  style={tabPaddingStyle}
                  className="inline-flex h-[38px] items-center justify-center rounded-full px-[15px] text-[13.5px] font-medium leading-none tracking-[-0.015em] whitespace-nowrap text-[#FAFAFA]"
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
      </div>
    </div>
  );
}
