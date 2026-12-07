"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const MIN_VAL = 0;
const MAX_VAL = 12;
const INITIAL_VAL = 5;

function RollingDigit({
  digit,
  dir,
  durationMs,
  delayMs,
  large = false,
}: {
  digit: string;
  dir: 1 | -1;
  durationMs: number;
  delayMs: number;
  large?: boolean;
}) {
  const prev = useRef({ digit, previous: null as string | null, dir, v: 0 });
  if (prev.current.digit !== digit) prev.current = { digit, previous: prev.current.digit, dir, v: prev.current.v + 1 };
  const s = prev.current;
  const ease = `cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`;
  const slotCls = large
    ? "h-[30px] w-[14px] text-[21px]"
    : "stepper-pure-digit";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-medium leading-none tracking-[-0.025em] text-[#FAFAFA] tabular-nums ${slotCls}`}
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {s.previous !== null ? (
        <span
          key={`o-${s.v}`}
          aria-hidden="true"
          className="ratchet-digit-anim pointer-events-none absolute inset-0 flex items-center justify-center leading-none text-[#FAFAFA] motion-reduce:hidden"
          style={{
            "--ry": s.dir === 1 ? "-72%" : "72%",
            animation: `ratchet-out ${durationMs}ms ${ease} forwards`,
          } as React.CSSProperties}
        >
          {s.previous}
        </span>
      ) : null}
      <span
        key={`i-${s.v}`}
        className="ratchet-digit-anim flex h-full w-full items-center justify-center leading-none text-[#FAFAFA]"
        style={
          s.v > 0
            ? ({
                "--ry": s.dir === 1 ? "72%" : "-72%",
                animation: `ratchet-in ${durationMs}ms ${ease} backwards`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {s.digit}
      </span>
    </span>
  );
}

export function TactileRatchetStepper({
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  params,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stiffness = params?.stiffness ?? 300;
  const resistance = params?.resistance ?? 1.0;
  const rate = params?.rate ?? 1.0;

  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const shellElRef = useRef<HTMLDivElement | null>(null);
  const thumbElRef = useRef<HTMLDivElement | null>(null);
  const minusElRef = useRef<HTMLButtonElement | null>(null);
  const plusElRef = useRef<HTMLButtonElement | null>(null);
  const valueRef = useRef(INITIAL_VAL);
  valueRef.current = value;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const paramsRef = useRef({ stiffness, resistance, rate });
  paramsRef.current = { stiffness, resistance, rate };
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
    shakeTime: -1,
    shakeDir: 1 as 1 | -1,
    lastRatchetTs: 0,
  });

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = Math.max(-1, Math.min(1, pullPx / 28));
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
    if (thumbElRef.current) thumbElRef.current.style.transform = `translate3d(${pullPx.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
  }, []);

  const stepValue = useCallback((dir: 1 | -1) => {
    const next = valueRef.current + dir;
    if (next < MIN_VAL || next > MAX_VAL) {
      setBlockedSide(dir);
      if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
      blockedTimerRef.current = window.setTimeout(() => setBlockedSide(0), 320);
      if (!reducedRef.current) {
        phys.current.shakeTime = 0;
        phys.current.shakeDir = dir;
        wakeRef.current();
      }
      return;
    }
    valueRef.current = next;
    setLastDir(dir);
    setValue(next);
    if (!reducedRef.current) {
      phys.current.tickVel += 1.8;
      phys.current.shellVel += dir * 30;
      wakeRef.current();
    }
  }, []);

  const clearHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    clearHold();
    if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
  }, [clearHold]);

  // Demand-driven spring loop when user interacts in modal
  useEffect(() => {
    if (!interactive || runAutoDemo) {
      wakeRef.current = () => {};
      return;
    }
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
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
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            stepValue(p.rawDx > 0 ? 1 : -1);
          }
        }
        syncVisuals(0, 1, 0);
        if (p.dragging) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      if (p.dragging) {
        const absDx = Math.abs(p.rawDx);
        const rubber = (Math.sign(p.rawDx) * 28 * absDx) / (absDx + 32 * res);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;
        if (absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            stepValue(p.rawDx > 0 ? 1 : -1);
          }
        }
      } else {
        p.thumbVel += ((p.targetThumbX - p.thumbX) * k - p.thumbVel * damp) * dt;
        p.thumbX += p.thumbVel * dt;
      }

      const sk = k * 0.9;
      p.shellVel += ((p.targetShellX - p.shellX) * sk - p.shellVel * 2 * Math.sqrt(sk) * 0.78) * dt;
      p.shellX += p.shellVel * dt;
      p.tickVel += ((1 - p.tickScale) * (360 + k * 0.6) - p.tickVel * 28) * dt;
      p.tickScale += p.tickVel * dt;

      let shake = 0;
      if (p.shakeTime >= 0) {
        p.shakeTime += dt;
        if (p.shakeTime > 0.34) p.shakeTime = -1;
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 5 * p.shakeDir;
      }

      const td = !p.dragging && Math.abs(p.thumbX - p.targetThumbX) < 0.02 && Math.abs(p.thumbVel) < 0.1;
      const sd = Math.abs(p.shellX - p.targetShellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const kd = Math.abs(p.tickScale - 1) < 0.001 && Math.abs(p.tickVel) < 0.01;
      if (td) { p.thumbX = p.targetThumbX; p.thumbVel = 0; }
      if (sd) { p.shellX = p.targetShellX; p.shellVel = 0; }
      if (kd) { p.tickScale = 1; p.tickVel = 0; }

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

  // Autonomous showcase loop: 0 -> 12 (shows 9 <-> 10 width ease & max shake) -> 0 (shows min shake)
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
        syncVisuals(0, 1, 0);
      }
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastTint: -1 | 0 | 1 = 0;
    let lastBlocked: -1 | 0 | 1 = 0;
    const cycleMs = 8000;

    const tickDemo = (now: number) => {
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      elapsed += dt * spd;
      const t = (elapsed % cycleMs) / cycleMs;
      const maxPull = (large ? 24 : 18) / Math.max(0.55, Math.sqrt(res));
      const freq = 1.2 + (k - 140) / 340;
      let pull = 0, shellOffset = 0, val = INITIAL_VAL, dir: 1 | -1 = 1, tint: -1 | 0 | 1 = 0, blocked: -1 | 0 | 1 = 0;

      if (t < 0.06) {
        val = MIN_VAL;
      } else if (t < 0.46) {
        const u = (t - 0.06) / 0.4;
        pull = Math.sin(Math.min(1, u * 1.55) * (Math.PI / 2)) * maxPull;
        shellOffset = pull * 0.16;
        val = Math.min(MAX_VAL, Math.floor(u * (MAX_VAL + 0.35)) + 1);
        tint = 1;
      } else if (t < 0.62) {
        const u = (t - 0.46) / 0.16;
        const s = u * 0.65;
        const shake = s < 0.34 ? Math.sin(s * 48) * Math.exp(-s * 12) * (large ? 5 : 4) : 0;
        pull = Math.cos(u * Math.PI * freq) * Math.exp(-u * 5.2) * maxPull;
        shellOffset = pull * 0.16 + shake;
        val = MAX_VAL;
        blocked = s < 0.32 ? 1 : 0;
      } else if (t < 0.84) {
        const u = (t - 0.62) / 0.22;
        pull = -Math.sin(Math.min(1, u * 1.6) * (Math.PI / 2)) * maxPull * 0.92;
        shellOffset = pull * 0.16;
        val = Math.max(MIN_VAL, MAX_VAL - Math.floor(u * (MAX_VAL + 0.45)));
        dir = -1;
        tint = -1;
      } else {
        const u = (t - 0.84) / 0.16;
        const s = u * 0.65;
        const shake = s < 0.34 ? -Math.sin(s * 48) * Math.exp(-s * 12) * (large ? 5 : 4) : 0;
        pull = -Math.cos(u * Math.PI * freq) * Math.exp(-u * 5.2) * (maxPull * 0.92);
        shellOffset = pull * 0.16 + shake;
        val = MIN_VAL;
        dir = -1;
        blocked = s < 0.32 ? -1 : 0;
      }

      if (tint !== lastTint) { lastTint = tint; setDragDir(tint); }
      if (blocked !== lastBlocked) { lastBlocked = blocked; setBlockedSide(blocked); }
      if (val !== valueRef.current) { valueRef.current = val; setLastDir(dir); setValue(val); }
      phys.current.thumbX = pull;
      phys.current.shellX = shellOffset;
      syncVisuals(pull, 1, shellOffset);
      rafId = requestAnimationFrame(tickDemo);
    };

    rafId = requestAnimationFrame(tickDemo);
    return () => cancelAnimationFrame(rafId);
  }, [runAutoDemo, userTookControl, large, syncVisuals]);

  useEffect(() => {
    if (!interactive) {
      setIsDragging(false);
      setPressedSide(0);
      setDragDir(0);
      setBlockedSide(0);
      Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    }
  }, [interactive]);

  const takeControl = useCallback(() => {
    stopAutoDemo();
    setDragDir(0);
    setBlockedSide(0);
    phys.current.targetThumbX = 0;
    phys.current.targetShellX = 0;
  }, [stopAutoDemo]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    setIsDragging(false);
    setDragDir(0);
    wakeRef.current();
  };

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));

  const renderSideBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const ref = side === -1 ? minusElRef : plusElRef;
    const atLimit = side === -1 ? value <= MIN_VAL : value >= MAX_VAL;
    const isActive = dragDir === side || pressedSide === side;
    const isBlocked = blockedSide === side;
    const color = isBlocked
      ? "text-white/40"
      : isActive
        ? "text-white"
        : atLimit
          ? "text-white/[0.22]"
          : interactive
            ? "text-white/45 hover:text-white/90"
            : "text-white/45";

    return (
      <button
        key={side}
        ref={ref}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        disabled={!interactive}
        onPointerDown={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          takeControl();
          setPressedSide(side);
          phys.current.targetShellX = side * 2.2;
          phys.current.targetThumbX = side * 1.4;
          stepValue(side);
          clearHold();
          let c = 0;
          const nextStep = () => {
            c += 1;
            holdTimerRef.current = window.setTimeout(() => {
              stepValue(side);
              nextStep();
            }, Math.max(58, 170 - c * 14) / paramsRef.current.rate);
          };
          holdTimerRef.current = window.setTimeout(nextStep, 320);
        }}
        onPointerUp={() => { if (interactive) { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); } }}
        onPointerLeave={() => { if (interactive) { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); } }}
        onPointerCancel={() => { if (interactive) { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); } }}
        className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${
          large
            ? `h-[44px] w-[52px] ${interactive ? `cursor-pointer ${atLimit ? "" : pressedSide === side ? "bg-white/[0.06]" : "hover:bg-white/[0.035]"}` : "pointer-events-none"}`
            : compact
              ? "h-6 w-7 pointer-events-none"
              : `stepper-pure-btn ${interactive ? `cursor-pointer ${atLimit ? "" : pressedSide === side ? "bg-white/[0.06]" : "hover:bg-white/[0.035]"}` : "pointer-events-none"}`
        } ${color}`}
      >
        <Icon className={large ? "h-[17px] w-[17px]" : compact ? "h-3 w-3" : "stepper-pure-icon"} strokeWidth={1.65} aria-hidden="true" />
      </button>
    );
  };

  const thumbEngaged = isDragging || dragDir !== 0;

  const stepperShell = (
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
      }}
      onClick={(e) => interactive && e.stopPropagation()}
      onPointerDown={(e) => interactive && e.stopPropagation()}
      className={`relative flex shrink-0 items-center justify-between rounded-full bg-[#0C0C0C] transition-shadow duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
        large
          ? "h-[52px] w-[208px] p-[4px]"
          : compact
            ? "h-[28px] w-[92px] p-[2px]"
            : "stepper-pure-shell"
      }`}
      style={{
        boxShadow:
          blockedSide !== 0
            ? "0 0 0 1px rgba(255, 255, 255, 0.22)"
            : thumbEngaged
              ? "0 0 0 1px rgba(255, 255, 255, 0.14)"
              : "0 0 0 1px rgba(255, 255, 255, 0.08)",
      }}
    >
      {renderSideBtn(-1)}
      <div
        ref={thumbElRef}
        data-testid="ratchet-thumb"
        onPointerDown={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          takeControl();
          setIsDragging(true);
          Object.assign(phys.current, { dragging: true, startX: e.clientX, rawDx: 0, lastRatchetTs: performance.now() - 160 });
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
          const next = valueRef.current === INITIAL_VAL ? MIN_VAL : INITIAL_VAL;
          setLastDir(next >= valueRef.current ? 1 : -1);
          valueRef.current = next;
          setValue(next);
          phys.current.tickVel += 1.8;
          wakeRef.current();
        }}
        className={`relative z-20 flex items-center justify-center rounded-full transition-[background-color,box-shadow] duration-150 ${
          large
            ? `h-[44px] min-w-[70px] px-4 ${interactive ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""}`
            : compact
              ? "h-[24px] min-w-[30px] px-1.5"
              : `stepper-pure-thumb ${interactive ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""}`
        }`}
        style={{
          touchAction: "none",
          backgroundColor: thumbEngaged ? "#262626" : "#1E1E1E",
          boxShadow: thumbEngaged
            ? "0 0 0 1px rgba(255, 255, 255, 0.14)"
            : "0 0 0 1px rgba(255, 255, 255, 0.07)",
        }}
      >
        <div
          className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            width: large
              ? `${digits.length * 14}px`
              : compact
                ? `${digits.length * 9}px`
                : `calc(${digits.length} * var(--pure-digit-w, 12px))`,
          }}
        >
          {digits.map((ch, idx) => (
            <RollingDigit
              key={`p-${digits.length - 1 - idx}`}
              digit={ch}
              dir={lastDir}
              durationMs={rollMs}
              delayMs={(digits.length - 1 - idx) * 24}
              large={large}
            />
          ))}
        </div>
      </div>
      {renderSideBtn(1)}
    </div>
  );

  if (compact) {
    return (
      <div className="flex h-full w-full items-center justify-center select-none">
        {stepperShell}
      </div>
    );
  }

  return (
    <div
      onWheel={(e) => {
        if (!interactive || (!large && document.activeElement !== shellElRef.current)) return;
        e.stopPropagation();
        takeControl();
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
        if (Math.abs(d) >= 2) stepValue(d > 0 ? 1 : -1);
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
    >
      {/* Pure Sculpted Dark Stepper */}
      {stepperShell}
    </div>
  );
}
