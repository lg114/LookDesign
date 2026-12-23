"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";

export type MorphingActionStatus = "idle" | "loading" | "success" | "error";

export interface MorphingActionPillProps {
  idleLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  /** Optional controlled status; omit to trigger async lifecycle via onAction(). */
  status?: MorphingActionStatus;
  /** Async or sync callback when uncontrolled. Throwing switches to error shake state. */
  onAction?: () => Promise<void> | void;
  /** Auto-reset delay (ms) after success/error in uncontrolled mode. Default: 1550. */
  resetDelayMs?: number;
  disabled?: boolean;
  className?: string;
}

const PHASE_WIDTH: Record<MorphingActionStatus, number> = {
  idle: 120,
  loading: 44,
  success: 132,
  error: 116,
};

const WIDTH_STIFFNESS = 340;
const WIDTH_DAMP = 2 * Math.sqrt(WIDTH_STIFFNESS) * 0.74;
const SCALE_STIFFNESS = 420;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_STIFFNESS) * 0.66;

export function MorphingActionPill({
  idleLabel = "Deploy",
  successLabel = "Deployed",
  errorLabel = "Failed",
  status,
  onAction,
  resetDelayMs = 1550,
  disabled = false,
  className = "",
}: MorphingActionPillProps) {
  const [internalPhase, setInternalPhase] = useState<MorphingActionStatus>("idle");
  const [reducedMotion, setReducedMotion] = useState(false);

  const phase = status ?? internalPhase;
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const phaseRef = useRef<MorphingActionStatus>(phase);
  const prevControlledRef = useRef<MorphingActionStatus>(phase);
  const pressedRef = useRef(false);
  const reducedRef = useRef(false);
  const shakeStartRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    width: PHASE_WIDTH[phase],
    widthVel: 0,
    scale: 1,
    scaleVel: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const applyTransform = useCallback((shakeX = 0) => {
    const el = buttonRef.current;
    if (!el) return;
    el.style.width = `${phys.current.width.toFixed(2)}px`;
    el.style.transform = `translate(${shakeX.toFixed(2)}px, 0) scale(${phys.current.scale.toFixed(4)})`;
  }, []);

  useLayoutEffect(() => {
    applyTransform(0);
  }, [applyTransform]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      phys.current.width = PHASE_WIDTH[phaseRef.current];
      phys.current.widthVel = 0;
      phys.current.scale = 1;
      phys.current.scaleVel = 0;
      shakeStartRef.current = 0;
      applyTransform(0);
    }
  }, [reducedMotion, applyTransform]);

  useEffect(() => {
    if (disabled && pressedRef.current) {
      pressedRef.current = false;
      wakeRef.current();
    }
  }, [disabled]);

  useEffect(() => {
    const prev = prevControlledRef.current;
    prevControlledRef.current = phase;
    phaseRef.current = phase;

    if (prev !== phase) {
      if (reducedMotion) {
        phys.current.width = PHASE_WIDTH[phase];
        phys.current.widthVel = 0;
        phys.current.scale = 1;
        phys.current.scaleVel = 0;
        shakeStartRef.current = 0;
        applyTransform(0);
      } else {
        if (phase === "loading") phys.current.scaleVel -= 0.65;
        if (phase === "success" || phase === "error") phys.current.scaleVel += 1.15;
        if (phase === "error") shakeStartRef.current = performance.now();
        wakeRef.current();
      }
    }
  }, [phase, reducedMotion, applyTransform]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const targetPhase = phaseRef.current;
      const p = phys.current;
      const targetWidth = PHASE_WIDTH[targetPhase];
      const targetScale = pressedRef.current && targetPhase === "idle" ? 0.94 : 1;

      if (reducedRef.current) {
        p.width = targetWidth;
        p.widthVel = 0;
        p.scale = targetScale;
        p.scaleVel = 0;
        applyTransform(0);
        lastTs = 0;
        return;
      }

      p.widthVel += ((targetWidth - p.width) * WIDTH_STIFFNESS - p.widthVel * WIDTH_DAMP) * dt;
      p.width += p.widthVel * dt;

      p.scaleVel += ((targetScale - p.scale) * SCALE_STIFFNESS - p.scaleVel * SCALE_DAMP) * dt;
      p.scale += p.scaleVel * dt;

      let shakeX = 0;
      if (targetPhase === "error" && shakeStartRef.current > 0) {
        const elapsed = (now - shakeStartRef.current) / 1000;
        if (elapsed < 0.42) {
          shakeX = Math.sin(elapsed * 46) * Math.exp(-elapsed * 8.5) * 6;
        } else {
          shakeStartRef.current = 0;
        }
      }

      const widthDone = Math.abs(targetWidth - p.width) < 0.08 && Math.abs(p.widthVel) < 0.25;
      const scaleDone = Math.abs(targetScale - p.scale) < 0.0008 && Math.abs(p.scaleVel) < 0.008;

      if (widthDone) {
        p.width = targetWidth;
        p.widthVel = 0;
      }
      if (scaleDone) {
        p.scale = targetScale;
        p.scaleVel = 0;
      }

      applyTransform(shakeX);

      if (!widthDone || !scaleDone || shakeX !== 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyTransform]);

  const handleClick = useCallback(async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || phaseRef.current !== "idle") return;
    e.stopPropagation();
    pressedRef.current = false;

    if (status !== undefined) {
      await onAction?.();
      return;
    }

    clearTimer();
    setInternalPhase("loading");
    try {
      if (onAction) {
        await onAction();
      } else {
        await new Promise((r) => window.setTimeout(r, 1150));
      }
      setInternalPhase("success");
    } catch {
      setInternalPhase("error");
    }

    if (resetDelayMs > 0) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setInternalPhase("idle");
      }, resetDelayMs);
    }
  }, [disabled, status, onAction, resetDelayMs, clearTimer]);

  const isIdle = phase === "idle";
  const isLoading = phase === "loading";
  const isSuccess = phase === "success";
  const isError = phase === "error";

  const surfaceClass = isIdle
    ? `bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#141414] ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#2A2A2A] dark:[@media(hover:hover)]:hover:bg-[#EAEAEA]"}`
    : isLoading
      ? "bg-[#EBEBEB] text-[#141414] dark:bg-[#232323] dark:text-[#FAFAFA] cursor-default"
      : isSuccess
        ? "bg-[#E6F6EC] text-[#14532D] dark:bg-[#183224] dark:text-[#E6FAEE] cursor-default"
        : "bg-[#FDECEC] text-[#7F1D1D] dark:bg-[#32191D] dark:text-[#FEE2E2] cursor-default";

  return (
    <>
      <style>{`
        @keyframes ld-morph-orbit {
          to { transform: rotate(360deg); }
        }
        .ld-morph-orbit {
          animation: ld-morph-orbit 0.85s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-morph-orbit { animation: none !important; }
        }
      `}</style>

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        data-phase={phase}
        aria-busy={isLoading}
        aria-label={isLoading ? "Loading" : isSuccess ? successLabel : isError ? errorLabel : idleLabel}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          if (!isIdle) return;
          e.stopPropagation();
          pressedRef.current = true;
          wakeRef.current();
        }}
        onPointerUp={() => {
          if (!pressedRef.current) return;
          pressedRef.current = false;
          wakeRef.current();
        }}
        onPointerCancel={() => {
          pressedRef.current = false;
          wakeRef.current();
        }}
        onPointerLeave={() => {
          pressedRef.current = false;
          wakeRef.current();
        }}
        onClick={handleClick}
        className={`relative inline-flex h-[44px] w-[120px] items-center justify-center overflow-hidden rounded-full transition-[background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/50 motion-reduce:transition-none ${surfaceClass} ${className}`}
      >
        <span
          aria-hidden={!isIdle}
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[5px] whitespace-nowrap transition-[opacity,transform,filter] motion-reduce:transition-none"
          style={{
            opacity: isIdle ? 1 : 0,
            transform: isIdle ? "scale(1)" : "scale(0.84)",
            filter: isIdle ? "blur(0px)" : "blur(2px)",
            transitionDuration: isIdle ? "220ms" : "130ms",
            transitionDelay: isIdle ? "85ms" : "0ms",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <span className="text-[13.5px] leading-none font-semibold tracking-[-0.015em]">
            {idleLabel}
          </span>
          <ArrowUpRight className="h-[14px] w-[14px] shrink-0" strokeWidth={2.3} aria-hidden="true" />
        </span>

        <span
          aria-hidden={!isLoading}
          className="pointer-events-none absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            opacity: isLoading ? 1 : 0,
            transform: isLoading ? "scale(1)" : "scale(0.65)",
            transitionDelay: isLoading ? "80ms" : "0ms",
          }}
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2.2" />
            <circle
              cx="12"
              cy="12"
              r="8.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="17 38"
              className={isLoading ? "ld-morph-orbit origin-center" : "origin-center"}
            />
          </svg>
        </span>

        <span
          aria-hidden={!isSuccess}
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[6px] whitespace-nowrap transition-[opacity,transform,filter] motion-reduce:transition-none"
          style={{
            opacity: isSuccess ? 1 : 0,
            transform: isSuccess ? "scale(1)" : "scale(0.88)",
            filter: isSuccess ? "blur(0px)" : "blur(2px)",
            transitionDuration: isSuccess ? "220ms" : "130ms",
            transitionDelay: isSuccess ? "75ms" : "0ms",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <svg viewBox="0 0 16 16" className="h-[15px] w-[15px] shrink-0" fill="none" aria-hidden="true">
            <path
              d="M3.2 8.4L6.4 11.4L12.8 4.8"
              className="stroke-[#16A34A] dark:stroke-[#4ADE80]"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="18"
              style={{
                strokeDashoffset: isSuccess ? 0 : 18,
                transition: reducedMotion
                  ? "none"
                  : `stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1) ${isSuccess ? "110ms" : "0ms"}`,
              }}
            />
          </svg>
          <span className="text-[13.5px] leading-none font-medium tracking-[-0.015em]">
            {successLabel}
          </span>
        </span>

        <span
          aria-hidden={!isError}
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[5px] whitespace-nowrap transition-[opacity,transform,filter] motion-reduce:transition-none"
          style={{
            opacity: isError ? 1 : 0,
            transform: isError ? "scale(1)" : "scale(0.88)",
            filter: isError ? "blur(0px)" : "blur(2px)",
            transitionDuration: isError ? "220ms" : "130ms",
            transitionDelay: isError ? "75ms" : "0ms",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <X className="h-[14px] w-[14px] shrink-0 text-[#DC2626] dark:text-[#F87171]" strokeWidth={2.4} aria-hidden="true" />
          <span className="text-[13.5px] leading-none font-medium tracking-[-0.015em]">
            {errorLabel}
          </span>
        </span>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {isLoading ? "Processing" : isSuccess ? successLabel : isError ? errorLabel : ""}
      </span>
    </>
  );
}
