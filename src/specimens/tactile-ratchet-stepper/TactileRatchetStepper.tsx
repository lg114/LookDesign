"use client";

import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

export interface TactileDemoFrame {
  value: number;
  dir: 1 | -1;
  pull: number;
  shellOffset: number;
  dragDir: -1 | 0 | 1;
  blockedSide: -1 | 0 | 1;
}

export interface TactileRatchetStepperHandle {
  applyDemoFrame: (frame: TactileDemoFrame) => void;
  resetDemo: (initialVal: number) => void;
}

export interface TactileRatchetStepperProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  stiffness?: number;
  resistance?: number;
  rate?: number;
  compact?: boolean;
  disabled?: boolean;
  onChange?: (next: number) => void;
  onInteract?: () => void;
  className?: string;
  ref?: React.Ref<TactileRatchetStepperHandle>;
}

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function capturePointer(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Unsupported or already released pointer id
  }
}

function releasePointer(el: Element, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Unsupported or already released pointer id
  }
}

function RollingDigit({
  digit,
  dir,
  durationMs,
  delayMs,
  compact,
}: {
  digit: string;
  dir: 1 | -1;
  durationMs: number;
  delayMs: number;
  compact: boolean;
}) {
  const [roll, setRoll] = useState<{
    digit: string;
    previous: string | null;
    dir: 1 | -1;
    v: number;
  }>({ digit, previous: null, dir, v: 0 });

  if (roll.digit !== digit) {
    setRoll({ digit, previous: roll.digit, dir, v: roll.v + 1 });
  }

  const ease = `cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`;
  const slotClass = compact ? "h-[26px] w-[12px] text-[18px]" : "h-[30px] w-[14px] text-[21px]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-medium leading-none tracking-[-0.025em] text-[#141414] tabular-nums dark:text-[#FAFAFA] ${slotClass}`}
      style={{
        maskImage:
          "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {roll.previous !== null ? (
        <span
          key={`o-${roll.v}`}
          aria-hidden="true"
          className="ld-ratchet-digit pointer-events-none absolute inset-0 flex items-center justify-center leading-none text-[#141414] motion-reduce:hidden dark:text-[#FAFAFA]"
          style={
            {
              "--ry": roll.dir === 1 ? "-72%" : "72%",
              animation: `ld-ratchet-out ${durationMs}ms ${ease} forwards`,
            } as React.CSSProperties
          }
        >
          {roll.previous}
        </span>
      ) : null}
      <span
        key={`i-${roll.v}`}
        className="ld-ratchet-digit flex h-full w-full items-center justify-center leading-none text-[#141414] dark:text-[#FAFAFA]"
        style={
          roll.v > 0
            ? ({
                "--ry": roll.dir === 1 ? "72%" : "-72%",
                animation: `ld-ratchet-in ${durationMs}ms ${ease} backwards`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {roll.digit}
      </span>
    </span>
  );
}

export function TactileRatchetStepper({
  value: controlledValue,
  defaultValue = 5,
  min = 0,
  max = 12,
  stiffness = 300,
  resistance = 1.0,
  rate = 1.0,
  compact = false,
  disabled = false,
  onChange,
  onInteract,
  className = "",
  ref,
}: TactileRatchetStepperProps) {
  const [internal, setInternal] = useState(defaultValue);
  const value = controlledValue ?? internal;
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isThumbHovered, setIsThumbHovered] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const minusRef = useRef<HTMLButtonElement | null>(null);
  const plusRef = useRef<HTMLButtonElement | null>(null);

  const valueRef = useRef(value);
  const reducedRef = useRef(false);
  const demoActiveRef = useRef(false);
  const paramsRef = useRef({ stiffness, resistance, rate });
  const onChangeRef = useRef(onChange);
  const onInteractRef = useRef(onInteract);

  const heldSideRef = useRef<-1 | 0 | 1>(0);
  const holdTimerRef = useRef<number | null>(null);
  const blockedTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});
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
    targetScale: 1,
    shakeTime: -1,
    shakeDir: 1 as 1 | -1,
    hitWallDir: 0 as -1 | 0 | 1,
    lastRatchetTs: 0,
  });

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    paramsRef.current = { stiffness, resistance, rate };
  }, [stiffness, resistance, rate]);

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
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = clamp(pullPx / 28, -1, 1);
    const rp = Math.max(0, norm);
    const lp = Math.max(0, -norm);
    if (shellRef.current) shellRef.current.style.transform = `translate(${shellTotalX.toFixed(2)}px, 0)`;
    if (minusRef.current) {
      minusRef.current.style.opacity = (1 - rp * 0.45).toFixed(3);
      minusRef.current.style.transform = `translate(${(-lp * 1.8).toFixed(2)}px, 0) scale(${(1 - lp * 0.08).toFixed(3)})`;
    }
    if (plusRef.current) {
      plusRef.current.style.opacity = (1 - lp * 0.45).toFixed(3);
      plusRef.current.style.transform = `translate(${(rp * 1.8).toFixed(2)}px, 0) scale(${(1 - rp * 0.08).toFixed(3)})`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate(${pullPx.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }
  }, []);

  const triggerBoundaryRecoil = useCallback((dir: 1 | -1) => {
    setBlockedSide(dir);
    if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
    blockedTimerRef.current = window.setTimeout(() => setBlockedSide(0), 320);
    if (!reducedRef.current) {
      phys.current.shakeTime = 0;
      phys.current.shakeDir = dir;
      wakeRef.current();
    }
  }, []);

  const stepValue = useCallback(
    (dir: 1 | -1): boolean => {
      const next = valueRef.current + dir;
      if (next < min || next > max) {
        triggerBoundaryRecoil(dir);
        return false;
      }
      valueRef.current = next;
      setLastDir(dir);
      if (controlledValue === undefined) setInternal(next);
      onChangeRef.current?.(next);
      if (!reducedRef.current) {
        phys.current.tickVel += phys.current.dragging ? 1.5 : 1.8;
        phys.current.shellVel += dir * 30;
        wakeRef.current();
      }
      return true;
    },
    [controlledValue, min, max, triggerBoundaryRecoil]
  );

  const jumpToValue = useCallback(
    (target: number) => {
      const clamped = clamp(target, min, max);
      if (clamped === valueRef.current) {
        triggerBoundaryRecoil(clamped >= max ? 1 : -1);
        return;
      }
      const dir: 1 | -1 = clamped > valueRef.current ? 1 : -1;
      valueRef.current = clamped;
      setLastDir(dir);
      if (controlledValue === undefined) setInternal(clamped);
      onChangeRef.current?.(clamped);
      if (!reducedRef.current) {
        phys.current.tickVel += 1.8;
        phys.current.shellVel += dir * 26;
        wakeRef.current();
      }
    },
    [controlledValue, min, max, triggerBoundaryRecoil]
  );

  const clearHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const releaseHoldState = useCallback(() => {
    clearHold();
    if (heldSideRef.current === 0) return;
    heldSideRef.current = 0;
    setPressedSide(0);
    phys.current.targetShellX = 0;
    phys.current.targetThumbX = 0;
    wakeRef.current();
  }, [clearHold]);

  useEffect(() => {
    const onBlur = () => releaseHoldState();
    const onVis = () => {
      if (document.hidden) releaseHoldState();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
      clearHold();
      heldSideRef.current = 0;
      if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
    };
  }, [clearHold, releaseHoldState]);

  useEffect(() => {
    if (!disabled) return;
    clearHold();
    heldSideRef.current = 0;
    setIsDragging(false);
    setIsThumbHovered(false);
    setPressedSide(0);
    setDragDir(0);
    setBlockedSide(0);
    Object.assign(phys.current, {
      dragging: false,
      rawDx: 0,
      targetThumbX: 0,
      targetShellX: 0,
      targetScale: 1,
      hitWallDir: 0,
    });
  }, [clearHold, disabled]);

  const takeControl = useCallback(() => {
    demoActiveRef.current = false;
    onInteractRef.current?.();
    setDragDir(0);
    setBlockedSide(0);
    phys.current.targetThumbX = 0;
    phys.current.targetShellX = 0;
    phys.current.hitWallDir = 0;
  }, []);

  // Native non-passive wheel listener so focused stepping blocks page scroll
  useEffect(() => {
    const el = shellRef.current;
    if (!el || disabled) return;

    const onWheel = (e: WheelEvent) => {
      const active = document.activeElement;
      if (!active || !el.contains(active)) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      if (Math.abs(d) < 2) return;
      e.preventDefault();
      e.stopPropagation();
      takeControl();
      stepValue(d > 0 ? 1 : -1);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [disabled, stepValue, takeControl]);

  // Demand-driven 2nd-order rAF spring loop
  useEffect(() => {
    if (disabled) {
      wakeRef.current = () => {};
      return;
    }
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      if (demoActiveRef.current) {
        lastTs = 0;
        return;
      }
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      const damp = 2 * Math.sqrt(k) * (0.58 + ((k - 140) / 320) * 0.2);

      if (reducedRef.current) {
        p.thumbX = p.thumbVel = p.shellX = p.shellVel = p.tickVel = 0;
        p.tickScale = 1;
        p.shakeTime = -1;
        const absDx = Math.abs(p.rawDx);
        if (p.dragging && absDx > 10) {
          const dir: 1 | -1 = p.rawDx > 0 ? 1 : -1;
          if (p.hitWallDir !== dir) {
            const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
            if (now - p.lastRatchetTs >= interval) {
              p.lastRatchetTs = now;
              if (!stepValue(dir)) p.hitWallDir = dir;
            }
          }
        }
        syncVisuals(0, 1, 0);
        if (p.dragging) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      if (p.dragging) {
        const absDx = Math.abs(p.rawDx);
        const dir: 1 | -1 = p.rawDx >= 0 ? 1 : -1;
        if (p.hitWallDir !== 0 && p.hitWallDir !== dir) p.hitWallDir = 0;
        const pullingIntoWall =
          (p.rawDx > 0 && valueRef.current >= max) ||
          (p.rawDx < 0 && valueRef.current <= min);
        const maxPull = pullingIntoWall ? 13 : 28;
        const resDiv = (pullingIntoWall ? 64 : 32) * res;
        const rubber = (Math.sign(p.rawDx) * maxPull * absDx) / (absDx + resDiv);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;
        if (absDx > 10 && p.hitWallDir !== dir) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            if (!stepValue(dir)) p.hitWallDir = dir;
          }
        }
      } else {
        p.thumbVel += ((p.targetThumbX - p.thumbX) * k - p.thumbVel * damp) * dt;
        p.thumbX += p.thumbVel * dt;
      }

      const sk = k * 0.9;
      p.shellVel += ((p.targetShellX - p.shellX) * sk - p.shellVel * 2 * Math.sqrt(sk) * 0.78) * dt;
      p.shellX += p.shellVel * dt;
      p.tickVel += ((p.targetScale - p.tickScale) * (360 + k * 0.6) - p.tickVel * 28) * dt;
      p.tickScale += p.tickVel * dt;

      let shake = 0;
      if (p.shakeTime >= 0) {
        p.shakeTime += dt;
        if (p.shakeTime > 0.34) p.shakeTime = -1;
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 5 * p.shakeDir;
      }

      const td = !p.dragging && Math.abs(p.thumbX - p.targetThumbX) < 0.02 && Math.abs(p.thumbVel) < 0.1;
      const sd = Math.abs(p.shellX - p.targetShellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const kd = Math.abs(p.tickScale - p.targetScale) < 0.001 && Math.abs(p.tickVel) < 0.01;
      if (td) {
        p.thumbX = p.targetThumbX;
        p.thumbVel = 0;
      }
      if (sd) {
        p.shellX = p.targetShellX;
        p.shellVel = 0;
      }
      if (kd) {
        p.tickScale = p.targetScale;
        p.tickVel = 0;
      }

      syncVisuals(p.thumbX, p.tickScale, p.shellX + shake);
      if (!td || !sd || !kd || p.dragging || p.shakeTime >= 0) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (demoActiveRef.current) return;
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    if (!demoActiveRef.current) wakeRef.current();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [disabled, max, min, stepValue, syncVisuals]);

  useImperativeHandle(
    ref,
    () => ({
      applyDemoFrame: (frame) => {
        demoActiveRef.current = true;
        setDragDir((prev) => (prev === frame.dragDir ? prev : frame.dragDir));
        setBlockedSide((prev) => (prev === frame.blockedSide ? prev : frame.blockedSide));
        if (frame.value !== valueRef.current) {
          valueRef.current = frame.value;
          setLastDir(frame.dir);
          if (controlledValue === undefined) setInternal(frame.value);
        }
        phys.current.thumbX = frame.pull;
        phys.current.shellX = frame.shellOffset;
        syncVisuals(frame.pull, 1, frame.shellOffset);
      },
      resetDemo: (initialVal) => {
        demoActiveRef.current = false;
        valueRef.current = initialVal;
        if (controlledValue === undefined) setInternal(initialVal);
        setDragDir(0);
        setBlockedSide(0);
        phys.current.thumbX = 0;
        phys.current.shellX = 0;
        phys.current.targetThumbX = 0;
        phys.current.targetShellX = 0;
        phys.current.targetScale = 1;
        syncVisuals(0, 1, 0);
      },
    }),
    [controlledValue, syncVisuals]
  );

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    e.stopPropagation();
    releasePointer(e.currentTarget, e.pointerId);
    Object.assign(phys.current, {
      dragging: false,
      rawDx: 0,
      targetThumbX: 0,
      targetShellX: 0,
      targetScale: 1,
      hitWallDir: 0,
    });
    setIsDragging(false);
    setDragDir(0);
    wakeRef.current();
  };

  const digits = String(value).split("");
  const rollMs = Math.round(clamp(360 - stiffness * 0.52, 130, 320));

  const renderBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const atLimit = side === -1 ? value <= min : value >= max;
    const blocked = blockedSide === side;
    const active = !atLimit && (dragDir === side || pressedSide === side);

    const color = blocked
      ? "text-black/80 dark:text-white/80"
      : active
        ? "text-[#141414] dark:text-white"
        : atLimit
          ? "text-black/[0.22] dark:text-white/[0.22]"
          : disabled
            ? "text-black/55 dark:text-white/55"
            : "text-black/55 [@media(hover:hover)]:hover:text-black/90 dark:text-white/55 dark:[@media(hover:hover)]:hover:text-white/90";

    const surface = blocked
      ? "bg-black/[0.10] dark:bg-white/[0.08]"
      : disabled || atLimit
        ? ""
        : pressedSide === side
          ? "bg-black/[0.09] dark:bg-white/[0.07]"
          : "[@media(hover:hover)]:hover:bg-black/[0.05] dark:[@media(hover:hover)]:hover:bg-white/[0.04]";

    const releaseSide = (e?: React.PointerEvent<HTMLButtonElement>) => {
      if (e) releasePointer(e.currentTarget, e.pointerId);
      if (disabled || heldSideRef.current !== side) return;
      heldSideRef.current = 0;
      clearHold();
      setPressedSide(0);
      phys.current.targetShellX = 0;
      phys.current.targetThumbX = 0;
      wakeRef.current();
    };

    return (
      <button
        key={side}
        ref={side === -1 ? minusRef : plusRef}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        aria-disabled={!disabled && atLimit ? true : undefined}
        disabled={disabled}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          capturePointer(e.currentTarget, e.pointerId);
          takeControl();
          heldSideRef.current = side;
          setPressedSide(side);
          const stepped = stepValue(side);
          clearHold();
          if (!stepped) {
            phys.current.targetShellX = 0;
            phys.current.targetThumbX = 0;
            return;
          }
          phys.current.targetShellX = side * 2.2;
          phys.current.targetThumbX = side * 1.4;
          let c = 0;
          const nextStep = () => {
            c += 1;
            holdTimerRef.current = window.setTimeout(() => {
              if (stepValue(side)) nextStep();
              else clearHold();
            }, Math.max(58, 170 - c * 14) / paramsRef.current.rate);
          };
          holdTimerRef.current = window.setTimeout(nextStep, 320);
        }}
        onPointerUp={(e) => releaseSide(e)}
        onPointerCancel={(e) => releaseSide(e)}
        onLostPointerCapture={() => releaseSide()}
        onPointerLeave={(e) => {
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) return;
          } catch {
            // Fall through when capture API is unavailable
          }
          releaseSide();
        }}
        onBlur={() => releaseSide()}
        className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${
          compact ? "h-full w-[clamp(38px,11.2cqi,48px)]" : "h-[44px] w-[52px]"
        } ${disabled ? "pointer-events-none" : atLimit ? "cursor-default" : "cursor-pointer"} ${surface} ${color}`}
      >
        <Icon
          className={`transition-transform duration-120 motion-reduce:transition-none ${
            compact ? "h-[15px] w-[15px]" : "h-[17px] w-[17px]"
          } ${
            blocked ? "scale-[0.86]" : pressedSide === side && !atLimit ? "scale-[0.88]" : ""
          }`}
          strokeWidth={1.65}
          aria-hidden="true"
        />
      </button>
    );
  };

  const engaged = isDragging || dragDir !== 0;
  const thumbSurfaceClass = engaged
    ? "bg-[#FFFFFF] ring-1 ring-black/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.10)] dark:bg-[#2E2E2E] dark:shadow-none dark:ring-0"
    : !disabled && isThumbHovered
      ? "bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_2px_6px_rgba(0,0,0,0.09)] dark:bg-[#2A2A2A] dark:shadow-none dark:ring-0"
      : "bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:shadow-none dark:ring-0";
  const digitW = compact ? 12 : 14;

  return (
    <div
      ref={shellRef}
      tabIndex={disabled ? undefined : 0}
      role={disabled ? undefined : "spinbutton"}
      aria-label={disabled ? undefined : "Tactile number stepper"}
      aria-valuemin={disabled ? undefined : min}
      aria-valuemax={disabled ? undefined : max}
      aria-valuenow={disabled ? undefined : value}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          takeControl();
          stepValue(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          takeControl();
          stepValue(-1);
        } else if (e.key === "Home") {
          e.preventDefault();
          takeControl();
          jumpToValue(min);
        } else if (e.key === "End") {
          e.preventDefault();
          takeControl();
          jumpToValue(max);
        }
      }}
      onClick={(e) => {
        if (!disabled) e.stopPropagation();
      }}
      onPointerDown={(e) => {
        if (!disabled) e.stopPropagation();
      }}
      className={`relative flex shrink-0 items-center justify-between rounded-full bg-[#EAEAEA] p-[4px] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:bg-[#0C0C0C] dark:focus-visible:outline-white/40 ${
        compact ? "h-[46px] w-[clamp(156px,45cqi,186px)] max-w-full" : "h-[52px] w-[208px] max-w-full"
      } ${className}`}
    >
      <style>{`
        @keyframes ld-ratchet-in {
          from { opacity: 0; transform: translateY(var(--ry, 72%)) scale(0.92); filter: blur(2.5px); }
          to { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
        }
        @keyframes ld-ratchet-out {
          from { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
          to { opacity: 0; transform: translateY(var(--ry, -72%)) scale(0.92); filter: blur(2.5px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-ratchet-digit { animation: none !important; }
        }
      `}</style>

      {renderBtn(-1)}

      <div
        ref={thumbRef}
        data-testid="ratchet-thumb"
        onPointerEnter={(e) => {
          if (!disabled && e.pointerType !== "touch") setIsThumbHovered(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") setIsThumbHovered(false);
        }}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          capturePointer(e.currentTarget, e.pointerId);
          takeControl();
          setIsDragging(true);
          Object.assign(phys.current, {
            dragging: true,
            startX: e.clientX,
            rawDx: 0,
            targetScale: 0.96,
            hitWallDir: 0,
            lastRatchetTs: performance.now() - 160,
          });
          wakeRef.current();
        }}
        onPointerMove={(e) => {
          if (disabled || !phys.current.dragging) return;
          e.stopPropagation();
          const dx = e.clientX - phys.current.startX;
          phys.current.rawDx = dx;
          setDragDir(Math.abs(dx) > 10 ? (dx > 0 ? 1 : -1) : 0);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          takeControl();
          jumpToValue(valueRef.current === defaultValue ? min : defaultValue);
        }}
        className={`relative z-20 flex items-center justify-center rounded-full transition-[background-color,box-shadow] duration-150 ${thumbSurfaceClass} ${
          compact
            ? "h-full min-w-[clamp(54px,15.5cqi,64px)] px-[12px]"
            : "h-[44px] min-w-[70px] px-4"
        } ${disabled ? "" : isDragging ? "cursor-grabbing" : "cursor-grab"}`}
        style={{
          touchAction: "none",
        }}
      >
        <div
          className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: `${digits.length * digitW}px` }}
        >
          {digits.map((ch, idx) => (
            <RollingDigit
              key={`p-${digits.length - 1 - idx}`}
              digit={ch}
              dir={lastDir}
              durationMs={rollMs}
              delayMs={(digits.length - 1 - idx) * 24}
              compact={compact}
            />
          ))}
        </div>
      </div>

      {renderBtn(1)}
    </div>
  );
}
