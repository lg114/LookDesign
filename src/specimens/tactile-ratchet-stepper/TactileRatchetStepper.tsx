"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { capturePointer, clamp, releasePointer, springDamp, stepDt } from "@/lib/motion";

const MIN_VAL = 0;
const MAX_VAL = 12;
const INITIAL_VAL = 5;

const THUMB_STIFFNESS = 300;
const THUMB_DAMP = springDamp(THUMB_STIFFNESS, 0.68);
const SHELL_STIFFNESS = THUMB_STIFFNESS * 0.9;
const SHELL_DAMP = springDamp(SHELL_STIFFNESS, 0.78);
const TICK_STIFFNESS = 360 + THUMB_STIFFNESS * 0.6;
const ROLL_MS = 204;
const DEMO_CYCLE_MS = 9000;
const DEMO_MAX_PULL = 18;
const DEMO_FREQ = 1.2 + (THUMB_STIFFNESS - 140) / 340;

function RollingDigit({
  digit,
  dir,
  delayMs,
}: {
  digit: string;
  dir: 1 | -1;
  delayMs: number;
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

  return (
    <span
      className="stepper-pure-digit relative inline-flex shrink-0 items-center justify-center overflow-hidden font-medium leading-none tracking-[-0.025em] text-[#FAFAFA] tabular-nums"
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {roll.previous !== null ? (
        <span
          key={`o-${roll.v}`}
          aria-hidden="true"
          className="ratchet-digit-anim pointer-events-none absolute inset-0 flex items-center justify-center leading-none text-[#FAFAFA] motion-reduce:hidden"
          style={{
            "--ry": roll.dir === 1 ? "-72%" : "72%",
            animation: `ratchet-out ${ROLL_MS}ms ${ease} forwards`,
          } as React.CSSProperties}
        >
          {roll.previous}
        </span>
      ) : null}
      <span
        key={`i-${roll.v}`}
        className="ratchet-digit-anim flex h-full w-full items-center justify-center leading-none text-[#FAFAFA]"
        style={
          roll.v > 0
            ? ({
                "--ry": roll.dir === 1 ? "72%" : "-72%",
                animation: `ratchet-in ${ROLL_MS}ms ${ease} backwards`,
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
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isThumbHovered, setIsThumbHovered] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const containerElRef = useRef<HTMLDivElement | null>(null);
  const shellElRef = useRef<HTMLDivElement | null>(null);
  const thumbElRef = useRef<HTMLDivElement | null>(null);
  const minusElRef = useRef<HTMLButtonElement | null>(null);
  const plusElRef = useRef<HTMLButtonElement | null>(null);
  const valueRef = useRef(INITIAL_VAL);
  const reducedRef = useRef(reducedMotion);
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
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = clamp(pullPx / 28, -1, 1);
    const rp = Math.max(0, norm);
    const lp = Math.max(0, -norm);
    if (shellElRef.current) shellElRef.current.style.transform = `translate3d(${shellTotalX.toFixed(2)}px, 0, 0)`;
    if (minusElRef.current) {
      minusElRef.current.style.opacity = (1 - rp * 0.45).toFixed(3);
      minusElRef.current.style.transform = `translate3d(${(-lp * 1.8).toFixed(2)}px, 0, 0) scale(${(1 - lp * 0.08).toFixed(3)})`;
    }
    if (plusElRef.current) {
      plusElRef.current.style.opacity = (1 - lp * 0.45).toFixed(3);
      plusElRef.current.style.transform = `translate3d(${(rp * 1.8).toFixed(2)}px, 0, 0) scale(${(1 - rp * 0.08).toFixed(3)})`;
    }
    if (thumbElRef.current) {
      thumbElRef.current.style.transform = `translate3d(${pullPx.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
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
      if (next < MIN_VAL || next > MAX_VAL) {
        triggerBoundaryRecoil(dir);
        return false;
      }
      valueRef.current = next;
      setLastDir(dir);
      setValue(next);
      if (!reducedRef.current) {
        phys.current.tickVel += phys.current.dragging ? 1.5 : 1.8;
        phys.current.shellVel += dir * 30;
        wakeRef.current();
      }
      return true;
    },
    [triggerBoundaryRecoil]
  );

  const jumpToValue = useCallback(
    (target: number) => {
      const clamped = Math.max(MIN_VAL, Math.min(MAX_VAL, target));
      if (clamped === valueRef.current) {
        triggerBoundaryRecoil(clamped >= MAX_VAL ? 1 : -1);
        return;
      }
      const dir: 1 | -1 = clamped > valueRef.current ? 1 : -1;
      valueRef.current = clamped;
      setLastDir(dir);
      setValue(clamped);
      if (!reducedRef.current) {
        phys.current.tickVel += 1.8;
        phys.current.shellVel += dir * 26;
        wakeRef.current();
      }
    },
    [triggerBoundaryRecoil]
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

  const takeControl = useCallback(() => {
    stopAutoDemo();
    setDragDir(0);
    setBlockedSide(0);
    phys.current.targetThumbX = 0;
    phys.current.targetShellX = 0;
    phys.current.hitWallDir = 0;
  }, [stopAutoDemo]);

  // Native non-passive wheel listener so focused stepping blocks page scroll
  useEffect(() => {
    const el = containerElRef.current;
    if (!interactive || !el) return;

    const onWheel = (e: WheelEvent) => {
      const active = document.activeElement;
      if (!active || !shellElRef.current?.contains(active)) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      if (Math.abs(d) < 2) return;
      e.preventDefault();
      e.stopPropagation();
      takeControl();
      stepValue(d > 0 ? 1 : -1);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [interactive, stepValue, takeControl]);

  // Demand-driven spring loop when user interacts
  useEffect(() => {
    if (!interactive || runAutoDemo) {
      wakeRef.current = () => {};
      return;
    }
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        p.thumbX = p.thumbVel = p.shellX = p.shellVel = p.tickVel = 0;
        p.tickScale = 1;
        p.shakeTime = -1;
        const absDx = Math.abs(p.rawDx);
        if (p.dragging && absDx > 10) {
          const dir: 1 | -1 = p.rawDx > 0 ? 1 : -1;
          if (p.hitWallDir !== dir) {
            const interval = 320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255;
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
        // Release wall lock as soon as user reverses drag direction
        if (p.hitWallDir !== 0 && p.hitWallDir !== dir) {
          p.hitWallDir = 0;
        }
        const pullingIntoWall =
          (p.rawDx > 0 && valueRef.current >= MAX_VAL) ||
          (p.rawDx < 0 && valueRef.current <= MIN_VAL);
        // Double resistance & tighter travel when pushing against min/max wall
        const maxPull = pullingIntoWall ? 13 : 28;
        const resDiv = pullingIntoWall ? 64 : 32;
        const rubber = (Math.sign(p.rawDx) * maxPull * absDx) / (absDx + resDiv);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;

        if (absDx > 10 && p.hitWallDir !== dir) {
          const interval = 320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            if (!stepValue(dir)) p.hitWallDir = dir;
          }
        }
      } else {
        p.thumbVel += ((p.targetThumbX - p.thumbX) * THUMB_STIFFNESS - p.thumbVel * THUMB_DAMP) * dt;
        p.thumbX += p.thumbVel * dt;
      }

      p.shellVel += ((p.targetShellX - p.shellX) * SHELL_STIFFNESS - p.shellVel * SHELL_DAMP) * dt;
      p.shellX += p.shellVel * dt;
      p.tickVel += ((p.targetScale - p.tickScale) * TICK_STIFFNESS - p.tickVel * 28) * dt;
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
      if (td) { p.thumbX = p.targetThumbX; p.thumbVel = 0; }
      if (sd) { p.shellX = p.targetShellX; p.shellVel = 0; }
      if (kd) { p.tickScale = p.targetScale; p.tickVel = 0; }

      syncVisuals(p.thumbX, p.tickScale, p.shellX + shake);
      if (!td || !sd || !kd || p.dragging || p.shakeTime >= 0) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeRef.current();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive, runAutoDemo, stepValue, syncVisuals]);

  // Autonomous showcase loop: seamless 5 -> 12 (max recoil) -> 0 (min recoil) -> 5 cycle with background pause
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setValue(INITIAL_VAL);
        valueRef.current = INITIAL_VAL;
        setDragDir(0);
        setBlockedSide(0);
        phys.current.thumbX = 0;
        phys.current.shellX = 0;
        phys.current.targetThumbX = 0;
        phys.current.targetShellX = 0;
        phys.current.targetScale = 1;
        syncVisuals(0, 1, 0);
      }
      return;
    }

    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;
    let lastTint: -1 | 0 | 1 = 0;
    let lastBlocked: -1 | 0 | 1 = 0;

    const tickDemo = (now: number) => {
      rafId = 0;
      if (document.hidden) {
        lastTs = 0;
        return;
      }

      const dt = lastTs ? Math.min(64, Math.max(0, now - lastTs)) : 0;
      lastTs = now;
      elapsed += dt;
      const t = (elapsed % DEMO_CYCLE_MS) / DEMO_CYCLE_MS;

      let pull = 0;
      let shellOffset = 0;
      let val = INITIAL_VAL;
      let dir: 1 | -1 = 1;
      let tint: -1 | 0 | 1 = 0;
      let blocked: -1 | 0 | 1 = 0;

      if (t < 0.06) {
        // Hold naturally at initial value 5 (no opening flash jump)
        val = INITIAL_VAL;
      } else if (t < 0.34) {
        // Drag right: 5 -> 12 (showcases 9 -> 10 width expansion)
        const u = (t - 0.06) / 0.28;
        pull = Math.sin(Math.min(1, u * 1.65) * (Math.PI / 2)) * DEMO_MAX_PULL;
        shellOffset = pull * 0.16;
        val = Math.min(MAX_VAL, INITIAL_VAL + Math.floor(u * (MAX_VAL - INITIAL_VAL + 0.45)));
        tint = 1;
      } else if (t < 0.48) {
        // Max wall recoil at 12 + spring snap-back
        const u = (t - 0.34) / 0.14;
        const s = u * 0.65;
        const shake = s < 0.34 ? Math.sin(s * 48) * Math.exp(-s * 12) * 4 : 0;
        pull = Math.cos(u * Math.PI * DEMO_FREQ) * Math.exp(-u * 5.2) * DEMO_MAX_PULL;
        shellOffset = pull * 0.16 + shake;
        val = MAX_VAL;
        blocked = s < 0.32 ? 1 : 0;
      } else if (t < 0.72) {
        // Drag left: 12 -> 0 (showcases 10 -> 9 width contraction)
        const u = (t - 0.48) / 0.24;
        pull = -Math.sin(Math.min(1, u * 1.6) * (Math.PI / 2)) * DEMO_MAX_PULL * 0.92;
        shellOffset = pull * 0.16;
        val = Math.max(MIN_VAL, MAX_VAL - Math.floor(u * (MAX_VAL - MIN_VAL + 0.45)));
        dir = -1;
        tint = -1;
      } else if (t < 0.85) {
        // Min wall recoil at 0 + spring snap-back
        const u = (t - 0.72) / 0.13;
        const s = u * 0.65;
        const shake = s < 0.34 ? -Math.sin(s * 48) * Math.exp(-s * 12) * 4 : 0;
        pull = -Math.cos(u * Math.PI * DEMO_FREQ) * Math.exp(-u * 5.2) * (DEMO_MAX_PULL * 0.92);
        shellOffset = pull * 0.16 + shake;
        val = MIN_VAL;
        dir = -1;
        blocked = s < 0.32 ? -1 : 0;
      } else if (t < 0.94) {
        // Drag right back to 5 to close the loop smoothly
        const u = (t - 0.85) / 0.09;
        pull = Math.sin(Math.min(1, u * 1.7) * (Math.PI / 2)) * DEMO_MAX_PULL * 0.72;
        shellOffset = pull * 0.16;
        val = Math.min(INITIAL_VAL, MIN_VAL + Math.floor(u * (INITIAL_VAL - MIN_VAL + 0.45)));
        tint = 1;
      } else {
        // Spring settle back to rest at 5
        const u = (t - 0.94) / 0.06;
        pull = Math.cos(u * Math.PI * DEMO_FREQ) * Math.exp(-u * 5.4) * (DEMO_MAX_PULL * 0.72);
        shellOffset = pull * 0.16;
        val = INITIAL_VAL;
      }

      if (tint !== lastTint) { lastTint = tint; setDragDir(tint); }
      if (blocked !== lastBlocked) { lastBlocked = blocked; setBlockedSide(blocked); }
      if (val !== valueRef.current) { valueRef.current = val; setLastDir(dir); setValue(val); }
      phys.current.thumbX = pull;
      phys.current.shellX = shellOffset;
      syncVisuals(pull, 1, shellOffset);
      rafId = requestAnimationFrame(tickDemo);
    };

    const scheduleDemo = () => {
      if (!document.hidden && !rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(tickDemo);
      }
    };

    const onVisChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTs = 0;
      } else {
        scheduleDemo();
      }
    };

    document.addEventListener("visibilitychange", onVisChange);
    scheduleDemo();
    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [runAutoDemo, userTookControl, syncVisuals]);

  useEffect(() => {
    if (!interactive) {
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
    }
  }, [clearHold, interactive]);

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

  const renderSideBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const ref = side === -1 ? minusElRef : plusElRef;
    const atLimit = side === -1 ? value <= MIN_VAL : value >= MAX_VAL;
    const isBlocked = blockedSide === side;
    const isActive = !atLimit && (dragDir === side || pressedSide === side);

    const color = isBlocked
      ? "text-white/80"
      : isActive
        ? "text-white"
        : atLimit
          ? "text-white/[0.22]"
          : interactive
            ? "text-white/55 [@media(hover:hover)]:hover:text-white/90"
            : "text-white/55";

    const surface = isBlocked
      ? "bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
      : !interactive || atLimit
        ? ""
        : pressedSide === side
          ? "bg-white/[0.07]"
          : "[@media(hover:hover)]:hover:bg-white/[0.04]";

    const releaseSide = (e?: React.PointerEvent<HTMLButtonElement>) => {
      if (e) releasePointer(e.currentTarget, e.pointerId);
      if (!interactive || heldSideRef.current !== side) return;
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
        ref={ref}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        aria-disabled={interactive && atLimit ? true : undefined}
        disabled={!interactive}
        onPointerDown={(e) => {
          if (!interactive) return;
          if (e.pointerType === "mouse" && e.button !== 0) return;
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
            }, Math.max(58, 170 - c * 14));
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
        className={`stepper-pure-btn relative z-10 inline-flex items-center justify-center rounded-full transition-[color,background-color,box-shadow] duration-150 ${
          interactive ? (atLimit ? "cursor-default" : "cursor-pointer") : "pointer-events-none"
        } ${surface} ${color}`}
      >
        <Icon
          className={`stepper-pure-icon transition-transform duration-120 motion-reduce:transition-none ${
            isBlocked ? "scale-[0.86]" : pressedSide === side && !atLimit ? "scale-[0.88]" : ""
          }`}
          strokeWidth={1.65}
          aria-hidden="true"
        />
      </button>
    );
  };

  const thumbEngaged = isDragging || dragDir !== 0;
  const thumbBg = thumbEngaged
    ? "#2E2E2E"
    : interactive && isThumbHovered
      ? "#2A2A2A"
      : "#242424";
  const thumbShadow = thumbEngaged
    ? "inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.09), 0 3px 8px rgba(0, 0, 0, 0.52)"
    : interactive && isThumbHovered
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.065), 0 2px 5px rgba(0, 0, 0, 0.45)"
      : "inset 0 1px 0 rgba(255, 255, 255, 0.09), inset 0 0 0 1px rgba(255, 255, 255, 0.045), 0 1px 3px rgba(0, 0, 0, 0.42)";

  const gripTone = (side: -1 | 1) => {
    if (dragDir === side) return "bg-white/45";
    if (dragDir === -side) return "bg-white/[0.10]";
    if (isDragging) return "bg-white/[0.32]";
    if (interactive && isThumbHovered) return "bg-white/[0.26]";
    return "bg-white/[0.15]";
  };

  return (
    <div
      ref={containerElRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      <div
        ref={shellElRef}
        tabIndex={interactive ? 0 : undefined}
        role={interactive ? "spinbutton" : undefined}
        aria-label={interactive ? "Tactile number stepper" : undefined}
        aria-valuemin={interactive ? MIN_VAL : undefined}
        aria-valuemax={interactive ? MAX_VAL : undefined}
        aria-valuenow={interactive ? value : undefined}
        onKeyDown={(e) => {
          if (!interactive) return;
          if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); takeControl(); stepValue(1); }
          else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); takeControl(); stepValue(-1); }
          else if (e.key === "Home") { e.preventDefault(); takeControl(); jumpToValue(MIN_VAL); }
          else if (e.key === "End") { e.preventDefault(); takeControl(); jumpToValue(MAX_VAL); }
        }}
        onClick={(e) => interactive && e.stopPropagation()}
        onPointerDown={(e) => interactive && e.stopPropagation()}
        className="stepper-pure-shell relative flex shrink-0 items-center justify-between rounded-full bg-[#0C0C0C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
        style={{
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03), inset 0 1px 2px rgba(0, 0, 0, 0.55)",
        }}
      >
        {renderSideBtn(-1)}
        <div
          ref={thumbElRef}
          data-testid="ratchet-thumb"
          onPointerEnter={(e) => {
            if (interactive && e.pointerType !== "touch") setIsThumbHovered(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setIsThumbHovered(false);
          }}
          onPointerDown={(e) => {
            if (!interactive) return;
            if (e.pointerType === "mouse" && e.button !== 0) return;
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
            if (!interactive || !phys.current.dragging) return;
            e.stopPropagation();
            const dx = e.clientX - phys.current.startX;
            phys.current.rawDx = dx;
            setDragDir(Math.abs(dx) > 10 ? (dx > 0 ? 1 : -1) : 0);
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            takeControl();
            jumpToValue(valueRef.current === INITIAL_VAL ? MIN_VAL : INITIAL_VAL);
          }}
          className={`stepper-pure-thumb relative z-20 flex items-center justify-center rounded-full transition-[background-color,box-shadow] duration-150 ${
            interactive ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""
          }`}
          style={{
            touchAction: "none",
            backgroundColor: thumbBg,
            boxShadow: thumbShadow,
          }}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-[7px] h-[10px] w-[1.5px] rounded-full transition-colors duration-150 ${gripTone(-1)}`}
          />
          <div
            className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `calc(${digits.length} * var(--pure-digit-w, 12px))` }}
          >
            {digits.map((ch, idx) => (
              <RollingDigit
                key={`p-${digits.length - 1 - idx}`}
                digit={ch}
                dir={lastDir}
                delayMs={(digits.length - 1 - idx) * 24}
              />
            ))}
          </div>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-[7px] h-[10px] w-[1.5px] rounded-full transition-colors duration-150 ${gripTone(1)}`}
          />
        </div>
        {renderSideBtn(1)}
      </div>
    </div>
  );
}
