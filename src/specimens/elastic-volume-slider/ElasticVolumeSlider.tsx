"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface ElasticVolumeSliderHandle {
  /** Animate or snap the slider value (in `[min, max]`). */
  setValue: (next: number, options?: { snap?: boolean; notify?: boolean }) => void;
  /** Apply rubber-band elastic overscroll stretch in pixels (`< 0` left, `> 0` right). */
  setStretch: (px: number) => void;
  /** Release elastic overscroll so the track springs back to rest. */
  releaseStretch: () => void;
  /** Reset back to `defaultValue` with zero stretch. */
  reset: () => void;
}

export interface ElasticVolumeSliderProps {
  /** Controlled numeric value inside `[min, max]`. */
  value?: number;
  /** Initial uncontrolled value (default `64`). */
  defaultValue?: number;
  /** Minimum value (default `0`). */
  min?: number;
  /** Maximum value (default `100`). */
  max?: number;
  /** Keyboard step increment (default `1`). */
  step?: number;
  /** Fired continuously whenever the value changes. */
  onValueChange?: (value: number) => void;
  /** Fired when a drag gesture releases or keyboard adjustment commits. */
  onValueCommit?: (value: number) => void;
  /** Show the right-side numeric readout with split-contrast clipping (default `true`). */
  showValue?: boolean;
  /** Custom formatter for the right-side readout and `aria-valuetext`. */
  formatValue?: (value: number) => string;
  /** Accessible label for screen readers. */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ElasticVolumeSliderHandle>;
}

const DEFAULT_TRACK_W = 236;
const MAX_STRETCH_PX = 9;

const FILL_SPRING_K = 360;
const FILL_SPRING_DAMP = 2 * Math.sqrt(FILL_SPRING_K) * 0.84;
const FILL_DRAG_K = 740;
const FILL_DRAG_DAMP = 2 * Math.sqrt(FILL_DRAG_K) * 0.92;
const STRETCH_SPRING_K = 520;
const STRETCH_SPRING_DAMP = 2 * Math.sqrt(STRETCH_SPRING_K) * 0.72;
const ICON_SPRING_K = 460;
const ICON_SPRING_DAMP = 2 * Math.sqrt(ICON_SPRING_K) * 0.54;
const WAVE_SPRING_K = 390;
const WAVE_SPRING_DAMP = 2 * Math.sqrt(WAVE_SPRING_K) * 0.7;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  val: number,
  vel: number,
  target: number,
  k: number,
  damp: number,
  dt: number
): [number, number] {
  const nextVel = vel + ((target - val) * k - vel * damp) * dt;
  return [val + nextVel * dt, nextVel];
}

/** Smooth hyperbolic resistance as pointer drags beyond 0% or 100%. */
function elasticPull(overRatio: number): number {
  if (overRatio <= 0) return 0;
  return (1 - Math.exp(-overRatio * 2.2)) * MAX_STRETCH_PX;
}

/** 0 = muted, 1 = low (1..33%), 2 = mid (34..66%), 3 = high (67..100%). */
function volumeTier(norm: number): 0 | 1 | 2 | 3 {
  if (norm <= 0.005) return 0;
  if (norm < 0.34) return 1;
  if (norm < 0.67) return 2;
  return 3;
}

