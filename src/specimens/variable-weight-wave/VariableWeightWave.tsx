"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export interface VariableWeightWaveHandle {
  setWaveFocus: (focus: { pos: number; amp?: number; sigma?: number } | null) => void;
  triggerRipple: (origin?: number) => void;
}

export interface VariableWeightWaveProps {
  /** Word or short phrase to animate */
  text?: string;
  /** Resting font weight (requires a variable font supporting this range) */
  minWeight?: number;
  /** Peak wave font weight */
  maxWeight?: number;
  /** Optional CSS font-family override (defaults to inherited sans-serif variable font) */
  fontFamily?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<VariableWeightWaveHandle>;
  className?: string;
}

const HOVER_SIGMA = 1.15;
const RIPPLE_SPEED = 7.5;
const RIPPLE_SIGMA = 0.85;
const RIPPLE_DURATION_MS = 760;

const CHAR_STIFFNESS = 220;
const CHAR_DAMP = 2 * Math.sqrt(CHAR_STIFFNESS) * 0.78;

interface ClickRipple {
  origin: number;
  startTs: number;
}

interface CharSpring {
  intensity: number;
  vel: number;
}

const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;

export function VariableWeightWave({
  text = "Kinetic",
  minWeight = 260,
  maxWeight = 880,
  fontFamily,
  disabled = false,
  style,
  ref,
  className = "",
}: VariableWeightWaveProps) {
  const chars = useMemo(() => Array.from(text), [text]);
  const [reducedMotion, setReducedMotion] = useState(false);

  const wordRef = useRef<HTMLButtonElement | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const springsRef = useRef<CharSpring[]>([]);
  const hoverFocusRef = useRef<number | null>(null);
  const waveFocusRef = useRef<{ pos: number; amp: number; sigma: number } | null>(null);
  const ripplesRef = useRef<ClickRipple[]>([]);
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(false);

  const applyCharStyle = useCallback(
    (el: HTMLSpanElement, intensity: number) => {
      const clamped = clamp(intensity, 0, 1);
      const wght = minWeight + (maxWeight - minWeight) * clamped;
      const pct = (clamped * 100).toFixed(1);
      const liftY = -2.5 * clamped;

      el.style.fontVariationSettings = `"wght" ${wght.toFixed(1)}`;
      el.style.fontWeight = `${Math.round(wght)}`;
      el.style.color = `color-mix(in srgb, var(--wave-peak) ${pct}%, var(--wave-rest))`;
      el.style.transform = `translate(0px, ${liftY.toFixed(2)}px)`;
    },
    [minWeight, maxWeight]
  );

  const syncStaticReduced = useCallback(
    (reduced = reducedRef.current) => {
      const midWeight = Math.round((minWeight + maxWeight) * 0.45);
      for (let i = 0; i < chars.length; i++) {
        const el = charRefs.current[i];
        if (!el) continue;
        if (reduced) {
          el.style.fontVariationSettings = `"wght" ${midWeight}`;
          el.style.fontWeight = `${midWeight}`;
          el.style.color = "var(--wave-peak)";
          el.style.transform = "translate(0px, 0px)";
        } else {
          applyCharStyle(el, springsRef.current[i]?.intensity ?? 0);
        }
      }
    },
    [chars.length, minWeight, maxWeight, applyCharStyle]
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (disabled) {
      hoverFocusRef.current = null;
      wakeRef.current();
    }
  }, [disabled]);

  useLayoutEffect(() => {
    if (springsRef.current.length !== chars.length) {
      springsRef.current = chars.map(() => ({ intensity: 0, vel: 0 }));
      charRefs.current.length = chars.length;
      hoverFocusRef.current = null;
      ripplesRef.current = [];
    }
    syncStaticReduced(reducedMotion);
  }, [chars, reducedMotion, syncStaticReduced]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      hoverFocusRef.current = null;
      waveFocusRef.current = null;
      ripplesRef.current = [];
      for (let i = 0; i < springsRef.current.length; i++) {
        springsRef.current[i].intensity = 0;
        springsRef.current[i].vel = 0;
      }
      syncStaticReduced(true);
    }
  }, [reducedMotion, syncStaticReduced]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) {
        lastTs = 0;
        return;
      }

      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        syncStaticReduced(true);
        lastTs = 0;
        return;
      }

      if (ripplesRef.current.length > 0) {
        ripplesRef.current = ripplesRef.current.filter((r) => now - r.startTs < RIPPLE_DURATION_MS);
      }

      const hoverPos = hoverFocusRef.current;
      const waveFocus = waveFocusRef.current;
      const ripples = ripplesRef.current;
      let anyActive = hoverPos !== null || waveFocus !== null || ripples.length > 0;

      for (let i = 0; i < chars.length; i++) {
        let target = 0;

        if (hoverPos !== null) {
          const d = i - hoverPos;
          target = Math.max(target, Math.exp(-(d * d) / (2 * HOVER_SIGMA * HOVER_SIGMA)));
        } else if (waveFocus !== null && waveFocus.amp > 0.01) {
          const d = i - waveFocus.pos;
          target = Math.max(
            target,
            waveFocus.amp * Math.exp(-(d * d) / (2 * waveFocus.sigma * waveFocus.sigma))
          );
        }

        for (const r of ripples) {
          const elapsedMs = Math.max(0, now - r.startTs);
          const elapsedSec = elapsedMs / 1000;
          const progress = Math.min(1, elapsedMs / RIPPLE_DURATION_MS);
          const radius = elapsedSec * RIPPLE_SPEED;
          const dFromFront = Math.abs(Math.abs(i - r.origin) - radius);
          const envelope = Math.pow(1 - progress, 0.75);
          const val = envelope * Math.exp(-(dFromFront * dFromFront) / (2 * RIPPLE_SIGMA * RIPPLE_SIGMA));
          if (val > target) target = val;
        }

        const sp = springsRef.current[i];
        if (!sp) continue;
        sp.vel += ((target - sp.intensity) * CHAR_STIFFNESS - sp.vel * CHAR_DAMP) * dt;
        sp.intensity += sp.vel * dt;

        const done = Math.abs(target - sp.intensity) < 0.002 && Math.abs(sp.vel) < 0.01;
        if (done) {
          sp.intensity = target;
          sp.vel = 0;
        } else {
          anyActive = true;
        }

        const el = charRefs.current[i];
        if (el) applyCharStyle(el, sp.intensity);
      }

      if (anyActive) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    wakeRef.current = () => {
      if (reducedRef.current || document.hidden || rafId) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTs = 0;
      } else if (!reducedRef.current) {
        wakeRef.current();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    if (reducedMotion) syncStaticReduced(true);
    else wakeRef.current();

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [chars, reducedMotion, applyCharStyle, syncStaticReduced]);

  useImperativeHandle(
    ref,
    () => ({
      setWaveFocus(focus) {
        waveFocusRef.current = focus ? { pos: focus.pos, amp: focus.amp ?? 1, sigma: focus.sigma ?? 1.1 } : null;
        if (!reducedRef.current) wakeRef.current();
      },
      triggerRipple(origin = -0.5) {
        if (reducedRef.current) return;
        ripplesRef.current = [...ripplesRef.current.slice(-3), { origin, startTs: performance.now() }];
        wakeRef.current();
      },
    }),
    []
  );

  const computeLetterPos = (clientX: number): number | null => {
    if (chars.length === 0) return null;
    if (chars.length === 1) return 0;

    const maxIdx = chars.length - 1;
    const centers: { idx: number; cx: number }[] = [];
    for (let i = 0; i < chars.length; i++) {
      const el = charRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) continue;
      centers.push({ idx: i, cx: rect.left + rect.width / 2 });
    }

    if (centers.length === 0) {
      const el = wordRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return null;
      return clamp((clientX - rect.left) / rect.width, 0, 1) * maxIdx;
    }

    if (centers.length === 1 || clientX <= centers[0].cx) return clamp(centers[0].idx, 0, maxIdx);
    const last = centers[centers.length - 1];
    if (clientX >= last.cx) return clamp(last.idx, 0, maxIdx);

    for (let i = 0; i < centers.length - 1; i++) {
      const a = centers[i];
      const b = centers[i + 1];
      if (clientX <= b.cx) {
        const span = b.cx - a.cx;
        if (span <= 0) return clamp(a.idx, 0, maxIdx);
        const t = clamp((clientX - a.cx) / span, 0, 1);
        return clamp(a.idx + (b.idx - a.idx) * t, 0, maxIdx);
      }
    }

    return clamp(last.idx, 0, maxIdx);
  };

  return (
    <button
      ref={wordRef}
      type="button"
      disabled={disabled}
      aria-label={`${text} — interactive variable font weight wave`}
      onPointerMove={(e) => {
        if (disabled || e.pointerType === "touch") return;
        hoverFocusRef.current = computeLetterPos(e.clientX);
        wakeRef.current();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        hoverFocusRef.current = null;
        wakeRef.current();
      }}
      onClick={(e) => {
        if (disabled || reducedRef.current) return;
        e.stopPropagation();
        const origin = e.detail === 0 ? -0.5 : (computeLetterPos(e.clientX) ?? (chars.length - 1) / 2);
        ripplesRef.current = [...ripplesRef.current.slice(-3), { origin, startTs: performance.now() }];
        wakeRef.current();
      }}
      className={`inline-flex items-center justify-center rounded-[12px] px-3 py-2 text-[48px] leading-none tracking-[-0.03em] text-[var(--wave-rest)] select-none [--wave-rest:#737373] [--wave-peak:#141414] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:[--wave-rest:#8C8C8C] dark:[--wave-peak:#FAFAFA] dark:focus-visible:outline-white/40 ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
      style={{
        ...(fontFamily ? { fontFamily } : {}),
        ...style,
      }}
    >
      <span aria-hidden="true" className="inline-flex items-baseline">
        {chars.map((ch, idx) => (
          <span
            key={idx}
            ref={(el) => {
              charRefs.current[idx] = el;
            }}
            className="inline-block"
          >
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </span>
    </button>
  );
}
