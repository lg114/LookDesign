"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { Minus, Plus } from "lucide-react";
import { IPhoneFrame } from "@/components/DeviceFrames";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const INITIAL_VAL = 0;
const TOTAL_CUPS = 8;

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
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold tracking-[-0.03em] text-[#111111] tabular-nums ${slotCls}`}
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {s.previous !== null ? (
        <span
          key={`o-${s.v}`}
          aria-hidden="true"
          className="ratchet-digit-anim pointer-events-none absolute inset-0 flex items-center justify-center text-[#111111] motion-reduce:hidden"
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
        className="ratchet-digit-anim flex h-full w-full items-center justify-center text-[#111111]"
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

/**
 * Minimal glass water cup: starts empty; whenever `filled` flips from false -> true,
 * fills smoothly with clear Apple-blue water and triggers a crisp Q-elastic bounce.
 */
function WaterCup({ filled, clipId, gradId }: { filled: boolean; clipId: string; gradId: string }) {
  return (
    <div
      className={`ios-cup-item relative flex items-center justify-center ${
        filled ? "cup-filled" : ""
      }`}
    >
      <svg viewBox="0 0 56 68" className="h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <path d="M9.5 11.5 L46.5 11.5 L42.4 56.2 Q41.9 60.5 37.5 60.5 L18.5 60.5 Q14.1 60.5 13.6 56.2 Z" />
          </clipPath>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#64D2FF" />
            <stop offset="55%" stopColor="#0A84FF" />
            <stop offset="100%" stopColor="#007AFF" />
          </linearGradient>
        </defs>

        {/* Clean empty glass silhouette */}
        <path
          d="M8 10 L48 10 L43.6 56.5 Q43 62 37.5 62 L18.5 62 Q13 62 12.4 56.5 Z"
          fill={filled ? "rgba(255, 255, 255, 0.94)" : "rgba(255, 255, 255, 0.72)"}
          stroke={filled ? "rgba(0, 122, 255, 0.32)" : "rgba(15, 23, 42, 0.14)"}
          strokeWidth="1.8"
          strokeLinejoin="round"
          className="transition-[fill,stroke] duration-250"
        />

        {/* Animated rising water inside glass clip */}
        <g clipPath={`url(#${clipId})`}>
          <g className="cup-water-fill">
            <path
              d="M6 19 Q 18 16.5, 28 19 T 50 19 L 50 64 L 6 64 Z"
              fill={`url(#${gradId})`}
            />
            <path
              d="M7 19.5 Q 18 17, 28 19.5 T 49 19.5"
              fill="none"
              stroke="rgba(255, 255, 255, 0.72)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Subtle vertical glass highlight */}
        <path
          d="M14.5 18 L17.2 52"
          stroke="rgba(255, 255, 255, 0.6)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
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

  const baseId = useId();
  const [value, setValue] = useState(INITIAL_VAL);
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);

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
      minusElRef.current.style.transform = `translate3d(${(-lp * 1.6).toFixed(2)}px, 0, 0) scale(${(1 - lp * 0.08).toFixed(3)})`;
    }
    if (plusElRef.current) {
      plusElRef.current.style.opacity = (1 - lp * 0.65).toFixed(3);
      plusElRef.current.style.transform = `translate3d(${(rp * 1.6).toFixed(2)}px, 0, 0) scale(${(1 - rp * 0.08).toFixed(3)})`;
    }
    if (thumbElRef.current) thumbElRef.current.style.transform = `translate3d(${pullPx.toFixed(2)}px, 0, 0)`;
  }, []);

  // Pure autonomous loop: 0 -> 8 (with max boundary shake + red flash) -> 0 (with min boundary shake + red flash)
  useEffect(() => {
    if (!playing || reducedMotion) {
      setValue(INITIAL_VAL);
      valueRef.current = INITIAL_VAL;
      setDragDir(0);
      setBlockedSide(0);
      syncVisuals(0, 0);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastTint: -1 | 0 | 1 = 0;
    let lastBlocked: -1 | 0 | 1 = 0;
    const cycleMs = 8200;

    const tickDemo = (now: number) => {
      const dt = Math.min(64, now - lastTs);
      lastTs = now;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      elapsed += dt * spd;
      const t = (elapsed % cycleMs) / cycleMs;
      const maxPull = (large ? 20 : 15) / Math.max(0.55, Math.sqrt(res));
      const freq = 1.2 + (k - 140) / 340;
      let pull = 0, shellOffset = 0, val = INITIAL_VAL, dir: 1 | -1 = 1, tint: -1 | 0 | 1 = 0, blocked: -1 | 0 | 1 = 0;

      if (t < 0.06) {
        // Calm start at 0 empty cups
        val = 0;
      } else if (t < 0.46) {
        // Fill cups 1 -> 8 smoothly while pulling thumb right
        const u = (t - 0.06) / 0.4;
        pull = Math.sin(Math.min(1, u * 1.55) * (Math.PI / 2)) * maxPull;
        shellOffset = pull * 0.16;
        val = Math.min(TOTAL_CUPS, Math.floor(u * (TOTAL_CUPS + 0.35)) + 1);
        tint = 1;
      } else if (t < 0.53) {
        // Max boundary hit at 8: red '+' flash + damped sine boundary shake
        const s = ((t - 0.46) / 0.07) * 0.36;
        const shake = Math.sin(s * 48) * Math.exp(-s * 10.5) * (large ? 5.5 : 4.2);
        pull = maxPull * 0.35 * Math.exp(-s * 8);
        shellOffset = pull * 0.16 + shake;
        val = TOTAL_CUPS;
        blocked = s < 0.32 ? 1 : 0;
      } else if (t < 0.62) {
        // Spring settle & brief pause at 8 full cups
        const u = (t - 0.53) / 0.09;
        pull = Math.cos(u * Math.PI * freq) * Math.exp(-u * 4.5) * (maxPull * 0.28);
        shellOffset = pull * 0.16;
        val = TOTAL_CUPS;
      } else if (t < 0.84) {
        // Drain back 8 -> 0 while pulling thumb left
        const u = (t - 0.62) / 0.22;
        pull = -Math.sin(Math.min(1, u * 1.6) * (Math.PI / 2)) * maxPull * 0.92;
        shellOffset = pull * 0.16;
        val = Math.max(0, TOTAL_CUPS - Math.floor(u * (TOTAL_CUPS + 0.45)));
        dir = -1;
        tint = -1;
      } else if (t < 0.91) {
        // Min boundary hit at 0: red '-' flash + damped sine boundary shake
        const s = ((t - 0.84) / 0.07) * 0.36;
        const shake = -Math.sin(s * 48) * Math.exp(-s * 10.5) * (large ? 5.5 : 4.2);
        pull = -maxPull * 0.35 * Math.exp(-s * 8);
        shellOffset = pull * 0.16 + shake;
        val = 0;
        dir = -1;
        blocked = s < 0.32 ? -1 : 0;
      } else {
        // Spring snap-back & calm settle at 0
        const u = (t - 0.91) / 0.09;
        pull = -Math.cos(u * Math.PI * freq) * Math.exp(-u * 4.5) * (maxPull * 0.28);
        shellOffset = pull * 0.16;
        val = 0;
        dir = -1;
      }

      if (tint !== lastTint) { lastTint = tint; setDragDir(tint); }
      if (blocked !== lastBlocked) { lastBlocked = blocked; setBlockedSide(blocked); }
      if (val !== valueRef.current) { valueRef.current = val; setLastDir(dir); setValue(val); }
      syncVisuals(pull, shellOffset);
      rafId = requestAnimationFrame(tickDemo);
    };

    rafId = requestAnimationFrame(tickDemo);
    return () => cancelAnimationFrame(rafId);
  }, [playing, reducedMotion, large, syncVisuals]);

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));
  const isZh = locale === "zh-CN";

  const renderSideIcon = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const ref = side === -1 ? minusElRef : plusElRef;
    const atLimit = side === -1 ? value <= 0 : value >= TOTAL_CUPS;
    const color =
      blockedSide === side
        ? "text-[#FF3B30]"
        : dragDir === side
          ? "text-[#007AFF]"
          : atLimit
            ? "text-[#C7C7CC]"
            : "text-[#111111]";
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
      className={`ios-cups-stepper-track relative flex shrink-0 items-center justify-between rounded-full ${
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
            "0 5px 14px rgba(15, 23, 42, 0.12), 0 1px 3px rgba(15, 23, 42, 0.06), 0 0 0 0.5px rgba(15, 23, 42, 0.05)",
        }}
      >
        <div
          className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            width: compact
              ? `${digits.length * 9}px`
              : `calc(${digits.length} * var(--ios-digit-w, 13px))`,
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
      <Image
        src="/backdrops/sunlit-sea.jpg"
        alt=""
        fill
        priority
        sizes="(min-width: 960px) 65vw, 100vw"
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none object-cover object-center"
      />

      <IPhoneFrame
        statusTone="dark"
        screenBg="#F6F7F9"
        large={large}
        className={
          large
            ? "relative z-10 h-full max-h-[676px] w-auto aspect-[328/691] max-w-full"
            : "relative z-10 h-[91%] w-auto aspect-[328/691] max-w-[88%]"
        }
      >
        <div className="ios-cups-screen flex h-full w-full flex-col justify-between">
          {/* Minimal Apple Light Header */}
          <header className="flex items-baseline justify-between gap-2">
            <span className="ios-cups-title font-bold tracking-[-0.03em] text-[#111111]">
              {isZh ? "饮水记录" : "Water"}
            </span>
            <span className="ios-cups-counter font-semibold text-[#8E8E93] tabular-nums">
              <span className={value > 0 ? "text-[#007AFF]" : "text-[#8E8E93]"}>{value}</span>
              <span> / {TOTAL_CUPS}</span>
            </span>
          </header>

          {/* 8 Minimal Glass Cups (2 × 4) with Q-Elastic Fill Animation */}
          <section
            aria-label="8 water cups"
            className="ios-cups-grid grid grid-cols-4 place-items-center"
          >
            {Array.from({ length: TOTAL_CUPS }, (_, i) => (
              <WaterCup
                key={i}
                filled={i < value}
                clipId={`${baseId}-clip-${i}`}
                gradId={`${baseId}-grad-${i}`}
              />
            ))}
          </section>

          {/* Hero Tactile Number Stepper */}
          <div className="ios-cups-stepper-wrap flex flex-col items-center">
            {stepperShell}
          </div>
        </div>
      </IPhoneFrame>
    </div>
  );
}
