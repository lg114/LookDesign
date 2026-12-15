import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless dark Hold-to-Confirm destructive action button ("Hold to delete" -> "Deleted") with a restrained rounded-rectangle silhouette, split-contrast crimson CSS clip-path sweep, 2nd-order scale squeeze/pop physics, late-stage tactile charge micro-tremor, elastic snap-back retreat on early release, and a single crisp confirmation halo ring. Icons use lucide-react (Trash2, Check). Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, destructive action callback, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact dark destructive palette (#222222 idle / #2B1F21 hover / #CF3040 crimson fill / #FFFFFF fill ink) or bind to my theme tokens, (b) hold duration in ms (default 920ms) and custom idle/confirmed copy (default "Hold to delete" / "Deleted"), and (c) whether it should trigger an onConfirm callback and reset automatically after confirmation. Wait for my go-ahead.

1. Visual & Split-Contrast Charge Mechanics
- Button geometry: h-[40px] w-[156px] rounded-[11px] bg-[#222222] (hover #2B1F21) with text-[#E5E5E5] and muted rose Trash2 icon (#DF737B resting / #F49097 hover or charging).
- Dual-layer split-contrast sweep:
  - Base layer holds Trash2 (14×14) + "Hold to delete".
  - Identical absolute inset-0 overlay layer with bg-[#CF3040] text-white clips cleanly from left-to-right via clip-path: inset(0 \${(1 - progress) * 100}% 0 0 round 11px) so the label and icon transition razor-sharply pixel-by-pixel along the fill boundary. Initialize clip-path imperatively via useLayoutEffect (paired with a default CSS clip-path class and zero JSX inline clipPath style) so hover/hold/confirm re-renders never flash live rAF progress back to 0%.

2. Physics Engine (single demand-driven rAF loop, dt clamped <= 0.032s)
- Holding charges progress 0 -> 1 over 0.92s while compressing button scale smoothly to 0.955 via a 2nd-order spring (stiffness = 480, zeta = 0.62, damping = 2 * sqrt(480) * 0.62).
- Subtle anticipation micro-tremor (±0.65px horizontal sine above 74% charge) builds tactile tension right before lock-in, snapping dead-still on confirm.
- Early release before 100% triggers an accelerating elastic snap-back (retreat acceleration = 9.5) back to 0% while spring scale rebounds cleanly.
- Reaching 100% pops scale to 1.055 (vel 1.8), triggers one expanding #E5484D outer rounded-[11px] halo ring (0.48s easeOutCubic, scaleX 1.09 / scaleY 1.28), swaps to Check + "Deleted", holds 1450ms, then smoothly resets.

3. Keyboard, Pointer & Accessibility
- Support both pointer hold (with safe try/catch pointer capture) and keyboard Space/Enter hold (ignoring e.repeat); cancel hold on blur, window blur, and visibilitychange.
- Announce confirmation via sr-only aria-live="polite" status and respect prefers-reduced-motion: reduce (skip squeeze, tremor, and halo; hold still charges and swaps cleanly).

4. Check
- Pressing and holding sweeps deep crimson cleanly across the dark rounded-rectangle button with crisp icon/text contrast along the fill edge; releasing early snaps back elastically; reaching 100% pops the button into Check + "Deleted" with a single halo ring and auto-resets cleanly.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Trash2 } from "lucide-react";

export interface HoldToConfirmProps {
  label?: string;
  confirmedLabel?: string;
  holdDurationMs?: number;
  resetAfterMs?: number;
  onConfirm?: () => void;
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
  className = "",
}: HoldToConfirmProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const fillLayerRef = useRef<HTMLSpanElement | null>(null);
  const haloRingRef = useRef<HTMLSpanElement | null>(null);

  const reducedRef = useRef(false);
  const holdingRef = useRef(false);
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
      fillLayerRef.current.style.clipPath = \`inset(0 \${rightPct.toFixed(2)}% 0 0 round 11px)\`;
    }

    if (buttonRef.current) {
      const tremor =
        isCharging && p.progress > 0.74 && !reducedRef.current
          ? Math.sin(now * 0.095) * clamp((p.progress - 0.74) / 0.26, 0, 1) * 0.65
          : 0;
      buttonRef.current.style.transform = \`translate3d(\${tremor.toFixed(2)}px, 0, 0) scale(\${p.btnScale.toFixed(4)})\`;
    }

    if (haloRingRef.current) {
      if (p.haloActive && p.haloProgress < 1) {
        const eased = easeOutCubic(p.haloProgress);
        haloRingRef.current.style.opacity = ((1 - eased) * 0.5).toFixed(3);
        haloRingRef.current.style.transform = \`scale(\${(1 + eased * 0.09).toFixed(3)}, \${(1 + eased * 0.28).toFixed(3)})\`;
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
        phys.current.retreatVel = 1.4;
        wakeRef.current();
      }, resetAfterMs);
    }
  }, [clearSettleTimer, paintVisuals, resetAfterMs]);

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
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    stopHold();
  };

  const renderContent = (inverted: boolean) => (
    <span className="relative flex h-full w-full items-center justify-center whitespace-nowrap">
      <span
        className="inline-flex items-center justify-center gap-[7px] transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          opacity: isConfirmed ? 0 : 1,
          transform: isConfirmed ? "translate3d(0, -4px, 0) scale(0.95)" : "translate3d(0, 0, 0) scale(1)",
        }}
      >
        <Trash2
          className={\`h-[14px] w-[14px] shrink-0 transition-colors duration-150 \${
            inverted ? "text-white" : isHovered || isHolding ? "text-[#F49097]" : "text-[#DF737B]"
          }\`}
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <span className="text-[13px] leading-none font-medium tracking-[-0.015em]">{label}</span>
      </span>

      <span
        className="pointer-events-none absolute inset-0 flex items-center justify-center gap-[6px] text-white transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          opacity: isConfirmed ? 1 : 0,
          transform: isConfirmed ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, 4px, 0) scale(0.92)",
        }}
      >
        <Check className="h-[14px] w-[14px] shrink-0" strokeWidth={2.35} aria-hidden="true" />
        <span className="text-[13px] leading-none font-semibold tracking-[-0.015em]">{confirmedLabel}</span>
      </span>
    </span>
  );

  return (
    <div className={\`relative inline-flex items-center justify-center select-none \${className}\`}>
      <span
        ref={haloRingRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[11px] border-[1.5px] border-[#E5484D] opacity-0 will-change-transform"
      />

      <button
        ref={buttonRef}
        type="button"
        aria-label={isConfirmed ? confirmedLabel : label}
        onPointerEnter={(e) => { if (e.pointerType !== "touch") setIsHovered(true); }}
        onPointerLeave={(e) => { if (e.pointerType !== "touch") setIsHovered(false); }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          startHold();
        }}
        onPointerUp={releasePointerHold}
        onPointerCancel={releasePointerHold}
        onBlur={stopHold}
        onKeyDown={(e) => {
          if ((e.key !== " " && e.key !== "Enter") || e.repeat) return;
          e.preventDefault();
          keyHoldingRef.current = true;
          startHold();
        }}
        onKeyUp={(e) => {
          if ((e.key !== " " && e.key !== "Enter") || !keyHoldingRef.current) return;
          e.preventDefault();
          stopHold();
        }}
        className="relative inline-flex h-[40px] w-[156px] cursor-pointer items-center justify-center overflow-hidden rounded-[11px] text-[#E5E5E5] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
        style={{
          backgroundColor: isHovered && !isHolding && !isConfirmed ? "#2B1F21" : "#222222",
          touchAction: "none",
        }}
      >
        <span className="relative z-10 flex w-full items-center justify-center">{renderContent(false)}</span>
        <span
          ref={fillLayerRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[11px] bg-[#CF3040] text-white [clip-path:inset(0_100%_0_0_round_11px)]"
        >
          {renderContent(true)}
        </span>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {isConfirmed ? confirmedLabel : ""}
      </span>
    </div>
  );
}`,
};
