"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  capturePointer,
  clamp,
  easeOutCubic,
  easeOutQuad,
  formatCompactCount,
  releasePointer,
  springDamp,
  stepDt,
} from "@/lib/motion";

const INITIAL_COUNT = 24;
const HOLD_INITIAL_DELAY_MS = 210;
const FLOAT_DURATION_MS = 780;

const BTN_STIFFNESS = 520;
const BTN_DAMP = springDamp(BTN_STIFFNESS, 0.58);
const ICON_STIFFNESS = 460;
const ICON_DAMP = springDamp(ICON_STIFFNESS, 0.5);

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
    tiltDeg: clamp(lane * 0.28, -8, 8),
    fontSize: 13 + (id % 3),
    color: SHADES[id % SHADES.length],
  };
}

export function HoldLike({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [count, setCount] = useState(INITIAL_COUNT);
  const [engaged, setEngaged] = useState(false);
  const [isHoldingVisual, setIsHoldingVisual] = useState(false);
  const [floats, setFloats] = useState<FloatingPlus[]>([]);
  // The accessible name and the live announcement lag behind the visual count: they update once
  // per hold instead of narrating every increment.
  const [announcedCount, setAnnouncedCount] = useState(INITIAL_COUNT);
  const [liveMessage, setLiveMessage] = useState("");

  const reducedRef = useRef(reducedMotion);
  const nextIdRef = useRef(1);
  const countRef = useRef(INITIAL_COUNT);
  const holdByUserRef = useRef(false);
  const floatsRef = useRef<FloatingPlus[]>([]);

  const holdTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const autoDemoHoldingRef = useRef(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const iconWrapRef = useRef<HTMLSpanElement | null>(null);
  const floatElMapRef = useRef(new Map<number, HTMLSpanElement>());

  const wakePhysRef = useRef<() => void>(() => {});
  const wakeFloatsRef = useRef<() => void>(() => {});
  const phys = useRef({ btnScale: 1, btnVel: 0, iconScale: 1, iconVel: 0, iconRot: 0, iconRotVel: 0 });

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const fireClap = useCallback(() => {
    const id = nextIdRef.current++;
    setEngaged(true);
    countRef.current += 1;
    setCount(countRef.current);
    if (reducedRef.current) return;

    Object.assign(phys.current, {
      btnScale: 0.92,
      btnVel: 3.8,
      iconScale: 0.87,
      iconVel: 10.2,
      iconRot: id % 2 === 0 ? -12 : -16,
      iconRotVel: -58,
    });
    const nextFloats = [...floatsRef.current.slice(-11), createFloatingPlus(id)];
    floatsRef.current = nextFloats;
    setFloats(nextFloats);
    wakePhysRef.current();
    wakeFloatsRef.current();
  }, []);

  const resetCount = useCallback(() => {
    countRef.current = INITIAL_COUNT;
    setCount(INITIAL_COUNT);
    setAnnouncedCount(INITIAL_COUNT);
    setLiveMessage("");
  }, []);

  const stopHolding = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHoldingVisual(false);
    clearHoldTimer();
    wakePhysRef.current();

    // Announce the outcome of a user's hold once, after release
    if (holdByUserRef.current) {
      holdByUserRef.current = false;
      setAnnouncedCount(countRef.current);
      setLiveMessage(`${countRef.current.toLocaleString("en-US")} likes`);
    }
  }, [clearHoldTimer]);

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
      const interval = Math.max(95, 162 - stepCount * 10);
      holdTimerRef.current = window.setTimeout(() => {
        if (!holdingRef.current) return;
        fireClap();
        repeat();
      }, interval);
    };
    holdTimerRef.current = window.setTimeout(repeat, HOLD_INITIAL_DELAY_MS);
  }, [clearHoldTimer, fireClap]);

  const startUserHold = useCallback(() => {
    if (autoDemoHoldingRef.current) {
      autoDemoHoldingRef.current = false;
      holdingRef.current = false;
      clearHoldTimer();
    }
    stopAutoDemo();
    holdByUserRef.current = true;
    startHolding();
  }, [clearHoldTimer, startHolding, stopAutoDemo]);

  // Sync mirror refs in effects (StrictMode-safe; never mutate refs during render)
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      const p = phys.current;
      p.btnScale = p.iconScale = 1;
      p.btnVel = p.iconVel = p.iconRot = p.iconRotVel = 0;
      if (buttonRef.current) buttonRef.current.style.transform = "scale(1)";
      if (iconWrapRef.current) iconWrapRef.current.style.transform = "scale(1) rotate(0deg)";
      if (floatsRef.current.length > 0) {
        floatsRef.current = [];
        setFloats([]);
      }
    }
  }, [reducedMotion]);

  useEffect(() => {
    floatsRef.current = floats;
    if (floats.length > 0) wakeFloatsRef.current();
  }, [floats]);

  // Stop any active hold when interactivity turns off to avoid lingering repeat timers
  useEffect(() => {
    if (!interactive && (holdingRef.current || holdTimerRef.current !== null)) {
      autoDemoHoldingRef.current = false;
      stopHolding();
      clearHoldTimer();
    }
  }, [interactive, stopHolding, clearHoldTimer]);

  // Prevent stuck hold timers if tab hides or window loses focus mid-hold
  useEffect(() => {
    const abort = () => stopHolding();
    const onVis = () => { if (document.hidden) stopHolding(); };
    window.addEventListener("blur", abort);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", abort);
      document.removeEventListener("visibilitychange", onVis);
      clearHoldTimer();
    };
  }, [clearHoldTimer, stopHolding]);

  // Demand-driven spring loop for rhythmic button & thumbs-up bounce
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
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

      if (buttonRef.current) buttonRef.current.style.transform = `scale(${p.btnScale.toFixed(4)})`;
      if (iconWrapRef.current) {
        iconWrapRef.current.style.transform = `scale(${p.iconScale.toFixed(4)}) rotate(${p.iconRot.toFixed(2)}deg)`;
      }

      if (!bDone || !iDone || !rDone) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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

  // Single persistent demand-driven rAF loop for weightless S-curve floating +1 stream
  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      rafId = 0;
      if (reducedRef.current) {
        if (floatsRef.current.length > 0) {
          floatsRef.current = [];
          setFloats([]);
        }
        return;
      }

      const current = floatsRef.current;
      if (current.length === 0) return;

      let hasExpired = false;
      for (const f of current) {
        const elapsed = now - f.startTs;
        if (elapsed >= FLOAT_DURATION_MS) {
          hasExpired = true;
          continue;
        }
        const el = floatElMapRef.current.get(f.id);
        if (!el) continue;

        const t = clamp(elapsed / FLOAT_DURATION_MS, 0, 1);
        const y = -26 - f.risePx * easeOutCubic(t);
        const x = f.startX + f.driftX * easeOutQuad(t) + Math.sin(t * Math.PI * 1.5 + f.swayPhase) * f.swayAmp * t;
        const rot = f.tiltDeg * Math.sin(t * Math.PI);

        let scale = 1;
        let opacity = 1;
        let blur = 0;
        if (t < 0.14) {
          const u = t / 0.14;
          scale = 0.55 + 0.53 * easeOutCubic(u);
          opacity = u;
          blur = 2 * (1 - u);
        } else if (t < 0.58) {
          scale = 1.08 - 0.08 * easeOutQuad((t - 0.14) / 0.44);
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
        const remaining = floatsRef.current.filter((f) => f.startTs > cutoff);
        floatsRef.current = remaining;
        setFloats(remaining);
      }

      if (floatsRef.current.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    wakeFloatsRef.current = () => {
      if (!rafId && floatsRef.current.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (floatsRef.current.length > 0) {
      wakeFloatsRef.current();
    }

    return () => {
      wakeFloatsRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Autonomous gallery showcase: press-and-hold fountain of +1s, pause, reset
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        holdingRef.current = false;
        autoDemoHoldingRef.current = false;
        holdByUserRef.current = false;
        clearHoldTimer();
        setIsHoldingVisual(false);
        resetCount();
        setEngaged(false);
        floatsRef.current = [];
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
          holdByUserRef.current = false;
          startHolding();
        }
      }, 480));
      timers.push(window.setTimeout(() => {
        if (autoDemoHoldingRef.current) { autoDemoHoldingRef.current = false; stopHolding(); }
      }, 1750));
      timers.push(window.setTimeout(() => {
        if (!document.hidden) { resetCount(); setEngaged(false); }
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
  }, [runAutoDemo, userTookControl, clearHoldTimer, resetCount, startHolding, stopHolding]);

  const releaseHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    releasePointer(e.currentTarget, e.pointerId);
    stopHolding();
  };

  const active = engaged || isHoldingVisual;

  return (
    <div className="relative isolate flex h-full w-full flex-col items-center justify-center overflow-hidden select-none">
      <div className="relative flex items-center justify-center">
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
            style={{ fontSize: `${f.fontSize}px`, color: f.color }}
          >
            +1
          </span>
        ))}

        <button
          ref={buttonRef}
          type="button"
          data-testid="hold-like-button"
          disabled={!interactive}
          aria-label={`Hold to continuously like, ${announcedCount.toLocaleString("en-US")} likes`}
          onPointerDown={(e) => {
            if (!interactive || e.button !== 0) return;
            e.stopPropagation();
            capturePointer(e.currentTarget, e.pointerId);
            startUserHold();
          }}
          onPointerUp={releaseHold}
          onPointerCancel={releaseHold}
          onBlur={stopHolding}
          onKeyDown={(e) => {
            if (!interactive || e.repeat) return;
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              startUserHold();
            }
          }}
          onKeyUp={(e) => {
            if (interactive && (e.key === " " || e.key === "Enter")) {
              e.preventDefault();
              stopHolding();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full bg-[#222222] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
            active ? "text-[#FAFAFA]" : "text-[#A3A3A3]"
          } ${interactive ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#2B2B2B] [@media(hover:hover)]:hover:text-[#FAFAFA]" : "pointer-events-none"}`}
          style={{ touchAction: "none" }}
        >
          <span ref={iconWrapRef} className="inline-flex items-center justify-center will-change-transform">
            <ThumbsUp
              className="h-[20px] w-[20px]"
              strokeWidth={1.75}
              fill={active ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      <span
        data-testid="hold-like-count"
        aria-hidden="true"
        className={`mt-3.5 text-[12.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200 ${
          active ? "text-[#D4D4D4]" : "text-[#8A8A8A]"
        }`}
      >
        {formatCompactCount(count)}
      </span>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}
