"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Droplet, Minus, Plus } from "lucide-react";
import { IPhoneFrame } from "@/components/DeviceFrames";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const MIN_VAL = 0;
const MAX_VAL = 14;
const INITIAL_VAL = 5;
const GOAL_CUPS = 8;
const ML_PER_CUP = 250;

function RollingDigit({
  digit,
  dir,
  durationMs,
  delayMs,
  size = "phone",
}: {
  digit: string;
  dir: 1 | -1;
  durationMs: number;
  delayMs: number;
  size?: "sm" | "phone";
}) {
  const prev = useRef({ digit, previous: null as string | null, dir, v: 0 });
  if (prev.current.digit !== digit) prev.current = { digit, previous: prev.current.digit, dir, v: prev.current.v + 1 };
  const s = prev.current;
  const ease = `cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`;
  const slotCls = size === "phone" ? "ios-stepper-digit" : "h-[20px] w-[9px] text-[14px]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold tracking-[-0.025em] text-[#000000] tabular-nums ${slotCls}`}
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {s.previous !== null ? (
        <span
          key={`o-${s.v}`}
          aria-hidden="true"
          className="ratchet-digit-anim pointer-events-none absolute inset-0 flex items-center justify-center text-[#000000] motion-reduce:hidden"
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
        className="ratchet-digit-anim flex h-full w-full items-center justify-center text-[#000000]"
        style={
          s.v > 0
            ? ({
                "--ry": s.dir === 1 ? "72%" : "-72%",
                animation: `ratchet-in ${durationMs}ms ${ease} both`,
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
  locale = "en-US",
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  params,
}: SpecimenComponentProps) {
  const { reducedMotion, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const stiffness = params?.stiffness ?? 300;
  const resistance = params?.resistance ?? 1.0;
  const rate = params?.rate ?? 1.0;

  const ringGradId = useId();
  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);
  const [saved, setSaved] = useState(false);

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
    const norm = Math.max(-1, Math.min(1, pullPx / 26));
    const rp = Math.max(0, norm);
    const lp = Math.max(0, -norm);
    if (shellElRef.current) shellElRef.current.style.transform = `translate3d(${shellTotalX.toFixed(2)}px, 0, 0)`;
    if (minusElRef.current) {
      minusElRef.current.style.opacity = (1 - rp * 0.65).toFixed(3);
      minusElRef.current.style.transform = `translate3d(${(-lp * 1.5).toFixed(2)}px, 0, 0) scale(${(1 - lp * 0.08).toFixed(3)})`;
    }
    if (plusElRef.current) {
      plusElRef.current.style.opacity = (1 - lp * 0.65).toFixed(3);
      plusElRef.current.style.transform = `translate3d(${(rp * 1.5).toFixed(2)}px, 0, 0) scale(${(1 - rp * 0.08).toFixed(3)})`;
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

  // Demand-driven spring loop: wakes on input and sleeps (0 rAF/s) cleanly on rest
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
        p.thumbX = 0; p.thumbVel = 0; p.shellX = 0; p.shellVel = 0; p.tickScale = 1; p.tickVel = 0; p.shakeTime = -1;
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
        const rubber = (Math.sign(p.rawDx) * 26 * absDx) / (absDx + 29.9 * res);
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
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 4.5 * p.shakeDir;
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

  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) {
        setValue(INITIAL_VAL);
        valueRef.current = INITIAL_VAL;
        setDragDir(0);
        syncVisuals(0, 1, 0);
      }
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastTint: -1 | 0 | 1 = 0;

    const tickDemo = (now: number) => {
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      elapsed += dt * spd;
      const t = (elapsed % 4400) / 4400;
      const maxPull = (interactive ? 18 : 13) / Math.max(0.55, Math.sqrt(res));
      const freq = 1.2 + (k - 140) / 340;
      let pull = 0, val = INITIAL_VAL, dir: 1 | -1 = 1, tint: -1 | 0 | 1 = 0;

      if (t >= 0.1 && t < 0.46) {
        const u = (t - 0.1) / 0.36;
        pull = Math.sin(Math.min(1, u * 1.45) * (Math.PI / 2)) * maxPull;
        val = INITIAL_VAL + Math.min(3, Math.floor(u * 3.5));
        tint = 1;
      } else if (t >= 0.46 && t < 0.6) {
        const u = (t - 0.46) / 0.14;
        pull = Math.cos(u * Math.PI * freq) * Math.exp(-u * 4.2) * maxPull;
        val = INITIAL_VAL + 3;
      } else if (t >= 0.6 && t < 0.86) {
        const u = (t - 0.6) / 0.26;
        pull = -Math.sin(Math.min(1, u * 1.5) * (Math.PI / 2)) * maxPull * 0.92;
        val = INITIAL_VAL + 3 - Math.min(3, Math.floor(u * 3.5));
        dir = -1;
        tint = -1;
      } else if (t >= 0.86) {
        const u = (t - 0.86) / 0.14;
        pull = -Math.cos(u * Math.PI * freq) * Math.exp(-u * 4.2) * maxPull * 0.92;
        dir = -1;
      }

      if (tint !== lastTint) { lastTint = tint; setDragDir(tint); }
      if (val !== valueRef.current) { valueRef.current = val; setLastDir(dir); setValue(val); }
      phys.current.thumbX = pull;
      phys.current.shellX = pull * 0.16;
      syncVisuals(pull, 1, pull * 0.16);
      rafId = requestAnimationFrame(tickDemo);
    };
    rafId = requestAnimationFrame(tickDemo);
    return () => cancelAnimationFrame(rafId);
  }, [runAutoDemo, interactive, syncVisuals]);

  useEffect(() => {
    if (!interactive) {
      setIsDragging(false);
      setPressedSide(0);
      setDragDir(0);
      Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    }
  }, [interactive]);

  useEffect(() => {
    if (!saved) return;
    const t = window.setTimeout(() => setSaved(false), 1600);
    return () => window.clearTimeout(t);
  }, [saved]);

  const takeControl = useCallback(() => {
    stopAutoDemo();
    setDragDir(0);
    phys.current.targetThumbX = 0;
    phys.current.targetShellX = 0;
  }, [stopAutoDemo]);

  // Allow effortless keyboard stepping when modal is open without requiring explicit spinbutton focus
  useEffect(() => {
    if (!interactive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (target && shellElRef.current?.contains(target)) return;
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
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [interactive, takeControl, stepValue]);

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
  const isZh = locale === "zh-CN";

  const totalMl = value * ML_PER_CUP;
  const formattedMl = totalMl.toLocaleString("en-US");
  const goalReached = value >= GOAL_CUPS;
  const progress = Math.min(1, value / GOAL_CUPS);
  const progressPct = Math.round((value / GOAL_CUPS) * 100);

  // SVG Apple Health ring geometry
  const ringR = 54;
  const ringCircumference = 2 * Math.PI * ringR;
  const ringOffset = ringCircumference * (1 - progress);
  const accentColor = goalReached ? "#34C759" : "#007AFF";

  const blockedStr =
    blockedSide === 1
      ? (isZh ? `上限 ${MAX_VAL} 杯（3,500 ml）` : `Max ${MAX_VAL} cups (3,500 ml)`)
      : blockedSide === -1
        ? (isZh ? "最少 0 杯" : "Minimum 0 cups")
        : null;

  const statusText = blockedStr
    ? blockedStr
    : value === 0
      ? (isZh ? "暂未设定饮水目标" : "No daily goal set")
      : goalReached
        ? (isZh ? `已达推荐量 · ${progressPct}%` : `Recommended goal met · ${progressPct}%`)
        : (isZh ? `每杯 250 ml · 已达 ${progressPct}%` : `250 ml per cup · ${progressPct}% of target`);

  const ctaText = saved
    ? (isZh ? "目标已保存" : "Goal Saved")
    : value === 0
      ? (isZh ? "请设定杯数" : "Set a Goal")
      : (isZh ? "保存目标" : "Save Goal");

  const renderSideBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const ref = side === -1 ? minusElRef : plusElRef;
    const atLimit = side === -1 ? value <= MIN_VAL : value >= MAX_VAL;
    const color =
      blockedSide === side
        ? "text-[#FF3B30]"
        : dragDir === side || pressedSide === side
          ? "text-[#007AFF]"
          : atLimit
            ? "text-[#C7C7CC]"
            : "text-[#000000]";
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
        onPointerUp={() => {
          if (interactive) {
            clearHold();
            setPressedSide(0);
            phys.current.targetShellX = 0;
            phys.current.targetThumbX = 0;
            wakeRef.current();
          }
        }}
        onPointerLeave={() => {
          if (interactive) {
            clearHold();
            setPressedSide(0);
            phys.current.targetShellX = 0;
            phys.current.targetThumbX = 0;
            wakeRef.current();
          }
        }}
        onPointerCancel={() => {
          if (interactive) {
            clearHold();
            setPressedSide(0);
            phys.current.targetShellX = 0;
            phys.current.targetThumbX = 0;
            wakeRef.current();
          }
        }}
        className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${
          compact
            ? "h-6 w-7 pointer-events-none"
            : `ios-stepper-btn ${interactive ? `cursor-pointer ${pressedSide === side ? "bg-black/[0.06]" : "hover:bg-black/[0.035]"}` : "pointer-events-none"}`
        } ${color}`}
      >
        <Icon className={compact ? "h-3 w-3" : "ios-stepper-icon"} strokeWidth={2} aria-hidden="true" />
      </button>
    );
  };

  const stepperShell = (
    <div
      ref={shellElRef}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? "spinbutton" : undefined}
      aria-label={interactive ? "Daily water cups stepper" : undefined}
      aria-valuemin={interactive ? MIN_VAL : undefined}
      aria-valuemax={interactive ? MAX_VAL : undefined}
      aria-valuenow={interactive ? value : undefined}
      onKeyDown={(e) => {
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
      }}
      onClick={(e) => interactive && e.stopPropagation()}
      onPointerDown={(e) => interactive && e.stopPropagation()}
      className={`relative flex shrink-0 items-center justify-between rounded-full bg-[rgba(118,118,128,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${
        compact ? "h-[28px] w-[92px] p-[2px]" : "ios-stepper-shell"
      }`}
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
          Object.assign(phys.current, {
            dragging: true,
            startX: e.clientX,
            rawDx: 0,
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
          const next = valueRef.current === INITIAL_VAL ? GOAL_CUPS : INITIAL_VAL;
          setLastDir(next >= valueRef.current ? 1 : -1);
          valueRef.current = next;
          setValue(next);
          phys.current.tickVel += 1.8;
          wakeRef.current();
        }}
        className={`relative z-20 flex items-center justify-center rounded-full bg-white transition-shadow duration-150 ${
          compact
            ? "h-[24px] min-w-[30px] px-1.5"
            : `ios-stepper-thumb ${interactive ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""}`
        }`}
        style={{
          touchAction: "pan-y",
          boxShadow: isDragging
            ? "0 6px 16px rgba(0, 0, 0, 0.14), 0 2px 2px rgba(0, 0, 0, 0.05), 0 0 0 0.5px rgba(0, 0, 0, 0.04)"
            : "0 3px 8px rgba(0, 0, 0, 0.11), 0 1px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)",
        }}
      >
        <div
          className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            width: compact
              ? `${digits.length * 9}px`
              : `calc(${digits.length} * var(--ios-digit-w, 11px))`,
          }}
        >
          {digits.map((ch, idx) => (
            <RollingDigit
              key={`p-${digits.length - 1 - idx}`}
              digit={ch}
              dir={lastDir}
              durationMs={rollMs}
              delayMs={(digits.length - 1 - idx) * 24}
              size={compact ? "sm" : "phone"}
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

  const phoneScreen = (
    <IPhoneFrame
      statusTone="dark"
      screenBg="#F2F2F7"
      large={large}
      className={
        large
          ? "iphone-studio-device relative z-10 h-full max-h-[676px] w-auto aspect-[71.5/149.6] max-w-full"
          : "iphone-studio-device relative z-10 h-[91%] w-auto aspect-[71.5/149.6] max-w-[86%]"
      }
      onClick={(e) => interactive && e.stopPropagation()}
      onPointerDown={(e) => interactive && e.stopPropagation()}
    >
      {/* Tier 1: Minimal Apple iOS Light Navigation Bar */}
      <header className="ios-health-header flex shrink-0 items-baseline justify-between gap-2">
        <span className="ios-health-title font-bold tracking-[-0.03em] text-[#000000]">
          {isZh ? "每日饮水" : "Hydration"}
        </span>
        <button
          type="button"
          disabled={!interactive || value === INITIAL_VAL}
          onClick={(e) => {
            if (!interactive || value === INITIAL_VAL) return;
            e.stopPropagation();
            takeControl();
            setLastDir(INITIAL_VAL >= value ? 1 : -1);
            valueRef.current = INITIAL_VAL;
            setValue(INITIAL_VAL);
            phys.current.tickVel += 1.6;
            wakeRef.current();
          }}
          className={`ios-health-nav-btn font-medium transition-opacity duration-150 ${
            interactive && value !== INITIAL_VAL
              ? "cursor-pointer text-[#007AFF] hover:opacity-70"
              : "pointer-events-none text-[#007AFF]/45"
          }`}
        >
          {isZh ? "重置" : "Reset"}
        </button>
      </header>

      {/* Tier 2 & 3: Focused Single-Goal Canvas */}
      <div className="ios-health-body flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
        {/* Hero Apple Health White Card */}
        <section className="ios-health-card flex flex-col items-center justify-center rounded-[7.2cqi] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {/* Activity Ring Gauge (Apple Health subtle gradient + luminous cap) */}
          <div className="ios-health-ring-box relative flex items-center justify-center">
            <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90 overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={goalReached ? "#30D158" : "#32ADE6"} />
                  <stop offset="100%" stopColor={goalReached ? "#248A3D" : "#007AFF"} />
                </linearGradient>
              </defs>
              <circle
                cx="66"
                cy="66"
                r={ringR}
                fill="none"
                stroke={goalReached ? "rgba(52, 199, 89, 0.14)" : "rgba(0, 122, 255, 0.11)"}
                strokeWidth="11.5"
                className="transition-[stroke] duration-300"
              />
              <circle
                cx="66"
                cy="66"
                r={ringR}
                fill="none"
                stroke={`url(#${ringGradId})`}
                strokeWidth="11.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{
                  filter: goalReached
                    ? "drop-shadow(0 2px 6px rgba(52, 199, 89, 0.28))"
                    : "drop-shadow(0 2px 6px rgba(0, 122, 255, 0.24))",
                }}
                className="transition-[stroke-dashoffset,filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              />
            </svg>

            {/* Center Metric Readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <Droplet
                className="ios-health-drop mb-[1.4cqi] transition-colors duration-300"
                style={{ color: accentColor }}
                fill="currentColor"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <div className="flex items-baseline justify-center gap-[1.5cqi] tabular-nums">
                <span className="ios-health-ml font-bold tracking-[-0.035em] text-[#000000]">
                  {formattedMl}
                </span>
                <span className="ios-health-unit font-medium text-[#8E8E93]">ml</span>
              </div>
              <span
                className="ios-health-sub mt-[1cqi] font-medium tabular-nums transition-colors duration-200"
                style={{ color: goalReached ? "#248A3D" : "#8E8E93" }}
              >
                {value} / {GOAL_CUPS} {isZh ? "杯" : "cups"}
              </span>
            </div>
          </div>

          {/* Quiet Single Status Line */}
          <p
            className="ios-health-status mt-[4cqi] text-center font-medium tabular-nums transition-colors duration-150"
            style={{
              color: blockedStr
                ? "#FF3B30"
                : goalReached
                  ? "#248A3D"
                  : "#8E8E93",
            }}
          >
            {statusText}
          </p>
        </section>

        {/* Focal Stepper Control Block (balanced optical center) */}
        <section className="my-auto flex flex-col items-center gap-[2.8cqi] py-[2cqi]">
          <span className="ios-health-label font-medium text-[#8E8E93]">
            {isZh ? "点按或左右拖拽调节杯数" : "Tap or drag to adjust cups"}
          </span>
          {stepperShell}
        </section>

        {/* Single Apple System Blue Full-Pill CTA (triple-capsule harmony) */}
        <button
          type="button"
          disabled={!interactive || value === 0}
          onClick={() => {
            if (interactive && value > 0) setSaved(true);
          }}
          className={`ios-health-cta inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-full font-semibold text-white shadow-[0_2px_10px_rgba(0,122,255,0.22)] transition-[background-color,box-shadow,transform,opacity] duration-150 ease-out enabled:active:scale-[0.98] ${
            interactive ? "cursor-pointer disabled:cursor-not-allowed" : "pointer-events-none"
          } ${value === 0 ? "opacity-40 shadow-none" : ""} ${
            saved
              ? "bg-[#34C759] shadow-[0_2px_10px_rgba(52,199,89,0.26)]"
              : "bg-[#007AFF] hover:bg-[#0071EB]"
          }`}
        >
          {saved ? <Check className="h-[1.05em] w-[1.05em]" strokeWidth={2.5} aria-hidden="true" /> : null}
          <span>{ctaText}</span>
        </button>
      </div>
    </IPhoneFrame>
  );

  return (
    <div
      onWheel={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        takeControl();
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
        if (Math.abs(d) >= 2) stepValue(d > 0 ? 1 : -1);
      }}
      className={`iphone-studio-backdrop relative flex h-full w-full items-center justify-center overflow-hidden select-none ${
        large ? "p-4 sm:p-6" : "p-0"
      }`}
      data-goal={goalReached ? "met" : "progress"}
      style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", var(--font-sans), sans-serif' }}
    >
      <span aria-hidden="true" className="iphone-studio-mint-wash" />
      <span aria-hidden="true" className="iphone-studio-sunbeam" />
      <span aria-hidden="true" className="iphone-studio-horizon" />
      <span aria-hidden="true" className="iphone-studio-grain" />
      {phoneScreen}
    </div>
  );
}
