"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface OdometerTier {
  id: string;
  label: string;
  amount: number;
}

export interface NumberFlowOdometerProps {
  value?: number;
  prefix?: string;
  suffix?: string;
  tiers?: readonly OdometerTier[];
  activeTierIndex?: number;
  onTierChange?: (index: number, tier: OdometerTier) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_TIERS: readonly OdometerTier[] = [
  { id: "starter", label: "Starter", amount: 29 },
  { id: "pro", label: "Pro", amount: 129 },
  { id: "scale", label: "Scale", amount: 1024 },
];

const PLACES = [1000, 100, 10, 1] as const;
const CELL_H = 52;
const WHEEL_DIGITS = Array.from({ length: 30 }, (_, i) => i % 10);

interface DigitSlot {
  active: boolean; digit: number;
  wheel: number; wheelVel: number; targetWheel: number;
  width: number; widthVel: number; targetWidth: number;
  opacity: number; opacityVel: number; targetOpacity: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function step1D(v: number, dv: number, t: number, k: number, c: number, dt: number, eps: number, dvEps: number): [number, number, boolean] {
  dv += ((t - v) * k - dv * c) * dt;
  v += dv * dt;
  if (Math.abs(v - t) < eps && Math.abs(dv) < dvEps) return [t, 0, true];
  return [v, dv, false];
}

function decomposeDigits(amount: number) {
  const n = Math.max(0, Math.floor(amount));
  return PLACES.map((place, i) => ({ active: i === 3 || n >= place, digit: Math.floor(n / place) % 10 }));
}

export function NumberFlowOdometer({
  value,
  prefix = "$",
  suffix = "/mo",
  tiers = DEFAULT_TIERS,
  activeTierIndex: controlledTierIndex,
  onTierChange,
  disabled = false,
  className = "",
}: NumberFlowOdometerProps) {
  const isControlledValue = typeof value === "number";
  const safeTiers = tiers.length > 0 ? tiers : DEFAULT_TIERS;
  const [internalTierIdx, setInternalTierIdx] = useState(0);
  const tierIdx = controlledTierIndex !== undefined
    ? ((controlledTierIndex % safeTiers.length) + safeTiers.length) % safeTiers.length
    : internalTierIdx;

  const displayedAmount = isControlledValue ? value : (safeTiers[tierIdx]?.amount ?? 0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const dom = useRef<{
    measureDigit: HTMLSpanElement | null;
    measureComma: HTMLSpanElement | null;
    slots: (HTMLSpanElement | null)[];
    strips: (HTMLSpanElement | null)[];
    comma: HTMLSpanElement | null;
  }>({ measureDigit: null, measureComma: null, slots: [], strips: [], comma: null });

  const rt = useRef({
    reduced: false,
    tierIdx,
    digitW: 26,
    commaW: 12,
    amount: displayedAmount,
    rafId: 0,
    lastTime: 0,
    slots: decomposeDigits(displayedAmount).map(({ active, digit }): DigitSlot => ({
      active, digit,
      wheel: digit, wheelVel: 0, targetWheel: digit,
      width: active ? 26 : 0, widthVel: 0, targetWidth: active ? 26 : 0,
      opacity: active ? 1 : 0, opacityVel: 0, targetOpacity: active ? 1 : 0,
    })),
    comma: {
      width: displayedAmount >= 1000 ? 12 : 0, widthVel: 0, targetWidth: displayedAmount >= 1000 ? 12 : 0,
      opacity: displayedAmount >= 1000 ? 1 : 0, opacityVel: 0, targetOpacity: displayedAmount >= 1000 ? 1 : 0,
    },
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => { rt.current.reduced = reducedMotion; }, [reducedMotion]);
  useEffect(() => { rt.current.tierIdx = tierIdx; }, [tierIdx]);
  useEffect(() => { if (disabled) setLiveStatus(""); }, [disabled]);

  const paintAll = useCallback(() => {
    const { slots, comma } = rt.current;
    for (let i = 0; i < 4; i++) {
      const s = slots[i];
      const slotEl = dom.current.slots[i];
      const stripEl = dom.current.strips[i];
      if (slotEl) {
        slotEl.style.width = `${Math.max(0, s.width).toFixed(2)}px`;
        slotEl.style.opacity = clamp(s.opacity, 0, 1).toFixed(3);
      }
      if (stripEl) {
        const wrapped = (((s.wheel % 10) + 10) % 10) + 10;
        stripEl.style.transform = `translate(0, ${(-wrapped * CELL_H).toFixed(2)}px)`;
      }
    }
    if (dom.current.comma) {
      dom.current.comma.style.width = `${Math.max(0, comma.width).toFixed(2)}px`;
      dom.current.comma.style.opacity = clamp(comma.opacity, 0, 1).toFixed(3);
    }
  }, []);

  const kickLoop = useCallback(() => {
    const st = rt.current;
    if (st.rafId !== 0) return;
    st.lastTime = 0;

    const tick = (now: number) => {
      const dt = st.lastTime ? Math.min(0.032, (now - st.lastTime) / 1000) : 0.016;
      st.lastTime = now;
      const { slots, comma } = st;

      if (st.reduced) {
        for (const s of slots) {
          s.wheel = s.targetWheel; s.wheelVel = 0;
          s.width = s.targetWidth; s.widthVel = 0;
          s.opacity = s.targetOpacity; s.opacityVel = 0;
        }
        comma.width = comma.targetWidth; comma.widthVel = 0;
        comma.opacity = comma.targetOpacity; comma.opacityVel = 0;
        paintAll();
        st.rafId = 0;
        return;
      }

      let moving = false;
      for (let i = 0; i < 4; i++) {
        const s = slots[i];
        let wD: boolean, wdD: boolean, opD: boolean;
        [s.wheel, s.wheelVel, wD] = step1D(s.wheel, s.wheelVel, s.targetWheel, 148 + i * 22, 21 + i * 1.1, dt, 0.002, 0.015);
        [s.width, s.widthVel, wdD] = step1D(s.width, s.widthVel, s.targetWidth, 270, 26, dt, 0.08, 0.3);
        [s.opacity, s.opacityVel, opD] = step1D(s.opacity, s.opacityVel, s.targetOpacity, 280, 26, dt, 0.008, 0.04);
        if (!wD || !wdD || !opD) moving = true;
      }

      let cwD: boolean, coD: boolean;
      [comma.width, comma.widthVel, cwD] = step1D(comma.width, comma.widthVel, comma.targetWidth, 270, 26, dt, 0.08, 0.3);
      [comma.opacity, comma.opacityVel, coD] = step1D(comma.opacity, comma.opacityVel, comma.targetOpacity, 280, 26, dt, 0.008, 0.04);
      if (!cwD || !coD) moving = true;

      paintAll();
      st.rafId = moving ? window.requestAnimationFrame(tick) : 0;
    };

    st.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    const dw = dom.current.measureDigit?.getBoundingClientRect().width;
    const cw = dom.current.measureComma?.getBoundingClientRect().width;
    if (dw && dw > 8) rt.current.digitW = Math.ceil(dw * 10) / 10;
    if (cw && cw > 3) rt.current.commaW = Math.ceil(cw * 10) / 10;
    for (const s of rt.current.slots) {
      if (s.active) s.width = s.targetWidth = rt.current.digitW;
    }
    if (rt.current.comma.targetOpacity > 0) rt.current.comma.width = rt.current.comma.targetWidth = rt.current.commaW;
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const st = rt.current;
    return () => { if (st.rafId !== 0) { window.cancelAnimationFrame(st.rafId); st.rafId = 0; } };
  }, []);

  const rollToAmount = useCallback((nextAmount: number, statusLabel?: string) => {
    const st = rt.current;
    if (nextAmount === st.amount) return;
    const dir = nextAmount >= st.amount ? 1 : -1;
    const nextDigits = decomposeDigits(nextAmount);

    for (let i = 0; i < 4; i++) {
      const s = st.slots[i];
      const next = nextDigits[i];
      if (!s.active && next.active) {
        s.active = true; s.digit = next.digit;
        s.wheel = st.reduced ? next.digit : next.digit - dir * 1.4;
        s.wheelVel = 0; s.targetWheel = next.digit; s.targetWidth = st.digitW; s.targetOpacity = 1;
      } else if (s.active && !next.active) {
        s.active = false;
        s.targetWheel = s.wheel + dir * 1.1; s.targetWidth = 0; s.targetOpacity = 0;
      } else if (s.active && next.active) {
        if (next.digit !== s.digit) {
          const cur = ((Math.round(s.targetWheel) % 10) + 10) % 10;
          const steps = dir > 0 ? ((next.digit - cur) % 10 + 10) % 10 : -(((cur - next.digit) % 10 + 10) % 10);
          s.targetWheel += steps;
          s.digit = next.digit;
        }
        s.targetWidth = st.digitW; s.targetOpacity = 1;
      }
    }

    const showComma = nextAmount >= 1000;
    st.comma.targetWidth = showComma ? st.commaW : 0;
    st.comma.targetOpacity = showComma ? 1 : 0;
    st.amount = nextAmount;
    if (statusLabel) setLiveStatus(statusLabel);
    kickLoop();
  }, [kickLoop]);

  useEffect(() => { rollToAmount(displayedAmount); }, [displayedAmount, rollToAmount]);

  const selectTier = useCallback((nextIdx: number) => {
    if (disabled || isControlledValue) return;
    const clamped = ((nextIdx % safeTiers.length) + safeTiers.length) % safeTiers.length;
    const tier = safeTiers[clamped];
    if (!tier) return;
    if (controlledTierIndex === undefined) { rt.current.tierIdx = clamped; setInternalTierIdx(clamped); }
    rollToAmount(tier.amount, `${tier.label} plan, ${prefix}${tier.amount.toLocaleString()}${suffix}`);
    onTierChange?.(clamped, tier);
  }, [disabled, isControlledValue, safeTiers, controlledTierIndex, rollToAmount, prefix, suffix, onTierChange]);

  return (
    <div className={`relative inline-flex flex-col items-center select-none ${className}`}>
      <span aria-hidden="true" className="pointer-events-none invisible absolute text-[44px] leading-[52px] font-semibold tracking-[-0.03em] tabular-nums">
        <span ref={(el) => { dom.current.measureDigit = el; }} className="inline-block">0</span>
        <span ref={(el) => { dom.current.measureComma = el; }} className="inline-block">,</span>
      </span>

      <button
        type="button"
        disabled={disabled || isControlledValue}
        aria-label={isControlledValue ? `${prefix}${displayedAmount.toLocaleString()}${suffix}` : `Price ${prefix}${displayedAmount.toLocaleString()} per month. Click to cycle plans.`}
        onClick={(e) => { e.stopPropagation(); if (!disabled && !isControlledValue) selectTier((rt.current.tierIdx + 1) % safeTiers.length); }}
        className={`relative inline-flex items-baseline rounded-[14px] px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/75 ${disabled || isControlledValue ? "pointer-events-none" : "cursor-pointer"}`}
      >
        {prefix ? <span aria-hidden="true" className="mr-[3px] self-center text-[26px] leading-none font-medium text-[#737373] dark:text-[#858585]">{prefix}</span> : null}

        <span aria-hidden="true" className="inline-flex h-[52px] items-center text-[44px] leading-[52px] font-semibold tracking-[-0.03em] text-[#141414] tabular-nums [mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)] dark:text-[#FAFAFA]">
          {PLACES.map((place, idx) => (
            <React.Fragment key={place}>
              <span ref={(el) => { dom.current.slots[idx] = el; }} className="relative inline-block h-[52px] w-0 overflow-hidden opacity-0">
                <span ref={(el) => { dom.current.strips[idx] = el; }} className="block">
                  {WHEEL_DIGITS.map((digit, gIdx) => (
                    <span key={gIdx} className="flex h-[52px] items-center justify-center leading-[52px]">{digit}</span>
                  ))}
                </span>
              </span>
              {idx === 0 ? <span ref={(el) => { dom.current.comma = el; }} className="inline-flex h-[52px] w-0 items-center justify-center overflow-hidden opacity-0">,</span> : null}
            </React.Fragment>
          ))}
        </span>

        {suffix ? <span aria-hidden="true" className="ml-[4px] self-end pb-[10px] text-[13px] leading-none font-medium tracking-[-0.01em] text-[#737373] dark:text-[#858585]">{suffix}</span> : null}
      </button>

      {!isControlledValue && safeTiers.length > 0 ? (
        <div role="tablist" aria-label="Pricing tiers" className="mt-[18px] inline-flex items-center gap-[3px] rounded-full bg-[#F2F2F2] p-[3px] dark:bg-[#1C1C1C]">
          {safeTiers.map((tier, idx) => {
            const isActive = idx === tierIdx;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={disabled}
                onClick={(e) => { e.stopPropagation(); selectTier(idx); }}
                className={`h-[26px] rounded-full px-[11px] text-[11.5px] leading-none font-medium tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:focus-visible:outline-white/75 ${disabled ? "pointer-events-none" : "cursor-pointer"} ${
                  isActive
                    ? "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2E2E2E] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none"
                    : "text-[#666666] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#8E8E8E] dark:[@media(hover:hover)]:hover:text-[#D4D4D4]"
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