function SpeakerGlyph({
  muteRef,
  wave1Ref,
  wave2Ref,
  wave3Ref,
}: {
  muteRef: React.RefObject<SVGGElement | null>;
  wave1Ref: React.RefObject<SVGPathElement | null>;
  wave2Ref: React.RefObject<SVGPathElement | null>;
  wave3Ref: React.RefObject<SVGPathElement | null>;
}) {
  return (
    <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="none" aria-hidden="true">
      <path
        d="M10.1 6.3 6.2 9.5H3.6a1.1 1.1 0 0 0-1.1 1.1v2.8a1.1 1.1 0 0 0 1.1 1.1h2.6l3.9 3.2a.65.65 0 0 0 1.06-.5V6.8a.65.65 0 0 0-1.06-.5Z"
        fill="currentColor"
      />
      <g
        ref={muteRef}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        style={{ transformOrigin: "16.8px 12px" }}
      >
        <path d="M14.7 9.9 18.9 14.1M18.9 9.9 14.7 14.1" />
      </g>
      <path
        ref={wave1Ref}
        d="M13.04 9.78a3.6 3.6 0 0 1 0 4.44"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        style={{ transformOrigin: "11.5px 12px" }}
      />
      <path
        ref={wave2Ref}
        d="M15.33 7.38a6.9 6.9 0 0 1 0 9.24"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        style={{ transformOrigin: "11.5px 12px" }}
      />
      <path
        ref={wave3Ref}
        d="M17.54 4.91a10.2 10.2 0 0 1 0 14.18"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        style={{ transformOrigin: "11.5px 12px" }}
      />
    </svg>
  );
}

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

  const toNorm = useCallback(
    (v: number) => clamp((v - safeMin) / span, 0, 1),
    [safeMin, span]
  );
  const fromNorm = useCallback(
    (n: number) => clamp(Math.round((safeMin + clamp(n, 0, 1) * span) / step) * step, safeMin, safeMax),
    [safeMin, safeMax, span, step]
  );

  const [internalValue, setInternalValue] = useState(() => clamp(defaultValue, safeMin, safeMax));
  const value = clamp(controlledValue !== undefined ? controlledValue : internalValue, safeMin, safeMax);
  const norm = toNorm(value);

  const [reducedMotion, setReducedMotion] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const darkOverlayRef = useRef<HTMLDivElement | null>(null);
  const baseIconWrapRef = useRef<HTMLSpanElement | null>(null);
  const lightIconWrapRef = useRef<HTMLSpanElement | null>(null);

  const baseMuteRef = useRef<SVGGElement | null>(null);
  const baseWave1Ref = useRef<SVGPathElement | null>(null);
  const baseWave2Ref = useRef<SVGPathElement | null>(null);
  const baseWave3Ref = useRef<SVGPathElement | null>(null);

  const darkMuteRef = useRef<SVGGElement | null>(null);
  const darkWave1Ref = useRef<SVGPathElement | null>(null);
  const darkWave2Ref = useRef<SVGPathElement | null>(null);
  const darkWave3Ref = useRef<SVGPathElement | null>(null);

  const trackWRef = useRef(DEFAULT_TRACK_W);
  const valueRef = useRef(value);
  const normRef = useRef(norm);
  const lastNonZeroRef = useRef(value > safeMin ? value : clamp(defaultValue, safeMin + step, safeMax));
  const prevTierRef = useRef<0 | 1 | 2 | 3>(volumeTier(norm));
  const reducedRef = useRef(false);
  const disabledRef = useRef(disabled);
  const onValueChangeRef = useRef(onValueChange);
  const onValueCommitRef = useRef(onValueCommit);
  const wakeRef = useRef<() => void>(() => {});

  const dragRef = useRef({
    active: false,
    pointerId: -1,
  });

  const initTier = volumeTier(norm);
  const phys = useRef({
    fill: norm,
    fillVel: 0,
    fillTarget: norm,
    // Signed elongation along the active pull direction (>0 stretched, <0 rebound compression)
    stretch: 0,
    stretchVel: 0,
    stretchTarget: 0,
    stretchingExternally: false,
    pullAnchor: "left center" as "left center" | "right center",
    iconScale: 1,
    iconScaleVel: 0,
    mute: initTier === 0 ? 1 : 0,
    muteVel: 0,
    w1: initTier >= 1 ? 1 : 0,
    w1Vel: 0,
    w2: initTier >= 2 ? 1 : 0,
    w2Vel: 0,
    w3: initTier >= 3 ? 1 : 0,
    w3Vel: 0,
  });

  useEffect(() => {
    disabledRef.current = disabled;
    onValueChangeRef.current = onValueChange;
    onValueCommitRef.current = onValueCommit;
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
    const fillClamped = clamp(p.fill, 0, 1);
    const pct = fillClamped * 100;

    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${fillClamped.toFixed(4)})`;
    }
    if (darkOverlayRef.current) {
      darkOverlayRef.current.style.clipPath = `inset(0 ${(100 - pct).toFixed(2)}% 0 0)`;
    }

    if (trackRef.current) {
      const w = Math.max(120, trackWRef.current);
      const sx = clamp(1 + p.stretch / w, 0.97, 1.05);
      const sy = 1 / Math.pow(sx, 0.42);
      trackRef.current.style.transformOrigin = p.pullAnchor;
      trackRef.current.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }

    const dirSign = p.pullAnchor === "right center" ? -1 : 1;
    const nudgeX = clamp(p.stretch * dirSign * 0.16, -1.5, 1.5);
    const iconTransform = `translate(${nudgeX.toFixed(2)}px, 0) scale(${p.iconScale.toFixed(4)})`;
    if (baseIconWrapRef.current) baseIconWrapRef.current.style.transform = iconTransform;
    if (lightIconWrapRef.current) lightIconWrapRef.current.style.transform = iconTransform;

    const applyWave = (
      el: SVGGElement | SVGPathElement | null,
      amount: number,
      shiftScale: number
    ) => {
      if (!el) return;
      const a = clamp(amount, 0, 1.2);
      const op = clamp(a, 0, 1);
      const sc = 0.7 + a * 0.3;
      const tx = (1 - Math.min(a, 1)) * -shiftScale;
      el.style.opacity = op.toFixed(3);
      el.style.transform = `translate(${tx.toFixed(2)}px, 0) scale(${sc.toFixed(3)})`;
    };

    const muteVal = clamp(p.mute, 0, 1.2);
    const applyMute = (el: SVGGElement | null) => {
      if (!el) return;
      el.style.opacity = clamp(muteVal, 0, 1).toFixed(3);
      el.style.transform = `scale(${(0.65 + muteVal * 0.35).toFixed(3)})`;
    };

    applyMute(baseMuteRef.current);
    applyMute(darkMuteRef.current);
    applyWave(baseWave1Ref.current, p.w1, 1.2);
    applyWave(darkWave1Ref.current, p.w1, 1.2);
    applyWave(baseWave2Ref.current, p.w2, 1.6);
    applyWave(darkWave2Ref.current, p.w2, 1.6);
    applyWave(baseWave3Ref.current, p.w3, 2.0);
    applyWave(darkWave3Ref.current, p.w3, 2.0);
  }, []);

  const snapVisualsTo = useCallback(
    (nextNorm: number) => {
      const p = phys.current;
      const tier = volumeTier(nextNorm);
      p.fill = nextNorm;
      p.fillVel = 0;
      p.fillTarget = nextNorm;
      p.stretch = 0;
      p.stretchVel = 0;
      p.stretchTarget = 0;
      p.iconScale = 1;
      p.iconScaleVel = 0;
      p.mute = tier === 0 ? 1 : 0;
      p.muteVel = 0;
      p.w1 = tier >= 1 ? 1 : 0;
      p.w1Vel = 0;
      p.w2 = tier >= 2 ? 1 : 0;
      p.w2Vel = 0;
      p.w3 = tier >= 3 ? 1 : 0;
      p.w3Vel = 0;
      prevTierRef.current = tier;
      paintAll();
    },
    [paintAll]
  );

  const kickIconBounce = useCallback((nextTier: 0 | 1 | 2 | 3) => {
    const prevTier = prevTierRef.current;
    if (nextTier === prevTier) return;
    prevTierRef.current = nextTier;
    if (reducedRef.current) return;
    const p = phys.current;
    // Snappy directional micro-pop on crossing mute / low / mid / high thresholds
    if (nextTier === 0) {
      p.iconScaleVel = clamp(p.iconScaleVel - 2.6, -5, 5);
    } else if (nextTier > prevTier) {
      p.iconScaleVel = clamp(p.iconScaleVel + (nextTier === 3 ? 3.2 : 2.2), -5, 5);
    } else {
      p.iconScaleVel = clamp(p.iconScaleVel - 1.5, -5, 5);
    }
  }, []);

  useLayoutEffect(() => {
    if (trackRef.current && trackRef.current.clientWidth > 0) {
      trackWRef.current = trackRef.current.clientWidth;
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) trackWRef.current = w;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapVisualsTo(normRef.current);
    }
  }, [reducedMotion, snapVisualsTo]);

  useEffect(() => {
    valueRef.current = value;
    normRef.current = norm;
    if (value > safeMin) lastNonZeroRef.current = value;

    const p = phys.current;
    p.fillTarget = norm;
    kickIconBounce(volumeTier(norm));
    if (reducedRef.current) {
      snapVisualsTo(norm);
    } else {
      wakeRef.current();
    }
  }, [value, norm, safeMin, kickIconBounce, snapVisualsTo]);

  useEffect(() => {
    if (!disabled) return;
    const d = dragRef.current;
    if (d.active) {
      try {
        if (trackRef.current?.hasPointerCapture(d.pointerId)) {
          trackRef.current.releasePointerCapture(d.pointerId);
        }
      } catch {}
      d.active = false;
      d.pointerId = -1;
    }
    const p = phys.current;
    p.stretchingExternally = false;
    p.stretchTarget = 0;
    if (reducedRef.current) snapVisualsTo(normRef.current);
    else wakeRef.current();
  }, [disabled, snapVisualsTo]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        snapVisualsTo(normRef.current);
        lastTs = 0;
        return;
      }

      const activeDrag = dragRef.current.active || p.stretchingExternally;
      const fk = activeDrag ? FILL_DRAG_K : FILL_SPRING_K;
      const fd = activeDrag ? FILL_DRAG_DAMP : FILL_SPRING_DAMP;
      let moving = false;

      [p.fill, p.fillVel] = stepSpring(p.fill, p.fillVel, p.fillTarget, fk, fd, dt);
      if (Math.abs(p.fillTarget - p.fill) < 0.0008 && Math.abs(p.fillVel) < 0.006) {
        p.fill = p.fillTarget;
        p.fillVel = 0;
      } else {
        moving = true;
      }

      [p.stretch, p.stretchVel] = stepSpring(
        p.stretch,
        p.stretchVel,
        p.stretchTarget,
        STRETCH_SPRING_K,
        STRETCH_SPRING_DAMP,
        dt
      );
      if (Math.abs(p.stretchTarget - p.stretch) < 0.06 && Math.abs(p.stretchVel) < 0.5) {
        p.stretch = p.stretchTarget;
        p.stretchVel = 0;
      } else {
        moving = true;
      }

      [p.iconScale, p.iconScaleVel] = stepSpring(
        p.iconScale,
        p.iconScaleVel,
        1,
        ICON_SPRING_K,
        ICON_SPRING_DAMP,
        dt
      );
      if (Math.abs(1 - p.iconScale) < 0.001 && Math.abs(p.iconScaleVel) < 0.01) {
        p.iconScale = 1;
        p.iconScaleVel = 0;
      } else {
        moving = true;
      }

      const tier = volumeTier(p.fillTarget);
      const stepPart = (
        val: number,
        vel: number,
        target: number
      ): [number, number] => {
        const [nv, nvel] = stepSpring(val, vel, target, WAVE_SPRING_K, WAVE_SPRING_DAMP, dt);
        if (Math.abs(target - nv) < 0.005 && Math.abs(nvel) < 0.03) return [target, 0];
        moving = true;
        return [nv, nvel];
      };

      [p.mute, p.muteVel] = stepPart(p.mute, p.muteVel, tier === 0 ? 1 : 0);
      [p.w1, p.w1Vel] = stepPart(p.w1, p.w1Vel, tier >= 1 ? 1 : 0);
      [p.w2, p.w2Vel] = stepPart(p.w2, p.w2Vel, tier >= 2 ? 1 : 0);
      [p.w3, p.w3Vel] = stepPart(p.w3, p.w3Vel, tier >= 3 ? 1 : 0);

      paintAll();

      if (moving) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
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
    };
  }, [paintAll, snapVisualsTo]);

  const commitValue = useCallback(
    (nextVal: number, notify = true, commit = false) => {
      const clamped = clamp(nextVal, safeMin, safeMax);
      const nextNorm = toNorm(clamped);
      valueRef.current = clamped;
      normRef.current = nextNorm;
      if (clamped > safeMin) lastNonZeroRef.current = clamped;

      if (controlledValue === undefined) setInternalValue(clamped);
      if (notify) onValueChangeRef.current?.(clamped);
      if (commit) onValueCommitRef.current?.(clamped);

      phys.current.fillTarget = nextNorm;
      kickIconBounce(volumeTier(nextNorm));
      if (reducedRef.current) {
        snapVisualsTo(nextNorm);
      } else {
        wakeRef.current();
      }
    },
    [controlledValue, safeMin, safeMax, toNorm, kickIconBounce, snapVisualsTo]
  );

  useImperativeHandle(
    ref,
    () => ({
      setValue: (next, options) => {
        const clamped = clamp(next, safeMin, safeMax);
        const nextNorm = toNorm(clamped);
        valueRef.current = clamped;
        normRef.current = nextNorm;
        if (clamped > safeMin) lastNonZeroRef.current = clamped;
        if (controlledValue === undefined) setInternalValue(clamped);
        if (options?.notify) onValueChangeRef.current?.(clamped);
        phys.current.fillTarget = nextNorm;
        kickIconBounce(volumeTier(nextNorm));
        if (options?.snap || reducedRef.current) snapVisualsTo(nextNorm);
        else wakeRef.current();
      },
      setStretch: (px: number) => {
        if (reducedRef.current) return;
        const p = phys.current;
        p.stretchingExternally = true;
        if (px < -0.01) p.pullAnchor = "right center";
        else if (px > 0.01) p.pullAnchor = "left center";
        p.stretchTarget = clamp(Math.abs(px), 0, MAX_STRETCH_PX);
        wakeRef.current();
      },
      releaseStretch: () => {
        const p = phys.current;
        p.stretchingExternally = false;
        p.stretchTarget = 0;
        if (reducedRef.current) {
          p.stretch = 0;
          p.stretchVel = 0;
          paintAll();
        } else {
          wakeRef.current();
        }
      },
      reset: () => {
        const p = phys.current;
        p.stretchingExternally = false;
        p.stretchTarget = 0;
        const def = clamp(defaultValue, safeMin, safeMax);
        const defNorm = toNorm(def);
        valueRef.current = def;
        normRef.current = defNorm;
        if (controlledValue === undefined) setInternalValue(def);
        snapVisualsTo(defNorm);
      },
    }),
    [controlledValue, defaultValue, safeMin, safeMax, toNorm, kickIconBounce, snapVisualsTo, paintAll]
  );

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;

      // Measure relative to unscaled base width around current anchored edge so overscroll feels linear
      const p = phys.current;
      const baseW = trackWRef.current || rect.width;
      const originX = p.pullAnchor === "right center" ? rect.right - baseW : rect.left;
      const raw = (clientX - originX) / baseW;
      const nextNorm = clamp(raw, 0, 1);

      if (raw < 0) {
        p.pullAnchor = "right center";
        p.stretchTarget = reducedRef.current ? 0 : elasticPull(-raw);
      } else if (raw > 1) {
        p.pullAnchor = "left center";
        p.stretchTarget = reducedRef.current ? 0 : elasticPull(raw - 1);
      } else {
        p.stretchTarget = 0;
      }

      const quantized = fromNorm(nextNorm);
      if (quantized !== valueRef.current) {
        commitValue(quantized, true, false);
      } else {
        p.fillTarget = nextNorm;
        wakeRef.current();
      }
    },
    [fromNorm, commitValue]
  );

  const endPointerDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    d.active = false;
    d.pointerId = -1;
    phys.current.stretchTarget = 0;
    onValueCommitRef.current?.(valueRef.current);
    wakeRef.current();
  }, []);

  const formatted = formatValue(value);

  return (
    <div
      ref={trackRef}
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
        if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        dragRef.current = { active: true, pointerId: e.pointerId };
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d.active || d.pointerId !== e.pointerId) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={endPointerDrag}
      onPointerCancel={endPointerDrag}
      onKeyDown={(e) => {
        if (disabledRef.current) return;
        const mult = e.shiftKey ? 5 : 1;
        let next: number | null = null;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") next = valueRef.current + step * mult;
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = valueRef.current - step * mult;
        else if (e.key === "PageUp") next = valueRef.current + step * 10;
        else if (e.key === "PageDown") next = valueRef.current - step * 10;
        else if (e.key === "Home") next = safeMin;
        else if (e.key === "End") next = safeMax;
        else if (e.key === "m" || e.key === "M") {
          next = valueRef.current > safeMin ? safeMin : lastNonZeroRef.current;
        }
        if (next === null) return;
        e.preventDefault();
        e.stopPropagation();
        const clamped = clamp(next, safeMin, safeMax);
        commitValue(clamped, true, true);
        if (!reducedRef.current) {
          if (next < safeMin) {
            phys.current.pullAnchor = "right center";
            phys.current.stretchVel = clamp(phys.current.stretchVel + 95, -150, 150);
            wakeRef.current();
          } else if (next > safeMax) {
            phys.current.pullAnchor = "left center";
            phys.current.stretchVel = clamp(phys.current.stretchVel + 95, -150, 150);
            wakeRef.current();
          }
        }
      }}
      className={`relative h-[54px] w-[236px] max-w-full overflow-hidden rounded-[18px] bg-[#EBEBEB] select-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:bg-[#1F1F1F] dark:focus-visible:outline-white/55 ${
        disabled ? "pointer-events-none" : "cursor-ew-resize active:cursor-grabbing"
      } ${className}`}
      style={{ touchAction: "none" }}
    >
      {/* Pure-flat high-contrast fill */}
      <div
        ref={fillRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-left bg-[#141414] dark:bg-[#F2F2F2]"
      />

      {/* Base layer (visible over the track surface) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-[16px] text-[#666666] dark:text-[#A3A3A3]"
      >
        <span ref={baseIconWrapRef} className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center">
          <SpeakerGlyph
            muteRef={baseMuteRef}
            wave1Ref={baseWave1Ref}
            wave2Ref={baseWave2Ref}
            wave3Ref={baseWave3Ref}
          />
        </span>
        {showValue ? (
          <span className="text-[13px] leading-none font-medium tracking-[-0.015em] tabular-nums">
            {formatted}
          </span>
        ) : null}
      </div>

      {/* Inverted ink layer clipped strictly to the live fill edge for razor-sharp contrast slicing */}
      <div
        ref={darkOverlayRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-[16px] text-[#FFFFFF] dark:text-[#141414]"
      >
        <span ref={lightIconWrapRef} className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center">
          <SpeakerGlyph
            muteRef={darkMuteRef}
            wave1Ref={darkWave1Ref}
            wave2Ref={darkWave2Ref}
            wave3Ref={darkWave3Ref}
          />
        </span>
        {showValue ? (
          <span className="text-[13px] leading-none font-medium tracking-[-0.015em] tabular-nums">
            {formatted}
          </span>
        ) : null}
      </div>
    </div>
  );
}
