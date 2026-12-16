import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark NumberFlow Odometer display typography component (Stripe / Vercel pricing & Robinhood metrics feel) where each place-value digit rolls independently along its true numeric direction (upward when value increases, downward when value decreases), unchanged digits remain rock-solid still, and entering/exiting digits and thousands commas smoothly spring their horizontal widths so the entire currency readout stays optically centered with zero jump. Zero external CSS or animation libraries required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, font family/tabular-nums support, currency/locale formatting, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to drive the counter from a controlled numeric prop (value) or bundle a plan/billing toggle, and (b) whether decimal cents (e.g. .00) or negative sign support is needed. Wait for my go-ahead.

1. Display Typography, Right-Aligned Place-Value Slots & Soft Edge Mask (zero borders)
- Display readout (44px leading-[52px] font-semibold tracking-[-0.03em] tabular-nums text-[#FAFAFA]) flanked by muted prefix "$" (26px #858585) and suffix "/mo" (13px #858585, WCAG AA):
  - Key slots strictly by right-aligned place value (10^3, 10^2, 10^1, 10^0) so when $29 changes to $129, the "2" and "9" stay untouched while the hundreds "1" smoothly opens its slot from 0 -> digitW on the left; when $129 changes to $1,024, the thousands comma unfolds cleanly (0 -> commaW) between 10^3 and 10^2.
  - Measure actual rendered tabular "0" and "," glyph widths synchronously in useLayoutEffect so slot widths match the loaded font to sub-pixel precision.
  - Wrap the digit cluster in a soft vertical mask ([mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)]) and render 3 consecutive 0..9 cycles (30 glyphs) per slot mapped into the middle 10..20 band so rolling past 9 -> 0 or 0 -> 9 loops seamlessly without end-of-strip jumps.
- Pure-flat 3-tier segmented bar below (rounded-full bg-[#1C1C1C] p-[3px], active tab bg-[#2E2E2E] text-[#FAFAFA], inactive #8E8E8E).

2. Per-Place 2nd-Order Spring Cascade & Accessibility
- Single demand-driven rAF loop drives each slot's wheel offset (subtle mechanical gradient: stiffness 148 + i*22, damping 21 + i*1.1 so ones settle slightly faster than thousands), slot width (k=270 c=26), slot opacity (k=280 c=26), and comma width/opacity (dt clamped <= 32ms; stops at 0% CPU when settled). Initialize imperative widths/transforms in useLayoutEffect with zero JSX inline style conflicts.
- Directional roll delta: when value increases (dir = +1), compute forwardSteps = ((next - current) % 10 + 10) % 10; when value decreases (dir = -1), compute -backwardSteps; when next === current, delta is 0 so unchanged digits never twitch.
- Keyboard & a11y: clicking the display number cycles tiers, role="tablist"/role="tab" supports standard tab selection, dedicated sr-only role="status" aria-live="polite" announces formatted price changes, and prefers-reduced-motion snaps cleanly without rolling.

3. Check
- Switching $29 -> $129 leaves "29" completely stationary while "1" unfolds smoothly on the left; $129 -> $1,024 unfolds the comma and rolls changed digits upward while keeping "2" still; $1,024 -> $29 collapses the comma and thousands slot while rolling downward.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface OdometerTier {
  id: string;
  label: string;
  amount: number;
}

export interface NumberFlowOdometerProps {
  /** Optional controlled integer amount (0..9999). When omitted, renders interactive pricing tiers. */
  value?: number;
  prefix?: string;
  suffix?: string;
  tiers?: readonly OdometerTier[];
  className?: string;
}

const DEFAULT_TIERS: readonly OdometerTier[] = [
  { id: "starter", label: "Starter", amount: 29 },
  { id: "pro", label: "Pro", amount: 129 },
  { id: "scale", label: "Scale", amount: 1024 },
];

const PLACES = [1000, 100, 10, 1] as const;
const SLOT_COUNT = PLACES.length;
const CELL_H = 52;
const DEFAULT_DIGIT_W = 26;
const DEFAULT_COMMA_W = 12;
const WHEEL_DIGITS = Array.from({ length: 30 }, (_, i) => i % 10);

interface DigitSlotPhysics {
  active: boolean;
  digit: number;
  wheel: number;
  wheelVel: number;
  targetWheel: number;
  width: number;
  widthVel: number;
  targetWidth: number;
  opacity: number;
  opacityVel: number;
  targetOpacity: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

function decomposeDigits(amount: number): Array<{ active: boolean; digit: number }> {
  const n = Math.max(0, Math.floor(amount));
  return PLACES.map((place, idx) => {
    const isOnes = idx === SLOT_COUNT - 1;
    const active = isOnes || n >= place;
    const digit = Math.floor(n / place) % 10;
    return { active, digit };
  });
}

function createInitialSlots(amount: number, digitW: number): DigitSlotPhysics[] {
  return decomposeDigits(amount).map(({ active, digit }) => ({
    active,
    digit,
    wheel: digit,
    wheelVel: 0,
    targetWheel: digit,
    width: active ? digitW : 0,
    widthVel: 0,
    targetWidth: active ? digitW : 0,
    opacity: active ? 1 : 0,
    opacityVel: 0,
    targetOpacity: active ? 1 : 0,
  }));
}

export function NumberFlowOdometer({
  value,
  prefix = "$",
  suffix = "/mo",
  tiers = DEFAULT_TIERS,
  className = "",
}: NumberFlowOdometerProps) {
  const isControlled = typeof value === "number";
  const initialAmount = isControlled ? value : (tiers[0]?.amount ?? 0);

  const measureDigitRef = useRef<HTMLSpanElement | null>(null);
  const measureCommaRef = useRef<HTMLSpanElement | null>(null);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const commaRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [tierIdx, setTierIdx] = useState(0);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const tierIdxRef = useRef(tierIdx);

  const metricsRef = useRef({
    digitW: DEFAULT_DIGIT_W,
    commaW: DEFAULT_COMMA_W,
  });

  const amountRef = useRef(initialAmount);
  const slotsRef = useRef<DigitSlotPhysics[]>(
    createInitialSlots(initialAmount, DEFAULT_DIGIT_W)
  );
  const commaPhysRef = useRef({
    width: initialAmount >= 1000 ? DEFAULT_COMMA_W : 0,
    widthVel: 0,
    targetWidth: initialAmount >= 1000 ? DEFAULT_COMMA_W : 0,
    opacity: initialAmount >= 1000 ? 1 : 0,
    opacityVel: 0,
    targetOpacity: initialAmount >= 1000 ? 1 : 0,
  });

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    tierIdxRef.current = tierIdx;
  }, [tierIdx]);

  const paintAll = useCallback(() => {
    const slots = slotsRef.current;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = slots[i];
      const slotEl = slotRefs.current[i];
      const stripEl = stripRefs.current[i];

      if (slotEl) {
        slotEl.style.width = \`\${Math.max(0, s.width).toFixed(2)}px\`;
        slotEl.style.opacity = clamp(s.opacity, 0, 1).toFixed(3);
      }
      if (stripEl) {
        const wrapped = (((s.wheel % 10) + 10) % 10) + 10;
        stripEl.style.transform = \`translate3d(0, \${(-wrapped * CELL_H).toFixed(2)}px, 0)\`;
      }
    }

    const cm = commaPhysRef.current;
    if (commaRef.current) {
      commaRef.current.style.width = \`\${Math.max(0, cm.width).toFixed(2)}px\`;
      commaRef.current.style.opacity = clamp(cm.opacity, 0, 1).toFixed(3);
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt =
        lastTimeRef.current === 0 ? 1 / 60 : Math.min((now - lastTimeRef.current) / 1000, 0.032);
      lastTimeRef.current = now;

      const slots = slotsRef.current;
      const cm = commaPhysRef.current;

      if (reducedRef.current) {
        for (let i = 0; i < SLOT_COUNT; i++) {
          const s = slots[i];
          s.wheel = s.targetWheel;
          s.wheelVel = 0;
          s.width = s.targetWidth;
          s.widthVel = 0;
          s.opacity = s.targetOpacity;
          s.opacityVel = 0;
        }
        cm.width = cm.targetWidth;
        cm.widthVel = 0;
        cm.opacity = cm.targetOpacity;
        cm.opacityVel = 0;
        paintAll();
        rafRef.current = 0;
        return;
      }

      let anyMoving = false;

      for (let i = 0; i < SLOT_COUNT; i++) {
        const s = slots[i];
        const nw = stepSpring(s.wheel, s.wheelVel, s.targetWheel, 148 + i * 22, 21 + i * 1.1, dt);
        s.wheel = nw[0];
        s.wheelVel = nw[1];

        const wd = stepSpring(s.width, s.widthVel, s.targetWidth, 270, 26, dt);
        s.width = wd[0];
        s.widthVel = wd[1];

        const op = stepSpring(s.opacity, s.opacityVel, s.targetOpacity, 280, 26, dt);
        s.opacity = op[0];
        s.opacityVel = op[1];

        const settled =
          Math.abs(s.wheel - s.targetWheel) < 0.002 &&
          Math.abs(s.wheelVel) < 0.015 &&
          Math.abs(s.width - s.targetWidth) < 0.08 &&
          Math.abs(s.widthVel) < 0.3 &&
          Math.abs(s.opacity - s.targetOpacity) < 0.008 &&
          Math.abs(s.opacityVel) < 0.04;

        if (!settled) {
          anyMoving = true;
        } else {
          s.wheel = s.targetWheel;
          s.wheelVel = 0;
          s.width = s.targetWidth;
          s.widthVel = 0;
          s.opacity = s.targetOpacity;
          s.opacityVel = 0;
        }
      }

      const cw = stepSpring(cm.width, cm.widthVel, cm.targetWidth, 270, 26, dt);
      cm.width = cw[0];
      cm.widthVel = cw[1];

      const co = stepSpring(cm.opacity, cm.opacityVel, cm.targetOpacity, 280, 26, dt);
      cm.opacity = co[0];
      cm.opacityVel = co[1];

      if (
        Math.abs(cm.width - cm.targetWidth) > 0.08 ||
        Math.abs(cm.widthVel) > 0.3 ||
        Math.abs(cm.opacity - cm.targetOpacity) > 0.008 ||
        Math.abs(cm.opacityVel) > 0.04
      ) {
        anyMoving = true;
      } else {
        cm.width = cm.targetWidth;
        cm.widthVel = 0;
        cm.opacity = cm.targetOpacity;
        cm.opacityVel = 0;
      }

      paintAll();

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    const dw = measureDigitRef.current?.getBoundingClientRect().width;
    const cw = measureCommaRef.current?.getBoundingClientRect().width;
    if (dw && dw > 8) metricsRef.current.digitW = Math.ceil(dw * 10) / 10;
    if (cw && cw > 3) metricsRef.current.commaW = Math.ceil(cw * 10) / 10;

    const slots = slotsRef.current;
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (slots[i].active) {
        slots[i].width = metricsRef.current.digitW;
        slots[i].targetWidth = metricsRef.current.digitW;
      }
    }
    if (commaPhysRef.current.targetOpacity > 0) {
      commaPhysRef.current.width = metricsRef.current.commaW;
      commaPhysRef.current.targetWidth = metricsRef.current.commaW;
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const rollToAmount = useCallback(
    (nextAmount: number, statusLabel?: string) => {
      const prevAmount = amountRef.current;
      if (nextAmount === prevAmount) return;

      const dir = nextAmount >= prevAmount ? 1 : -1;
      const nextDigits = decomposeDigits(nextAmount);
      const { digitW, commaW } = metricsRef.current;
      const slots = slotsRef.current;

      for (let i = 0; i < SLOT_COUNT; i++) {
        const s = slots[i];
        const next = nextDigits[i];

        if (!s.active && next.active) {
          s.active = true;
          s.digit = next.digit;
          s.wheel = reducedRef.current ? next.digit : next.digit - dir * 1.4;
          s.wheelVel = 0;
          s.targetWheel = next.digit;
          s.targetWidth = digitW;
          s.targetOpacity = 1;
        } else if (s.active && !next.active) {
          s.active = false;
          s.targetWheel = s.wheel + dir * 1.1;
          s.targetWidth = 0;
          s.targetOpacity = 0;
        } else if (s.active && next.active) {
          if (next.digit !== s.digit) {
            const currentDigit = ((Math.round(s.targetWheel) % 10) + 10) % 10;
            const forwardSteps = ((next.digit - currentDigit) % 10 + 10) % 10;
            const backwardSteps = ((currentDigit - next.digit) % 10 + 10) % 10;
            s.targetWheel = s.targetWheel + (dir > 0 ? forwardSteps : -backwardSteps);
            s.digit = next.digit;
          }
          s.targetWidth = digitW;
          s.targetOpacity = 1;
        }
      }

      const showComma = nextAmount >= 1000;
      commaPhysRef.current.targetWidth = showComma ? commaW : 0;
      commaPhysRef.current.targetOpacity = showComma ? 1 : 0;

      amountRef.current = nextAmount;
      if (statusLabel) setLiveStatus(statusLabel);
      kickLoop();
    },
    [kickLoop]
  );

  useEffect(() => {
    if (isControlled && typeof value === "number") {
      rollToAmount(value);
    }
  }, [isControlled, value, rollToAmount]);

  const selectTier = useCallback(
    (nextIdx: number) => {
      const clamped = ((nextIdx % tiers.length) + tiers.length) % tiers.length;
      const tier = tiers[clamped];
      if (!tier) return;
      tierIdxRef.current = clamped;
      setTierIdx(clamped);
      rollToAmount(tier.amount, \`\${tier.label} plan, \${prefix}\${tier.amount.toLocaleString()}\${suffix}\`);
    },
    [prefix, rollToAmount, suffix, tiers]
  );

  const displayedAmount = isControlled ? value : (tiers[tierIdx]?.amount ?? 0);

  return (
    <div className={\`relative inline-flex flex-col items-center select-none \${className}\`}>
      <span
        aria-hidden="true"
        className="pointer-events-none invisible absolute text-[44px] leading-[52px] font-semibold tracking-[-0.03em] tabular-nums"
      >
        <span ref={measureDigitRef} className="inline-block">
          0
        </span>
        <span ref={measureCommaRef} className="inline-block">
          ,
        </span>
      </span>

      <button
        type="button"
        disabled={isControlled}
        aria-label={\`\${prefix}\${displayedAmount.toLocaleString()}\${suffix}\`}
        onClick={() => {
          if (!isControlled) selectTier((tierIdxRef.current + 1) % tiers.length);
        }}
        className={\`relative inline-flex items-baseline rounded-[14px] px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75 \${
          isControlled ? "cursor-default" : "cursor-pointer"
        }\`}
      >
        {prefix ? (
          <span
            aria-hidden="true"
            className="mr-[3px] self-center text-[26px] leading-none font-medium text-[#858585]"
          >
            {prefix}
          </span>
        ) : null}

        <span
          aria-hidden="true"
          className="inline-flex h-[52px] items-center text-[44px] leading-[52px] font-semibold tracking-[-0.03em] text-[#FAFAFA] tabular-nums [mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)]"
        >
          {PLACES.map((place, idx) => (
            <React.Fragment key={place}>
              <span
                ref={(el) => {
                  slotRefs.current[idx] = el;
                }}
                className="relative inline-block h-[52px] w-0 overflow-hidden opacity-0"
              >
                <span
                  ref={(el) => {
                    stripRefs.current[idx] = el;
                  }}
                  className="block will-change-transform"
                >
                  {WHEEL_DIGITS.map((digit, gIdx) => (
                    <span
                      key={gIdx}
                      className="flex h-[52px] items-center justify-center leading-[52px]"
                    >
                      {digit}
                    </span>
                  ))}
                </span>
              </span>

              {idx === 0 ? (
                <span
                  ref={commaRef}
                  className="inline-flex h-[52px] w-0 items-center justify-center overflow-hidden opacity-0"
                >
                  ,
                </span>
              ) : null}
            </React.Fragment>
          ))}
        </span>

        {suffix ? (
          <span
            aria-hidden="true"
            className="ml-[4px] self-end pb-[10px] text-[13px] leading-none font-medium tracking-[-0.01em] text-[#858585]"
          >
            {suffix}
          </span>
        ) : null}
      </button>

      {!isControlled && tiers.length > 0 ? (
        <div
          role="tablist"
          aria-label="Pricing tiers"
          className="mt-[18px] inline-flex items-center gap-[3px] rounded-full bg-[#1C1C1C] p-[3px]"
        >
          {tiers.map((tier, idx) => {
            const isActive = idx === tierIdx;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => selectTier(idx)}
                className={\`h-[26px] cursor-pointer rounded-full px-[11px] text-[11.5px] leading-none font-medium tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
                  isActive
                    ? "bg-[#2E2E2E] text-[#FAFAFA]"
                    : "text-[#8E8E8E] [@media(hover:hover)]:hover:text-[#D4D4D4]"
                }\`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
`,
};
