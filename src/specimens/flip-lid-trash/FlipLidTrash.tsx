"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface FlipLidTrashHandle {
  /** Plays the crisp open -> rim-snap delete motion. */
  trigger: () => void;
  /** Preview the subtle hover lid lift imperatively. */
  setHoverPreview: (hovered: boolean) => void;
}

export interface FlipLidTrashProps {
  /** Called right as the lid snaps shut (~90ms into the sequence). For list rows, unmount on `onAnimationComplete` instead. */
  onDelete?: () => void;
  /** Called once the full shut + squash + crimson wash animation finishes (~480ms, or after the reduced-motion flash). */
  onAnimationComplete?: () => void;
  /** Accessible button label (default `"Delete"`). */
  ariaLabel?: string;
  /** Square button edge size in pixels (default `48`; works cleanly from `28px` to `64px`). */
  size?: number;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<FlipLidTrashHandle>;
}

// Geometrically centered around (32, 32) inside a 64x64 viewBox:
// handle outer top y=16.0, body outer bottom y=48.0 -> midpoint = 32.00
// lid bar outer left x=16.5, outer right x=47.5 -> midpoint = 32.00
const HINGE_X = 43.0;
const HINGE_Y = 22.8;
const RIM_Y = 26.8;
const BODY_BOTTOM_Y = 46.7;

const LID_HOVER_DEG = 16;
const LID_PRESS_DEG = 20;
const LID_SNAP_DEG = 30;

const LID_K_HOVER = 360;
const LID_DAMP_HOVER = 2 * Math.sqrt(LID_K_HOVER) * 0.74;
const LID_K_OPEN = 420;
const LID_DAMP_OPEN = 2 * Math.sqrt(LID_K_OPEN) * 0.72;
const LID_K_SHUT = 600;
const LID_DAMP_SHUT = 2 * Math.sqrt(LID_K_SHUT) * 0.62;

const BODY_K = 520;
const BODY_DAMP = 2 * Math.sqrt(BODY_K) * 0.66;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

