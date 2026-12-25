"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface ElasticVolumeSliderHandle {
  setValue: (next: number, options?: { snap?: boolean; notify?: boolean }) => void;
  setStretch: (px: number) => void;
  releaseStretch: () => void;
  reset: () => void;
}

export interface ElasticVolumeSliderProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  onValueChange?: (value: number) => void;
  onValueCommit?: (value: number) => void;
  showValue?: boolean;
  formatValue?: (value: number) => string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ElasticVolumeSliderHandle>;
}

const DEFAULT_TRACK_W = 236, MAX_STRETCH_PX = 9;
const FILL_K = 360, FILL_DAMP = 2 * Math.sqrt(FILL_K) * 0.84;
const DRAG_K = 740, DRAG_DAMP = 2 * Math.sqrt(DRAG_K) * 0.92;
const STRETCH_K = 520, STRETCH_DAMP = 2 * Math.sqrt(STRETCH_K) * 0.72;
const ICON_K = 460, ICON_DAMP = 2 * Math.sqrt(ICON_K) * 0.54;
const WAVE_K = 390, WAVE_DAMP = 2 * Math.sqrt(WAVE_K) * 0.7;

const WAVE_PATHS = [
  "M13.04 9.78a3.6 3.6 0 0 1 0 4.44",
  "M15.33 7.38a6.9 6.9 0 0 1 0 9.24",
  "M17.54 4.91a10.2 10.2 0 0 1 0 14.18",
] as const;
const WAVE_SHIFTS = [1.2, 1.6, 2.0] as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stepDt = (now: number, last: number) => (last ? Math.min(0.032, (now - last) / 1000) : 0.016);
const stepSpring = (v: number, vel: number, t: number, k: number, c: number, dt: number): [number, number] => {
  const nv = vel + ((t - v) * k - vel * c) * dt;
  return [v + nv * dt, nv];
};
const elasticPull = (over: number) => (over <= 0 ? 0 : (1 - Math.exp(-over * 2.2)) * MAX_STRETCH_PX);
const volumeTier = (n: number): 0 | 1 | 2 | 3 => (n <= 0.005 ? 0 : n < 0.34 ? 1 : n < 0.67 ? 2 : 3);
const defaultFormat = (v: number) => `${Math.round(v)}%`;

