"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";

export type MorphingActionStatus = "idle" | "loading" | "success" | "error";

export interface MorphingActionPillProps {
  idleLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  status?: MorphingActionStatus;
  onAction?: () => Promise<void> | void;
  resetDelayMs?: number;
  disabled?: boolean;
  className?: string;
}

const PHASE_WIDTH: Record<MorphingActionStatus, number> = { idle: 120, loading: 44, success: 132, error: 116 };
const WIDTH_K = 340, WIDTH_DAMP = 2 * Math.sqrt(WIDTH_K) * 0.74;
const SCALE_K = 420, SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.66;

const SURFACE_CLASSES: Record<MorphingActionStatus, string> = {
  idle: "bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#141414]",
  loading: "bg-[#EBEBEB] text-[#141414] dark:bg-[#232323] dark:text-[#FAFAFA] cursor-default",
  success: "bg-[#E6F6EC] text-[#14532D] dark:bg-[#183224] dark:text-[#E6FAEE] cursor-default",
  error: "bg-[#FDECEC] text-[#7F1D1D] dark:bg-[#32191D] dark:text-[#FEE2E2] cursor-default",
};

const overlayStyle = (active: boolean, inactiveScale: number, enterDelayMs: number): React.CSSProperties => ({
  opacity: active ? 1 : 0,
  transform: active ? "scale(1)" : `scale(${inactiveScale})`,
  filter: active ? "blur(0px)" : "blur(2px)",
  transitionDuration: active ? "220ms" : "130ms",
  transitionDelay: active ? `${enterDelayMs}ms` : "0ms",
  transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
});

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
  const rt = useRef({
    phase,
    prevPhase: phase,
    pressed: false,
    reduced: false,
    shakeStart: 0,
    timer: null as number | null,
    wake: () => {},
    width: PHASE_WIDTH[phase], widthVel: 0,
    scale: 1, scaleVel: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearTimer = useCallback(() => {
    if (rt.current.timer !== null) { window.clearTimeout(rt.current.timer); rt.current.timer = null; }
  }, []);
  useEffect(() => clearTimer, [clearTimer]);

  const applyTransform = useCallback((shakeX = 0) => {
    const el = buttonRef.current;
    if (!el) return;
    el.style.width = `${rt.current.width.toFixed(2)}px`;
    el.style.transform = `translate(${shakeX.toFixed(2)}px, 0) scale(${rt.current.scale.toFixed(4)})`;
  }, []);

  const snapToPhase = useCallback((target: MorphingActionStatus) => {
    const p = rt.current;
    p.width = PHASE_WIDTH[target]; p.widthVel = 0; p.scale = 1; p.scaleVel = 0; p.shakeStart = 0;
    applyTransform(0);
  }, [applyTransform]);

  useLayoutEffect(() => { applyTransform(0); }, [applyTransform]);

  useEffect(() => {
    rt.current.reduced = reducedMotion;
    if (reducedMotion) snapToPhase(rt.current.phase);
  }, [reducedMotion, snapToPhase]);

  useEffect(() => {
    if (disabled && rt.current.pressed) { rt.current.pressed = false; rt.current.wake(); }
  }, [disabled]);

  useEffect(() => {
    const prev = rt.current.prevPhase;
    rt.current.prevPhase = phase;
    rt.current.phase = phase;
    if (prev === phase) return;
    if (reducedMotion) { snapToPhase(phase); return; }
    if (phase === "loading") rt.current.scaleVel -= 0.65;
    if (phase === "success" || phase === "error") rt.current.scaleVel += 1.15;
    if (phase === "error") rt.current.shakeStart = performance.now();
    rt.current.wake();
  }, [phase, reducedMotion, snapToPhase]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = rt.current;
      const targetW = PHASE_WIDTH[p.phase];
      const targetS = p.pressed && p.phase === "idle" ? 0.94 : 1;

      if (p.reduced) {
        p.width = targetW; p.widthVel = 0; p.scale = targetS; p.scaleVel = 0;
        applyTransform(0); lastTs = 0; return;
      }

      p.widthVel += ((targetW - p.width) * WIDTH_K - p.widthVel * WIDTH_DAMP) * dt;
      p.width += p.widthVel * dt;
      p.scaleVel += ((targetS - p.scale) * SCALE_K - p.scaleVel * SCALE_DAMP) * dt;
      p.scale += p.scaleVel * dt;

      let shakeX = 0;
      if (p.phase === "error" && p.shakeStart > 0) {
        const elapsed = (now - p.shakeStart) / 1000;
        if (elapsed < 0.42) shakeX = Math.sin(elapsed * 46) * Math.exp(-elapsed * 8.5) * 6;
        else p.shakeStart = 0;
      }

      const wDone = Math.abs(targetW - p.width) < 0.08 && Math.abs(p.widthVel) < 0.25;
      const sDone = Math.abs(targetS - p.scale) < 0.0008 && Math.abs(p.scaleVel) < 0.008;
      if (wDone) { p.width = targetW; p.widthVel = 0; }
      if (sDone) { p.scale = targetS; p.scaleVel = 0; }

      applyTransform(shakeX);
      if (!wDone || !sDone || shakeX !== 0) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const r = rt.current;
    r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [applyTransform]);

  const handleClick = useCallback(async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || rt.current.phase !== "idle") return;
    e.stopPropagation();
    rt.current.pressed = false;
    if (status !== undefined) { await onAction?.(); return; }

    clearTimer();
    setInternalPhase("loading");
    try {
      if (onAction) await onAction();
      else await new Promise((r) => window.setTimeout(r, 1150));
      setInternalPhase("success");
    } catch {
      setInternalPhase("error");
    }
    if (resetDelayMs > 0) {
      rt.current.timer = window.setTimeout(() => { rt.current.timer = null; setInternalPhase("idle"); }, resetDelayMs);
    }
  }, [disabled, status, onAction, resetDelayMs, clearTimer]);

  const releasePress = () => { if (rt.current.pressed) { rt.current.pressed = false; rt.current.wake(); } };
  const isIdle = phase === "idle", isLoading = phase === "loading", isSuccess = phase === "success", isError = phase === "error";
  const idleHover = isIdle ? (disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#2A2A2A] dark:[@media(hover:hover)]:hover:bg-[#EAEAEA]") : "";

  return (
    <>
      <style>{`@keyframes ld-morph-orbit{to{transform:rotate(360deg)}}.ld-morph-orbit{animation:ld-morph-orbit .85s linear infinite}@media(prefers-reduced-motion:reduce){.ld-morph-orbit{animation:none!important}}`}</style>

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        data-phase={phase}
        aria-busy={isLoading}
        aria-label={isLoading ? "Loading" : isSuccess ? successLabel : isError ? errorLabel : idleLabel}
        onPointerDown={(e) => {
          if (disabled || !isIdle || (e.pointerType === "mouse" && e.button !== 0)) return;
          e.stopPropagation();
          rt.current.pressed = true;
          rt.current.wake();
        }}
        onPointerUp={releasePress}
        onPointerCancel={releasePress}
        onPointerLeave={releasePress}
        onClick={handleClick}
        className={`relative inline-flex h-[44px] w-[120px] items-center justify-center overflow-hidden rounded-full transition-[background-color,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/50 motion-reduce:transition-none ${SURFACE_CLASSES[phase]} ${idleHover} ${className}`}
      >
        <span aria-hidden={!isIdle} className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[5px] whitespace-nowrap transition-[opacity,transform,filter] motion-reduce:transition-none" style={overlayStyle(isIdle, 0.84, 85)}>
          <span className="text-[13.5px] leading-none font-semibold tracking-[-0.015em]">{idleLabel}</span>
          <ArrowUpRight className="h-[14px] w-[14px] shrink-0" strokeWidth={2.3} aria-hidden="true" />
        </span>

        <span
          aria-hidden={!isLoading}
          className="pointer-events-none absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ opacity: isLoading ? 1 : 0, transform: isLoading ? "scale(1)" : "scale(0.65)", transitionDelay: isLoading ? "80ms" : "0ms" }}
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2.2" />
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="17 38" className={isLoading ? "ld-morph-orbit origin-center" : "origin-center"} />
          </svg>
        </span>

        <span aria-hidden={!isSuccess} className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[6px] whitespace-nowrap transition-[opacity,transform,filter] motion-reduce:transition-none" style={overlayStyle(isSuccess, 0.88, 75)}>
          <svg viewBox="0 0 16 16" className="h-[15px] w-[15px] shrink-0" fill="none" aria-hidden="true">
            <path
              d="M3.2 8.4L6.4 11.4L12.8 4.8"
              className="stroke-[#16A34A] dark:stroke-[#4ADE80]"
              strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="18"
              style={{
                strokeDashoffset: isSuccess ? 0 : 18,
                transition: reducedMotion ? "none" : `stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1) ${isSuccess ? "110ms" : "0ms"}`,
              }}
            />
          </svg>
          <span className="text-[13.5px] leading-none font-medium tracking-[-0.015em]">{successLabel}</span>
        </span>

        <span aria-hidden={!isError} className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[5px] whitespace-nowrap transition-[opacity,transform,filter] motion-reduce:transition-none" style={overlayStyle(isError, 0.88, 75)}>
          <X className="h-[14px] w-[14px] shrink-0 text-[#DC2626] dark:text-[#F87171]" strokeWidth={2.4} aria-hidden="true" />
          <span className="text-[13.5px] leading-none font-medium tracking-[-0.015em]">{errorLabel}</span>
        </span>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {isLoading ? "Processing" : isSuccess ? successLabel : isError ? errorLabel : ""}
      </span>
    </>
  );
}
