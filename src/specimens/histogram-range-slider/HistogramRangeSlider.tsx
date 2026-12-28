"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type RangeTuple = [number, number];

export interface HistogramRangeSliderProps {
  /** Distribution bin weights (counts per bucket). */
  bins?: readonly number[];
  min?: number;
  max?: number;
  step?: number;
  minGap?: number;
  defaultValue?: RangeTuple;
  label?: string;
  unitLabel?: string;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  onChange?: (range: RangeTuple, matchingCount: number) => void;
  onCommit?: (range: RangeTuple, matchingCount: number) => void;
  className?: string;
}

export interface HistogramRangeSliderHandle {
  setRange: (next: RangeTuple, options?: { highlight?: "lo" | "hi" | "range" | null }) => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
type DragMode = "lo" | "hi" | "range";

// Realistic right-skewed distribution (28 bins across $0–$300, total 312 items)
const DEFAULT_BINS: readonly number[] = [
  2, 3, 5, 7, 10, 14, 18, 22, 26, 28, 25, 23, 20, 18,
  16, 15, 13, 11, 9, 8, 7, 5, 4, 3, 3, 2, 2, 1,
];

const DEFAULT_W = 264;
const HIST_H = 54;
const THUMB_R = 9;
const MERGE_ENTER_GAP = 8;
const MERGE_EXIT_GAP = 16;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  thumb: mkCfg(420, 0.84),
  drag: mkCfg(780, 0.92),
  scale: mkCfg(560, 0.72),
  merge: mkCfg(480, 0.76),
  bump: mkCfg(520, 0.58),
  count: mkCfg(340, 0.9),
  barPop: mkCfg(380, 0.74),
  rail: mkCfg(460, 0.8),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const defaultFmt = (v: number) => `$${Math.round(v)}`;

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

/** Sums bin weights weighted by exact fractional overlap with [loNorm, hiNorm]. */
function countInRange(bins: readonly number[], loNorm: number, hiNorm: number): number {
  const n = bins.length;
  if (n === 0) return 0;
  const bw = 1 / n;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const b0 = i * bw, b1 = b0 + bw;
    const overlap = clamp((Math.min(b1, hiNorm) - Math.max(b0, loNorm)) / bw, 0, 1);
    total += bins[i] * overlap;
  }
  return Math.round(total);
}

