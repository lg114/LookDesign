"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const THUMB_BODY_PATH =
  "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z";
const THUMB_CUFF_PATH = "M7 10v12";

const INITIAL_COUNT = 24;
const HOLD_INITIAL_DELAY_MS = 210;
const FLOAT_DURATION_MS = 780;

const BTN_STIFFNESS = 520;
const BTN_DAMP = 2 * Math.sqrt(BTN_STIFFNESS) * 0.58;
const ICON_STIFFNESS = 460;
const ICON_DAMP = 2 * Math.sqrt(ICON_STIFFNESS) * 0.5;

// Anti-collision alternating horizontal drift lanes so consecutive +1s never stack on top of each other
const DRIFT_LANES = [-20, 18, -6, 24, -14, 10, -24, 15, 2, -11, 21] as const;
const SHADES = ["#FAFAFA", "#E4E4E4", "#CCCCCC"] as const;

interface FloatingPlus {
  id: number;
  startTs: number;
  startX: number;
  driftX: number;
  swayAmp: number;
  swayPhase: number;
  risePx: number;
  tiltDeg: number;
  fontSize: number;
  color: string;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function formatCompactCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 100_000) {
    const tenths = Math.floor(count / 100);
    return tenths % 10 === 0 ? `${tenths / 10}K` : `${(tenths / 10).toFixed(1)}K`;
  }
  return `${Math.floor(count / 1000)}K`;
}

function createFloatingPlus(id: number): FloatingPlus {
  const lane = DRIFT_LANES[id % DRIFT_LANES.length];
  return {
    id,
    startTs: performance.now(),
    startX: lane * 0.28,
    driftX: lane,
    swayAmp: (id % 2 === 0 ? 1 : -1) * (4.5 + (id % 3) * 1.5),
    swayPhase: (id * 1.1) % (Math.PI * 2),
    risePx: 66 + (id % 4) * 7,
    tiltDeg: Math.max(-8, Math.min(8, lane * 0.28)),
    fontSize: 13 + (id % 3) * 1,
    color: SHADES[id % SHADES.length],
  };
}

