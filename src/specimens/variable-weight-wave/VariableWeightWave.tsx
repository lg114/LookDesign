"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";

export interface VariableWeightWaveHandle {
  setWaveFocus: (focus: { pos: number; amp?: number; sigma?: number } | null) => void;
  triggerRipple: (origin?: number) => void;
}

export interface VariableWeightWaveProps {
  text?: string;
  minWeight?: number;
  maxWeight?: number;
  fontFamily?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<VariableWeightWaveHandle>;
  className?: string;
}

const HOVER_SIGMA = 1.15, RIPPLE_SPEED = 7.5, RIPPLE_SIGMA = 0.85, RIPPLE_MS = 760;
const CHAR_K = 220, CHAR_DAMP = 2 * Math.sqrt(CHAR_K) * 0.78;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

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

  const domRef = useRef({ word: null as HTMLButtonElement | null, chars: [] as Array<HTMLSpanElement | null> });
  const stRef = useRef({
    springs: [] as Array<{ intensity: number; vel: number }>,
    hoverFocus: null as number | null,
    waveFocus: null as { pos: number; amp: number; sigma: number } | null,
    ripples: [] as Array<{ origin: number; startTs: number }>,
    wake: () => {},
    reduced: false,
  });

  const applyCharStyle = useCallback((el: HTMLSpanElement, intensity: number) => {
    const c = clamp(intensity, 0, 1);
    const wght = minWeight + (maxWeight - minWeight) * c;
    el.style.fontVariationSettings = `"wght" ${wght.toFixed(1)}`;
    el.style.fontWeight = `${Math.round(wght)}`;
    el.style.color = `color-mix(in srgb, var(--wave-peak) ${(c * 100).toFixed(1)}%, var(--wave-rest))`;
    el.style.transform = `translate(0px, ${(-2.5 * c).toFixed(2)}px)`;
  }, [minWeight, maxWeight]);

  const syncStatic = useCallback((reduced = stRef.current.reduced) => {
    const midWeight = Math.round((minWeight + maxWeight) * 0.45);
    for (let i = 0; i < chars.length; i++) {
      const el = domRef.current.chars[i];
      if (!el) continue;
      if (reduced) {
        el.style.fontVariationSettings = `"wght" ${midWeight}`;
        el.style.fontWeight = `${midWeight}`;
        el.style.color = "var(--wave-peak)";
        el.style.transform = "translate(0px, 0px)";
      } else applyCharStyle(el, stRef.current.springs[i]?.intensity ?? 0);
    }
  }, [chars.length, minWeight, maxWeight, applyCharStyle]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync(); mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => { if (disabled) { stRef.current.hoverFocus = null; stRef.current.wake(); } }, [disabled]);

  useLayoutEffect(() => {
    const st = stRef.current;
    if (st.springs.length !== chars.length) {
      st.springs = chars.map(() => ({ intensity: 0, vel: 0 }));
      domRef.current.chars.length = chars.length;
      st.hoverFocus = null; st.ripples = [];
    }
    syncStatic(reducedMotion);
  }, [chars, reducedMotion, syncStatic]);

  useEffect(() => {
    const st = stRef.current;
    st.reduced = reducedMotion;
    if (!reducedMotion) return;
    st.hoverFocus = st.waveFocus = null; st.ripples = [];
    st.springs.forEach((sp) => { sp.intensity = 0; sp.vel = 0; });
    syncStatic(true);
  }, [reducedMotion, syncStatic]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const st = stRef.current;

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden) { lastTs = 0; return; }
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      if (st.reduced) { syncStatic(true); lastTs = 0; return; }

      if (st.ripples.length > 0) st.ripples = st.ripples.filter((r) => now - r.startTs < RIPPLE_MS);
      const { hoverFocus, waveFocus, ripples } = st;
      let anyActive = hoverFocus !== null || waveFocus !== null || ripples.length > 0;

      for (let i = 0; i < chars.length; i++) {
        let target = 0;
        if (hoverFocus !== null) {
          const d = i - hoverFocus;
          target = Math.exp(-(d * d) / (2 * HOVER_SIGMA * HOVER_SIGMA));
        } else if (waveFocus && waveFocus.amp > 0.01) {
          const d = i - waveFocus.pos;
          target = waveFocus.amp * Math.exp(-(d * d) / (2 * waveFocus.sigma * waveFocus.sigma));
        }
        for (const r of ripples) {
          const elapsed = Math.max(0, now - r.startTs);
          const dFront = Math.abs(Math.abs(i - r.origin) - (elapsed / 1000) * RIPPLE_SPEED);
          const val = Math.pow(1 - Math.min(1, elapsed / RIPPLE_MS), 0.75) * Math.exp(-(dFront * dFront) / (2 * RIPPLE_SIGMA * RIPPLE_SIGMA));
          if (val > target) target = val;
        }

        const sp = st.springs[i];
        if (!sp) continue;
        sp.vel += ((target - sp.intensity) * CHAR_K - sp.vel * CHAR_DAMP) * dt;
        sp.intensity += sp.vel * dt;
        if (Math.abs(target - sp.intensity) < 0.002 && Math.abs(sp.vel) < 0.01) { sp.intensity = target; sp.vel = 0; }
        else anyActive = true;

        const el = domRef.current.chars[i];
        if (el) applyCharStyle(el, sp.intensity);
      }

      if (anyActive) rafId = requestAnimationFrame(tick); else lastTs = 0;
    };

    st.wake = () => { if (!st.reduced && !document.hidden && !rafId) { lastTs = 0; rafId = requestAnimationFrame(tick); } };
    const onVisibility = () => {
      if (document.hidden) { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } lastTs = 0; }
      else if (!st.reduced) st.wake();
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (reducedMotion) syncStatic(true); else st.wake();
    return () => { document.removeEventListener("visibilitychange", onVisibility); st.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [chars, reducedMotion, applyCharStyle, syncStatic]);

  useImperativeHandle(ref, () => ({
    setWaveFocus: (focus) => {
      stRef.current.waveFocus = focus ? { pos: focus.pos, amp: focus.amp ?? 1, sigma: focus.sigma ?? 1.1 } : null;
      if (!stRef.current.reduced) stRef.current.wake();
    },
    triggerRipple: (origin = -0.5) => {
      if (stRef.current.reduced) return;
      stRef.current.ripples = [...stRef.current.ripples.slice(-3), { origin, startTs: performance.now() }];
      stRef.current.wake();
    },
  }), []);

  const computeLetterPos = (clientX: number): number | null => {
    if (chars.length <= 1) return chars.length === 1 ? 0 : null;
    const maxIdx = chars.length - 1;
    const centers: { idx: number; cx: number }[] = [];
    for (let i = 0; i < chars.length; i++) {
      const r = domRef.current.chars[i]?.getBoundingClientRect();
      if (r && r.width > 0) centers.push({ idx: i, cx: r.left + r.width / 2 });
    }
    if (centers.length === 0) {
      const r = domRef.current.word?.getBoundingClientRect();
      return r && r.width > 0 ? clamp((clientX - r.left) / r.width, 0, 1) * maxIdx : null;
    }
    if (centers.length === 1 || clientX <= centers[0].cx) return clamp(centers[0].idx, 0, maxIdx);
    const last = centers[centers.length - 1];
    if (clientX >= last.cx) return clamp(last.idx, 0, maxIdx);

    for (let i = 0; i < centers.length - 1; i++) {
      const a = centers[i], b = centers[i + 1];
      if (clientX <= b.cx) {
        const span = b.cx - a.cx;
        return span <= 0 ? clamp(a.idx, 0, maxIdx) : clamp(a.idx + (b.idx - a.idx) * clamp((clientX - a.cx) / span, 0, 1), 0, maxIdx);
      }
    }
    return clamp(last.idx, 0, maxIdx);
  };

  return (
    <button
      ref={(el) => { domRef.current.word = el; }}
      type="button"
      disabled={disabled}
      aria-label={`${text} — interactive variable font weight wave`}
      onPointerMove={(e) => { if (!disabled && e.pointerType !== "touch") { stRef.current.hoverFocus = computeLetterPos(e.clientX); stRef.current.wake(); } }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") { stRef.current.hoverFocus = null; stRef.current.wake(); } }}
      onClick={(e) => {
        if (disabled || stRef.current.reduced) return;
        e.stopPropagation();
        const origin = e.detail === 0 ? -0.5 : (computeLetterPos(e.clientX) ?? (chars.length - 1) / 2);
        stRef.current.ripples = [...stRef.current.ripples.slice(-3), { origin, startTs: performance.now() }];
        stRef.current.wake();
      }}
      className={`inline-flex items-center justify-center rounded-[12px] px-3 py-2 text-[48px] leading-none tracking-[-0.03em] text-[var(--wave-rest)] select-none [--wave-rest:#737373] [--wave-peak:#141414] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:[--wave-rest:#8C8C8C] dark:[--wave-peak:#FAFAFA] dark:focus-visible:outline-white/40 ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
      style={{ ...(fontFamily ? { fontFamily } : {}), ...style }}
    >
      <span aria-hidden="true" className="inline-flex items-baseline">
        {chars.map((ch, idx) => (
          <span key={idx} ref={(el) => { domRef.current.chars[idx] = el; }} className="inline-block">
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </span>
    </button>
  );
}