export function ElasticVolumeSlider({
  value: controlledValue,
  defaultValue = 64,
  min = 0,
  max = 100,
  step = 1,
  onValueChange,
  onValueCommit,
  showValue = true,
  formatValue = defaultFormat,
  ariaLabel = "Volume",
  disabled = false,
  className = "",
  ref,
}: ElasticVolumeSliderProps) {
  const safeMin = min;
  const safeMax = max > min ? max : min + 100;
  const span = safeMax - safeMin;

  const toNorm = useCallback((v: number) => clamp((v - safeMin) / span, 0, 1), [safeMin, span]);
  const fromNorm = useCallback(
    (n: number) => clamp(Math.round((safeMin + clamp(n, 0, 1) * span) / step) * step, safeMin, safeMax),
    [safeMin, safeMax, span, step]
  );

  const [internalValue, setInternalValue] = useState(() => clamp(defaultValue, safeMin, safeMax));
  const value = clamp(controlledValue !== undefined ? controlledValue : internalValue, safeMin, safeMax);
  const norm = toNorm(value);
  const [reducedMotion, setReducedMotion] = useState(false);

  const domRef = useRef({
    track: null as HTMLDivElement | null,
    fill: null as HTMLDivElement | null,
    overlay: null as HTMLDivElement | null,
    iconWraps: [null, null] as Array<HTMLSpanElement | null>,
    mutes: [null, null] as Array<SVGGElement | null>,
    waves: [
      [null, null, null],
      [null, null, null],
    ] as Array<Array<SVGPathElement | null>>,
  });

  const stateRef = useRef({
    trackW: DEFAULT_TRACK_W,
    value,
    norm,
    lastNonZero: value > safeMin ? value : clamp(defaultValue, safeMin + step, safeMax),
    prevTier: volumeTier(norm) as 0 | 1 | 2 | 3,
    reduced: false,
    disabled,
    onValueChange,
    onValueCommit,
    wake: () => {},
  });
  const dragRef = useRef({ active: false, pointerId: -1 });

  const initTier = volumeTier(norm);
  const phys = useRef({
    fill: norm, fillVel: 0, fillTarget: norm,
    stretch: 0, stretchVel: 0, stretchTarget: 0, stretchingExternally: false,
    pullAnchor: "left center" as "left center" | "right center",
    iconScale: 1, iconScaleVel: 0,
    mute: initTier === 0 ? 1 : 0, muteVel: 0,
    w: [initTier >= 1 ? 1 : 0, initTier >= 2 ? 1 : 0, initTier >= 3 ? 1 : 0] as [number, number, number],
    wVel: [0, 0, 0] as [number, number, number],
  });

  useEffect(() => {
    Object.assign(stateRef.current, { disabled, onValueChange, onValueCommit });
  }, [disabled, onValueChange, onValueCommit]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintAll = useCallback(() => {
    const p = phys.current;
    const d = domRef.current;
    const fill = clamp(p.fill, 0, 1);

    if (d.fill) d.fill.style.transform = `scaleX(${fill.toFixed(4)})`;
    if (d.overlay) d.overlay.style.clipPath = `inset(0 ${(100 - fill * 100).toFixed(2)}% 0 0)`;

    if (d.track) {
      const sx = clamp(1 + p.stretch / Math.max(120, stateRef.current.trackW), 0.97, 1.05);
      d.track.style.transformOrigin = p.pullAnchor;
      d.track.style.transform = `scale(${sx.toFixed(4)}, ${(1 / Math.pow(sx, 0.42)).toFixed(4)})`;
    }

    const nudgeX = clamp(p.stretch * (p.pullAnchor === "right center" ? -1 : 1) * 0.16, -1.5, 1.5);
    const iconT = `translate(${nudgeX.toFixed(2)}px, 0) scale(${p.iconScale.toFixed(4)})`;
    const muteVal = clamp(p.mute, 0, 1.2);
    const muteOp = clamp(muteVal, 0, 1).toFixed(3);
    const muteT = `scale(${(0.65 + muteVal * 0.35).toFixed(3)})`;

    for (let layer = 0; layer < 2; layer++) {
      const wrap = d.iconWraps[layer];
      if (wrap) wrap.style.transform = iconT;
      const mEl = d.mutes[layer];
      if (mEl) { mEl.style.opacity = muteOp; mEl.style.transform = muteT; }
      for (let i = 0; i < 3; i++) {
        const wEl = d.waves[layer][i];
        if (!wEl) continue;
        const a = clamp(p.w[i], 0, 1.2);
        wEl.style.opacity = clamp(a, 0, 1).toFixed(3);
        wEl.style.transform = `translate(${((1 - Math.min(a, 1)) * -WAVE_SHIFTS[i]).toFixed(2)}px, 0) scale(${(0.7 + a * 0.3).toFixed(3)})`;
      }
    }
  }, []);

  const snapVisualsTo = useCallback((nextNorm: number) => {
    const p = phys.current;
    const tier = volumeTier(nextNorm);
    p.fill = p.fillTarget = nextNorm; p.fillVel = 0;
    p.stretch = p.stretchTarget = p.stretchVel = 0;
    p.iconScale = 1; p.iconScaleVel = 0;
    p.mute = tier === 0 ? 1 : 0; p.muteVel = 0;
    p.w = [tier >= 1 ? 1 : 0, tier >= 2 ? 1 : 0, tier >= 3 ? 1 : 0];
    p.wVel = [0, 0, 0];
    stateRef.current.prevTier = tier;
    paintAll();
  }, [paintAll]);

  const kickIconBounce = useCallback((nextTier: 0 | 1 | 2 | 3) => {
    const prev = stateRef.current.prevTier;
    if (nextTier === prev) return;
    stateRef.current.prevTier = nextTier;
    if (stateRef.current.reduced) return;
    const delta = nextTier === 0 ? -2.6 : nextTier > prev ? (nextTier === 3 ? 3.2 : 2.2) : -1.5;
    phys.current.iconScaleVel = clamp(phys.current.iconScaleVel + delta, -5, 5);
  }, []);

  useLayoutEffect(() => {
    if (domRef.current.track && domRef.current.track.clientWidth > 0) {
      stateRef.current.trackW = domRef.current.track.clientWidth;
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = domRef.current.track;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) stateRef.current.trackW = w;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    stateRef.current.reduced = reducedMotion;
    if (reducedMotion) snapVisualsTo(stateRef.current.norm);
  }, [reducedMotion, snapVisualsTo]);

  useEffect(() => {
    const s = stateRef.current;
    s.value = value; s.norm = norm;
    if (value > safeMin) s.lastNonZero = value;
    phys.current.fillTarget = norm;
    kickIconBounce(volumeTier(norm));
    if (s.reduced) snapVisualsTo(norm);
    else s.wake();
  }, [value, norm, safeMin, kickIconBounce, snapVisualsTo]);

  useEffect(() => {
    if (!disabled) return;
    const d = dragRef.current;
    if (d.active) {
      try { if (domRef.current.track?.hasPointerCapture(d.pointerId)) domRef.current.track.releasePointerCapture(d.pointerId); } catch {}
      d.active = false; d.pointerId = -1;
    }
    phys.current.stretchingExternally = false;
    phys.current.stretchTarget = 0;
    if (stateRef.current.reduced) snapVisualsTo(stateRef.current.norm);
    else stateRef.current.wake();
  }, [disabled, snapVisualsTo]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      if (stateRef.current.reduced) { snapVisualsTo(stateRef.current.norm); lastTs = 0; return; }

      const p = phys.current;
      const activeDrag = dragRef.current.active || p.stretchingExternally;
      let moving = false;

      const step = (v: number, vel: number, t: number, k: number, damp: number, pe: number, ve: number): [number, number] => {
        const [nv, nvel] = stepSpring(v, vel, t, k, damp, dt);
        if (Math.abs(t - nv) < pe && Math.abs(nvel) < ve) return [t, 0];
        moving = true;
        return [nv, nvel];
      };

      [p.fill, p.fillVel] = step(p.fill, p.fillVel, p.fillTarget, activeDrag ? DRAG_K : FILL_K, activeDrag ? DRAG_DAMP : FILL_DAMP, 0.0008, 0.006);
      [p.stretch, p.stretchVel] = step(p.stretch, p.stretchVel, p.stretchTarget, STRETCH_K, STRETCH_DAMP, 0.06, 0.5);
      [p.iconScale, p.iconScaleVel] = step(p.iconScale, p.iconScaleVel, 1, ICON_K, ICON_DAMP, 0.001, 0.01);

      const tier = volumeTier(p.fillTarget);
      [p.mute, p.muteVel] = step(p.mute, p.muteVel, tier === 0 ? 1 : 0, WAVE_K, WAVE_DAMP, 0.005, 0.03);
      for (let i = 0; i < 3; i++) {
        [p.w[i], p.wVel[i]] = step(p.w[i], p.wVel[i], tier >= i + 1 ? 1 : 0, WAVE_K, WAVE_DAMP, 0.005, 0.03);
      }

      paintAll();
      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const sr = stateRef.current;
    sr.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); }
    };
    return () => { sr.wake = () => {}; if (rafId) window.cancelAnimationFrame(rafId); };
  }, [paintAll, snapVisualsTo]);

  const applyValue = useCallback((nextVal: number, notify: boolean, commit: boolean, snap = false) => {
    const clamped = clamp(nextVal, safeMin, safeMax);
    const nextNorm = toNorm(clamped);
    const s = stateRef.current;
    s.value = clamped; s.norm = nextNorm;
    if (clamped > safeMin) s.lastNonZero = clamped;
    if (controlledValue === undefined) setInternalValue(clamped);
    if (notify) s.onValueChange?.(clamped);
    if (commit) s.onValueCommit?.(clamped);
    phys.current.fillTarget = nextNorm;
    kickIconBounce(volumeTier(nextNorm));
    if (snap || s.reduced) snapVisualsTo(nextNorm);
    else s.wake();
  }, [controlledValue, safeMin, safeMax, toNorm, kickIconBounce, snapVisualsTo]);

  useImperativeHandle(
    ref,
    () => ({
      setValue: (next, opts) => applyValue(next, Boolean(opts?.notify), false, Boolean(opts?.snap)),
      setStretch: (px) => {
        if (stateRef.current.reduced) return;
        const p = phys.current;
        p.stretchingExternally = true;
        if (px < -0.01) p.pullAnchor = "right center";
        else if (px > 0.01) p.pullAnchor = "left center";
        p.stretchTarget = clamp(Math.abs(px), 0, MAX_STRETCH_PX);
        stateRef.current.wake();
      },
      releaseStretch: () => {
        const p = phys.current;
        p.stretchingExternally = false; p.stretchTarget = 0;
        if (stateRef.current.reduced) { p.stretch = 0; p.stretchVel = 0; paintAll(); }
        else stateRef.current.wake();
      },
      reset: () => {
        phys.current.stretchingExternally = false; phys.current.stretchTarget = 0;
        applyValue(defaultValue, false, false, true);
      },
    }),
    [applyValue, defaultValue, paintAll]
  );

  const updateFromClientX = useCallback((clientX: number) => {
    const el = domRef.current.track;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;

    const p = phys.current;
    const baseW = stateRef.current.trackW || rect.width;
    const originX = p.pullAnchor === "right center" ? rect.right - baseW : rect.left;
    const raw = (clientX - originX) / baseW;
    const nextNorm = clamp(raw, 0, 1);

    if (raw < 0) { p.pullAnchor = "right center"; p.stretchTarget = stateRef.current.reduced ? 0 : elasticPull(-raw); }
    else if (raw > 1) { p.pullAnchor = "left center"; p.stretchTarget = stateRef.current.reduced ? 0 : elasticPull(raw - 1); }
    else p.stretchTarget = 0;

    const quantized = fromNorm(nextNorm);
    if (quantized !== stateRef.current.value) applyValue(quantized, true, false);
    else { p.fillTarget = nextNorm; stateRef.current.wake(); }
  }, [fromNorm, applyValue]);

  const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    d.active = false; d.pointerId = -1;
    phys.current.stretchTarget = 0;
    stateRef.current.onValueCommit?.(stateRef.current.value);
    stateRef.current.wake();
  }, []);

  const formatted = formatValue(value);

  return (
    <div
      ref={(el) => { domRef.current.track = el; }}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={safeMin}
      aria-valuemax={safeMax}
      aria-valuenow={value}
      aria-valuetext={formatted}
      aria-disabled={disabled || undefined}
      data-testid="elastic-volume-slider"
      data-value={value}
      onPointerDown={(e) => {
        if (stateRef.current.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        dragRef.current = { active: true, pointerId: e.pointerId };
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (d.active && d.pointerId === e.pointerId) updateFromClientX(e.clientX);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={(e) => {
        const s = stateRef.current;
        if (s.disabled) return;
        const mult = e.shiftKey ? 5 : 1;
        let next: number | null = null;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") next = s.value + step * mult;
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = s.value - step * mult;
        else if (e.key === "PageUp") next = s.value + step * 10;
        else if (e.key === "PageDown") next = s.value - step * 10;
        else if (e.key === "Home") next = safeMin;
        else if (e.key === "End") next = safeMax;
        else if (e.key === "m" || e.key === "M") next = s.value > safeMin ? safeMin : s.lastNonZero;
        if (next === null) return;
        e.preventDefault(); e.stopPropagation();
        applyValue(next, true, true);
        if (!s.reduced && (next < safeMin || next > safeMax)) {
          phys.current.pullAnchor = next < safeMin ? "right center" : "left center";
          phys.current.stretchVel = clamp(phys.current.stretchVel + 95, -150, 150);
          s.wake();
        }
      }}
      className={`relative h-[54px] w-[236px] max-w-full overflow-hidden rounded-[18px] bg-[#EBEBEB] select-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:bg-[#1F1F1F] dark:focus-visible:outline-white/55 ${disabled ? "pointer-events-none" : "cursor-ew-resize active:cursor-grabbing"} ${className}`}
      style={{ touchAction: "none" }}
    >
      <div ref={(el) => { domRef.current.fill = el; }} aria-hidden="true" className="pointer-events-none absolute inset-0 origin-left bg-[#141414] dark:bg-[#F2F2F2]" />

      {([0, 1] as const).map((layer) => (
        <div
          key={layer}
          ref={layer === 1 ? (el) => { domRef.current.overlay = el; } : undefined}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 flex items-center justify-between px-[16px] ${layer === 0 ? "text-[#666666] dark:text-[#A3A3A3]" : "text-[#FFFFFF] dark:text-[#141414]"}`}
        >
          <span ref={(el) => { domRef.current.iconWraps[layer] = el; }} className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center">
            <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" aria-hidden="true">
              <path d="M10.1 6.3 6.2 9.5H3.6a1.1 1.1 0 0 0-1.1 1.1v2.8a1.1 1.1 0 0 0 1.1 1.1h2.6l3.9 3.2a.65.65 0 0 0 1.06-.5V6.8a.65.65 0 0 0-1.06-.5Z" fill="currentColor" />
              <g ref={(el) => { domRef.current.mutes[layer] = el; }} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" style={{ transformOrigin: "16.8px 12px" }}>
                <path d="M14.7 9.9 18.9 14.1M18.9 9.9 14.7 14.1" />
              </g>
              {WAVE_PATHS.map((d, i) => (
                <path key={i} ref={(el) => { domRef.current.waves[layer][i] = el; }} d={d} stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" style={{ transformOrigin: "11.5px 12px" }} />
              ))}
            </svg>
          </span>
          {showValue && <span className="text-[13px] leading-none font-medium tracking-[-0.015em] tabular-nums">{formatted}</span>}
        </div>
      ))}
    </div>
  );
}
