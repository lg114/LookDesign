"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Droplet, Minus, Plus } from "lucide-react";
import { IPhoneFrame } from "@/components/DeviceFrames";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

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
  large = false,
  playing = false,
  compact = false,
  params,
}: SpecimenComponentProps) {
  const reducedMotion = usePrefersReducedMotion();
  const stiffness = params?.stiffness ?? 300;
  const resistance = params?.resistance ?? 1.0;
  const rate = params?.rate ?? 1.0;

  const ringGradId = useId();
  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const shellElRef = useRef<HTMLDivElement | null>(null);
  const thumbElRef = useRef<HTMLDivElement | null>(null);
  const minusElRef = useRef<HTMLSpanElement | null>(null);
  const plusElRef = useRef<HTMLSpanElement | null>(null);
  const valueRef = useRef(INITIAL_VAL);
  valueRef.current = value;
  const paramsRef = useRef({ stiffness, resistance, rate });
  paramsRef.current = { stiffness, resistance, rate };

  const syncVisuals = useCallback((pullPx: number, shellTotalX = 0) => {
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
    if (thumbElRef.current) thumbElRef.current.style.transform = `translate3d(${pullPx.toFixed(2)}px, 0, 0)`;
  }, []);

  // Pure autonomous motion showcase loop (non-interactive)
  useEffect(() => {
    if (!playing || reducedMotion) {
      setValue(INITIAL_VAL);
      valueRef.current = INITIAL_VAL;
      setDragDir(0);
      syncVisuals(0, 0);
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
      const maxPull = (large ? 18 : 13) / Math.max(0.55, Math.sqrt(res));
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
      syncVisuals(pull, pull * 0.16);
      rafId = requestAnimationFrame(tickDemo);
    };

    rafId = requestAnimationFrame(tickDemo);
    return () => cancelAnimationFrame(rafId);
  }, [playing, reducedMotion, large, syncVisuals]);

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));
  const isZh = locale === "zh-CN";

  const totalMl = value * ML_PER_CUP;
  const formattedMl = totalMl.toLocaleString("en-US");
  const goalReached = value >= GOAL_CUPS;
  const progress = Math.min(1, value / GOAL_CUPS);
  const progressPct = Math.round((value / GOAL_CUPS) * 100);

  const ringR = 54;
  const ringCircumference = 2 * Math.PI * ringR;
  const ringOffset = ringCircumference * (1 - progress);
  const accentColor = goalReached ? "#34C759" : "#007AFF";

  const statusText = goalReached
    ? (isZh ? `已达推荐量 · ${progressPct}%` : `Recommended goal met · ${progressPct}%`)
    : (isZh ? `每杯 250 ml · 已达 ${progressPct}%` : `250 ml per cup · ${progressPct}% of target`);

  const renderSideIcon = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const ref = side === -1 ? minusElRef : plusElRef;
    const color = dragDir === side ? "text-[#007AFF]" : "text-[#000000]";
    return (
      <span
        key={side}
        ref={ref}
        aria-hidden="true"
        className={`relative z-10 inline-flex items-center justify-center rounded-full transition-colors duration-150 ${
          compact ? "h-6 w-7" : "ios-stepper-btn"
        } ${color}`}
      >
        <Icon className={compact ? "h-3 w-3" : "ios-stepper-icon"} strokeWidth={2} />
      </span>
    );
  };

  const stepperShell = (
    <div
      ref={shellElRef}
      className={`relative flex shrink-0 items-center justify-between rounded-full bg-[rgba(118,118,128,0.12)] ${
        compact ? "h-[28px] w-[92px] p-[2px]" : "ios-stepper-shell"
      }`}
    >
      {renderSideIcon(-1)}
      <div
        ref={thumbElRef}
        data-testid="ratchet-thumb"
        className={`relative z-20 flex items-center justify-center rounded-full bg-white ${
          compact ? "h-[24px] min-w-[30px] px-1.5" : "ios-stepper-thumb"
        }`}
        style={{
          boxShadow:
            "0 3px 8px rgba(0, 0, 0, 0.11), 0 1px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)",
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
      {renderSideIcon(1)}
    </div>
  );

  if (compact) {
    return (
      <div className="pointer-events-none flex h-full w-full items-center justify-center select-none">
        {stepperShell}
      </div>
    );
  }

  return (
    <div
      className={`iphone-studio-backdrop pointer-events-none relative flex h-full w-full items-center justify-center overflow-hidden select-none ${
        large ? "p-4 sm:p-6" : "p-0"
      }`}
      style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", var(--font-sans), sans-serif' }}
    >
      <span aria-hidden="true" className="iphone-studio-sunbeam" />
      <span aria-hidden="true" className="iphone-studio-horizon" />
      <span aria-hidden="true" className="iphone-studio-grain" />

      <IPhoneFrame
        statusTone="dark"
        screenBg="#F2F2F7"
        large={large}
        className={
          large
            ? "iphone-studio-device relative z-10 h-full max-h-[676px] w-auto aspect-[71.5/149.6] max-w-full"
            : "iphone-studio-device relative z-10 h-[91%] w-auto aspect-[71.5/149.6] max-w-[86%]"
        }
      >
        {/* Tier 1: Minimal Apple iOS Light Navigation Bar */}
        <header className="ios-health-header flex shrink-0 items-baseline">
          <span className="ios-health-title font-bold tracking-[-0.03em] text-[#000000]">
            {isZh ? "每日饮水" : "Hydration"}
          </span>
        </header>

        {/* Tier 2 & 3: Focused Single-Goal Canvas */}
        <div className="ios-health-body flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
          {/* Hero Apple Health White Card */}
          <section className="ios-health-card flex flex-col items-center justify-center rounded-[7.2cqi] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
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

            <p
              className="ios-health-status mt-[4cqi] text-center font-medium tabular-nums transition-colors duration-150"
              style={{ color: goalReached ? "#248A3D" : "#8E8E93" }}
            >
              {statusText}
            </p>
          </section>

          {/* Focal Stepper Control Showcase */}
          <section className="my-auto flex flex-col items-center gap-[2.8cqi] py-[2cqi]">
            <span className="ios-health-label font-medium text-[#8E8E93]">
              {isZh ? "每日目标杯数" : "Daily cups"}
            </span>
            {stepperShell}
          </section>

          {/* Single Apple System Blue Full-Pill CTA */}
          <span className="ios-health-cta inline-flex w-full shrink-0 items-center justify-center rounded-full bg-[#007AFF] font-semibold text-white shadow-[0_2px_10px_rgba(0,122,255,0.22)]">
            {isZh ? "保存目标" : "Save Goal"}
          </span>
        </div>
      </IPhoneFrame>
    </div>
  );
}