export function HoldLike({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [count, setCount] = useState(INITIAL_COUNT);
  const [engaged, setEngaged] = useState(false);
  const [isHoldingVisual, setIsHoldingVisual] = useState(false);
  const [floats, setFloats] = useState<FloatingPlus[]>([]);

  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const nextIdRef = useRef(1);
  const floatsRef = useRef<FloatingPlus[]>([]);
  floatsRef.current = floats;

  const holdTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const autoDemoHoldingRef = useRef(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const iconWrapRef = useRef<HTMLSpanElement | null>(null);
  const floatElMapRef = useRef(new Map<number, HTMLSpanElement>());

  const wakePhysRef = useRef<() => void>(() => {});
  const phys = useRef({
    btnScale: 1,
    btnVel: 0,
    iconScale: 1,
    iconVel: 0,
    iconRot: 0,
    iconRotVel: 0,
  });

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearHoldTimer(), [clearHoldTimer]);

  const fireClap = useCallback(() => {
    const id = nextIdRef.current++;
    setEngaged(true);
    setCount((prev) => prev + 1);

    if (reducedRef.current) return;

    const p = phys.current;
    p.btnScale = 0.92;
    p.btnVel = 3.8;
    p.iconScale = 0.87;
    p.iconVel = 10.2;
    p.iconRot = id % 2 === 0 ? -12 : -16;
    p.iconRotVel = -58;

    setFloats((prev) => [...prev.slice(-11), createFloatingPlus(id)]);
    wakePhysRef.current();
  }, []);

  // Demand-driven spring loop for rhythmic button & thumbs-up bounce
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        p.btnScale = p.iconScale = 1;
        p.btnVel = p.iconVel = p.iconRot = p.iconRotVel = 0;
        if (buttonRef.current) buttonRef.current.style.transform = "scale(1)";
        if (iconWrapRef.current) iconWrapRef.current.style.transform = "scale(1) rotate(0deg)";
        lastTs = 0;
        return;
      }

      const targetBtn = holdingRef.current ? 0.94 : 1;
      p.btnVel += ((targetBtn - p.btnScale) * BTN_STIFFNESS - p.btnVel * BTN_DAMP) * dt;
      p.btnScale += p.btnVel * dt;

      p.iconVel += ((1 - p.iconScale) * ICON_STIFFNESS - p.iconVel * ICON_DAMP) * dt;
      p.iconScale += p.iconVel * dt;

      p.iconRotVel += (-p.iconRot * ICON_STIFFNESS - p.iconRotVel * ICON_DAMP) * dt;
      p.iconRot += p.iconRotVel * dt;

      const bDone = Math.abs(targetBtn - p.btnScale) < 0.001 && Math.abs(p.btnVel) < 0.01;
      const iDone = Math.abs(1 - p.iconScale) < 0.001 && Math.abs(p.iconVel) < 0.01;
      const rDone = Math.abs(p.iconRot) < 0.05 && Math.abs(p.iconRotVel) < 0.2;

      if (bDone) { p.btnScale = targetBtn; p.btnVel = 0; }
      if (iDone) { p.iconScale = 1; p.iconVel = 0; }
      if (rDone) { p.iconRot = 0; p.iconRotVel = 0; }

      if (buttonRef.current) {
        buttonRef.current.style.transform = `scale(${p.btnScale.toFixed(4)})`;
      }
      if (iconWrapRef.current) {
        iconWrapRef.current.style.transform = `scale(${p.iconScale.toFixed(4)}) rotate(${p.iconRot.toFixed(2)}deg)`;
      }

      if (!bDone || !iDone || !rDone) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakePhysRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakePhysRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Weightless S-curve floating +1 stream rAF loop
  useEffect(() => {
    if (floats.length === 0) return;

    let rafId = 0;
    const tick = (now: number) => {
      const current = floatsRef.current;
      let hasExpired = false;

      for (const f of current) {
        const elapsed = now - f.startTs;
        if (elapsed >= FLOAT_DURATION_MS) {
          hasExpired = true;
          continue;
        }
        const el = floatElMapRef.current.get(f.id);
        if (!el) continue;

        const t = Math.max(0, Math.min(1, elapsed / FLOAT_DURATION_MS));
        const y = -26 - f.risePx * easeOutCubic(t);
        const x = f.startX + f.driftX * easeOutQuad(t) + Math.sin(t * Math.PI * 1.5 + f.swayPhase) * f.swayAmp * t;
        const rot = f.tiltDeg * Math.sin(t * Math.PI);

        // Pop in sharply (0..14%), float weightlessly (14..58%), softly dissolve (58..100%)
        let scale = 1;
        let opacity = 1;
        let blur = 0;
        if (t < 0.14) {
          const u = t / 0.14;
          scale = 0.55 + 0.53 * easeOutCubic(u);
          opacity = u;
          blur = 2 * (1 - u);
        } else if (t < 0.58) {
          const u = (t - 0.14) / 0.44;
          scale = 1.08 - 0.08 * easeOutQuad(u);
          opacity = 1;
        } else {
          const u = (t - 0.58) / 0.42;
          scale = 1 - 0.12 * easeOutQuad(u);
          opacity = 1 - easeOutQuad(u);
          blur = 1.5 * u;
        }

        el.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px), 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
        el.style.opacity = Math.max(0, opacity).toFixed(3);
        el.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "none";
      }

      if (hasExpired) {
        const cutoff = now - FLOAT_DURATION_MS;
        setFloats((prev) => prev.filter((f) => f.startTs > cutoff));
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [floats]);

  const startHolding = useCallback(() => {
    if (holdingRef.current) return;
    holdingRef.current = true;
    setIsHoldingVisual(true);
    fireClap();

    clearHoldTimer();
    let stepCount = 0;
    const repeat = () => {
      if (!holdingRef.current) return;
      stepCount += 1;
      // Smoothly accelerates from 160ms down to 95ms so every floating +1 stays airy and legible
      const interval = Math.max(95, 162 - stepCount * 10);
      holdTimerRef.current = window.setTimeout(() => {
        if (!holdingRef.current) return;
        fireClap();
        repeat();
      }, interval);
    };
    holdTimerRef.current = window.setTimeout(repeat, HOLD_INITIAL_DELAY_MS);
  }, [clearHoldTimer, fireClap]);

  const stopHolding = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHoldingVisual(false);
    clearHoldTimer();
    wakePhysRef.current();
  }, [clearHoldTimer]);

  // Autonomous gallery showcase: press-and-hold fountain of +1s, pause, reset
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        holdingRef.current = false;
        autoDemoHoldingRef.current = false;
        clearHoldTimer();
        setIsHoldingVisual(false);
        setCount(INITIAL_COUNT);
        setEngaged(false);
        setFloats([]);
      }
      return;
    }

    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runCycle = () => {
      clearTimers();
      if (document.hidden) {
        timers.push(window.setTimeout(runCycle, 1200));
        return;
      }
      timers.push(window.setTimeout(() => {
        if (!document.hidden) {
          autoDemoHoldingRef.current = true;
          startHolding();
        }
      }, 480));
      timers.push(window.setTimeout(() => {
        if (autoDemoHoldingRef.current) {
          autoDemoHoldingRef.current = false;
          stopHolding();
        }
      }, 1750));
      timers.push(window.setTimeout(() => {
        if (!document.hidden) {
          setCount(INITIAL_COUNT);
          setEngaged(false);
        }
        runCycle();
      }, 3300));
    };

    runCycle();
    return () => {
      clearTimers();
      if (autoDemoHoldingRef.current) {
        autoDemoHoldingRef.current = false;
        holdingRef.current = false;
        clearHoldTimer();
        setIsHoldingVisual(false);
      }
    };
  }, [runAutoDemo, userTookControl, clearHoldTimer, startHolding, stopHolding]);

  return (
    <div className="relative isolate flex h-full w-full flex-col items-center justify-center overflow-hidden select-none">
      <div className="relative flex items-center justify-center">
        {/* Weightless S-Curve Floating +1 Fountain */}
        {floats.map((f) => (
          <span
            key={f.id}
            ref={(el) => {
              if (el) floatElMapRef.current.set(f.id, el);
              else floatElMapRef.current.delete(f.id);
            }}
            data-floating-plus="true"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 z-20 leading-none font-semibold tracking-[-0.02em] tabular-nums opacity-0 will-change-transform"
            style={{
              fontSize: `${f.fontSize}px`,
              color: f.color,
            }}
          >
            +1
          </span>
        ))}

        {/* Borderless 56×56 Monochrome Circle Button (Zero Outer Rings) */}
        <button
          ref={buttonRef}
          type="button"
          data-testid="hold-like-button"
          disabled={!interactive}
          aria-label={`Hold to continuously like, ${count.toLocaleString("en-US")} likes`}
          onPointerDown={(e) => {
            if (!interactive || e.button !== 0) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            autoDemoHoldingRef.current = false;
            stopAutoDemo();
            startHolding();
          }}
          onPointerUp={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            stopHolding();
          }}
          onPointerCancel={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            stopHolding();
          }}
          onKeyDown={(e) => {
            if (!interactive) return;
            if ((e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault();
              autoDemoHoldingRef.current = false;
              stopAutoDemo();
              startHolding();
            }
          }}
          onKeyUp={(e) => {
            if (!interactive) return;
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              stopHolding();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full bg-[#222222] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
            engaged || isHoldingVisual ? "text-[#FAFAFA]" : "text-[#A3A3A3]"
          } ${
            interactive
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2B2B2B] [@media(hover:hover)]:hover:text-[#FAFAFA]"
              : "pointer-events-none"
          }`}
          style={{ touchAction: "none" }}
        >
          <span ref={iconWrapRef} className="inline-flex items-center justify-center will-change-transform">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="h-[20px] w-[20px] overflow-visible"
            >
              <path
                d={THUMB_BODY_PATH}
                fill={engaged || isHoldingVisual ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={THUMB_CUFF_PATH}
                stroke={engaged || isHoldingVisual ? "#222222" : "currentColor"}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>
      </div>

      {/* Minimal Centered Total Counter Below */}
      <span
        data-testid="hold-like-count"
        aria-live="polite"
        className={`mt-3.5 text-[12.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200 ${
          engaged || isHoldingVisual ? "text-[#D4D4D4]" : "text-[#787878]"
        }`}
      >
        {formatCompactCount(count)}
      </span>
    </div>
  );
}
