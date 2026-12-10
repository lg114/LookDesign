"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

type ActionPhase = "idle" | "loading" | "success";

const PHASE_WIDTH: Record<ActionPhase, number> = {
  idle: 120,
  loading: 44,
  success: 132,
};

const LOADING_MS = 1150;
const SUCCESS_HOLD_MS = 1550;

const WIDTH_STIFFNESS = 340;
const WIDTH_DAMP = springDamp(WIDTH_STIFFNESS, 0.74);
const SCALE_STIFFNESS = 420;
const SCALE_DAMP = springDamp(SCALE_STIFFNESS, 0.66);

export function MorphingActionPill({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [phase, setPhase] = useState<ActionPhase>("idle");

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const phaseRef = useRef<ActionPhase>("idle");
  const pressedRef = useRef(false);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const actionTimersRef = useRef<number[]>([]);
  const demoTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    width: PHASE_WIDTH.idle,
    widthVel: 0,
    scale: 1,
    scaleVel: 0,
  });

  const clearActionTimers = useCallback(() => {
    for (const id of actionTimersRef.current) window.clearTimeout(id);
    actionTimersRef.current = [];
  }, []);

  const clearDemoTimer = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  const applyTransform = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    el.style.width = `${phys.current.width.toFixed(2)}px`;
    el.style.transform = `scale(${phys.current.scale.toFixed(4)})`;
  }, []);

  const setPhaseImmediate = useCallback(
    (next: ActionPhase, kickScaleVel = 0) => {
      phaseRef.current = next;
      setPhase(next);
      if (reducedRef.current) {
        phys.current.width = PHASE_WIDTH[next];
        phys.current.widthVel = 0;
        phys.current.scale = 1;
        phys.current.scaleVel = 0;
        applyTransform();
        return;
      }
      if (kickScaleVel !== 0) {
        phys.current.scaleVel += kickScaleVel;
      }
      wakeRef.current();
    },
    [applyTransform]
  );

  // Demand-driven 2nd-order rAF spring loop for smooth Dynamic Island width & scale morphing
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      const p = phys.current;
      const targetWidth = PHASE_WIDTH[phaseRef.current];
      const targetScale = pressedRef.current && phaseRef.current === "idle" ? 0.94 : 1;

      if (reducedRef.current) {
        p.width = targetWidth;
        p.widthVel = 0;
        p.scale = targetScale;
        p.scaleVel = 0;
        applyTransform();
        lastTs = 0;
        return;
      }

      p.widthVel += ((targetWidth - p.width) * WIDTH_STIFFNESS - p.widthVel * WIDTH_DAMP) * dt;
      p.width += p.widthVel * dt;

      p.scaleVel += ((targetScale - p.scale) * SCALE_STIFFNESS - p.scaleVel * SCALE_DAMP) * dt;
      p.scale += p.scaleVel * dt;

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

      applyTransform();

      if (!widthDone || !scaleDone) {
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

    applyTransform();
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [applyTransform]);

  useEffect(() => {
    return () => {
      clearDemoTimer();
      clearActionTimers();
    };
  }, [clearDemoTimer, clearActionTimers]);

  const runDeploySequence = useCallback(
    (onDone?: () => void) => {
      if (phaseRef.current !== "idle") return;
      clearActionTimers();
      pressedRef.current = false;
      setPhaseImmediate("loading", -0.65);

      const finishTimer = window.setTimeout(() => {
        setPhaseImmediate("success", 1.15);

        const resetTimer = window.setTimeout(() => {
          setPhaseImmediate("idle");
          onDone?.();
        }, SUCCESS_HOLD_MS);

        actionTimersRef.current.push(resetTimer);
      }, LOADING_MS);

      actionTimersRef.current.push(finishTimer);
    },
    [clearActionTimers, setPhaseImmediate]
  );

  // Autonomous gallery choreography: deploy -> 44px spinner -> deployed -> settle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearActionTimers();
        pressedRef.current = false;
        phaseRef.current = "idle";
        setPhase("idle");
        phys.current = {
          width: PHASE_WIDTH.idle,
          widthVel: 0,
          scale: 1,
          scaleVel: 0,
        };
        applyTransform();
      }
      return;
    }

    let cancelled = false;
    const schedule = (delayMs: number) => {
      clearDemoTimer();
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        runDeploySequence(() => {
          if (!cancelled) schedule(1050);
        });
      }, delayMs);
    };

    schedule(600);
    return () => {
      cancelled = true;
      clearDemoTimer();
    };
  }, [runAutoDemo, userTookControl, runDeploySequence, clearActionTimers, clearDemoTimer, applyTransform]);

  const isIdle = phase === "idle";
  const isLoading = phase === "loading";
  const isSuccess = phase === "success";

  const surfaceClass = isIdle
    ? "bg-[#FAFAFA] text-[#141414] [@media(hover:hover)]:hover:bg-[#EAEAEA]"
    : isLoading
      ? "bg-[#232323] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      : "bg-[#152A1F] text-[#E6FAEE] shadow-[inset_0_1px_0_rgba(74,222,128,0.22)]";

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <button
        ref={buttonRef}
        type="button"
        data-testid="morphing-action-pill"
        data-phase={phase}
        aria-busy={isLoading}
        aria-label={isLoading ? "Deploying" : isSuccess ? "Deployed" : "Deploy"}
        disabled={!interactive}
        onPointerDown={(e) => {
          if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
          if (!isIdle) return;
          pressedRef.current = true;
          wakeRef.current();
        }}
        onPointerUp={() => {
          if (!pressedRef.current) return;
          pressedRef.current = false;
          wakeRef.current();
        }}
        onPointerCancel={() => {
          if (!pressedRef.current) return;
          pressedRef.current = false;
          wakeRef.current();
        }}
        onPointerLeave={() => {
          if (!pressedRef.current) return;
          pressedRef.current = false;
          wakeRef.current();
        }}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          runDeploySequence();
        }}
        className={`relative inline-flex h-[44px] items-center justify-center overflow-hidden rounded-full transition-[background-color,color,box-shadow] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/50 motion-reduce:transition-none ${
          interactive && isIdle ? "cursor-pointer" : interactive ? "cursor-default" : "pointer-events-none"
        } ${surfaceClass}`}
        style={{ width: `${PHASE_WIDTH.idle}px` }}
      >
        {/* Idle CTA label */}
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
            Deploy
          </span>
          <ArrowUpRight className="h-[14px] w-[14px] shrink-0" strokeWidth={2.3} aria-hidden="true" />
        </span>

        {/* Loading 44px orbital arc spinner */}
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
            <circle
              cx="12"
              cy="12"
              r="8.5"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="2.2"
            />
            <circle
              cx="12"
              cy="12"
              r="8.5"
              fill="none"
              stroke="#FAFAFA"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="17 38"
              className="morph-pill-orbit-anim origin-center"
            />
          </svg>
        </span>

        {/* Success SVG stroke draw checkmark + Deployed label */}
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
              stroke="#4ADE80"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="18"
              style={{
                strokeDashoffset: isSuccess ? 0 : 18,
                transition: reducedMotion ? "none" : "stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                transitionDelay: isSuccess && !reducedMotion ? "110ms" : "0ms",
              }}
            />
          </svg>
          <span className="text-[13.5px] leading-none font-medium tracking-[-0.015em]">
            Deployed
          </span>
        </span>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {isLoading ? "Deploying" : isSuccess ? "Deployed" : ""}
      </span>
    </div>
  );
}
