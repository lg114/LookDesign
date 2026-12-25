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

const SCALE_K = 480;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.62;
const RETREAT_ACCEL = 9.5;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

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

  const dom = useRef({
    button: null as HTMLButtonElement | null,
    fillLayer: null as HTMLSpanElement | null,
    haloRing: null as HTMLSpanElement | null,
    progressBar: null as HTMLSpanElement | null,
  });

  const rt = useRef({
    confirmedLabel,
    resetAfterMs,
    onConfirm,
    reduced: false,
    holding: false,
    manualHold: false,
    confirmed: false,
    keyHolding: false,
    halfAnnounced: false,
    lastPct: -1,
    settleTimer: null as number | null,
    wake: () => {},
  });

  const phys = useRef({ progress: 0, retreatVel: 0, btnScale: 1, btnVel: 0, haloProgress: 1, haloActive: false });

  const clearSettleTimer = useCallback(() => {
    if (rt.current.settleTimer !== null) {
      window.clearTimeout(rt.current.settleTimer);
      rt.current.settleTimer = null;
    }
  }, []);

  const paintVisuals = useCallback((now: number) => {
    const p = phys.current;
    const d = dom.current;
    const r = rt.current;
    if (d.fillLayer) d.fillLayer.style.clipPath = `inset(0 ${clamp((1 - p.progress) * 100, 0, 100).toFixed(2)}% 0 0 round 11px)`;
    if (d.progressBar) {
      const stepPct = Math.round(clamp(p.progress, 0, 1) * 20) * 5;
      if (stepPct !== r.lastPct) {
        r.lastPct = stepPct;
        d.progressBar.setAttribute("aria-valuenow", String(stepPct));
      }
    }
    if (d.button) {
      const tremor =
        r.holding && !r.confirmed && p.progress > 0.74 && !r.reduced
          ? Math.sin(now * 0.095) * clamp((p.progress - 0.74) / 0.26, 0, 1) * 0.65
          : 0;
      d.button.style.transform = `translate(${tremor.toFixed(2)}px, 0) scale(${p.btnScale.toFixed(4)})`;
    }
    if (d.haloRing) {
      if (p.haloActive && p.haloProgress < 1) {
        const eased = easeOutCubic(p.haloProgress);
        d.haloRing.style.opacity = ((1 - eased) * 0.5).toFixed(3);
        d.haloRing.style.transform = `scale(${(1 + eased * 0.09).toFixed(3)}, ${(1 + eased * 0.28).toFixed(3)})`;
      } else {
        d.haloRing.style.opacity = "0";
        d.haloRing.style.transform = "scale(1)";
      }
    }
  }, []);

  const triggerConfirm = useCallback(() => {
    const r = rt.current;
    if (r.confirmed) return;
    r.confirmed = true;
    r.holding = r.keyHolding = false;
    setIsHolding(false);
    setIsConfirmed(true);
    if (r.manualHold) setLiveStatus(r.confirmedLabel);
    r.manualHold = false;
    r.onConfirm?.();

    const p = phys.current;
    p.progress = 1;
    p.retreatVel = 0;
    if (!r.reduced) {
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
    r.wake();

    clearSettleTimer();
    if (r.resetAfterMs > 0) {
      r.settleTimer = window.setTimeout(() => {
        r.settleTimer = null;
        r.confirmed = false;
        setIsConfirmed(false);
        setLiveStatus("");
        phys.current.retreatVel = 1.4;
        r.wake();
      }, r.resetAfterMs);
    }
  }, [clearSettleTimer, paintVisuals]);

  const stopHold = useCallback(() => {
    const r = rt.current;
    r.keyHolding = false;
    const wasManual = r.manualHold;
    r.manualHold = false;
    if (!r.holding) return;
    r.holding = false;
    setIsHolding(false);
    if (wasManual && !r.confirmed) setLiveStatus("Cancelled");
    phys.current.retreatVel = 0.65;
    r.wake();
  }, []);

  const startHold = useCallback((manual = true) => {
    const r = rt.current;
    if (r.confirmed || r.holding) return;
    clearSettleTimer();
    r.holding = true;
    r.manualHold = manual;
    r.halfAnnounced = false;
    setIsHolding(true);
    if (manual) setLiveStatus("Holding");
    phys.current.retreatVel = 0;
    r.wake();
  }, [clearSettleTimer]);

  useLayoutEffect(() => {
    rt.current.confirmedLabel = confirmedLabel;
    rt.current.resetAfterMs = resetAfterMs;
    rt.current.onConfirm = onConfirm;
  });
  useLayoutEffect(() => { paintVisuals(performance.now()); }, [paintVisuals]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) {
        const p = phys.current;
        p.btnScale = 1;
        p.btnVel = 0;
        p.haloActive = false;
        p.haloProgress = 1;
        if (!rt.current.holding && !rt.current.confirmed) { p.progress = 0; p.retreatVel = 0; }
        paintVisuals(performance.now());
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [paintVisuals]);

  useEffect(() => {
    if (disabled) { setIsHovered(false); stopHold(); setLiveStatus(""); }
  }, [disabled, stopHold]);

  useImperativeHandle(ref, () => ({
    startHold: () => startHold(false),
    reset: () => {
      clearSettleTimer();
      const r = rt.current;
      r.holding = r.confirmed = r.keyHolding = r.manualHold = r.halfAnnounced = false;
      phys.current = { progress: 0, retreatVel: 0, btnScale: 1, btnVel: 0, haloProgress: 1, haloActive: false };
      setIsHolding(false);
      setIsConfirmed(false);
      setLiveStatus("");
      paintVisuals(performance.now());
    },
  }), [startHold, clearSettleTimer, paintVisuals]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const holdSec = Math.max(0.15, holdDurationMs / 1000);

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      const r = rt.current;

      let active = false;
      if (r.holding && !r.confirmed) {
        p.progress = clamp(p.progress + dt / holdSec, 0, 1);
        if (r.manualHold && !r.halfAnnounced && p.progress >= 0.5 && p.progress < 1) {
          r.halfAnnounced = true;
          setLiveStatus("50%");
        }
        if (p.progress >= 1) triggerConfirm();
        else active = true;
      } else if (!r.confirmed && p.progress > 0) {
        if (r.reduced) { p.progress = 0; p.retreatVel = 0; }
        else {
          p.retreatVel += RETREAT_ACCEL * dt;
          p.progress = Math.max(0, p.progress - p.retreatVel * dt);
          if (p.progress > 0) active = true;
          else p.retreatVel = 0;
        }
      }

      if (r.reduced) {
        p.btnScale = 1; p.btnVel = 0; p.haloActive = false;
      } else {
        const targetScale = r.holding && !r.confirmed ? 0.955 : 1;
        p.btnVel += ((targetScale - p.btnScale) * SCALE_K - p.btnVel * SCALE_DAMP) * dt;
        p.btnScale += p.btnVel * dt;
        if (Math.abs(targetScale - p.btnScale) < 0.0008 && Math.abs(p.btnVel) < 0.01) { p.btnScale = targetScale; p.btnVel = 0; }
        else active = true;

        if (p.haloActive) {
          p.haloProgress = clamp(p.haloProgress + dt / 0.48, 0, 1);
          if (p.haloProgress < 1) active = true;
          else p.haloActive = false;
        }
      }

      paintVisuals(now);
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [holdDurationMs, triggerConfirm, paintVisuals]);

  useEffect(() => {
    const onVis = () => { if (document.hidden) stopHold(); };
    window.addEventListener("blur", stopHold);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", stopHold);
      document.removeEventListener("visibilitychange", onVis);
      clearSettleTimer();
    };
  }, [stopHold, clearSettleTimer]);

  const releasePointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    stopHold();
  };

  const renderContent = (inverted: boolean) => (
    <span className="relative flex h-full w-full items-center justify-center whitespace-nowrap">
      <span
        className="inline-flex items-center justify-center gap-[7px] transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ opacity: isConfirmed ? 0 : 1, transform: isConfirmed ? "translate(0, -4px) scale(0.95)" : "translate(0, 0) scale(1)" }}
      >
        <Trash2
          className={`h-[14px] w-[14px] shrink-0 transition-colors duration-150 ${inverted ? "text-white" : (!disabled && isHovered) || isHolding ? "text-[#DC2626] dark:text-[#F49097]" : "text-[#C8323C] dark:text-[#DF737B]"}`}
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <span className="text-[13px] leading-none font-medium tracking-[-0.015em]">{label}</span>
      </span>
      <span
        className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[6px] text-white transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ opacity: isConfirmed ? 1 : 0, transform: isConfirmed ? "translate(0, 0) scale(1)" : "translate(0, 4px) scale(0.92)" }}
      >
        <Check className="h-[14px] w-[14px] shrink-0" strokeWidth={2.35} aria-hidden="true" />
        <span className="text-[13px] leading-none font-semibold tracking-[-0.015em]">{confirmedLabel}</span>
      </span>
    </span>
  );

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${className}`}>
      <span ref={(el) => { dom.current.haloRing = el; }} aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[11px] border-[1.5px] border-[#DC2626] opacity-0 dark:border-[#E5484D]" />

      <button
        ref={(el) => { dom.current.button = el; }}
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
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onBlur={stopHold}
        onKeyDown={(e) => { if (!disabled && (e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); rt.current.keyHolding = true; startHold(true); } }}
        onKeyUp={(e) => { if (!disabled && (e.key === " " || e.key === "Enter") && rt.current.keyHolding) { e.preventDefault(); stopHold(); } }}
        className={`relative inline-flex h-[40px] w-[156px] items-center justify-center overflow-hidden rounded-[11px] text-[#141414] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:text-[#E5E5E5] dark:focus-visible:outline-white/40 ${!disabled && isHovered && !isHolding && !isConfirmed ? "bg-[#F9E6E7] dark:bg-[#2B1F21]" : "bg-[#EFEFEF] dark:bg-[#222222]"} ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
        style={{ touchAction: "none" }}
      >
        <span className="relative z-10 flex w-full items-center justify-center">{renderContent(false)}</span>
        <span ref={(el) => { dom.current.fillLayer = el; }} aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[11px] bg-[#DC2626] text-white [clip-path:inset(0_100%_0_0_round_11px)] dark:bg-[#CF3040]">
          {renderContent(true)}
        </span>
      </button>

      <span ref={(el) => { dom.current.progressBar = el; }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="sr-only" />
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveStatus}</span>
    </div>
  );
}
