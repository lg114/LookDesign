"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Fingerprint } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { capturePointer, clamp, easeOutCubic, releasePointer, springDamp, stepDt } from "@/lib/motion";

const HOLD_DURATION_SEC = 0.92;
const SETTLE_RESET_MS = 1450;

const SCALE_STIFFNESS = 480;
const SCALE_DAMP = springDamp(SCALE_STIFFNESS, 0.62);
const RETREAT_ACCEL = 9.5;

export function HoldToConfirm({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [isHolding, setIsHolding] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const fillLayerRef = useRef<HTMLSpanElement | null>(null);
  const haloRingRef = useRef<HTMLSpanElement | null>(null);

  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const holdingRef = useRef(false);
  const confirmedRef = useRef(false);
  const keyHoldingRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    progress: 0,
    retreatVel: 0,
    btnScale: 1,
    btnVel: 0,
    haloProgress: 1,
    haloActive: false,
  });

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const paintVisuals = useCallback((now: number) => {
    const p = phys.current;
    const isCharging = holdingRef.current && !confirmedRef.current;

    if (fillLayerRef.current) {
      const rightPct = clamp((1 - p.progress) * 100, 0, 100);
      fillLayerRef.current.style.clipPath = `inset(0 ${rightPct.toFixed(2)}% 0 0 round 9999px)`;
    }

    if (buttonRef.current) {
      const tremor =
        isCharging && p.progress > 0.74 && !reducedRef.current
          ? Math.sin(now * 0.095) * clamp((p.progress - 0.74) / 0.26, 0, 1) * 0.65
          : 0;
      buttonRef.current.style.transform = `translate3d(${tremor.toFixed(2)}px, 0, 0) scale(${p.btnScale.toFixed(4)})`;
    }

    if (haloRingRef.current) {
      if (p.haloActive && p.haloProgress < 1) {
        const eased = easeOutCubic(p.haloProgress);
        const sx = 1 + eased * 0.11;
        const sy = 1 + eased * 0.36;
        const opacity = (1 - eased) * 0.55;
        haloRingRef.current.style.opacity = opacity.toFixed(3);
        haloRingRef.current.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      } else {
        haloRingRef.current.style.opacity = "0";
        haloRingRef.current.style.transform = "scale(1)";
      }
    }
  }, []);

  const triggerConfirm = useCallback(
    (scheduleReset = true) => {
      if (confirmedRef.current) return;
      confirmedRef.current = true;
      holdingRef.current = false;
      keyHoldingRef.current = false;
      setIsHolding(false);
      setIsConfirmed(true);

      const p = phys.current;
      p.progress = 1;
      p.retreatVel = 0;

      if (!reducedRef.current) {
        p.btnScale = 1.055;
        p.btnVel = 1.8;
        p.haloActive = true;
        p.haloProgress = 0;
      } else {
        p.btnScale = 1;
        p.btnVel = 0;
        p.haloActive = false;
        p.haloProgress = 1;
      }

      paintVisuals(performance.now());
      wakeRef.current();

      clearSettleTimer();
      if (scheduleReset) {
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = null;
          confirmedRef.current = false;
          setIsConfirmed(false);
          phys.current.retreatVel = 1.4;
          wakeRef.current();
        }, SETTLE_RESET_MS);
      }
    },
    [clearSettleTimer, paintVisuals]
  );

  const stopHold = useCallback(() => {
    keyHoldingRef.current = false;
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHolding(false);
    phys.current.retreatVel = 0.65;
    wakeRef.current();
  }, []);

  const startHold = useCallback(() => {
    if (confirmedRef.current || holdingRef.current) return;
    clearSettleTimer();
    holdingRef.current = true;
    setIsHolding(true);
    phys.current.retreatVel = 0;
    wakeRef.current();
  }, [clearSettleTimer]);

  // Demand-driven 2nd-order spring & charge sweep physics loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        if (holdingRef.current && !confirmedRef.current) {
          p.progress = clamp(p.progress + dt / HOLD_DURATION_SEC, 0, 1);
          if (p.progress >= 1) {
            triggerConfirm(true);
          } else {
            paintVisuals(now);
            rafId = requestAnimationFrame(tick);
            return;
          }
        } else if (!confirmedRef.current) {
          p.progress = 0;
          p.btnScale = 1;
          p.btnVel = 0;
          p.haloActive = false;
          paintVisuals(now);
        }
        lastTs = 0;
        return;
      }

      let active = false;

      if (holdingRef.current && !confirmedRef.current) {
        p.progress = clamp(p.progress + dt / HOLD_DURATION_SEC, 0, 1);
        if (p.progress >= 1) {
          triggerConfirm(true);
        } else {
          active = true;
        }
      } else if (!confirmedRef.current && p.progress > 0) {
        // Elastic snap-back retreat when released before completion or resetting from confirmed
        p.retreatVel += RETREAT_ACCEL * dt;
        p.progress = Math.max(0, p.progress - p.retreatVel * dt);
        if (p.progress > 0) active = true;
        else p.retreatVel = 0;
      }

      const targetScale = holdingRef.current && !confirmedRef.current ? 0.955 : 1;
      p.btnVel += ((targetScale - p.btnScale) * SCALE_STIFFNESS - p.btnVel * SCALE_DAMP) * dt;
      p.btnScale += p.btnVel * dt;

      const scaleSettled =
        Math.abs(targetScale - p.btnScale) < 0.0008 && Math.abs(p.btnVel) < 0.01;
      if (scaleSettled) {
        p.btnScale = targetScale;
        p.btnVel = 0;
      } else {
        active = true;
      }

      if (p.haloActive) {
        p.haloProgress = clamp(p.haloProgress + dt / 0.48, 0, 1);
        if (p.haloProgress < 1) active = true;
        else p.haloActive = false;
      }

      paintVisuals(now);

      if (active) {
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

    paintVisuals(performance.now());
    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintVisuals, triggerConfirm]);

  useEffect(() => {
    const cancelOnLeave = () => stopHold();
    const onVisibility = () => {
      if (document.hidden) stopHold();
    };
    window.addEventListener("blur", cancelOnLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", cancelOnLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      clearSettleTimer();
    };
  }, [stopHold, clearSettleTimer]);

  // Autonomous gallery showcase: hold to 100% -> Confirmed pop -> settle -> loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearSettleTimer();
        holdingRef.current = false;
        confirmedRef.current = false;
        keyHoldingRef.current = false;
        phys.current = {
          progress: 0,
          retreatVel: 0,
          btnScale: 1,
          btnVel: 0,
          haloProgress: 1,
          haloActive: false,
        };
        setIsHolding(false);
        setIsConfirmed(false);
        paintVisuals(performance.now());
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runCycle = () => {
      clearTimers();
      if (cancelled) return;
      if (document.hidden) {
        timers.push(window.setTimeout(runCycle, 1000));
        return;
      }

      timers.push(
        window.setTimeout(() => {
          if (!cancelled && !document.hidden) startHold();
        }, 520)
      );

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) runCycle();
        }, 3250)
      );
    };

    runCycle();
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl, clearSettleTimer, startHold, paintVisuals]);

  const releasePointerHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    releasePointer(e.currentTarget, e.pointerId);
    stopHold();
  };

  const renderContent = (inverted: boolean) => (
    <span className="relative flex h-full w-full items-center justify-center whitespace-nowrap">
      <span
        className="inline-flex items-center justify-center gap-[8px] transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          opacity: isConfirmed ? 0 : 1,
          transform: isConfirmed ? "translate3d(0, -4px, 0) scale(0.95)" : "translate3d(0, 0, 0) scale(1)",
        }}
      >
        <Fingerprint
          className={`h-[15px] w-[15px] shrink-0 transition-colors duration-150 ${
            inverted
              ? "text-[#141414]"
              : isHovered || isHolding
                ? "text-[#FAFAFA]"
                : "text-[#8E8E8E]"
          }`}
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <span className="text-[13px] leading-none font-medium tracking-[-0.015em]">
          Hold to confirm
        </span>
      </span>

      <span
        className={`pointer-events-none absolute inset-0 flex items-center justify-center gap-[7px] transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          inverted ? "text-[#141414]" : "text-[#FAFAFA]"
        }`}
        style={{
          opacity: isConfirmed ? 1 : 0,
          transform: isConfirmed ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, 4px, 0) scale(0.92)",
        }}
      >
        <Check className="h-[15px] w-[15px] shrink-0" strokeWidth={2.4} aria-hidden="true" />
        <span className="text-[13px] leading-none font-semibold tracking-[-0.015em]">
          Confirmed
        </span>
      </span>
    </span>
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div className="relative flex items-center justify-center">
        <span
          ref={haloRingRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-[#FAFAFA] opacity-0 will-change-transform"
        />

        <button
          ref={buttonRef}
          type="button"
          data-testid="hold-to-confirm-button"
          data-holding={isHolding ? "true" : "false"}
          data-confirmed={isConfirmed ? "true" : "false"}
          disabled={!interactive}
          aria-label={isConfirmed ? "Confirmed" : "Hold to confirm"}
          onPointerEnter={(e) => {
            if (interactive && e.pointerType !== "touch") setIsHovered(true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") setIsHovered(false);
          }}
          onPointerDown={(e) => {
            if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
            e.stopPropagation();
            stopAutoDemo();
            capturePointer(e.currentTarget, e.pointerId);
            startHold();
          }}
          onPointerUp={releasePointerHold}
          onPointerCancel={releasePointerHold}
          onBlur={stopHold}
          onKeyDown={(e) => {
            if (!interactive || (e.key !== " " && e.key !== "Enter") || e.repeat) return;
            e.preventDefault();
            stopAutoDemo();
            keyHoldingRef.current = true;
            startHold();
          }}
          onKeyUp={(e) => {
            if (!interactive || (e.key !== " " && e.key !== "Enter") || !keyHoldingRef.current) return;
            e.preventDefault();
            stopHold();
          }}
          className={`relative inline-flex h-[46px] w-[172px] items-center justify-center overflow-hidden rounded-full text-[#D8D8D8] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
            interactive ? "cursor-pointer" : "pointer-events-none"
          }`}
          style={{
            backgroundColor: interactive && isHovered && !isHolding && !isConfirmed ? "#2A2A2A" : "#222222",
            touchAction: "none",
          }}
        >
          <span className="relative z-10 flex w-full items-center justify-center">
            {renderContent(false)}
          </span>

          <span
            ref={fillLayerRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-full bg-[#FAFAFA] text-[#141414]"
            style={{ clipPath: "inset(0 100% 0 0 round 9999px)" }}
          >
            {renderContent(true)}
          </span>
        </button>

        <span role="status" aria-live="polite" className="sr-only">
          {isConfirmed ? "Confirmed" : ""}
        </span>
      </div>
    </div>
  );
}
