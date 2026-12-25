"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface TactileCheckboxHandle {
  toggle: () => void;
  setChecked: (checked: boolean) => void;
  pressPulse: () => void;
}

export interface TactileCheckboxProps {
  checked?: boolean;
  indeterminate?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: string;
  ariaLabel?: string;
  size?: number;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<TactileCheckboxHandle>;
}

const SPRING_K = 480;
const SPRING_DAMP = 2 * Math.sqrt(SPRING_K) * 0.64;
const CHECK_PATH = "M5.35 11.95L10.05 16.5L18.65 7.3";
const DASH_PATH = "M6.2 12H17.8";
const CHECK_LEN = 20;
const DASH_LEN = 11.6;
const INK_BLOOM_SCALE = 1.28;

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
  const rt = useRef({
    checked,
    indeterminate,
    onChange: onCheckedChange,
    reduced: false,
    wake: () => {},
    pulseTimer: null as number | null,
    prevKey: indeterminate ? "indeterminate" : checked ? "checked" : "unchecked",
    ignoreClick: false,
    scale: 1,
    vel: 0,
    target: 1,
  });

  useEffect(() => { rt.current.onChange = onCheckedChange; }, [onCheckedChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      setReducedMotion(mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintScale = useCallback((scale: number) => {
    if (boxRef.current) boxRef.current.style.transform = `scale(${scale.toFixed(4)})`;
  }, []);

  useLayoutEffect(() => { paintScale(rt.current.scale); }, [paintScale]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const r = rt.current;

      if (r.reduced) {
        r.scale = r.target;
        r.vel = 0;
        paintScale(r.scale);
        lastTs = 0;
        return;
      }

      r.vel += ((r.target - r.scale) * SPRING_K - r.vel * SPRING_DAMP) * dt;
      r.scale += r.vel * dt;
      paintScale(r.scale);

      if (Math.abs(r.scale - r.target) < 0.001 && Math.abs(r.vel) < 0.01) {
        r.scale = r.target;
        r.vel = 0;
        paintScale(r.scale);
        lastTs = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rt.current.wake = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    const r = rt.current;
    return () => {
      r.wake = () => {};
      if (rafId) window.cancelAnimationFrame(rafId);
      if (r.pulseTimer !== null) window.clearTimeout(r.pulseTimer);
    };
  }, [paintScale]);

  const kick = useCallback(
    (target: number, velocityKick = 0) => {
      const r = rt.current;
      r.target = target;
      if (r.reduced) {
        r.scale = target;
        r.vel = 0;
        paintScale(target);
        return;
      }
      r.vel += velocityKick;
      r.wake();
    },
    [paintScale]
  );

  useEffect(() => {
    const key = indeterminate ? "indeterminate" : checked ? "checked" : "unchecked";
    const r = rt.current;
    const prev = r.prevKey;
    r.prevKey = key;
    r.checked = checked;
    r.indeterminate = indeterminate;
    if (prev !== key) kick(1, key === "unchecked" ? -1.6 : 2.4);
  }, [checked, indeterminate, kick]);

  const setNext = useCallback(
    (next: boolean) => {
      if (controlledChecked === undefined) setInternalChecked(next);
      rt.current.onChange?.(next);
    },
    [controlledChecked]
  );

  const pressPulse = useCallback(() => {
    const r = rt.current;
    if (r.reduced) return;
    if (r.pulseTimer !== null) window.clearTimeout(r.pulseTimer);
    if (boxRef.current) boxRef.current.dataset.pressed = "true";
    kick(0.86, 0);
    r.pulseTimer = window.setTimeout(() => {
      r.pulseTimer = null;
      if (boxRef.current) delete boxRef.current.dataset.pressed;
      kick(1, 0);
    }, 150);
  }, [kick]);

  useImperativeHandle(
    ref,
    () => ({
      toggle: () => setNext(rt.current.indeterminate ? true : !rt.current.checked),
      setChecked: setNext,
      pressPulse,
    }),
    [pressPulse, setNext]
  );

  const radiusPx = Math.round(size * 0.29);
  const iconPx = Math.round(size * 0.64);
  const strokes = [
    { d: CHECK_PATH, len: CHECK_LEN, active: showCheck, inMs: 200, inDelay: 55, join: true },
    { d: DASH_PATH, len: DASH_LEN, active: indeterminate, inMs: 160, inDelay: 50, join: false },
  ];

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
        rt.current.ignoreClick = false;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        if (boxRef.current) boxRef.current.dataset.pressed = "true";
        kick(0.86, 0);
      }}
      onPointerUp={(e) => {
        if (disabled) return;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        if (boxRef.current) delete boxRef.current.dataset.pressed;
        const r = e.currentTarget.getBoundingClientRect();
        const inside = e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6;
        rt.current.ignoreClick = !inside;
        kick(1, 0);
      }}
      onPointerCancel={() => {
        rt.current.ignoreClick = true;
        if (boxRef.current) delete boxRef.current.dataset.pressed;
        if (!disabled) kick(1, 0);
      }}
      onClick={(e) => {
        if (disabled) return;
        e.stopPropagation();
        if (rt.current.ignoreClick) { rt.current.ignoreClick = false; return; }
        setNext(indeterminate ? true : !checked);
      }}
      className={`group relative inline-flex touch-none items-center gap-3 rounded-[12px] border-0 bg-transparent p-[6px] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/55 ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
    >
      <span
        ref={boxRef}
        aria-hidden="true"
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#F4F4F4] [--cb-fill:#141414] [--cb-ink:#FAFAFA] [--cb-ring:#C4C4C4] [@media(hover:hover)]:group-hover:[--cb-ring:#9A9A9A] data-[pressed=true]:[--cb-ring:#737373] dark:bg-[#1D1D1D] dark:[--cb-fill:#FAFAFA] dark:[--cb-ink:#141414] dark:[--cb-ring:#525252] dark:[@media(hover:hover)]:group-hover:[--cb-ring:#727272] dark:data-[pressed=true]:[--cb-ring:#949494] ${
          isFilled ? "" : "[@media(hover:hover)]:group-hover:bg-[#ECECEC] dark:[@media(hover:hover)]:group-hover:bg-[#242424]"
        }`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${radiusPx}px`,
          boxShadow: isFilled ? "inset 0 0 0 1.5px var(--cb-fill)" : "inset 0 0 0 1.5px var(--cb-ring)",
          transition: reducedMotion
            ? "none"
            : isFilled
              ? "box-shadow 85ms ease 130ms, background-color 140ms ease"
              : "box-shadow 130ms ease, background-color 140ms ease",
        }}
      >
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
        <svg viewBox="0 0 24 24" fill="none" className="relative z-10" style={{ width: `${iconPx}px`, height: `${iconPx}px` }}>
          {strokes.map((s) => (
            <path
              key={s.d}
              d={s.d}
              stroke="var(--cb-ink)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin={s.join ? "round" : undefined}
              strokeDasharray={s.len}
              style={{
                strokeDashoffset: s.active ? 0 : s.len,
                opacity: s.active ? 1 : 0,
                transition: reducedMotion
                  ? "none"
                  : s.active
                    ? `stroke-dashoffset ${s.inMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${s.inDelay}ms, opacity 70ms ease ${s.inDelay}ms`
                    : "stroke-dashoffset 100ms cubic-bezier(0.4, 0, 1, 1), opacity 80ms ease 15ms",
              }}
            />
          ))}
        </svg>
      </span>

      {label && (
        <span
          className={`text-[14px] leading-none font-medium tracking-[-0.015em] ${
            isFilled ? "text-[#111111] dark:text-[#FAFAFA]" : "text-[#4A4A4A] dark:text-[#CFCFCF]"
          }`}
          style={{ transition: reducedMotion ? "none" : "color 180ms ease" }}
        >
          {label}
        </span>
      )}
    </button>
  );
}
