"use client";

import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";

const HOLD_INITIAL_DELAY_MS = 210;
const FLOAT_DURATION_MS = 780;

const BTN_STIFFNESS = 520;
const BTN_DAMP = 2 * Math.sqrt(BTN_STIFFNESS) * 0.58;
const ICON_STIFFNESS = 460;
const ICON_DAMP = 2 * Math.sqrt(ICON_STIFFNESS) * 0.5;

const DRIFT_LANES = [-20, 18, -6, 24, -14, 10, -24, 15, 2, -11, 21] as const;
const SHADES = ["var(--hl-s0)", "var(--hl-s1)", "var(--hl-s2)"] as const;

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

export interface HoldLikeHandle {
  startHold: () => void;
  stopHold: () => void;
  reset: () => void;
}

export interface HoldLikeProps {
  count?: number;
  defaultCount?: number;
  onClap?: (nextCount: number) => void;
  disabled?: boolean;
  ref?: React.Ref<HoldLikeHandle>;
  className?: string;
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
    fontSize: 13 + (id % 3),
    color: SHADES[id % SHADES.length],
  };
}

export function HoldLike({
  count: controlledCount,
  defaultCount = 24,
  onClap,
  disabled = false,
  ref,
  className = "",
}: HoldLikeProps) {
  const [internalCount, setInternalCount] = useState(defaultCount);
  const count = controlledCount !== undefined ? controlledCount : internalCount;
  const countRef = useRef(count);

  const [engaged, setEngaged] = useState(false);
  const [isHoldingVisual, setIsHoldingVisual] = useState(false);
  const [floats, setFloats] = useState<FloatingPlus[]>([]);
  const [announcedCount, setAnnouncedCount] = useState(count);
  const [liveMessage, setLiveMessage] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const reducedRef = useRef(false);
  const nextIdRef = useRef(1);
  const floatsRef = useRef<FloatingPlus[]>([]);
  const holdByUserRef = useRef(false);
  const previewHoldRef = useRef(false);

  const holdTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const iconWrapRef = useRef<HTMLSpanElement | null>(null);
  const floatElMapRef = useRef(new Map<number, HTMLSpanElement>());

  const wakePhysRef = useRef<() => void>(() => {});
  const wakeFloatsRef = useRef<() => void>(() => {});
  const phys = useRef({
    btnScale: 1,
    btnVel: 0,
    iconScale: 1,
    iconVel: 0,
    iconRot: 0,
    iconRotVel: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const stopHolding = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHoldingVisual(false);
    clearHoldTimer();
    wakePhysRef.current();
    if (holdByUserRef.current) {
      holdByUserRef.current = false;
      setAnnouncedCount(countRef.current);
      setLiveMessage(`${countRef.current.toLocaleString("en-US")} likes`);
    }
  }, [clearHoldTimer]);

  useEffect(() => {
    countRef.current = count;
    if (controlledCount !== undefined && !holdingRef.current) {
      setAnnouncedCount(controlledCount);
    }
  }, [count, controlledCount]);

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

  useEffect(() => {
    if (disabled && (holdingRef.current || holdTimerRef.current !== null)) {
      previewHoldRef.current = false;
      stopHolding();
      clearHoldTimer();
    }
  }, [disabled, stopHolding, clearHoldTimer]);

  useEffect(() => {
    const abort = () => stopHolding();
    const onVis = () => {
      if (document.hidden) stopHolding();
    };
    window.addEventListener("blur", abort);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", abort);
      document.removeEventListener("visibilitychange", onVis);
      clearHoldTimer();
    };
  }, [clearHoldTimer, stopHolding]);

  const fireClap = useCallback(() => {
    const id = nextIdRef.current++;
    const nextCount = countRef.current + 1;
    countRef.current = nextCount;
    setEngaged(true);
    if (controlledCount === undefined) setInternalCount(nextCount);
    onClap?.(nextCount);

    if (reducedRef.current) return;

    const p = phys.current;
    p.btnScale = 0.92;
    p.btnVel = 3.8;
    p.iconScale = 0.87;
    p.iconVel = 10.2;
    p.iconRot = id % 2 === 0 ? -12 : -16;
    p.iconRotVel = -58;

    const nextFloats = [...floatsRef.current.slice(-11), createFloatingPlus(id)];
    floatsRef.current = nextFloats;
    setFloats(nextFloats);
    wakePhysRef.current();
    wakeFloatsRef.current();
  }, [controlledCount, onClap]);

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

        const t = Math.max(0, Math.min(1, elapsed / FLOAT_DURATION_MS));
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
          const u = (t - 0.14) / 0.44;
          scale = 1.08 - 0.08 * easeOutQuad(u);
        } else {
          const u = (t - 0.58) / 0.42;
          scale = 1 - 0.12 * easeOutQuad(u);
          opacity = 1 - easeOutQuad(u);
          blur = 1.5 * u;
        }

        el.style.transform = `translate(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px)) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
        el.style.opacity = Math.max(0, opacity).toFixed(3);
        el.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "none";
      }

      if (hasExpired) {
        const cutoff = now - FLOAT_DURATION_MS;
        const remaining = floatsRef.current.filter((f) => f.startTs > cutoff);
        floatsRef.current = remaining;
        setFloats(remaining);
      }

      if (floatsRef.current.length > 0) rafId = requestAnimationFrame(tick);
    };

    wakeFloatsRef.current = () => {
      if (!rafId && floatsRef.current.length > 0) rafId = requestAnimationFrame(tick);
    };

    if (floatsRef.current.length > 0) wakeFloatsRef.current();
    return () => {
      wakeFloatsRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const beginHold = useCallback(
    (byUser: boolean) => {
      if (byUser && previewHoldRef.current) {
        previewHoldRef.current = false;
        holdingRef.current = false;
        clearHoldTimer();
      }
      if (holdingRef.current) return;
      holdingRef.current = true;
      holdByUserRef.current = byUser;
      previewHoldRef.current = !byUser;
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
    },
    [clearHoldTimer, fireClap]
  );

  useImperativeHandle(
    ref,
    () => ({
      startHold() {
        beginHold(false);
      },
      stopHold() {
        if (previewHoldRef.current) {
          previewHoldRef.current = false;
          stopHolding();
        }
      },
      reset() {
        previewHoldRef.current = false;
        holdByUserRef.current = false;
        holdingRef.current = false;
        clearHoldTimer();
        setIsHoldingVisual(false);
        if (controlledCount === undefined) {
          countRef.current = defaultCount;
          setInternalCount(defaultCount);
        }
        setAnnouncedCount(defaultCount);
        setLiveMessage("");
        setEngaged(false);
        floatsRef.current = [];
        setFloats([]);
      },
    }),
    [beginHold, clearHoldTimer, controlledCount, defaultCount, stopHolding]
  );

  const active = engaged || isHoldingVisual;

  return (
    <div
      className={`inline-flex flex-col items-center select-none [--hl-s0:#141414] [--hl-s1:#404040] [--hl-s2:#666666] dark:[--hl-s0:#FAFAFA] dark:[--hl-s1:#E4E4E4] dark:[--hl-s2:#CCCCCC] ${className}`}
    >
      <div className="relative flex items-center justify-center">
        {floats.map((f) => (
          <span
            key={f.id}
            ref={(el) => {
              if (el) floatElMapRef.current.set(f.id, el);
              else floatElMapRef.current.delete(f.id);
            }}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 z-20 leading-none font-semibold tracking-[-0.02em] tabular-nums opacity-0"
            style={{ fontSize: `${f.fontSize}px`, color: f.color }}
          >
            +1
          </span>
        ))}

        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          aria-label={`Hold to continuously like, ${announcedCount.toLocaleString("en-US")} likes`}
          onPointerDown={(e) => {
            if (disabled || e.button !== 0) return;
            e.stopPropagation();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            beginHold(true);
          }}
          onPointerUp={(e) => {
            if (disabled) return;
            e.stopPropagation();
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {}
            stopHolding();
          }}
          onPointerCancel={(e) => {
            if (disabled) return;
            e.stopPropagation();
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {}
            stopHolding();
          }}
          onBlur={stopHolding}
          onKeyDown={(e) => {
            if (!disabled && (e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault();
              beginHold(true);
            }
          }}
          onKeyUp={(e) => {
            if (!disabled && (e.key === " " || e.key === "Enter")) {
              e.preventDefault();
              stopHolding();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full bg-[#EFEFEF] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:bg-[#222222] dark:focus-visible:outline-white/40 ${
            active ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#666666] dark:text-[#A3A3A3]"
          } ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#E4E4E4] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#2B2B2B] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"}`}
          style={{ touchAction: "none" }}
        >
          <span ref={iconWrapRef} className="inline-flex items-center justify-center">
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
        aria-hidden="true"
        className={`mt-3.5 text-[12.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200 ${
          active ? "text-[#333333] dark:text-[#D4D4D4]" : "text-[#737373] dark:text-[#8A8A8A]"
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
