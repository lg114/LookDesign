"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Check, Trash2 } from "lucide-react";

export interface HoldToConfirmHandle {
  startHold: () => void;
  reset: () => void;
}

export interface HoldToConfirmProps {
  label?: string;
  confirmedLabel?: string;
  holdDurationMs?: number;
  resetAfterMs?: number;
  onConfirm?: () => void;
  disabled?: boolean;
  ref?: React.Ref<HoldToConfirmHandle>;
  className?: string;
}

const SCALE_STIFFNESS = 480;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_STIFFNESS) * 0.62;
const RETREAT_ACCEL = 9.5;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function HoldToConfirm({
  label = "Hold to delete",
  confirmedLabel = "Deleted",
  holdDurationMs = 920,
  resetAfterMs = 1450,
  onConfirm,
  disabled = false,
  ref,
  className = "",
}: HoldToConfirmProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const fillLayerRef = useRef<HTMLSpanElement | null>(null);
  const haloRingRef = useRef<HTMLSpanElement | null>(null);
  const progressBarRef = useRef<HTMLSpanElement | null>(null);
  const lastAnnouncedPctRef = useRef(-1);
  const halfAnnouncedRef = useRef(false);

  const reducedRef = useRef(false);
  const holdingRef = useRef(false);
  const manualHoldRef = useRef(false);
  const confirmedRef = useRef(false);
  const keyHoldingRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const onConfirmRef = useRef(onConfirm);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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
      fillLayerRef.current.style.clipPath = `inset(0 ${rightPct.toFixed(2)}% 0 0 round 11px)`;
    }

    if (progressBarRef.current) {
      const stepPct = Math.round(clamp(p.progress, 0, 1) * 20) * 5;
      if (stepPct !== lastAnnouncedPctRef.current) {
        lastAnnouncedPctRef.current = stepPct;
        progressBarRef.current.setAttribute("aria-valuenow", String(stepPct));
      }
    }

    if (buttonRef.current) {
      const tremor =
        isCharging && p.progress > 0.74 && !reducedRef.current
          ? Math.sin(now * 0.095) * clamp((p.progress - 0.74) / 0.26, 0, 1) * 0.65
          : 0;
      buttonRef.current.style.transform = `translate(${tremor.toFixed(2)}px, 0) scale(${p.btnScale.toFixed(4)})`;
    }

    if (haloRingRef.current) {
      if (p.haloActive && p.haloProgress < 1) {
        const eased = easeOutCubic(p.haloProgress);
        haloRingRef.current.style.opacity = ((1 - eased) * 0.5).toFixed(3);
        haloRingRef.current.style.transform = `scale(${(1 + eased * 0.09).toFixed(3)}, ${(1 + eased * 0.28).toFixed(3)})`;
      } else {
        haloRingRef.current.style.opacity = "0";
        haloRingRef.current.style.transform = "scale(1)";
      }
    }
  }, []);

  useLayoutEffect(() => {
    paintVisuals(performance.now());
  }, [paintVisuals]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      const p = phys.current;
      p.btnScale = 1;
      p.btnVel = 0;
      p.haloActive = false;
      p.haloProgress = 1;
      if (!holdingRef.current && !confirmedRef.current) {
        p.progress = 0;
        p.retreatVel = 0;
      }
      paintVisuals(performance.now());
    }
  }, [reducedMotion, paintVisuals]);

  const triggerConfirm = useCallback(() => {
    if (confirmedRef.current) return;
    confirmedRef.current = true;
    holdingRef.current = false;
    keyHoldingRef.current = false;
    setIsHolding(false);
    setIsConfirmed(true);
    if (manualHoldRef.current) setLiveStatus(confirmedLabel);
    manualHoldRef.current = false;
    onConfirmRef.current?.();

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
    if (resetAfterMs > 0) {
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        confirmedRef.current = false;
        setIsConfirmed(false);
        setLiveStatus("");
        phys.current.retreatVel = 1.4;
        wakeRef.current();
      }, resetAfterMs);
    }
  }, [clearSettleTimer, confirmedLabel, paintVisuals, resetAfterMs]);

  const stopHold = useCallback(() => {
    keyHoldingRef.current = false;
    const wasManual = manualHoldRef.current;
    manualHoldRef.current = false;
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHolding(false);
    if (wasManual && !confirmedRef.current) {
      setLiveStatus("Cancelled");
    }
    phys.current.retreatVel = 0.65;
    wakeRef.current();
  }, []);

  const startHold = useCallback(
    (manual = true) => {
      if (confirmedRef.current || holdingRef.current) return;
      clearSettleTimer();
      holdingRef.current = true;
      manualHoldRef.current = manual;
      halfAnnouncedRef.current = false;
      setIsHolding(true);
      if (manual) setLiveStatus("Holding");
      phys.current.retreatVel = 0;
      wakeRef.current();
    },
    [clearSettleTimer]
  );

  useEffect(() => {
    if (disabled) {
      setIsHovered(false);
      stopHold();
      setLiveStatus("");
    }
  }, [disabled, stopHold]);

  useImperativeHandle(
    ref,
    () => ({
      startHold() {
        startHold(false);
      },
      reset() {
        clearSettleTimer();
        holdingRef.current = false;
        confirmedRef.current = false;
        keyHoldingRef.current = false;
        manualHoldRef.current = false;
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
        setLiveStatus("");
        halfAnnouncedRef.current = false;
        paintVisuals(performance.now());
      },
    }),
    [clearSettleTimer, paintVisuals, startHold]
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const holdSec = Math.max(0.15, holdDurationMs / 1000);

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        if (holdingRef.current && !confirmedRef.current) {
          p.progress = clamp(p.progress + dt / holdSec, 0, 1);
          if (manualHoldRef.current && !halfAnnouncedRef.current && p.progress >= 0.5 && p.progress < 1) {
            halfAnnouncedRef.current = true;
            setLiveStatus("50%");
          }
          if (p.progress >= 1) triggerConfirm();
          else { paintVisuals(now); rafId = requestAnimationFrame(tick); return; }
        } else if (!confirmedRef.current) {
          p.progress = 0; p.btnScale = 1; p.btnVel = 0; p.haloActive = false;
          paintVisuals(now);
        }
        lastTs = 0;
        return;
      }

      let active = false;
      if (holdingRef.current && !confirmedRef.current) {
        p.progress = clamp(p.progress + dt / holdSec, 0, 1);
        if (manualHoldRef.current && !halfAnnouncedRef.current && p.progress >= 0.5 && p.progress < 1) {
          halfAnnouncedRef.current = true;
          setLiveStatus("50%");
        }
        if (p.progress >= 1) triggerConfirm();
        else active = true;
      } else if (!confirmedRef.current && p.progress > 0) {
        p.retreatVel += RETREAT_ACCEL * dt;
        p.progress = Math.max(0, p.progress - p.retreatVel * dt);
        if (p.progress > 0) active = true;
        else p.retreatVel = 0;
      }

      const targetScale = holdingRef.current && !confirmedRef.current ? 0.955 : 1;
      p.btnVel += ((targetScale - p.btnScale) * SCALE_STIFFNESS - p.btnVel * SCALE_DAMP) * dt;
      p.btnScale += p.btnVel * dt;

      if (Math.abs(targetScale - p.btnScale) < 0.0008 && Math.abs(p.btnVel) < 0.01) {
        p.btnScale = targetScale; p.btnVel = 0;
      } else {
        active = true;
      }

      if (p.haloActive) {
        p.haloProgress = clamp(p.haloProgress + dt / 0.48, 0, 1);
        if (p.haloProgress < 1) active = true;
        else p.haloActive = false;
      }

      paintVisuals(now);
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };

    return () => { wakeRef.current = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [holdDurationMs, paintVisuals, triggerConfirm]);

  useEffect(() => {
    const cancel = () => stopHold();
    const onVis = () => { if (document.hidden) stopHold(); };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", onVis);
      clearSettleTimer();
    };
  }, [stopHold, clearSettleTimer]);

  const releasePointerHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    stopHold();
  };

  const renderContent = (inverted: boolean) => (
    <span className="relative flex h-full w-full items-center justify-center whitespace-nowrap">
      <span
        className="inline-flex items-center justify-center gap-[7px] transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          opacity: isConfirmed ? 0 : 1,
          transform: isConfirmed ? "translate(0, -4px) scale(0.95)" : "translate(0, 0) scale(1)",
        }}
      >
        <Trash2
          className={`h-[14px] w-[14px] shrink-0 transition-colors duration-150 ${
            inverted
              ? "text-white"
              : (!disabled && isHovered) || isHolding
                ? "text-[#DC2626] dark:text-[#F49097]"
                : "text-[#C8323C] dark:text-[#DF737B]"
          }`}
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <span className="text-[13px] leading-none font-medium tracking-[-0.015em]">{label}</span>
      </span>

      <span
        className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[6px] text-white transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          opacity: isConfirmed ? 1 : 0,
          transform: isConfirmed ? "translate(0, 0) scale(1)" : "translate(0, 4px) scale(0.92)",
        }}
      >
        <Check className="h-[14px] w-[14px] shrink-0" strokeWidth={2.35} aria-hidden="true" />
        <span className="text-[13px] leading-none font-semibold tracking-[-0.015em]">{confirmedLabel}</span>
      </span>
    </span>
  );

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${className}`}>
      <span
        ref={haloRingRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[11px] border-[1.5px] border-[#DC2626] opacity-0 dark:border-[#E5484D]"
      />

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        data-holding={isHolding ? "true" : "false"}
        data-confirmed={isConfirmed ? "true" : "false"}
        aria-label={isConfirmed ? confirmedLabel : label}
        onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setIsHovered(true); }}
        onPointerLeave={(e) => { if (e.pointerType !== "touch") setIsHovered(false); }}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          startHold(true);
        }}
        onPointerUp={releasePointerHold}
        onPointerCancel={releasePointerHold}
        onBlur={stopHold}
        onKeyDown={(e) => {
          if (disabled || (e.key !== " " && e.key !== "Enter") || e.repeat) return;
          e.preventDefault();
          keyHoldingRef.current = true;
          startHold(true);
        }}
        onKeyUp={(e) => {
          if (disabled || (e.key !== " " && e.key !== "Enter") || !keyHoldingRef.current) return;
          e.preventDefault();
          stopHold();
        }}
        className={`relative inline-flex h-[40px] w-[156px] items-center justify-center overflow-hidden rounded-[11px] text-[#141414] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:text-[#E5E5E5] dark:focus-visible:outline-white/40 ${
          !disabled && isHovered && !isHolding && !isConfirmed
            ? "bg-[#F9E6E7] dark:bg-[#2B1F21]"
            : "bg-[#EFEFEF] dark:bg-[#222222]"
        } ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
        style={{
          touchAction: "none",
        }}
      >
        <span className="relative z-10 flex w-full items-center justify-center">{renderContent(false)}</span>
        <span
          ref={fillLayerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[11px] bg-[#DC2626] text-white [clip-path:inset(0_100%_0_0_round_11px)] dark:bg-[#CF3040]"
        >
          {renderContent(true)}
        </span>
      </button>

      <span
        ref={progressBarRef}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        className="sr-only"
      />

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
