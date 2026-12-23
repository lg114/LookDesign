"use client";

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
  /** Optional controlled integer amount (0..9999). When provided, hides tier tabs. */
  value?: number;
  prefix?: string;
  suffix?: string;
  tiers?: readonly OdometerTier[];
  /** Optional controlled active tier index when rendering tier tabs. */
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
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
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
  activeTierIndex: controlledTierIndex,
  onTierChange,
  disabled = false,
  className = "",
}: NumberFlowOdometerProps) {
  const isControlledValue = typeof value === "number";
  const safeTiers = tiers.length > 0 ? tiers : DEFAULT_TIERS;
  const [internalTierIdx, setInternalTierIdx] = useState(0);
  const tierIdx =
    controlledTierIndex !== undefined
      ? ((controlledTierIndex % safeTiers.length) + safeTiers.length) % safeTiers.length
      : internalTierIdx;

  const initialAmount = isControlledValue ? value : (safeTiers[tierIdx]?.amount ?? 0);

  const measureDigitRef = useRef<HTMLSpanElement | null>(null);
  const measureCommaRef = useRef<HTMLSpanElement | null>(null);
  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stripRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const commaRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(false);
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

  useEffect(() => {
    if (disabled) setLiveStatus("");
  }, [disabled]);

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
        const wrapped = (((s.wheel % 10) + 10) % 10) + 10;
        stripEl.style.transform = `translate(0, ${(-wrapped * CELL_H).toFixed(2)}px)`;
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
      const dt = lastTimeRef.current ? Math.min(0.032, (now - lastTimeRef.current) / 1000) : 0.016;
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

  const displayedAmount = isControlledValue ? value : (safeTiers[tierIdx]?.amount ?? 0);

  useEffect(() => {
    rollToAmount(displayedAmount);
  }, [displayedAmount, rollToAmount]);

  const selectTier = useCallback(
    (nextIdx: number) => {
      if (disabled || isControlledValue) return;
      const clamped = ((nextIdx % safeTiers.length) + safeTiers.length) % safeTiers.length;
      const tier = safeTiers[clamped];
      if (!tier) return;
      if (controlledTierIndex === undefined) {
        tierIdxRef.current = clamped;
        setInternalTierIdx(clamped);
      }
      rollToAmount(tier.amount, `${tier.label} plan, ${prefix}${tier.amount.toLocaleString()}${suffix}`);
      onTierChange?.(clamped, tier);
    },
    [disabled, isControlledValue, safeTiers, controlledTierIndex, rollToAmount, prefix, suffix, onTierChange]
  );

  return (
    <div className={`relative inline-flex flex-col items-center select-none ${className}`}>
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
        disabled={disabled || isControlledValue}
        aria-label={
          isControlledValue
            ? `${prefix}${displayedAmount.toLocaleString()}${suffix}`
            : `Price ${prefix}${displayedAmount.toLocaleString()} per month. Click to cycle plans.`
        }
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled && !isControlledValue) {
            selectTier((tierIdxRef.current + 1) % safeTiers.length);
          }
        }}
        className={`relative inline-flex items-baseline rounded-[14px] px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/75 ${
          disabled || isControlledValue ? "pointer-events-none" : "cursor-pointer"
        }`}
      >
        {prefix ? (
          <span
            aria-hidden="true"
            className="mr-[3px] self-center text-[26px] leading-none font-medium text-[#737373] dark:text-[#858585]"
          >
            {prefix}
          </span>
        ) : null}

        <span
          aria-hidden="true"
          className="inline-flex h-[52px] items-center text-[44px] leading-[52px] font-semibold tracking-[-0.03em] text-[#141414] tabular-nums [mask-image:linear-gradient(180deg,transparent_0%,black_16%,black_84%,transparent_100%)] dark:text-[#FAFAFA]"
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
                  className="block"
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
            className="ml-[4px] self-end pb-[10px] text-[13px] leading-none font-medium tracking-[-0.01em] text-[#737373] dark:text-[#858585]"
          >
            {suffix}
          </span>
        ) : null}
      </button>

      {!isControlledValue && safeTiers.length > 0 ? (
        <div
          role="tablist"
          aria-label="Pricing tiers"
          className="mt-[18px] inline-flex items-center gap-[3px] rounded-full bg-[#F2F2F2] p-[3px] dark:bg-[#1C1C1C]"
        >
          {safeTiers.map((tier, idx) => {
            const isActive = idx === tierIdx;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  selectTier(idx);
                }}
                className={`h-[26px] rounded-full px-[11px] text-[11.5px] leading-none font-medium tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:focus-visible:outline-white/75 ${
                  disabled ? "pointer-events-none" : "cursor-pointer"
                } ${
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

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
