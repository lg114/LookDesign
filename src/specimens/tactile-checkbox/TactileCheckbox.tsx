"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface TactileCheckboxHandle {
  toggle: () => void;
  setChecked: (checked: boolean) => void;
  pressPulse: () => void;
}

export interface TactileCheckboxProps {
  /** Controlled checked state. */
  checked?: boolean;
  /** Mixed/partial selection state (for parent "Select all" checkboxes). */
  indeterminate?: boolean;
  /** Initial unchecked/checked state when uncontrolled (default `false`). */
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Optional text label rendered beside the checkbox. */
  label?: string;
  /** Accessible name when rendered without a visible label. */
  ariaLabel?: string;
  /** Visual box edge size in pixels (default `34`). */
  size?: number;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<TactileCheckboxHandle>;
}

const SPRING_K = 480;
const SPRING_DAMP = 2 * Math.sqrt(SPRING_K) * 0.64;
const CHECK_PATH = "M5.35 11.95L10.05 16.5L18.65 7.3";
const CHECK_LEN = 20;
const DASH_PATH = "M6.2 12H17.8";
const DASH_LEN = 11.6;
const INK_BLOOM_SCALE = 1.28;

const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

export function TactileCheckbox({
  checked: controlledChecked,
  indeterminate = false,
  defaultChecked = false,
  onCheckedChange,
  label,
  ariaLabel = "Checkbox",
  size = 34,
  disabled = false,
  className = "",
  ref,
}: TactileCheckboxProps) {
  const [internalChecked, setInternalChecked] = useState(defaultChecked);
  const checked = controlledChecked !== undefined ? controlledChecked : internalChecked;
  const isFilled = checked || indeterminate;
  const showCheck = checked && !indeterminate;
  const [reducedMotion, setReducedMotion] = useState(false);

  const boxRef = useRef<HTMLSpanElement | null>(null);
  const checkedRef = useRef(checked);
  const indeterminateRef = useRef(indeterminate);
  const onChangeRef = useRef(onCheckedChange);
  const reducedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const pulseTimerRef = useRef<number | null>(null);
  const prevVisualKeyRef = useRef(indeterminate ? "indeterminate" : checked ? "checked" : "unchecked");
  const ignoreClickRef = useRef(false);

  const phys = useRef({
    scale: 1,
    vel: 0,
    target: 1,
  });

  useEffect(() => {
    onChangeRef.current = onCheckedChange;
  }, [onCheckedChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintScale = useCallback((scale: number) => {
    if (!boxRef.current) return;
    boxRef.current.style.transform = `scale(${scale.toFixed(4)})`;
  }, []);

  useLayoutEffect(() => {
    paintScale(phys.current.scale);
  }, [paintScale]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        p.scale = p.target;
        p.vel = 0;
        paintScale(p.scale);
        lastTs = 0;
        return;
      }

      p.vel += ((p.target - p.scale) * SPRING_K - p.vel * SPRING_DAMP) * dt;
      p.scale += p.vel * dt;
      paintScale(p.scale);

      if (Math.abs(p.scale - p.target) < 0.001 && Math.abs(p.vel) < 0.01) {
        p.scale = p.target;
        p.vel = 0;
        paintScale(p.scale);
        lastTs = 0;
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) window.cancelAnimationFrame(rafId);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, [paintScale]);

  const kick = useCallback(
    (target: number, velocityKick = 0) => {
      const p = phys.current;
      p.target = target;
      if (reducedRef.current) {
        p.scale = target;
        p.vel = 0;
        paintScale(target);
        return;
      }
      p.vel += velocityKick;
      wakeRef.current();
    },
    [paintScale]
  );

  // Trigger a crisp tactile spring impulse when checked or indeterminate changes
  useEffect(() => {
    const visualKey = indeterminate ? "indeterminate" : checked ? "checked" : "unchecked";
    const prev = prevVisualKeyRef.current;
    prevVisualKeyRef.current = visualKey;
    checkedRef.current = checked;
    indeterminateRef.current = indeterminate;
    if (prev !== visualKey) {
      kick(1, visualKey === "unchecked" ? -1.6 : 2.4);
    }
  }, [checked, indeterminate, kick]);

  const setNext = useCallback(
    (next: boolean) => {
      if (controlledChecked === undefined) {
        setInternalChecked(next);
      }
      onChangeRef.current?.(next);
    },
    [controlledChecked]
  );

  const pressPulse = useCallback(() => {
    if (reducedRef.current) return;
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    if (boxRef.current) boxRef.current.dataset.pressed = "true";
    kick(0.86, 0);
    pulseTimerRef.current = window.setTimeout(() => {
      pulseTimerRef.current = null;
      if (boxRef.current) delete boxRef.current.dataset.pressed;
      kick(1, 0);
    }, 150);
  }, [kick]);

  useImperativeHandle(
    ref,
    () => ({
      toggle: () => setNext(indeterminateRef.current ? true : !checkedRef.current),
      setChecked: (next: boolean) => setNext(next),
      pressPulse,
    }),
    [pressPulse, setNext]
  );

  const radiusPx = Math.round(size * 0.29);
  const iconPx = Math.round(size * 0.64);

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label ? undefined : ariaLabel}
      disabled={disabled}
      data-testid="tactile-checkbox"
      data-checked={checked ? "true" : "false"}
      data-state={indeterminate ? "indeterminate" : checked ? "checked" : "unchecked"}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        ignoreClickRef.current = false;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (boxRef.current) boxRef.current.dataset.pressed = "true";
        kick(0.86, 0);
      }}
      onPointerUp={(e) => {
        if (disabled) return;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        if (boxRef.current) delete boxRef.current.dataset.pressed;
        const r = e.currentTarget.getBoundingClientRect();
        const slop = 6;
        const inside =
          e.clientX >= r.left - slop &&
          e.clientX <= r.right + slop &&
          e.clientY >= r.top - slop &&
          e.clientY <= r.bottom + slop;
        ignoreClickRef.current = !inside;
        kick(1, 0);
      }}
      onPointerCancel={() => {
        ignoreClickRef.current = true;
        if (boxRef.current) delete boxRef.current.dataset.pressed;
        if (!disabled) kick(1, 0);
      }}
      onClick={(e) => {
        if (disabled) return;
        e.stopPropagation();
        if (ignoreClickRef.current) {
          ignoreClickRef.current = false;
          return;
        }
        setNext(indeterminate ? true : !checked);
      }}
      className={`group relative inline-flex touch-none items-center gap-3 rounded-[12px] border-0 bg-transparent p-[6px] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/55 ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
    >
      <span
        ref={boxRef}
        aria-hidden="true"
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden [--cb-fill:#141414] [--cb-ink:#FAFAFA] [--cb-ring:#C4C4C4] [@media(hover:hover)]:group-hover:[--cb-ring:#9A9A9A] data-[pressed=true]:[--cb-ring:#737373] dark:[--cb-fill:#FAFAFA] dark:[--cb-ink:#141414] dark:[--cb-ring:#525252] dark:[@media(hover:hover)]:group-hover:[--cb-ring:#727272] dark:data-[pressed=true]:[--cb-ring:#949494] ${
          isFilled
            ? "bg-[#F4F4F4] dark:bg-[#1D1D1D]"
            : "bg-[#F4F4F4] [@media(hover:hover)]:group-hover:bg-[#ECECEC] dark:bg-[#1D1D1D] dark:[@media(hover:hover)]:group-hover:bg-[#242424]"
        }`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${radiusPx}px`,
          boxShadow: isFilled
            ? "inset 0 0 0 1.5px var(--cb-fill)"
            : "inset 0 0 0 1.5px var(--cb-ring)",
          transition: reducedMotion
            ? "none"
            : isFilled
              ? "box-shadow 85ms ease 130ms, background-color 140ms ease"
              : "box-shadow 130ms ease, background-color 140ms ease",
        }}
      >
        {/* Pure circular ink bloom expanding smoothly over the ring to fill all rounded corners */}
        <span
          className="pointer-events-none absolute inset-0 rounded-full bg-[var(--cb-fill)]"
          style={{
            transform: isFilled ? `scale(${INK_BLOOM_SCALE})` : "scale(0)",
            opacity: isFilled ? 1 : 0,
            transition: reducedMotion
              ? "none"
              : isFilled
                ? "transform 210ms cubic-bezier(0.22, 1, 0.36, 1), opacity 90ms ease"
                : "transform 155ms cubic-bezier(0.4, 0, 1, 1) 25ms, opacity 120ms ease 40ms",
          }}
        />

        {/* Single-stroke checkmark / indeterminate dash draw */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="relative z-10"
          style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
        >
          <path
            d={CHECK_PATH}
            stroke="var(--cb-ink)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={CHECK_LEN}
            style={{
              strokeDashoffset: showCheck ? 0 : CHECK_LEN,
              opacity: showCheck ? 1 : 0,
              transition: reducedMotion
                ? "none"
                : showCheck
                  ? "stroke-dashoffset 200ms cubic-bezier(0.22, 1, 0.36, 1) 55ms, opacity 70ms ease 55ms"
                  : "stroke-dashoffset 100ms cubic-bezier(0.4, 0, 1, 1), opacity 80ms ease 15ms",
            }}
          />
          <path
            d={DASH_PATH}
            stroke="var(--cb-ink)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeDasharray={DASH_LEN}
            style={{
              strokeDashoffset: indeterminate ? 0 : DASH_LEN,
              opacity: indeterminate ? 1 : 0,
              transition: reducedMotion
                ? "none"
                : indeterminate
                  ? "stroke-dashoffset 160ms cubic-bezier(0.22, 1, 0.36, 1) 50ms, opacity 70ms ease 50ms"
                  : "stroke-dashoffset 100ms cubic-bezier(0.4, 0, 1, 1), opacity 80ms ease 15ms",
            }}
          />
        </svg>
      </span>

      {label ? (
        <span
          className={`text-[14px] leading-none font-medium tracking-[-0.015em] ${
            isFilled
              ? "text-[#111111] dark:text-[#FAFAFA]"
              : "text-[#4A4A4A] dark:text-[#CFCFCF]"
          }`}
          style={{ transition: reducedMotion ? "none" : "color 180ms ease" }}
        >
          {label}
        </span>
      ) : null}
    </button>
  );
}
