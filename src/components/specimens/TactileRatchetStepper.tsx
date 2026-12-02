"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

interface TactileRatchetStepperProps {
  /** Interactive mode: true on both homepage bench & detail stage; false in static thumbnails */
  interactive?: boolean;
  /** Visual size scale ("stage" in focused modal vs "bench" on homepage grid) */
  large?: boolean;
  /** Starts auto-demo choreography once settled (wall hover/spotlight, or modal intro demo before user touches it) */
  playing?: boolean;
  /** Compact thumbnail mode (Collections dialog) */
  compact?: boolean;
  /** Live tunable physics parameters from modal front controls */
  params?: Record<string, number>;
  /**
   * Visual zoom of the surrounding card. Pointer deltas are screen pixels;
   * divide by this so thumb travel stays 1:1 with the finger.
   */
  pointerScaleRef?: React.RefObject<number>;
}

const MIN_VAL = 0;
const MAX_VAL = 14;
const INITIAL_VAL = 3;

const STEPPER_FONT_STACK = 'var(--font-sans), "Helvetica Neue", sans-serif';

interface DigitSlotState {
  current: string;
  previous: string | null;
  dir: 1 | -1;
  version: number;
}

/** Single digit vertical rolling drum with fluid easing & edge feathering */
function RollingDigit({
  digit,
  dir,
  durationMs,
  delayMs,
  large,
  instant = false,
}: {
  digit: string;
  dir: 1 | -1;
  durationMs: number;
  delayMs: number;
  large: boolean;
  /** Skip blur and rolling travel when the user prefers reduced motion. */
  instant?: boolean;
}) {
  const [slot, setSlot] = useState<DigitSlotState>({
    current: digit,
    previous: null,
    dir,
    version: 0,
  });

  useEffect(() => {
    setSlot((prev) => {
      if (prev.current === digit) return prev;
      return {
        current: digit,
        previous: prev.current,
        dir,
        version: prev.version + 1,
      };
    });
  }, [digit, dir]);

  const sizeCls = large
    ? "h-[28px] w-[12px] text-[19px]"
    : "h-[20px] w-[9px] text-[14px]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold tracking-[-0.025em] text-[#1D1D1F] tabular-nums ${sizeCls}`}
      style={{
        maskImage:
          "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {slot.previous !== null && !instant ? (
        <span
          key={`out-${slot.version}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-[#1D1D1F]"
          style={{
            animation: `${slot.dir === 1 ? "ratchet-digit-out-up" : "ratchet-digit-out-down"} ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms forwards`,
          }}
        >
          {slot.previous}
        </span>
      ) : null}
      <span
        key={`in-${slot.version}`}
        className="flex h-full w-full items-center justify-center text-[#1D1D1F]"
        style={
          slot.version > 0 && !instant
            ? {
                animation: `${slot.dir === 1 ? "ratchet-digit-in-up" : "ratchet-digit-in-down"} ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms both`,
              }
            : undefined
        }
      >
        {slot.current}
      </span>
    </span>
  );
}

/** Multi-digit rolling display with smooth width breathing across 9 <-> 10 */
function RollingCounter({
  value,
  dir,
  durationMs,
  large,
  instant = false,
}: {
  value: number;
  dir: 1 | -1;
  durationMs: number;
  large: boolean;
  instant?: boolean;
}) {
  const digits = String(value).split("");
  const count = digits.length;
  const digitW = large ? 12 : 9;

  return (
    <div
      className={`flex items-center justify-center ${
        instant
          ? ""
          : "transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
      }`}
      style={{ width: `${count * digitW}px` }}
    >
      {digits.map((ch, idx) => {
        const placeFromRight = count - 1 - idx;
        return (
          <RollingDigit
            key={`place-${placeFromRight}`}
            digit={ch}
            dir={dir}
            durationMs={durationMs}
            delayMs={instant ? 0 : placeFromRight * 24}
            large={large}
            instant={instant}
          />
        );
      })}
    </div>
  );
}

export function TactileRatchetStepper({
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  params,
  pointerScaleRef,
}: TactileRatchetStepperProps) {
  const stiffness = params?.stiffness ?? 300;
  const resistance = params?.resistance ?? 1.0;
  const rate = params?.rate ?? 1.0;

  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [userTookControl, setUserTookControl] = useState(false);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const shellElRef = useRef<HTMLDivElement | null>(null);
  const thumbElRef = useRef<HTMLDivElement | null>(null);
  const minusElRef = useRef<HTMLButtonElement | null>(null);
  const plusElRef = useRef<HTMLButtonElement | null>(null);

  const valueRef = useRef(INITIAL_VAL);
  valueRef.current = value;

  const paramsRef = useRef({ stiffness, resistance, rate });
  paramsRef.current = { stiffness, resistance, rate };

  const phys = useRef({
    dragging: false,
    startX: 0,
    rawDx: 0,
    thumbX: 0,
    thumbVel: 0,
    targetThumbX: 0,
    shellX: 0,
    shellVel: 0,
    targetShellX: 0,
    tickScale: 1,
    tickVel: 0,
    shakeTime: -1,
    shakeDir: 1 as 1 | -1,
    lastRatchetTs: 0,
  });

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const blockedTimerRef = useRef<number | null>(null);

  const triggerBlocked = useCallback((dir: 1 | -1) => {
    phys.current.shakeTime = 0;
    phys.current.shakeDir = dir;
    setBlockedSide(dir);
    if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
    blockedTimerRef.current = window.setTimeout(() => setBlockedSide(0), 320);
  }, []);

  const stepValue = useCallback(
    (dir: 1 | -1) => {
      const current = valueRef.current;
      const next = current + dir;
      if (next < MIN_VAL || next > MAX_VAL) {
        triggerBlocked(dir);
        return false;
      }
      valueRef.current = next;
      setLastDir(dir);
      setValue(next);
      phys.current.tickVel += 1.8;
      phys.current.shellVel += dir * 30;
      return true;
    },
    [triggerBlocked]
  );

  const clearHoldTimers = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearTimeout(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimers();
      if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
    };
  }, [clearHoldTimers]);

  // Smooth displacement & opacity transition on - / + glyphs when thumb glides sideways
  const syncSideVisuals = useCallback((pullPx: number, scaleFactor = 1) => {
    const norm = Math.max(-1, Math.min(1, pullPx / 26));
    const rightPull = Math.max(0, norm);
    const leftPull = Math.max(0, -norm);

    if (minusElRef.current) {
      minusElRef.current.style.opacity = (1 - rightPull * 0.65).toFixed(3);
      minusElRef.current.style.transform = `translate3d(${(-leftPull * 1.5).toFixed(2)}px, 0, 0) scale(${(1 - leftPull * 0.08).toFixed(3)})`;
    }
    if (plusElRef.current) {
      plusElRef.current.style.opacity = (1 - leftPull * 0.65).toFixed(3);
      plusElRef.current.style.transform = `translate3d(${(rightPull * 1.5).toFixed(2)}px, 0, 0) scale(${(1 - rightPull * 0.08).toFixed(3)})`;
    }
    if (thumbElRef.current) {
      thumbElRef.current.style.transform = `translate3d(${pullPx.toFixed(2)}px, 0, 0) scale(${scaleFactor.toFixed(4)})`;
    }
  }, []);

  const reducedMotion = usePrefersReducedMotion();
  const runAutoDemo = playing && !reducedMotion && (!interactive || !userTookControl);

  // Continuous spring + drag ratchet simulation loop
  useEffect(() => {
    if (!interactive || runAutoDemo) return;

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTs) / 1000);
      lastTs = now;

      const p = phys.current;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;

      if (reducedMotion) {
        if (p.dragging) {
          const maxTravel = 26;
          const absDx = Math.abs(p.rawDx);
          const rubber =
            (Math.sign(p.rawDx) * maxTravel * absDx) / (absDx + maxTravel * res * 1.15);
          p.thumbX = rubber;
          p.thumbVel = 0;
          p.shellX = rubber * 0.16;
          p.shellVel = 0;
          p.tickScale = 1;
          p.tickVel = 0;
          p.shakeTime = -1;

          if (absDx > 10) {
            const dir: 1 | -1 = p.rawDx > 0 ? 1 : -1;
            const intensity = Math.min(1, (absDx - 10) / 86);
            const intervalMs = (320 - Math.pow(intensity, 1.3) * 255) / spd;
            if (now - p.lastRatchetTs >= intervalMs) {
              p.lastRatchetTs = now;
              stepValue(dir);
            }
          }
        } else {
          p.thumbX = p.targetThumbX;
          p.thumbVel = 0;
          p.shellX = p.targetShellX;
          p.shellVel = 0;
          p.tickScale = 1;
          p.tickVel = 0;
          p.shakeTime = -1;
        }

        if (shellElRef.current) {
          shellElRef.current.style.transform = `translate3d(${p.shellX.toFixed(2)}px, 0, 0)`;
        }
        syncSideVisuals(p.thumbX, 1);
        rafId = requestAnimationFrame(loop);
        return;
      }

      const ratio = 0.58 + ((k - 140) / 320) * 0.2;
      const damping = 2 * Math.sqrt(k) * ratio;

      if (p.dragging) {
        const maxTravel = 26;
        const absDx = Math.abs(p.rawDx);
        const rubber =
          (Math.sign(p.rawDx) * maxTravel * absDx) / (absDx + maxTravel * res * 1.15);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;

        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;

        if (absDx > 10) {
          const dir: 1 | -1 = p.rawDx > 0 ? 1 : -1;
          const intensity = Math.min(1, (absDx - 10) / 86);
          const intervalMs = (320 - Math.pow(intensity, 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= intervalMs) {
            p.lastRatchetTs = now;
            stepValue(dir);
          }
        }
      } else {
        const forceThumb = (p.targetThumbX - p.thumbX) * k - p.thumbVel * damping;
        p.thumbVel += forceThumb * dt;
        p.thumbX += p.thumbVel * dt;
        if (Math.abs(p.thumbX - p.targetThumbX) < 0.03 && Math.abs(p.thumbVel) < 0.15) {
          p.thumbX = p.targetThumbX;
          p.thumbVel = 0;
        }
      }

      const shellK = k * 0.9;
      const shellDamp = 2 * Math.sqrt(shellK) * 0.78;
      const forceShell = (p.targetShellX - p.shellX) * shellK - p.shellVel * shellDamp;
      p.shellVel += forceShell * dt;
      p.shellX += p.shellVel * dt;
      if (Math.abs(p.shellX - p.targetShellX) < 0.02 && Math.abs(p.shellVel) < 0.1) {
        p.shellX = p.targetShellX;
        p.shellVel = 0;
      }

      const tickForce = (1 - p.tickScale) * (360 + k * 0.6) - p.tickVel * 28;
      p.tickVel += tickForce * dt;
      p.tickScale += p.tickVel * dt;

      let shakeOffset = 0;
      if (p.shakeTime >= 0) {
        p.shakeTime += dt;
        if (p.shakeTime > 0.34) {
          p.shakeTime = -1;
        } else {
          shakeOffset =
            Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 4.5 * p.shakeDir;
        }
      }

      const totalShellX = p.shellX + shakeOffset;

      if (shellElRef.current) {
        shellElRef.current.style.transform = `translate3d(${totalShellX.toFixed(2)}px, 0, 0)`;
      }
      syncSideVisuals(p.thumbX, p.tickScale);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [interactive, reducedMotion, runAutoDemo, stepValue, syncSideVisuals]);

  // Choreographed auto-demo loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) {
        setValue(INITIAL_VAL);
        valueRef.current = INITIAL_VAL;
        setDragDir(0);
        if (shellElRef.current) shellElRef.current.style.transform = "translate3d(0px, 0, 0)";
        syncSideVisuals(0, 1);
      }
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastDemoVal = valueRef.current;
    let lastTintDir: -1 | 0 | 1 = 0;

    const tickDemo = (now: number) => {
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      elapsed += dt * spd;

      const cycleMs = 4400;
      const t = (elapsed % cycleMs) / cycleMs;
      const maxPull = (interactive ? 19 : 12) / Math.max(0.55, Math.sqrt(res));
      const springFreq = 1.2 + (k - 140) / 340;

      let pull = 0;
      let targetVal = INITIAL_VAL;
      let dir: 1 | -1 = 1;
      let nextTint: -1 | 0 | 1 = 0;

      if (t >= 0.1 && t < 0.46) {
        const u = (t - 0.1) / 0.36;
        pull = Math.sin(Math.min(1, u * 1.45) * (Math.PI / 2)) * maxPull;
        targetVal = INITIAL_VAL + Math.min(3, Math.floor(u * 3.5));
        dir = 1;
        nextTint = 1;
      } else if (t >= 0.46 && t < 0.6) {
        const u = (t - 0.46) / 0.14;
        pull = Math.cos(u * Math.PI * springFreq) * Math.exp(-u * 4.2) * maxPull;
        targetVal = INITIAL_VAL + 3;
        dir = 1;
        nextTint = 0;
      } else if (t >= 0.6 && t < 0.86) {
        const u = (t - 0.6) / 0.26;
        pull = -Math.sin(Math.min(1, u * 1.5) * (Math.PI / 2)) * maxPull * 0.92;
        targetVal = INITIAL_VAL + 3 - Math.min(3, Math.floor(u * 3.5));
        dir = -1;
        nextTint = -1;
      } else if (t >= 0.86) {
        const u = (t - 0.86) / 0.14;
        pull = -Math.cos(u * Math.PI * springFreq) * Math.exp(-u * 4.2) * maxPull * 0.92;
        targetVal = INITIAL_VAL;
        dir = -1;
        nextTint = 0;
      }

      if (nextTint !== lastTintDir) {
        lastTintDir = nextTint;
        setDragDir(nextTint);
      }

      if (targetVal !== lastDemoVal) {
        lastDemoVal = targetVal;
        if (valueRef.current !== targetVal) {
          valueRef.current = targetVal;
          setLastDir(dir);
          setValue(targetVal);
        }
      }

      phys.current.thumbX = pull;
      phys.current.shellX = pull * 0.16;

      if (shellElRef.current) {
        shellElRef.current.style.transform = `translate3d(${(pull * 0.16).toFixed(2)}px, 0, 0)`;
      }
      syncSideVisuals(pull, 1);

      rafId = requestAnimationFrame(tickDemo);
    };

    rafId = requestAnimationFrame(tickDemo);
    return () => cancelAnimationFrame(rafId);
  }, [runAutoDemo, interactive, syncSideVisuals]);

  const takeControl = useCallback(() => {
    if (!userTookControl) {
      setUserTookControl(true);
      setDragDir(0);
      phys.current.targetThumbX = 0;
      phys.current.targetShellX = 0;
    }
  }, [userTookControl]);

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    takeControl();
    setIsDragging(true);
    phys.current.dragging = true;
    phys.current.startX = e.clientX;
    phys.current.rawDx = 0;
    phys.current.lastRatchetTs = performance.now() - 160;
  };

  const handleThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !phys.current.dragging) return;
    e.stopPropagation();
    const scale = Math.max(0.01, pointerScaleRef?.current ?? 1);
    const dx = (e.clientX - phys.current.startX) / scale;
    phys.current.rawDx = dx;
    setDragDir(Math.abs(dx) > 10 ? (dx > 0 ? 1 : -1) : 0);
  };

  const endThumbDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    phys.current.dragging = false;
    phys.current.rawDx = 0;
    phys.current.targetThumbX = 0;
    phys.current.targetShellX = 0;
    setIsDragging(false);
    setDragDir(0);
  };

  const startButtonHold = (dir: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    takeControl();
    setPressedSide(dir);
    phys.current.targetShellX = dir * 2.2;
    phys.current.targetThumbX = dir * 1.4;
    stepValue(dir);

    clearHoldTimers();
    let stepCount = 0;
    const scheduleNext = () => {
      stepCount += 1;
      const baseMs = Math.max(58, 170 - stepCount * 14);
      const nextMs = baseMs / paramsRef.current.rate;
      holdIntervalRef.current = window.setTimeout(() => {
        stepValue(dir);
        scheduleNext();
      }, nextMs);
    };

    holdTimeoutRef.current = window.setTimeout(() => {
      scheduleNext();
    }, 320);
  };

  const endButtonHold = () => {
    if (!interactive) return;
    clearHoldTimers();
    setPressedSide(0);
    phys.current.targetShellX = 0;
    phys.current.targetThumbX = 0;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    takeControl();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
    if (Math.abs(delta) < 2) return;
    stepValue(delta > 0 ? 1 : -1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      takeControl();
      stepValue(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      takeControl();
      stepValue(-1);
    }
  };

  useEffect(() => {
    if (!interactive) {
      setIsDragging(false);
      setPressedSide(0);
      setDragDir(0);
      setUserTookControl(false);
      phys.current.dragging = false;
      phys.current.rawDx = 0;
      phys.current.targetThumbX = 0;
      phys.current.targetShellX = 0;
    }
  }, [interactive]);

  const rollDurationMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));

  return (
    <div
      onWheel={handleWheel}
      className="relative flex h-full w-full items-center justify-center overflow-hidden p-5 select-none"
      style={{
        fontFamily: STEPPER_FONT_STACK,
        background:
          "radial-gradient(ellipse at 50% 0%, #FFFFFF 0%, #F5F5F7 58%, #EEEEF2 100%)",
      }}
    >
      {/* Neutral Translucent Pill Track (rgba(120, 120, 128, 0.12) — zero heavy border, zero muddy shadow) */}
      <div
        ref={shellElRef}
        tabIndex={interactive ? 0 : undefined}
        role={interactive ? "spinbutton" : undefined}
        aria-label={interactive ? "Tactile number stepper" : undefined}
        aria-valuemin={interactive ? MIN_VAL : undefined}
        aria-valuemax={interactive ? MAX_VAL : undefined}
        aria-valuenow={interactive ? value : undefined}
        onKeyDown={handleKeyDown}
        onClick={(e) => {
          if (interactive) e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (interactive) e.stopPropagation();
        }}
        className={`relative flex shrink-0 items-center justify-between rounded-full bg-[rgba(120,120,128,0.12)] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#007AFF] ${
          large
            ? "h-[46px] w-[166px] p-[3px]"
            : compact
              ? "h-[28px] w-[92px] p-[2px]"
              : "h-[36px] w-[124px] p-[3px]"
        }`}
      >
        {/* Minus */}
        <button
          ref={minusElRef}
          type="button"
          tabIndex={-1}
          aria-label="Decrease"
          disabled={!interactive}
          onPointerDown={startButtonHold(-1)}
          onPointerUp={endButtonHold}
          onPointerLeave={endButtonHold}
          onPointerCancel={endButtonHold}
          className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${
            large ? "h-[40px] w-[42px]" : compact ? "h-6 w-7" : "h-[30px] w-[34px]"
          } ${
            interactive
              ? `cursor-pointer ${
                  pressedSide === -1 ? "bg-black/[0.06]" : "hover:bg-black/[0.035]"
                }`
              : "pointer-events-none"
          } ${
            blockedSide === -1
              ? "text-[#FF3B30]"
              : dragDir === -1 || pressedSide === -1
                ? "text-[#007AFF]"
                : value <= MIN_VAL
                  ? "text-[#C7C7CC]"
                  : "text-[#1D1D1F]"
          }`}
        >
          <Minus className={large ? "h-[16px] w-[16px]" : "h-3 w-3"} strokeWidth={1.85} aria-hidden="true" />
        </button>

        {/* Elevated White Thumb */}
        <div
          ref={thumbElRef}
          data-testid="ratchet-thumb"
          onPointerDown={handleThumbPointerDown}
          onPointerMove={handleThumbPointerMove}
          onPointerUp={endThumbDrag}
          onPointerCancel={endThumbDrag}
          onDoubleClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            takeControl();
            const target = valueRef.current === INITIAL_VAL ? MIN_VAL : INITIAL_VAL;
            setLastDir(target >= valueRef.current ? 1 : -1);
            valueRef.current = target;
            setValue(target);
            phys.current.tickVel += 1.8;
          }}
          className={`relative z-20 flex items-center justify-center rounded-full bg-white transition-shadow duration-150 ${
            large
              ? `h-[40px] min-w-[58px] px-3.5 ${isDragging ? "cursor-grabbing" : "cursor-grab"}`
              : compact
                ? "h-[24px] min-w-[30px] px-1.5"
                : "h-[30px] min-w-[44px] px-2.5"
          }`}
          style={{
            touchAction: "none",
            boxShadow: isDragging
              ? "0 6px 16px rgba(0, 0, 0, 0.14), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)"
              : "0 3px 8px rgba(0, 0, 0, 0.12), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)",
          }}
        >
          <RollingCounter
            value={value}
            dir={lastDir}
            durationMs={reducedMotion ? 0 : rollDurationMs}
            large={large}
            instant={reducedMotion}
          />
        </div>

        {/* Plus */}
        <button
          ref={plusElRef}
          type="button"
          tabIndex={-1}
          aria-label="Increase"
          disabled={!interactive}
          onPointerDown={startButtonHold(1)}
          onPointerUp={endButtonHold}
          onPointerLeave={endButtonHold}
          onPointerCancel={endButtonHold}
          className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${
            large ? "h-[40px] w-[42px]" : compact ? "h-6 w-7" : "h-[30px] w-[34px]"
          } ${
            interactive
              ? `cursor-pointer ${
                  pressedSide === 1 ? "bg-black/[0.06]" : "hover:bg-black/[0.035]"
                }`
              : "pointer-events-none"
          } ${
            blockedSide === 1
              ? "text-[#FF3B30]"
              : dragDir === 1 || pressedSide === 1
                ? "text-[#007AFF]"
                : value >= MAX_VAL
                  ? "text-[#C7C7CC]"
                  : "text-[#1D1D1F]"
          }`}
        >
          <Plus className={large ? "h-[16px] w-[16px]" : "h-3 w-3"} strokeWidth={1.85} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