export function FlipLidTrash({
  onDelete,
  onAnimationComplete,
  ariaLabel = "Delete",
  size = 48,
  disabled = false,
  className = "",
  ref,
}: FlipLidTrashProps) {
  const [liveStatus, setLiveStatus] = useState("");

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const lidRef = useRef<SVGGElement | null>(null);
  const bodyRef = useRef<SVGGElement | null>(null);

  const onDeleteRef = useRef(onDelete);
  const onAnimationCompleteRef = useRef(onAnimationComplete);
  const reducedRef = useRef(false);
  const hoveredRef = useRef(false);
  const pressedRef = useRef(false);
  // Keep the lid calmly closed after clicking until pointer leaves and re-enters
  const latchClosedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const deleteFiredRef = useRef(false);
  const completeFiredRef = useRef(false);
  const reducedTimerRef = useRef<number | null>(null);

  const stateRef = useRef({
    lidDeg: 0,
    lidVel: 0,
    lidTarget: 0,
    bodySy: 1,
    bodySyVel: 0,
    pressScale: 1,
    pressVel: 0,
    tintMix: 0,
    bgAlpha: 0,
    seqActive: false,
    seqTime: 0,
    shutStarted: false,
  });

  useEffect(() => {
    onDeleteRef.current = onDelete;
    onAnimationCompleteRef.current = onAnimationComplete;
  }, [onDelete, onAnimationComplete]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const applyFrame = useCallback(() => {
    const s = stateRef.current;

    if (lidRef.current) {
      lidRef.current.setAttribute("transform", `rotate(${s.lidDeg.toFixed(2)} ${HINGE_X} ${HINGE_Y})`);
    }

    if (bodyRef.current) {
      const sy = clamp(s.bodySy, 0.9, 1.06);
      const sx = 1 / Math.sqrt(sy);
      bodyRef.current.setAttribute(
        "transform",
        `translate(32 ${BODY_BOTTOM_Y}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(-32 ${-BODY_BOTTOM_Y})`
      );
    }

    if (svgRef.current) {
      const mixPct = (clamp(s.tintMix, 0, 1) * 100).toFixed(1);
      svgRef.current.style.color =
        s.tintMix < 0.005
          ? "var(--trash-rest)"
          : `color-mix(in srgb, var(--trash-danger) ${mixPct}%, var(--trash-rest))`;
      svgRef.current.style.transform =
        Math.abs(s.pressScale - 1) < 0.001 ? "none" : `scale(${s.pressScale.toFixed(4)})`;
    }

    if (btnRef.current) {
      const bgPct = (clamp(s.bgAlpha, 0, 0.2) * 100).toFixed(2);
      btnRef.current.style.backgroundColor =
        s.bgAlpha < 0.002 ? "transparent" : `color-mix(in srgb, var(--trash-danger) ${bgPct}%, transparent)`;
    }
  }, []);

  useLayoutEffect(() => {
    applyFrame();
  }, [applyFrame]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const s = stateRef.current;

      if (reducedRef.current) {
        s.lidDeg = 0;
        s.lidVel = 0;
        s.bodySy = 1;
        s.bodySyVel = 0;
        s.pressScale = 1;
        s.pressVel = 0;
        s.tintMix = hoveredRef.current ? 0.85 : 0;
        s.bgAlpha = hoveredRef.current ? 0.09 : 0;
        applyFrame();
        lastTs = 0;
        return;
      }

      let targetTint = hoveredRef.current ? 0.85 : 0;
      let targetBg = pressedRef.current ? 0.14 : hoveredRef.current ? 0.09 : 0;

      if (s.seqActive) {
        s.seqTime += dt;
        const t = s.seqTime;

        if (t < 0.09) {
          s.lidTarget = LID_SNAP_DEG;
          targetTint = 1;
          targetBg = 0.16;
        } else {
          if (!s.shutStarted) {
            s.shutStarted = true;
            s.lidVel -= 95;
            s.bodySyVel -= 1.05;
            if (!deleteFiredRef.current) {
              deleteFiredRef.current = true;
              onDeleteRef.current?.();
              setLiveStatus("Deleted");
            }
          }
          s.lidTarget = 0;
          const fade = clamp((t - 0.09) / 0.34, 0, 1);
          targetTint = lerp(1, hoveredRef.current ? 0.85 : 0, easeOutCubic(fade));
          targetBg = lerp(0.16, hoveredRef.current ? 0.09 : 0, easeOutCubic(fade));
        }

        if (t >= 0.48) {
          s.seqActive = false;
          s.seqTime = 0;
          s.shutStarted = false;
          s.lidTarget = 0;
          if (!completeFiredRef.current) {
            completeFiredRef.current = true;
            onAnimationCompleteRef.current?.();
          }
        }
      } else {
        s.lidTarget = latchClosedRef.current
          ? 0
          : pressedRef.current
            ? LID_PRESS_DEG
            : hoveredRef.current
              ? LID_HOVER_DEG
              : 0;
      }

      const lidK = s.seqActive ? (s.shutStarted ? LID_K_SHUT : LID_K_OPEN) : LID_K_HOVER;
      const lidDamp = s.seqActive ? (s.shutStarted ? LID_DAMP_SHUT : LID_DAMP_OPEN) : LID_DAMP_HOVER;

      s.lidVel += ((s.lidTarget - s.lidDeg) * lidK - s.lidVel * lidDamp) * dt;
      s.lidDeg += s.lidVel * dt;
      if (s.lidDeg < 0) {
        s.lidDeg = 0;
        if (s.lidVel < -16) s.lidVel = -s.lidVel * 0.2;
        else s.lidVel = 0;
      }

      s.bodySyVel += ((1 - s.bodySy) * BODY_K - s.bodySyVel * BODY_DAMP) * dt;
      s.bodySy += s.bodySyVel * dt;

      const pressTarget = pressedRef.current ? 0.93 : 1;
      s.pressVel += ((pressTarget - s.pressScale) * 540 - s.pressVel * (2 * Math.sqrt(540) * 0.72)) * dt;
      s.pressScale += s.pressVel * dt;

      const blend = Math.min(1, dt * 14);
      s.tintMix = lerp(s.tintMix, targetTint, blend);
      s.bgAlpha = lerp(s.bgAlpha, targetBg, blend);

      applyFrame();

      const settled =
        !s.seqActive &&
        Math.abs(s.lidDeg - s.lidTarget) < 0.06 &&
        Math.abs(s.lidVel) < 0.25 &&
        Math.abs(s.bodySy - 1) < 0.001 &&
        Math.abs(s.bodySyVel) < 0.01 &&
        Math.abs(s.pressScale - pressTarget) < 0.001 &&
        Math.abs(s.pressVel) < 0.01 &&
        Math.abs(s.tintMix - targetTint) < 0.005 &&
        Math.abs(s.bgAlpha - targetBg) < 0.002;

      if (settled) {
        s.lidDeg = s.lidTarget;
        s.lidVel = 0;
        s.bodySy = 1;
        s.bodySyVel = 0;
        s.pressScale = pressTarget;
        s.pressVel = 0;
        s.tintMix = targetTint;
        s.bgAlpha = targetBg;
        applyFrame();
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
      if (reducedTimerRef.current !== null) window.clearTimeout(reducedTimerRef.current);
    };
  }, [applyFrame]);

  const setHovered = useCallback(
    (next: boolean) => {
      hoveredRef.current = next;
      if (!next) latchClosedRef.current = false;
      if (reducedRef.current) {
        stateRef.current.tintMix = next ? 0.85 : 0;
        stateRef.current.bgAlpha = next ? 0.09 : 0;
        applyFrame();
      } else {
        wakeRef.current();
      }
    },
    [applyFrame]
  );

  const trigger = useCallback(() => {
    const s = stateRef.current;
    deleteFiredRef.current = false;
    completeFiredRef.current = false;

    if (reducedRef.current) {
      if (reducedTimerRef.current !== null) window.clearTimeout(reducedTimerRef.current);
      s.tintMix = 1;
      s.bgAlpha = 0.16;
      applyFrame();
      onDeleteRef.current?.();
      setLiveStatus("Deleted");
      reducedTimerRef.current = window.setTimeout(() => {
        reducedTimerRef.current = null;
        s.tintMix = hoveredRef.current ? 0.85 : 0;
        s.bgAlpha = hoveredRef.current ? 0.09 : 0;
        applyFrame();
        if (!completeFiredRef.current) {
          completeFiredRef.current = true;
          onAnimationCompleteRef.current?.();
        }
      }, 320);
      return;
    }

    latchClosedRef.current = true;
    s.seqActive = true;
    s.seqTime = 0;
    s.shutStarted = false;
    s.lidVel += 110;
    setLiveStatus("");
    wakeRef.current();
  }, [applyFrame]);

  useImperativeHandle(
    ref,
    () => ({
      trigger,
      setHoverPreview: setHovered,
    }),
    [setHovered, trigger]
  );

  const radiusPx = Math.round(size * 0.27);

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      data-testid="flip-lid-trash"
      onPointerEnter={(e) => {
        if (disabled || e.pointerType === "touch") return;
        setHovered(true);
      }}
      onPointerLeave={() => {
        if (disabled) return;
        pressedRef.current = false;
        setHovered(false);
      }}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        pressedRef.current = true;
        wakeRef.current();
      }}
      onPointerUp={() => {
        if (disabled) return;
        pressedRef.current = false;
        wakeRef.current();
      }}
      onPointerCancel={() => {
        if (disabled) return;
        pressedRef.current = false;
        wakeRef.current();
      }}
      onClick={(e) => {
        if (disabled) return;
        e.stopPropagation();
        trigger();
      }}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${radiusPx}px`,
      }}
      className={`relative inline-flex items-center justify-center border-0 bg-transparent p-0 [--trash-danger:#DC2626] [--trash-rest:#737373] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:[--trash-danger:#F87171] dark:[--trash-rest:#9A9A9A] dark:focus-visible:outline-white/55 ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="h-full w-full"
        style={{ color: "var(--trash-rest)" }}
      >
        {/* Tapered bin body centered symmetrically inside 64x64 */}
        <g ref={bodyRef}>
          <path
            d={`M 21.0 ${RIM_Y} L 22.6 42.7 Q 23.0 ${BODY_BOTTOM_Y} 27.0 ${BODY_BOTTOM_Y} L 37.0 ${BODY_BOTTOM_Y} Q 41.0 ${BODY_BOTTOM_Y} 41.4 42.7 L 43.0 ${RIM_Y}`}
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="28.1" y1="32.0" x2="28.6" y2="41.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="35.9" y1="32.0" x2="35.4" y2="41.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </g>

        {/* Hinged lid & handle pivoting cleanly around right corner */}
        <g ref={lidRef}>
          <line
            x1="17.8"
            y1={HINGE_Y}
            x2="46.2"
            y2={HINGE_Y}
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d={`M 27.4 ${HINGE_Y} L 27.4 19.6 Q 27.4 17.3 29.7 17.3 L 34.3 17.3 Q 36.6 17.3 36.6 19.6 L 36.6 ${HINGE_Y}`}
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </button>
  );
}