export const HistogramRangeSlider = forwardRef<HistogramRangeSliderHandle, HistogramRangeSliderProps>(
  function HistogramRangeSlider(
    {
      bins = DEFAULT_BINS,
      min = 0,
      max = 300,
      step = 10,
      minGap = 10,
      defaultValue = [50, 210],
      label = "Price range",
      unitLabel = "items",
      formatValue = defaultFmt,
      disabled = false,
      onChange,
      onCommit,
      className = "",
    },
    ref
  ) {
    const safeBins = bins.length >= 4 ? bins : DEFAULT_BINS;
    const safeMax = max > min ? max : min + 100;
    const span = safeMax - min;
    const safeStep = step > 0 ? step : 1;
    const safeGap = clamp(minGap, safeStep, span);
    const maxBin = Math.max(1, ...safeBins);

    const snapVal = useCallback(
      (v: number) => clamp(Math.round((v - min) / safeStep) * safeStep + min, min, safeMax),
      [min, safeMax, safeStep]
    );

    const clampPair = useCallback(
      (rawLo: number, rawHi: number): RangeTuple => {
        const lo = clamp(snapVal(rawLo), min, safeMax - safeGap);
        const hi = clamp(snapVal(rawHi), lo + safeGap, safeMax);
        return [lo, hi];
      },
      [min, safeGap, safeMax, snapVal]
    );

    const initPair = clampPair(defaultValue[0], defaultValue[1]);
    const initLoN = (initPair[0] - min) / span;
    const initHiN = (initPair[1] - min) / span;
    const initCount = countInRange(safeBins, initLoN, initHiN);

    const [ariaRange, setAriaRange] = useState<RangeTuple>(initPair);
    const [activeMode, setActiveMode] = useState<DragMode | null>(null);
    const [focusSide, setFocusSide] = useState<"lo" | "hi" | null>(null);
    const [liveStatus, setLiveStatus] = useState("");

    const dom = useRef({
      stage: null as HTMLDivElement | null,
      countEl: null as HTMLSpanElement | null,
      loTip: null as HTMLSpanElement | null,
      hiTip: null as HTMLSpanElement | null,
      mergedTip: null as HTMLSpanElement | null,
      barWraps: [] as Array<HTMLDivElement | null>,
      barFills: [] as Array<HTMLDivElement | null>,
      activeTrack: null as HTMLDivElement | null,
      activeBar: null as HTMLDivElement | null,
      loThumb: null as HTMLButtonElement | null,
      hiThumb: null as HTMLButtonElement | null,
      loKnob: null as HTMLSpanElement | null,
      hiKnob: null as HTMLSpanElement | null,
      loDot: null as HTMLSpanElement | null,
      hiDot: null as HTMLSpanElement | null,
    });

    const sp = useRef({
      lo: { p: initLoN, v: 0, t: initLoN } as Spring1D,
      hi: { p: initHiN, v: 0, t: initHiN } as Spring1D,
      loScale: { p: 1, v: 0, t: 1 } as Spring1D,
      hiScale: { p: 1, v: 0, t: 1 } as Spring1D,
      loDot: { p: 1, v: 0, t: 1 } as Spring1D,
      hiDot: { p: 1, v: 0, t: 1 } as Spring1D,
      loBump: { p: 0, v: 0, t: 0 } as Spring1D,
      hiBump: { p: 0, v: 0, t: 0 } as Spring1D,
      merge: { p: 0, v: 0, t: 0 } as Spring1D,
      loLift: { p: 0, v: 0, t: 0 } as Spring1D,
      hiLift: { p: 0, v: 0, t: 0 } as Spring1D,
      railThick: { p: 0, v: 0, t: 0 } as Spring1D,
      count: { p: initCount, v: 0, t: initCount } as Spring1D,
      barPop: safeBins.map(() => ({ p: 0, v: 0, t: 0 }) as Spring1D),
    });

    const rt = useRef({
      trackW: DEFAULT_W,
      pair: initPair,
      merged: false,
      dragging: false,
      dragMode: "lo" as DragMode,
      pointerId: -1,
      panOriginX: 0,
      panStartLo: initPair[0],
      panStartHi: initPair[1],
      hoverBarIdx: -1,
      lastBumpAt: 0,
      lastLoText: "",
      lastHiText: "",
      lastMergedText: "",
      lastCountText: "",
      loTipW: 36,
      hiTipW: 40,
      mergedTipW: 72,
      prevBarIdx: -1,
      reduced: false,
      disabled,
      bins: safeBins,
      min,
      max: safeMax,
      span,
      safeGap,
      unitLabel,
      formatValue,
      onChange,
      onCommit,
      wake: () => {},
    });

    useLayoutEffect(() => {
      Object.assign(rt.current, {
        disabled,
        bins: safeBins,
        min,
        max: safeMax,
        span,
        safeGap,
        unitLabel,
        formatValue,
        onChange,
        onCommit,
      });
      if (sp.current.barPop.length !== safeBins.length) {
        sp.current.barPop = safeBins.map(() => ({ p: 0, v: 0, t: 0 }));
      }
    }, [disabled, safeBins, min, safeMax, span, safeGap, unitLabel, formatValue, onChange, onCommit]);

    const applyFrame = useCallback(() => {
      const d = dom.current, s = sp.current, r = rt.current;
      const w = r.trackW;
      const usable = Math.max(24, w - THUMB_R * 2);

      const loN = clamp(s.lo.p, 0, 1);
      const hiN = clamp(s.hi.p, 0, 1);
      const loPx = THUMB_R + loN * usable + s.loBump.p;
      const hiPx = THUMB_R + hiN * usable + s.hiBump.p;

      // Never allow spring overshoot to flash lo >= hi inside the pills
      const rawHi = clamp(r.min + Math.round((hiN * r.span) / safeStep) * safeStep, r.min + r.safeGap, r.max);
      const rawLo = clamp(r.min + Math.round((loN * r.span) / safeStep) * safeStep, r.min, rawHi - r.safeGap);
      const loText = r.formatValue(rawLo);
      const hiText = r.formatValue(rawHi);
      const mergedText = `${loText}–${hiText}`;

      if (d.loTip && loText !== r.lastLoText) {
        r.lastLoText = loText;
        d.loTip.textContent = loText;
        const mw = d.loTip.offsetWidth;
        if (mw > 0) r.loTipW = mw;
      }
      if (d.hiTip && hiText !== r.lastHiText) {
        r.lastHiText = hiText;
        d.hiTip.textContent = hiText;
        const mw = d.hiTip.offsetWidth;
        if (mw > 0) r.hiTipW = mw;
      }
      if (d.mergedTip && mergedText !== r.lastMergedText) {
        r.lastMergedText = mergedText;
        d.mergedTip.textContent = mergedText;
        const mw = d.mergedTip.offsetWidth;
        if (mw > 0) r.mergedTipW = mw;
      }

      // Live rolling matching count
      if (d.countEl) {
        const cnt = Math.max(0, Math.round(s.count.p));
        const txt = `${cnt} ${r.unitLabel}`;
        if (txt !== r.lastCountText) {
          r.lastCountText = txt;
          d.countEl.textContent = txt;
        }
      }

      // Edge-clamped bubble anchors + hysteresis collision fusion
      const loTipX = clamp(loPx, r.loTipW * 0.5, w - r.loTipW * 0.5);
      const hiTipX = clamp(hiPx, r.hiTipW * 0.5, w - r.hiTipW * 0.5);
      const edgeGap = (hiTipX - r.hiTipW * 0.5) - (loTipX + r.loTipW * 0.5);
      const shouldMerge = r.merged ? edgeGap < MERGE_EXIT_GAP : edgeGap < MERGE_ENTER_GAP;
      if (shouldMerge !== r.merged) {
        r.merged = shouldMerge;
        s.merge.t = shouldMerge ? 1 : 0;
        if (r.reduced) { s.merge.p = s.merge.t; s.merge.v = 0; }
      }

      const m = clamp(s.merge.p, 0, 1.15);
      const mC = clamp(m, 0, 1);
      const midTipX = clamp((loPx + hiPx) * 0.5, r.mergedTipW * 0.5, w - r.mergedTipW * 0.5);
      const sepOp = clamp(1 - mC * 1.65, 0, 1);
      const sepSc = lerp(1, 0.86, mC);
      const mOp = clamp((mC - 0.16) / 0.84, 0, 1);
      const mScX = lerp(0.76, 1, clamp((m - 0.08) / 0.92, 0, 1.08));
      const mScY = lerp(0.9, 1, clamp((m - 0.08) / 0.92, 0, 1.04));
      const mLift = Math.max(s.loLift.p, s.hiLift.p);

      // Pull lo/hi pills directly into the left/right halves of the fused capsule
      if (d.loTip) {
        const tx = lerp(loTipX, midTipX - r.mergedTipW * 0.22, mC);
        d.loTip.style.transform = `translate(${tx.toFixed(2)}px, ${(-s.loLift.p * 2.5).toFixed(2)}px) translateX(-50%) scale(${sepSc.toFixed(4)})`;
        d.loTip.style.opacity = sepOp.toFixed(3);
      }
      if (d.hiTip) {
        const tx = lerp(hiTipX, midTipX + r.mergedTipW * 0.22, mC);
        d.hiTip.style.transform = `translate(${tx.toFixed(2)}px, ${(-s.hiLift.p * 2.5).toFixed(2)}px) translateX(-50%) scale(${sepSc.toFixed(4)})`;
        d.hiTip.style.opacity = sepOp.toFixed(3);
      }
      if (d.mergedTip) {
        d.mergedTip.style.transform = `translate(${midTipX.toFixed(2)}px, ${(-mLift * 2.5).toFixed(2)}px) translateX(-50%) scale(${mScX.toFixed(4)}, ${mScY.toFixed(4)})`;
        d.mergedTip.style.opacity = mOp.toFixed(3);
      }

      // Per-bar fractional coverage + hover preview + sweep micro-bounce
      const n = r.bins.length;
      const bw = 1 / n;
      for (let i = 0; i < n; i++) {
        const b0 = i * bw, b1 = b0 + bw;
        const cov = clamp((Math.min(b1, hiN) - Math.max(b0, loN)) / bw, 0, 1);
        const isHover = !r.dragging && r.hoverBarIdx === i;
        const fillEl = d.barFills[i];
        if (fillEl) fillEl.style.opacity = Math.max(cov, isHover ? 0.24 : 0).toFixed(3);
        const wrapEl = d.barWraps[i];
        if (wrapEl) {
          const pop = clamp(s.barPop[i]?.p ?? 0, 0, 1.5);
          const scY = 1 + pop * 0.12 + (isHover ? 0.06 : 0);
          wrapEl.style.transform = scY > 1.001 ? `scaleY(${scY.toFixed(4)})` : "scaleY(1)";
        }
      }

      // Active rail fill segment + discoverable hover/pan thickness boost
      if (d.activeTrack) {
        const segW = Math.max(0, hiPx - loPx);
        d.activeTrack.style.transform = `translate(${loPx.toFixed(2)}px, 0px)`;
        d.activeTrack.style.width = `${segW.toFixed(2)}px`;
      }
      if (d.activeBar) {
        const th = 1 + clamp(s.railThick.p, 0, 1.2) * 0.68;
        d.activeBar.style.transform = `scaleY(${th.toFixed(4)})`;
      }

      // Sculpted thumbs & mechanical inner center dots
      if (d.loThumb) d.loThumb.style.transform = `translate(${(loPx - 18).toFixed(2)}px, 0px)`;
      if (d.hiThumb) d.hiThumb.style.transform = `translate(${(hiPx - 18).toFixed(2)}px, 0px)`;
      if (d.loKnob) d.loKnob.style.transform = `scale(${s.loScale.p.toFixed(4)})`;
      if (d.hiKnob) d.hiKnob.style.transform = `scale(${s.hiScale.p.toFixed(4)})`;
      if (d.loDot) d.loDot.style.transform = `scale(${s.loDot.p.toFixed(4)})`;
      if (d.hiDot) d.hiDot.style.transform = `scale(${s.hiDot.p.toFixed(4)})`;
    }, [safeStep]);

    const snapAll = useCallback(() => {
      const s = sp.current;
      const list: Spring1D[] = [
        s.lo, s.hi, s.loScale, s.hiScale, s.loDot, s.hiDot,
        s.loBump, s.hiBump, s.merge, s.loLift, s.hiLift, s.railThick, s.count,
        ...s.barPop,
      ];
      for (const a of list) { a.p = a.t; a.v = 0; }
      applyFrame();
    }, [applyFrame]);

    const applyRange = useCallback(
      (nextLo: number, nextHi: number, opts?: { notify?: boolean; commit?: boolean; pulseBar?: number }) => {
        const r = rt.current, s = sp.current;
        const [lo, hi] = clampPair(nextLo, nextHi);
        const changed = lo !== r.pair[0] || hi !== r.pair[1];
        r.pair = [lo, hi];
        const loN = (lo - r.min) / r.span;
        const hiN = (hi - r.min) / r.span;
        s.lo.t = loN;
        s.hi.t = hiN;
        const matched = countInRange(r.bins, loN, hiN);
        s.count.t = matched;

        if (opts?.pulseBar !== undefined && !r.reduced) {
          const idx = clamp(opts.pulseBar, 0, s.barPop.length - 1);
          if (idx !== r.prevBarIdx) {
            r.prevBarIdx = idx;
            s.barPop[idx].v = Math.max(s.barPop[idx].v, 9.5);
          }
        }

        if (changed) {
          setAriaRange([lo, hi]);
          if (opts?.notify) r.onChange?.([lo, hi], matched);
        }
        if (opts?.commit) {
          r.onCommit?.([lo, hi], matched);
          setLiveStatus(`${r.formatValue(lo)} to ${r.formatValue(hi)}, ${matched} ${r.unitLabel}`);
        }
        if (r.reduced) snapAll();
        else r.wake();
      },
      [clampPair, snapAll]
    );

    const pulseNeighborBump = useCallback((side: "lo" | "hi", dir: number) => {
      const now = performance.now();
      if (rt.current.reduced || now - rt.current.lastBumpAt < 140) return;
      rt.current.lastBumpAt = now;
      const target = side === "lo" ? sp.current.loBump : sp.current.hiBump;
      target.v = dir * 82;
      rt.current.wake();
    }, []);

    useLayoutEffect(() => { applyFrame(); }, [applyFrame]);

    useEffect(() => {
      const el = dom.current.stage;
      if (!el || typeof ResizeObserver === "undefined") return;
      const sync = () => {
        const w = Math.round(el.getBoundingClientRect().width);
        if (w <= 0) return;
        const d = dom.current, r = rt.current;
        if (d.loTip?.offsetWidth) r.loTipW = d.loTip.offsetWidth;
        if (d.hiTip?.offsetWidth) r.hiTipW = d.hiTip.offsetWidth;
        if (d.mergedTip?.offsetWidth) r.mergedTipW = d.mergedTip.offsetWidth;
        r.trackW = w;
        applyFrame();
        if (!r.reduced && Math.abs(sp.current.merge.t - sp.current.merge.p) > 0.002) r.wake();
      };
      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      let alive = true;
      document.fonts?.ready.then(() => { if (alive) sync(); }).catch(() => {});
      return () => { alive = false; ro.disconnect(); };
    }, [applyFrame]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) snapAll();
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [snapAll]);

    useEffect(() => {
      if (!disabled) return;
      const r = rt.current, s = sp.current;
      if (r.dragging && dom.current.stage && r.pointerId >= 0) {
        try { if (dom.current.stage.hasPointerCapture(r.pointerId)) dom.current.stage.releasePointerCapture(r.pointerId); } catch {}
      }
      r.dragging = false;
      r.pointerId = -1;
      r.hoverBarIdx = -1;
      setActiveMode(null);
      setFocusSide(null);
      s.loScale.t = 1; s.hiScale.t = 1;
      s.loDot.t = 1; s.hiDot.t = 1;
      s.loLift.t = 0; s.hiLift.t = 0;
      s.railThick.t = 0;
      if (r.reduced) snapAll();
      else r.wake();
    }, [disabled, snapAll]);

    // Single demand-driven rAF engine (0% idle CPU when settled)
    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        if (r.reduced) { snapAll(); lastTs = 0; return; }
        const s = sp.current;
        const posCfg = r.dragging ? SP.drag : SP.thumb;
        let moving = false;
        if (stepSpring(s.lo, posCfg, dt, 0.0005, 0.004)) moving = true;
        if (stepSpring(s.hi, posCfg, dt, 0.0005, 0.004)) moving = true;
        if (stepSpring(s.loScale, SP.scale, dt, 0.001, 0.008)) moving = true;
        if (stepSpring(s.hiScale, SP.scale, dt, 0.001, 0.008)) moving = true;
        if (stepSpring(s.loDot, SP.scale, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.hiDot, SP.scale, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.loBump, SP.bump, dt, 0.04, 0.25)) moving = true;
        if (stepSpring(s.hiBump, SP.bump, dt, 0.04, 0.25)) moving = true;
        if (stepSpring(s.merge, SP.merge, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.loLift, SP.scale, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.hiLift, SP.scale, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.railThick, SP.rail, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.count, SP.count, dt, 0.08, 0.4)) moving = true;
        for (let i = 0; i < s.barPop.length; i++) {
          if (stepSpring(s.barPop[i], SP.barPop, dt, 0.002, 0.01)) moving = true;
        }
        applyFrame();
        if (Math.abs(s.merge.t - s.merge.p) > 0.002) moving = true;
        if (moving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll]);

    useImperativeHandle(ref, () => ({
      setRange: (next, opts) => {
        const mode = opts?.highlight ?? null;
        const s = sp.current;
        setActiveMode(mode);
        s.loLift.t = mode === "lo" || mode === "range" ? 1 : 0;
        s.hiLift.t = mode === "hi" || mode === "range" ? 1 : 0;
        s.loScale.t = mode === "lo" ? 1.12 : mode === "range" ? 1.06 : 1;
        s.hiScale.t = mode === "hi" ? 1.12 : mode === "range" ? 1.06 : 1;
        s.loDot.t = mode === "lo" || mode === "range" ? 1.28 : 1;
        s.hiDot.t = mode === "hi" || mode === "range" ? 1.28 : 1;
        s.railThick.t = mode === "range" ? 1 : 0;
        applyRange(next[0], next[1], { notify: false, commit: false });
      },
      reset: () => {
        const s = sp.current;
        setActiveMode(null);
        setFocusSide(null);
        s.loLift.t = 0; s.hiLift.t = 0;
        s.loScale.t = 1; s.hiScale.t = 1;
        s.loDot.t = 1; s.hiDot.t = 1;
        s.railThick.t = 0;
        applyRange(defaultValue[0], defaultValue[1], { notify: false, commit: false });
      },
    }), [applyRange, defaultValue]);

    const normFromClientX = (clientX: number) => {
      const rect = dom.current.stage?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      const usable = Math.max(24, rect.width - THUMB_R * 2);
      return (clientX - rect.left - THUMB_R) / usable;
    };

    const startDrag = (mode: DragMode, e: React.PointerEvent<HTMLElement>, snapToPointer: boolean) => {
      if (disabled || e.button !== 0) return;
      e.stopPropagation();
      const r = rt.current, s = sp.current;
      r.dragging = true;
      r.dragMode = mode;
      r.pointerId = e.pointerId;
      r.panOriginX = e.clientX;
      r.panStartLo = r.pair[0];
      r.panStartHi = r.pair[1];
      r.hoverBarIdx = -1;
      r.prevBarIdx = -1;
      setActiveMode(mode);
      try { dom.current.stage?.setPointerCapture(e.pointerId); } catch {}

      s.loScale.t = mode === "lo" ? 1.16 : mode === "range" ? 1.07 : 1;
      s.hiScale.t = mode === "hi" ? 1.16 : mode === "range" ? 1.07 : 1;
      s.loDot.t = mode === "lo" || mode === "range" ? 1.35 : 1;
      s.hiDot.t = mode === "hi" || mode === "range" ? 1.35 : 1;
      s.loLift.t = mode === "lo" || mode === "range" ? 1 : 0;
      s.hiLift.t = mode === "hi" || mode === "range" ? 1 : 0;
      s.railThick.t = mode === "range" ? 1 : 0;

      if (snapToPointer && mode !== "range") {
        const u = clamp(normFromClientX(e.clientX), 0, 1);
        const rawVal = r.min + u * r.span;
        const barIdx = Math.floor(u * r.bins.length);
        if (mode === "lo") {
          const capped = Math.min(rawVal, r.pair[1] - safeGap);
          applyRange(capped, r.pair[1], { notify: true, pulseBar: barIdx });
        } else {
          const capped = Math.max(rawVal, r.pair[0] + safeGap);
          applyRange(r.pair[0], capped, { notify: true, pulseBar: barIdx });
        }
      } else {
        if (r.reduced) snapAll();
        else r.wake();
      }
    };

    const handleStageDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || e.button !== 0) return;
      const r = rt.current;
      const u = clamp(normFromClientX(e.clientX), 0, 1);
      const loN = (r.pair[0] - r.min) / r.span;
      const hiN = (r.pair[1] - r.min) / r.span;
      const distLo = Math.abs(u - loN);
      const distHi = Math.abs(u - hiN);
      const pick: DragMode = distLo < distHi ? "lo" : distHi < distLo ? "hi" : u <= loN ? "lo" : "hi";
      startDrag(pick, e, true);
    };

    const handleStageMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const r = rt.current;
      if (!r.dragging || e.pointerId !== r.pointerId) return;

      if (r.dragMode === "range") {
        const usable = Math.max(24, r.trackW - THUMB_R * 2);
        const deltaVal = ((e.clientX - r.panOriginX) / usable) * r.span;
        const width = r.panStartHi - r.panStartLo;
        const nextLo = clamp(snapVal(r.panStartLo + deltaVal), r.min, r.max - width);
        applyRange(nextLo, nextLo + width, { notify: true });
        return;
      }

      const rawU = normFromClientX(e.clientX);
      const u = clamp(rawU, 0, 1);
      const rawVal = r.min + u * r.span;
      const barIdx = Math.floor(u * r.bins.length);

      if (r.dragMode === "lo") {
        if (rawVal > r.pair[1] - safeGap) {
          if (r.pair[0] === r.pair[1] - safeGap) pulseNeighborBump("hi", 1);
          applyRange(r.pair[1] - safeGap, r.pair[1], { notify: true, pulseBar: barIdx });
        } else {
          if (rawU < -0.02) pulseNeighborBump("lo", -0.5);
          applyRange(rawVal, r.pair[1], { notify: true, pulseBar: barIdx });
        }
      } else {
        if (rawVal < r.pair[0] + safeGap) {
          if (r.pair[1] === r.pair[0] + safeGap) pulseNeighborBump("lo", -1);
          applyRange(r.pair[0], r.pair[0] + safeGap, { notify: true, pulseBar: barIdx });
        } else {
          if (rawU > 1.02) pulseNeighborBump("hi", 0.5);
          applyRange(r.pair[0], rawVal, { notify: true, pulseBar: barIdx });
        }
      }
    };

    const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      const r = rt.current, s = sp.current;
      if (!r.dragging || e.pointerId !== r.pointerId) return;
      try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
      r.dragging = false;
      r.pointerId = -1;
      setActiveMode(null);
      s.loScale.t = 1; s.hiScale.t = 1;
      s.loDot.t = 1; s.hiDot.t = 1;
      s.loLift.t = 0; s.hiLift.t = 0;
      s.railThick.t = 0;
      applyRange(r.pair[0], r.pair[1], { notify: false, commit: true });
    };

    const handleThumbKey = (side: "lo" | "hi", e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      const r = rt.current;
      const delta = (e.shiftKey ? 5 : 1) * safeStep;
      const [lo, hi] = r.pair;
      let nextLo = lo, nextHi = hi;

      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        if (side === "lo") nextLo = Math.max(r.min, lo - delta);
        else nextHi = Math.max(lo + safeGap, hi - delta);
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        if (side === "lo") nextLo = Math.min(hi - safeGap, lo + delta);
        else nextHi = Math.min(r.max, hi + delta);
      } else if (e.key === "Home") {
        e.preventDefault();
        if (side === "lo") nextLo = r.min;
        else nextHi = lo + safeGap;
      } else if (e.key === "End") {
        e.preventDefault();
        if (side === "lo") nextLo = hi - safeGap;
        else nextHi = r.max;
      } else {
        return;
      }

      if (side === "lo" && nextLo === lo && (e.key === "ArrowRight" || e.key === "ArrowUp")) pulseNeighborBump("hi", 1);
      if (side === "hi" && nextHi === hi && (e.key === "ArrowLeft" || e.key === "ArrowDown")) pulseNeighborBump("lo", -1);

      const u = ((side === "lo" ? nextLo : nextHi) - r.min) / r.span;
      applyRange(nextLo, nextHi, { notify: true, commit: true, pulseBar: Math.floor(u * r.bins.length) });
    };

    const loActive = activeMode === "lo" || activeMode === "range" || focusSide === "lo";
    const hiActive = activeMode === "hi" || activeMode === "range" || focusSide === "hi";
    const anyActive = activeMode !== null || focusSide !== null;

    const tipCls = (active: boolean) =>
      `pointer-events-none absolute top-0 left-0 inline-flex h-[21px] items-center whitespace-nowrap rounded-[6px] px-[7px] text-[10.5px] leading-none font-medium tabular-nums transition-colors duration-150 ${
        active
          ? "bg-[#141414] text-[#FFFFFF] dark:bg-[#F2F2F2] dark:text-[#111111]"
          : "bg-[#EFEFEF] text-[#262626] dark:bg-[#242424] dark:text-[#D4D4D4]"
      }`;

    return (
      <div
        data-testid="histogram-range-slider"
        className={`flex w-[264px] max-w-full flex-col select-none ${className}`}
      >
        {/* Minimal header: label + live matching count */}
        <div className="mb-[8px] flex items-baseline justify-between px-[2px]">
          <span className="text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#737373] dark:text-[#7C7C7C]">
            {label}
          </span>
          <span
            ref={(el) => { dom.current.countEl = el; }}
            className="text-[11.5px] leading-none font-medium tabular-nums text-[#171717] dark:text-[#EAEAEA]"
          />
        </div>

        {/* Interactive histogram + floating anti-collision callouts + dual-thumb rail */}
        <div
          ref={(el) => { dom.current.stage = el; }}
          data-slider-interactive=""
          onPointerDown={handleStageDown}
          onPointerMove={handleStageMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={(e) => {
            if (disabled) return;
            e.stopPropagation();
            applyRange(defaultValue[0], defaultValue[1], { notify: true, commit: true });
          }}
          className={`relative touch-none ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
        >
          {/* Floating value callouts lane (fuse seamlessly before colliding) */}
          <div aria-hidden="true" className="relative mb-[7px] h-[21px] w-full">
            <span ref={(el) => { dom.current.loTip = el; }} className={tipCls(loActive)} />
            <span ref={(el) => { dom.current.hiTip = el; }} className={tipCls(hiActive)} />
            <span ref={(el) => { dom.current.mergedTip = el; }} className={`${tipCls(anyActive)} opacity-0`} />
          </div>

          {/* 28-bar distribution histogram (mid-tone active layer keeps foreground rail crisp) */}
          <div
            aria-hidden="true"
            onPointerMove={(e) => {
              if (disabled || e.pointerType === "touch" || rt.current.dragging) return;
              const u = clamp(normFromClientX(e.clientX), 0, 0.9999);
              const idx = Math.floor(u * rt.current.bins.length);
              if (idx !== rt.current.hoverBarIdx) {
                rt.current.hoverBarIdx = idx;
                applyFrame();
              }
            }}
            onPointerLeave={() => {
              if (rt.current.hoverBarIdx !== -1) {
                rt.current.hoverBarIdx = -1;
                applyFrame();
              }
            }}
            className="flex w-full items-end gap-[2px] px-[9px]"
            style={{ height: HIST_H }}
          >
            {safeBins.map((weight, i) => {
              const barH = Math.max(4, Math.round((weight / maxBin) * (HIST_H - 4)));
              return (
                <div
                  key={i}
                  ref={(el) => { dom.current.barWraps[i] = el; }}
                  className="relative flex-1 origin-bottom rounded-t-[2.5px] bg-[#E8E8E8] dark:bg-[#232323]"
                  style={{ height: barH }}
                >
                  <div
                    ref={(el) => { dom.current.barFills[i] = el; }}
                    className="absolute inset-0 rounded-t-[2.5px] bg-[#3A3A3A] opacity-0 dark:bg-[#A6A6A6]"
                  />
                </div>
              );
            })}
          </div>

          {/* Dual-thumb rail */}
          <div className="relative mt-[4px] flex h-[28px] w-full items-center">
            {/* Base track */}
            <div className="mx-[9px] h-[3px] w-full rounded-full bg-[#E5E5E5] dark:bg-[#262626]" />

            {/* Draggable active range segment (thickens on hover to telegraph window panning) */}
            <div
              ref={(el) => { dom.current.activeTrack = el; }}
              onPointerEnter={(e) => {
                if (disabled || e.pointerType === "touch" || rt.current.dragging) return;
                const gapPx = ((rt.current.pair[1] - rt.current.pair[0]) / rt.current.span) * (rt.current.trackW - THUMB_R * 2);
                if (gapPx < 28) return;
                sp.current.railThick.t = 1;
                sp.current.loScale.t = 1.05;
                sp.current.hiScale.t = 1.05;
                rt.current.wake();
              }}
              onPointerLeave={() => {
                if (rt.current.dragging) return;
                sp.current.railThick.t = 0;
                sp.current.loScale.t = 1;
                sp.current.hiScale.t = 1;
                rt.current.wake();
              }}
              onPointerDown={(e) => {
                const gapPx = ((rt.current.pair[1] - rt.current.pair[0]) / rt.current.span) * (rt.current.trackW - THUMB_R * 2);
                if (gapPx < 28) return;
                startDrag("range", e, false);
              }}
              className="absolute top-[4px] left-0 z-10 flex h-[20px] cursor-grab items-center active:cursor-grabbing"
            >
              <div
                ref={(el) => { dom.current.activeBar = el; }}
                className="h-[3px] w-full origin-center rounded-full bg-[#141414] dark:bg-[#F2F2F2]"
              />
            </div>

            {/* Min thumb */}
            <button
              ref={(el) => { dom.current.loThumb = el; }}
              type="button"
              role="slider"
              disabled={disabled}
              aria-label={`Minimum ${label.toLowerCase()}`}
              aria-valuemin={min}
              aria-valuemax={ariaRange[1] - safeGap}
              aria-valuenow={ariaRange[0]}
              aria-valuetext={formatValue(ariaRange[0])}
              onPointerDown={(e) => startDrag("lo", e, false)}
              onPointerEnter={(e) => {
                if (disabled || e.pointerType === "touch" || rt.current.dragging) return;
                sp.current.loScale.t = 1.1;
                sp.current.loLift.t = 0.7;
                rt.current.wake();
              }}
              onPointerLeave={() => {
                if (rt.current.dragging) return;
                sp.current.loScale.t = 1;
                sp.current.loLift.t = 0;
                rt.current.wake();
              }}
              onFocus={() => {
                if (disabled) return;
                setFocusSide("lo");
                sp.current.loLift.t = 0.85;
                rt.current.wake();
              }}
              onBlur={() => {
                setFocusSide((prev) => (prev === "lo" ? null : prev));
                if (!rt.current.dragging) { sp.current.loLift.t = 0; rt.current.wake(); }
              }}
              onKeyDown={(e) => handleThumbKey("lo", e)}
              className="group/thumb absolute top-[-4px] left-0 z-20 flex h-[36px] w-[36px] cursor-grab items-center justify-center rounded-full outline-none active:cursor-grabbing"
            >
              <span
                ref={(el) => { dom.current.loKnob = el; }}
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#FFFFFF] ring-1 ring-black/[0.14] shadow-[0_1px_3px_rgba(0,0,0,0.16)] group-focus-visible/thumb:outline-2 group-focus-visible/thumb:outline-offset-2 group-focus-visible/thumb:outline-black/40 dark:bg-[#F2F2F2] dark:ring-0 dark:shadow-none dark:group-focus-visible/thumb:outline-white/55"
              >
                <span ref={(el) => { dom.current.loDot = el; }} className="h-[4px] w-[4px] rounded-full bg-[#171717]" />
              </span>
            </button>

            {/* Max thumb */}
            <button
              ref={(el) => { dom.current.hiThumb = el; }}
              type="button"
              role="slider"
              disabled={disabled}
              aria-label={`Maximum ${label.toLowerCase()}`}
              aria-valuemin={ariaRange[0] + safeGap}
              aria-valuemax={safeMax}
              aria-valuenow={ariaRange[1]}
              aria-valuetext={formatValue(ariaRange[1])}
              onPointerDown={(e) => startDrag("hi", e, false)}
              onPointerEnter={(e) => {
                if (disabled || e.pointerType === "touch" || rt.current.dragging) return;
                sp.current.hiScale.t = 1.1;
                sp.current.hiLift.t = 0.7;
                rt.current.wake();
              }}
              onPointerLeave={() => {
                if (rt.current.dragging) return;
                sp.current.hiScale.t = 1;
                sp.current.hiLift.t = 0;
                rt.current.wake();
              }}
              onFocus={() => {
                if (disabled) return;
                setFocusSide("hi");
                sp.current.hiLift.t = 0.85;
                rt.current.wake();
              }}
              onBlur={() => {
                setFocusSide((prev) => (prev === "hi" ? null : prev));
                if (!rt.current.dragging) { sp.current.hiLift.t = 0; rt.current.wake(); }
              }}
              onKeyDown={(e) => handleThumbKey("hi", e)}
              className="group/thumb absolute top-[-4px] left-0 z-20 flex h-[36px] w-[36px] cursor-grab items-center justify-center rounded-full outline-none active:cursor-grabbing"
            >
              <span
                ref={(el) => { dom.current.hiKnob = el; }}
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#FFFFFF] ring-1 ring-black/[0.14] shadow-[0_1px_3px_rgba(0,0,0,0.16)] group-focus-visible/thumb:outline-2 group-focus-visible/thumb:outline-offset-2 group-focus-visible/thumb:outline-black/40 dark:bg-[#F2F2F2] dark:ring-0 dark:shadow-none dark:group-focus-visible/thumb:outline-white/55"
              >
                <span ref={(el) => { dom.current.hiDot = el; }} className="h-[4px] w-[4px] rounded-full bg-[#171717]" />
              </span>
            </button>
          </div>
        </div>

        {/* Quiet scale endpoints */}
        <div
          aria-hidden="true"
          className="mt-[2px] flex items-center justify-between px-[5px] text-[9.5px] leading-none tabular-nums text-[#A3A3A3] dark:text-[#555555]"
        >
          <span>{formatValue(min)}</span>
          <span>{formatValue(safeMax)}</span>
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </span>
      </div>
    );
  }
);
