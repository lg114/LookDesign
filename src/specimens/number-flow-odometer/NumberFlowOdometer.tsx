"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

interface PricingTier {
  id: string;
  label: string;
  amount: number;
}

const TIERS: readonly PricingTier[] = [
  { id: "starter", label: "Starter", amount: 29 },
  { id: "pro", label: "Pro", amount: 129 },
  { id: "scale", label: "Scale", amount: 1024 },
];

// Right-aligned place values: index 0 = thousands (10^3), 1 = hundreds (10^2), 2 = tens (10^1), 3 = ones (10^0)
const PLACES = [1000, 100, 10, 1] as const;
const SLOT_COUNT = PLACES.length;
const CELL_H = 52;
const DEFAULT_DIGIT_W = 26;
const DEFAULT_COMMA_W = 12;

// 3 consecutive 0..9 cycles (30 glyphs) for seamless infinite wrap across 9 -> 0 and 0 -> 9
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
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // Imperative DOM refs (zero JSX inline style conflict with rAF)
  const measureDigitRef = useRef<HTMLSpanElement | null>(null);
  const measureCommaRef = useRef<HTMLSpanElement | null>(null);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const commaRef = useRef<HTMLSpanElement | null>(null);

  const [tierIdx, setTierIdx] = useState(0);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const tierIdxRef = useRef(tierIdx);
  const prevInteractiveRef = useRef(interactive);
  const demoTimerRef = useRef<number | null>(null);

  const metricsRef = useRef({
    digitW: DEFAULT_DIGIT_W,
    commaW: DEFAULT_COMMA_W,
  });

  const amountRef = useRef(TIERS[0].amount);
  const slotsRef = useRef<DigitSlotPhysics[]>(
    createInitialSlots(TIERS[0].amount, DEFAULT_DIGIT_W)
  );
  const commaPhysRef = useRef({
    width: 0,
    widthVel: 0,
    targetWidth: 0,
    opacity: 0,
    opacityVel: 0,
    targetOpacity: 0,
  });

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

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
        slotEl.style.width = `${Math.max(0, s.width).toFixed(2)}px`;
        slotEl.style.opacity = clamp(s.opacity, 0, 1).toFixed(3);
      }

      if (stripEl) {
        // Wrap continuously inside the middle 10..20 band of the 30-glyph strip for seamless 9 <-> 0 rolling
        const wrapped = (((s.wheel % 10) + 10) % 10) + 10;
        const y = -wrapped * CELL_H;
        stripEl.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      }
    }

    const cm = commaPhysRef.current;
    if (commaRef.current) {
      commaRef.current.style.width = `${Math.max(0, cm.width).toFixed(2)}px`;
      commaRef.current.style.opacity = clamp(cm.opacity, 0, 1).toFixed(3);
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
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

      // Subtle mechanical stiffness gradient: ones slightly snappier, thousands slightly weightier
      for (let i = 0; i < SLOT_COUNT; i++) {
        const s = slots[i];
        const placeStiffness = 148 + i * 22; // 148, 170, 192, 214
        const placeDamping = 21 + i * 1.1;

        const nw = stepSpring(s.wheel, s.wheelVel, s.targetWheel, placeStiffness, placeDamping, dt);
        s.wheel = nw[0];
        s.wheelVel = nw[1];

        const wd = stepSpring(s.width, s.widthVel, s.targetWidth, 270, 26, dt);
        s.width = wd[0];
        s.widthVel = wd[1];

        const op = stepSpring(s.opacity, s.opacityVel, s.targetOpacity, 280, 26, dt);
        s.opacity = op[0];
        s.opacityVel = op[1];

        const slotSettled =
          Math.abs(s.wheel - s.targetWheel) < 0.002 &&
          Math.abs(s.wheelVel) < 0.015 &&
          Math.abs(s.width - s.targetWidth) < 0.08 &&
          Math.abs(s.widthVel) < 0.3 &&
          Math.abs(s.opacity - s.targetOpacity) < 0.008 &&
          Math.abs(s.opacityVel) < 0.04;

        if (!slotSettled) {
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

  // Measure real tabular-nums glyph widths synchronously before first paint
  useLayoutEffect(() => {
    const dw = measureDigitRef.current?.getBoundingClientRect().width;
    const cw = measureCommaRef.current?.getBoundingClientRect().width;
    if (dw && dw > 8) metricsRef.current.digitW = Math.ceil(dw * 10) / 10;
    if (cw && cw > 3) metricsRef.current.commaW = Math.ceil(cw * 10) / 10;

    // Align initial active widths to real measured font width
    const slots = slotsRef.current;
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (slots[i].active) {
        slots[i].width = metricsRef.current.digitW;
        slots[i].targetWidth = metricsRef.current.digitW;
      }
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const transitionToTier = useCallback(
    (nextIdx: number, announce = false) => {
      const clampedIdx = ((nextIdx % TIERS.length) + TIERS.length) % TIERS.length;
      const prevAmount = amountRef.current;
      const nextTier = TIERS[clampedIdx];
      const nextAmount = nextTier.amount;

      if (nextAmount === prevAmount && clampedIdx === tierIdxRef.current) return;

      const dir = nextAmount >= prevAmount ? 1 : -1;
      const nextDigits = decomposeDigits(nextAmount);
      const { digitW, commaW } = metricsRef.current;
      const slots = slotsRef.current;

      for (let i = 0; i < SLOT_COUNT; i++) {
        const s = slots[i];
        const next = nextDigits[i];

        if (!s.active && next.active) {
          // Newly entering place value: open width & roll cleanly into view along dir
          s.active = true;
          s.digit = next.digit;
          s.wheel = reducedRef.current ? next.digit : next.digit - dir * 1.4;
          s.wheelVel = 0;
          s.targetWheel = next.digit;
          s.targetWidth = digitW;
          s.targetOpacity = 1;
        } else if (s.active && !next.active) {
          // Leaving place value: smoothly collapse width & roll away gently
          s.active = false;
          s.targetWheel = s.wheel + dir * 1.1;
          s.targetWidth = 0;
          s.targetOpacity = 0;
        } else if (s.active && next.active) {
          // Both active: ONLY roll if digit actually changed! Unchanged digits stay rock-solid.
          if (next.digit !== s.digit) {
            const currentDigit = ((Math.round(s.targetWheel) % 10) + 10) % 10;
            const forwardSteps = ((next.digit - currentDigit) % 10 + 10) % 10;
            const backwardSteps = ((currentDigit - next.digit) % 10 + 10) % 10;
            const delta = dir > 0 ? forwardSteps : -backwardSteps;
            s.targetWheel = s.targetWheel + delta;
            s.digit = next.digit;
          }
          s.targetWidth = digitW;
          s.targetOpacity = 1;
        }
      }

      const showComma = nextAmount >= 1000;
      const cm = commaPhysRef.current;
      cm.targetWidth = showComma ? commaW : 0;
      cm.targetOpacity = showComma ? 1 : 0;

      amountRef.current = nextAmount;
      tierIdxRef.current = clampedIdx;
      setTierIdx(clampedIdx);

      if (announce) {
        setLiveStatus(`${nextTier.label} plan, $${nextAmount.toLocaleString()} per month`);
      }

      kickLoop();
    },
    [kickLoop]
  );

  // Reset manual announcements & cleanly restore default tier when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setLiveStatus("");
      transitionToTier(0, false);
    }
  }, [interactive, transitionToTier]);

  // Autonomous showcase: Starter ($29) -> Pro ($129) -> Scale ($1,024) -> Starter ($29)
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        transitionToTier(0, false);
      }
      return;
    }

    let active = true;
    const schedule = (ms: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        transitionToTier((tierIdxRef.current + 1) % TIERS.length, false);
        schedule(1750);
      }, ms);
    };

    schedule(950);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl, transitionToTier]);

  const currentTier = TIERS[tierIdx];

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none">
      {/* Off-screen measurement glyphs for exact font-matched slot widths */}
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

      {/* Clickable Hero Display Odometer */}
      <button
        type="button"
        disabled={!interactive}
        aria-label={`Price $${currentTier.amount.toLocaleString()} per month. Click to cycle plans.`}
        onClick={(e) => {
          e.stopPropagation();
          if (!interactive) return;
          stopAutoDemo();
          transitionToTier((tierIdxRef.current + 1) % TIERS.length, true);
        }}
        className={`relative inline-flex items-baseline rounded-[14px] px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <span
          aria-hidden="true"
          className="mr-[3px] self-center text-[26px] leading-none font-medium text-[#858585]"
        >
          $
        </span>

        {/* Clipped rolling digit cluster with soft vertical edge fade */}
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

              {/* Adaptive thousands comma between 10^3 and 10^2 */}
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

        <span
          aria-hidden="true"
          className="ml-[4px] self-end pb-[10px] text-[13px] leading-none font-medium tracking-[-0.01em] text-[#858585]"
        >
          /mo
        </span>
      </button>

      {/* Pure-flat 3-tier pricing selector */}
      <div
        role="tablist"
        aria-label="Pricing tiers"
        className="mt-[18px] inline-flex items-center gap-[3px] rounded-full bg-[#1C1C1C] p-[3px]"
      >
        {TIERS.map((tier, idx) => {
          const isActive = idx === tierIdx;
          return (
            <button
              key={tier.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={!interactive}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                stopAutoDemo();
                transitionToTier(idx, true);
              }}
              className={`h-[26px] rounded-full px-[11px] text-[11.5px] leading-none font-medium tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              } ${
                isActive
                  ? "bg-[#2E2E2E] text-[#FAFAFA]"
                  : "text-[#8E8E8E] [@media(hover:hover)]:hover:text-[#D4D4D4]"
              }`}
            >
              {tier.label}
            </button>
          );
        })}
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
