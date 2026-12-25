"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface FlipLidTrashHandle {
  trigger: () => void;
  setHoverPreview: (hovered: boolean) => void;
}

export interface FlipLidTrashProps {
  onDelete?: () => void;
  onAnimationComplete?: () => void;
  ariaLabel?: string;
  size?: number;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<FlipLidTrashHandle>;
}

const HINGE_X = 43.0;
const HINGE_Y = 22.8;
const RIM_Y = 26.8;
const BODY_BOTTOM_Y = 46.7;

const cfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = { hover: cfg(360, 0.74), open: cfg(420, 0.72), shut: cfg(600, 0.62), body: cfg(520, 0.66), press: cfg(540, 0.72) } as const;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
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

  const dom = useRef({
    btn: null as HTMLButtonElement | null,
    svg: null as SVGSVGElement | null,
    lid: null as SVGGElement | null,
    body: null as SVGGElement | null,
  });

  const rt = useRef({
    onDelete,
    onAnimationComplete,
    reduced: false,
    hovered: false,
    pressed: false,
    latchClosed: false,
    deleteFired: false,
    completeFired: false,
    reducedTimer: null as number | null,
    wake: () => {},
  });

  const st = useRef({
    lidDeg: 0, lidVel: 0, lidTarget: 0,
    bodySy: 1, bodySyVel: 0,
    pressScale: 1, pressVel: 0,
    tintMix: 0, bgAlpha: 0,
    seqActive: false, seqTime: 0, shutStarted: false,
  });

  const applyFrame = useCallback(() => {
    const s = st.current;
    const d = dom.current;
    if (d.lid) d.lid.setAttribute("transform", `rotate(${s.lidDeg.toFixed(2)} ${HINGE_X} ${HINGE_Y})`);
    if (d.body) {
      const sy = clamp(s.bodySy, 0.9, 1.06);
      d.body.setAttribute("transform", `translate(32 ${BODY_BOTTOM_Y}) scale(${(1 / Math.sqrt(sy)).toFixed(4)} ${sy.toFixed(4)}) translate(-32 ${-BODY_BOTTOM_Y})`);
    }
    if (d.svg) {
      d.svg.style.color = s.tintMix < 0.005 ? "var(--trash-rest)" : `color-mix(in srgb, var(--trash-danger) ${(clamp(s.tintMix, 0, 1) * 100).toFixed(1)}%, var(--trash-rest))`;
      d.svg.style.transform = Math.abs(s.pressScale - 1) < 0.001 ? "none" : `scale(${s.pressScale.toFixed(4)})`;
    }
    if (d.btn) {
      d.btn.style.backgroundColor = s.bgAlpha < 0.002 ? "transparent" : `color-mix(in srgb, var(--trash-danger) ${(clamp(s.bgAlpha, 0, 0.2) * 100).toFixed(2)}%, transparent)`;
    }
  }, []);

  useLayoutEffect(() => {
    rt.current.onDelete = onDelete;
    rt.current.onAnimationComplete = onAnimationComplete;
  });
  useLayoutEffect(() => { applyFrame(); }, [applyFrame]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { rt.current.reduced = mq.matches; };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const s = st.current;
      const r = rt.current;

      if (r.reduced) {
        s.lidDeg = s.lidVel = s.bodySyVel = s.pressVel = 0;
        s.bodySy = s.pressScale = 1;
        s.tintMix = r.hovered ? 0.85 : 0;
        s.bgAlpha = r.hovered ? 0.09 : 0;
        applyFrame();
        lastTs = 0;
        return;
      }

      let targetTint = r.hovered ? 0.85 : 0;
      let targetBg = r.pressed ? 0.14 : r.hovered ? 0.09 : 0;

      if (s.seqActive) {
        s.seqTime += dt;
        const t = s.seqTime;
        if (t < 0.09) {
          s.lidTarget = 30;
          targetTint = 1;
          targetBg = 0.16;
        } else {
          if (!s.shutStarted) {
            s.shutStarted = true;
            s.lidVel -= 95;
            s.bodySyVel -= 1.05;
            if (!r.deleteFired) {
              r.deleteFired = true;
              r.onDelete?.();
              setLiveStatus("Deleted");
            }
          }
          s.lidTarget = 0;
          const fade = easeOutCubic(clamp((t - 0.09) / 0.34, 0, 1));
          targetTint = lerp(1, r.hovered ? 0.85 : 0, fade);
          targetBg = lerp(0.16, r.hovered ? 0.09 : 0, fade);
        }
        if (t >= 0.48) {
          s.seqActive = s.shutStarted = false;
          s.seqTime = s.lidTarget = 0;
          if (!r.completeFired) {
            r.completeFired = true;
            r.onAnimationComplete?.();
          }
        }
      } else {
        s.lidTarget = r.latchClosed ? 0 : r.pressed ? 20 : r.hovered ? 16 : 0;
      }

      const lidSp = s.seqActive ? (s.shutStarted ? SP.shut : SP.open) : SP.hover;
      s.lidVel += ((s.lidTarget - s.lidDeg) * lidSp.k - s.lidVel * lidSp.d) * dt;
      s.lidDeg += s.lidVel * dt;
      if (s.lidDeg < 0) {
        s.lidDeg = 0;
        s.lidVel = s.lidVel < -16 ? -s.lidVel * 0.2 : 0;
      }

      s.bodySyVel += ((1 - s.bodySy) * SP.body.k - s.bodySyVel * SP.body.d) * dt;
      s.bodySy += s.bodySyVel * dt;

      const pressTarget = r.pressed ? 0.93 : 1;
      s.pressVel += ((pressTarget - s.pressScale) * SP.press.k - s.pressVel * SP.press.d) * dt;
      s.pressScale += s.pressVel * dt;

      const blend = Math.min(1, dt * 14);
      s.tintMix = lerp(s.tintMix, targetTint, blend);
      s.bgAlpha = lerp(s.bgAlpha, targetBg, blend);
      applyFrame();

      const settled =
        !s.seqActive &&
        Math.abs(s.lidDeg - s.lidTarget) < 0.06 && Math.abs(s.lidVel) < 0.25 &&
        Math.abs(s.bodySy - 1) < 0.001 && Math.abs(s.bodySyVel) < 0.01 &&
        Math.abs(s.pressScale - pressTarget) < 0.001 && Math.abs(s.pressVel) < 0.01 &&
        Math.abs(s.tintMix - targetTint) < 0.005 && Math.abs(s.bgAlpha - targetBg) < 0.002;

      if (settled) {
        s.lidDeg = s.lidTarget;
        s.lidVel = s.bodySyVel = s.pressVel = 0;
        s.bodySy = 1;
        s.pressScale = pressTarget;
        s.tintMix = targetTint;
        s.bgAlpha = targetBg;
        applyFrame();
        lastTs = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); }
    };
    return () => {
      r.wake = () => {};
      if (rafId) window.cancelAnimationFrame(rafId);
      if (r.reducedTimer !== null) window.clearTimeout(r.reducedTimer);
    };
  }, [applyFrame]);

  const setHovered = useCallback((next: boolean) => {
    const r = rt.current;
    r.hovered = next;
    if (!next) r.latchClosed = false;
    if (r.reduced) {
      st.current.tintMix = next ? 0.85 : 0;
      st.current.bgAlpha = next ? 0.09 : 0;
      applyFrame();
    } else r.wake();
  }, [applyFrame]);

  const trigger = useCallback(() => {
    const s = st.current;
    const r = rt.current;
    r.deleteFired = r.completeFired = false;
    if (r.reduced) {
      if (r.reducedTimer !== null) window.clearTimeout(r.reducedTimer);
      s.tintMix = 1;
      s.bgAlpha = 0.16;
      applyFrame();
      r.onDelete?.();
      setLiveStatus("Deleted");
      r.reducedTimer = window.setTimeout(() => {
        r.reducedTimer = null;
        s.tintMix = r.hovered ? 0.85 : 0;
        s.bgAlpha = r.hovered ? 0.09 : 0;
        applyFrame();
        if (!r.completeFired) { r.completeFired = true; r.onAnimationComplete?.(); }
      }, 320);
      return;
    }
    r.latchClosed = true;
    s.seqActive = true;
    s.seqTime = 0;
    s.shutStarted = false;
    s.lidVel += 110;
    setLiveStatus("");
    r.wake();
  }, [applyFrame]);

  useImperativeHandle(ref, () => ({ trigger, setHoverPreview: setHovered }), [trigger, setHovered]);

  const releasePress = () => { if (!disabled) { rt.current.pressed = false; rt.current.wake(); } };

  return (
    <button
      ref={(el) => { dom.current.btn = el; }}
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      data-testid="flip-lid-trash"
      onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHovered(true); }}
      onPointerLeave={() => { if (!disabled) { rt.current.pressed = false; setHovered(false); } }}
      onPointerDown={(e) => { if (!disabled && e.button === 0) { rt.current.pressed = true; rt.current.wake(); } }}
      onPointerUp={releasePress}
      onPointerCancel={releasePress}
      onClick={(e) => { if (!disabled) { e.stopPropagation(); trigger(); } }}
      style={{ width: `${size}px`, height: `${size}px`, borderRadius: `${Math.round(size * 0.27)}px` }}
      className={`relative inline-flex items-center justify-center border-0 bg-transparent p-0 [--trash-danger:#DC2626] [--trash-rest:#737373] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:[--trash-danger:#F87171] dark:[--trash-rest:#9A9A9A] dark:focus-visible:outline-white/55 ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
    >
      <svg ref={(el) => { dom.current.svg = el; }} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="h-full w-full" style={{ color: "var(--trash-rest)" }}>
        <g ref={(el) => { dom.current.body = el; }} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          <path d={`M 21.0 ${RIM_Y} L 22.6 42.7 Q 23.0 ${BODY_BOTTOM_Y} 27.0 ${BODY_BOTTOM_Y} L 37.0 ${BODY_BOTTOM_Y} Q 41.0 ${BODY_BOTTOM_Y} 41.4 42.7 L 43.0 ${RIM_Y}`} strokeWidth="2.6" />
          <line x1="28.1" y1="32.0" x2="28.6" y2="41.2" strokeWidth="2.4" />
          <line x1="35.9" y1="32.0" x2="35.4" y2="41.2" strokeWidth="2.4" />
        </g>
        <g ref={(el) => { dom.current.lid = el; }} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <line x1="17.8" y1={HINGE_Y} x2="46.2" y2={HINGE_Y} />
          <path d={`M 27.4 ${HINGE_Y} L 27.4 19.6 Q 27.4 17.3 29.7 17.3 L 34.3 17.3 Q 36.6 17.3 36.6 19.6 L 36.6 ${HINGE_Y}`} />
        </g>
      </svg>
      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </button>
  );
}
