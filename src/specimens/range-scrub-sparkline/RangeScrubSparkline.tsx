"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";

export interface SparklinePoint { label: string; value: number; }

export interface SparklineScrubState {
  mode: "idle" | "single" | "range";
  startIndex: number;
  endIndex: number;
  value: number;
  delta: number;
  percent: number;
}

export interface RangeScrubSparklineProps {
  data?: readonly SparklinePoint[];
  periodLabel?: string;
  formatValue?: (value: number) => string;
  formatDelta?: (delta: number) => string;
  disabled?: boolean;
  onScrubChange?: (state: SparklineScrubState) => void;
  className?: string;
}

export interface RangeScrubSparklineHandle {
  previewHover: (normX: number | null) => void;
  previewRange: (startNorm: number, endNorm: number) => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
interface SplineGeom {
  w: number; plotW: number; xs: number[]; ys: number[]; ms: number[];
  linePath: string; areaPath: string; minVal: number; valSpan: number;
}

const DEFAULT_VALUES = [
  3910, 3960, 4050, 4010, 4120, 4240, 4180, 4090, 4020, 3950, 4040, 4190,
  4340, 4460, 4390, 4290, 4360, 4520, 4640, 4580, 4690, 4760, 4710, 4820,
] as const;
const DEFAULT_DATA: readonly SparklinePoint[] = DEFAULT_VALUES.map((value, i) => ({ label: `Oct ${i + 1}`, value }));

const DEFAULT_W = 280, CHART_H = 96, PAD_X = 7, PAD_Y = 11, PLOT_H = CHART_H - PAD_Y * 2, DRAG_THRESHOLD_PX = 4;
const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  probe: mkCfg(520, 0.86),
  vis: mkCfg(440, 0.82),
  range: mkCfg(460, 0.8),
  scale: mkCfg(560, 0.68),
  dim: mkCfg(380, 0.86),
  val: mkCfg(480, 0.92),
  pulse: mkCfg(260, 0.78),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const pctOf = (d: number, base: number) => (base === 0 ? 0 : (d / Math.abs(base)) * 100);
const defaultFmtVal = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const defaultFmtDelta = (d: number) => `${d >= 0 ? "+" : "-"}$${Math.round(Math.abs(d)).toLocaleString("en-US")}`;
const fmtPct = (p: number) => `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`;

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

/** Fritsch-Carlson monotone cubic Hermite spline with exact linear x(t) per segment. */
function buildSpline(points: readonly SparklinePoint[], w: number): SplineGeom {
  const n = points.length, plotW = Math.max(40, w - PAD_X * 2);
  let minVal = Infinity, maxVal = -Infinity;
  for (let i = 0; i < n; i++) {
    if (points[i].value < minVal) minVal = points[i].value;
    if (points[i].value > maxVal) maxVal = points[i].value;
  }
  const valSpan = maxVal - minVal || 1, h = plotW / (n - 1);
  const xs = new Array<number>(n), ys = new Array<number>(n), ds = new Array<number>(n - 1), ms = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    xs[i] = PAD_X + i * h;
    ys[i] = PAD_Y + PLOT_H * (1 - (points[i].value - minVal) / valSpan);
  }
  for (let i = 0; i < n - 1; i++) ds[i] = (ys[i + 1] - ys[i]) / h;
  ms[0] = ds[0];
  ms[n - 1] = ds[n - 2];
  for (let i = 1; i < n - 1; i++) ms[i] = ds[i - 1] * ds[i] <= 0 ? 0 : 2 / (1 / ds[i - 1] + 1 / ds[i]);
  for (let i = 0; i < n - 1; i++) {
    if (ds[i] === 0) { ms[i] = ms[i + 1] = 0; continue; }
    const a = ms[i] / ds[i], b = ms[i + 1] / ds[i], s2 = a * a + b * b;
    if (s2 > 9) { const tau = 3 / Math.sqrt(s2); ms[i] = tau * a * ds[i]; ms[i + 1] = tau * b * ds[i]; }
  }
  const h3 = h / 3;
  let linePath = `M ${xs[0].toFixed(2)} ${ys[0].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    linePath += ` C ${(xs[i] + h3).toFixed(2)} ${(ys[i] + ms[i] * h3).toFixed(2)}, ${(xs[i + 1] - h3).toFixed(2)} ${(ys[i + 1] - ms[i + 1] * h3).toFixed(2)}, ${xs[i + 1].toFixed(2)} ${ys[i + 1].toFixed(2)}`;
  }
  const areaPath = `${linePath} L ${xs[n - 1].toFixed(2)} ${CHART_H} L ${xs[0].toFixed(2)} ${CHART_H} Z`;
  return { w, plotW, xs, ys, ms, linePath, areaPath, minVal, valSpan };
}

function sampleSpline(g: SplineGeom, uRaw: number) {
  const n = g.xs.length, u = clamp(uRaw, 0, 1), seg = u * (n - 1);
  const i = Math.min(n - 2, Math.floor(seg)), t = seg - i, mt = 1 - t, h3 = (g.xs[i + 1] - g.xs[i]) / 3;
  const y0 = g.ys[i], y1 = y0 + g.ms[i] * h3, y3 = g.ys[i + 1], y2 = y3 - g.ms[i + 1] * h3;
  const y = mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;
  return { x: PAD_X + u * g.plotW, y, value: g.minVal + (1 - (y - PAD_Y) / PLOT_H) * g.valSpan, idx: Math.round(seg) };
}

export const RangeScrubSparkline = forwardRef<RangeScrubSparklineHandle, RangeScrubSparklineProps>(
  function RangeScrubSparkline(
    { data = DEFAULT_DATA, periodLabel, formatValue = defaultFmtVal, formatDelta = defaultFmtDelta, disabled = false, onScrubChange, className = "" },
    ref
  ) {
    const uid = useId();
    const gradId = `${uid}-grad`, baseGradId = `${uid}-bgrad`, lineGradId = `${uid}-lgrad`, clipId = `${uid}-clip`;
    const points = data.length >= 2 ? data : DEFAULT_DATA;
    const resolvedPeriod = periodLabel ?? `Past ${points.length} days`;
    const midLabel = points[Math.floor((points.length - 1) / 2)].label;

    const [chartW, setChartW] = useState(DEFAULT_W);
    const [liveStatus, setLiveStatus] = useState("");
    const geom = useMemo(() => buildSpline(points, chartW), [points, chartW]);

    const dom = useRef({
      root: null as HTMLDivElement | null, chart: null as HTMLDivElement | null,
      val: null as HTMLSpanElement | null, badge: null as HTMLSpanElement | null,
      subL: null as HTMLSpanElement | null, subR: null as HTMLSpanElement | null,
      axisRow: null as HTMLDivElement | null, footPill: null as HTMLSpanElement | null,
      baseArea: null as SVGPathElement | null, basePath: null as SVGPathElement | null,
      rangeBand: null as SVGRectElement | null, areaPath: null as SVGPathElement | null,
      activeLine: null as SVGPathElement | null,
      clipRect: null as SVGRectElement | null, refLine: null as SVGLineElement | null,
      caliper: null as SVGPathElement | null, restGroup: null as SVGGElement | null,
      probeLine: null as SVGLineElement | null, probeGroup: null as SVGGElement | null,
      probeHalo: null as SVGCircleElement | null, anchorLine: null as SVGLineElement | null,
      anchorGroup: null as SVGGElement | null, anchorPulse: null as SVGCircleElement | null,
    });

    const sp = useRef({
      probeU: { p: 1, v: 0, t: 1 }, anchorU: { p: 0.35, v: 0, t: 0.35 },
      probeVis: { p: 0, v: 0, t: 0 }, rangeVis: { p: 0, v: 0, t: 0 },
      beadScale: { p: 1, v: 0, t: 1 }, dimMix: { p: 0, v: 0, t: 0 },
      refY: { p: 0, v: 0, t: 0 }, valDisp: { p: points[points.length - 1].value, v: 0, t: points[points.length - 1].value },
      pulse: { p: 1, v: 0, t: 1 }, pillX: { p: 0, v: 0, t: 0 },
      refSeeded: false, pillSeeded: false,
    });

    const rt = useRef({
      geom, points, resolvedPeriod, formatValue, formatDelta, onScrubChange,
      reduced: false, active: false, ranging: false, pressed: false, touchPinned: false,
      pointerId: -1, downX: 0, moved: false, kbIdx: points.length - 1, kbAnchor: null as number | null,
      lastKey: "", lastPill: "", wake: () => {},
    });

    const applyFrame = useCallback(() => {
      const d = dom.current, s = sp.current, r = rt.current, g = r.geom, pts = r.points;
      const first = pts[0];
      const pv = clamp(s.probeVis.p, 0, 1), rv = clamp(s.rangeVis.p, 0, 1), dm = clamp(s.dimMix.p, 0, 1);
      const bs = Math.max(0.2, s.beadScale.p);

      const probe = sampleSpline(g, s.probeU.p);
      const anchor = sampleSpline(g, s.anchorU.p);
      const leftPt = anchor.x <= probe.x ? anchor : probe;
      const rightPt = anchor.x <= probe.x ? probe : anchor;

      // Active clip stays pinned at probe.x on hover (zero wipe sweep) & narrows smoothly to [leftX..rightX] in range
      const clipL = lerp(0, leftPt.x, rv);
      const clipR = lerp(probe.x, rightPt.x, rv);
      const clipW = Math.max(0, clipR - clipL);
      if (d.clipRect) {
        d.clipRect.setAttribute("x", clipL.toFixed(2));
        d.clipRect.setAttribute("width", clipW.toFixed(2));
      }
      if (d.baseArea) d.baseArea.style.opacity = ((1 - dm) * 0.56).toFixed(3);
      if (d.areaPath) d.areaPath.style.opacity = (dm * lerp(0.56, 0.96, rv)).toFixed(3);
      if (d.basePath) d.basePath.style.opacity = lerp(1, 0.2, dm).toFixed(3);
      if (d.activeLine) d.activeLine.style.opacity = dm.toFixed(3);
      if (d.restGroup) d.restGroup.style.opacity = clamp(1 - pv * 1.7, 0, 1).toFixed(3);

      // Translucent caliper window tint behind active range
      if (d.rangeBand) {
        d.rangeBand.setAttribute("x", leftPt.x.toFixed(2));
        d.rangeBand.setAttribute("width", Math.max(0, rightPt.x - leftPt.x).toFixed(2));
        d.rangeBand.style.opacity = (rv * 0.055).toFixed(3);
      }

      // Dashed baseline at period start (hover) or chronological range start (drag)
      if (d.refLine) {
        const y = s.refY.p.toFixed(2);
        d.refLine.setAttribute("y1", y);
        d.refLine.setAttribute("y2", y);
        d.refLine.style.opacity = (pv * lerp(0.14, 0.24, rv)).toFixed(3);
      }

      // Architectural top caliper bracket with 3.5px end serifs
      if (d.caliper) {
        const lx = leftPt.x.toFixed(2), rx = rightPt.x.toFixed(2);
        d.caliper.setAttribute("d", `M ${lx} 5 V 1.5 H ${rx} V 5`);
        d.caliper.style.opacity = (rv * 0.6).toFixed(3);
      }

      // Vertical hairlines & curve-hugging beads
      if (d.probeLine) {
        const px = probe.x.toFixed(2);
        d.probeLine.setAttribute("x1", px);
        d.probeLine.setAttribute("x2", px);
        d.probeLine.style.opacity = (pv * lerp(0.75, 1, rv)).toFixed(3);
      }
      if (d.probeGroup) {
        d.probeGroup.setAttribute("transform", `translate(${probe.x.toFixed(2)} ${probe.y.toFixed(2)}) scale(${((0.45 + 0.55 * pv) * bs).toFixed(4)})`);
        d.probeGroup.style.opacity = pv.toFixed(3);
      }
      if (d.probeHalo) d.probeHalo.style.opacity = (pv * lerp(0.14, 0.24, rv)).toFixed(3);

      if (d.anchorLine) {
        const ax = anchor.x.toFixed(2);
        d.anchorLine.setAttribute("x1", ax);
        d.anchorLine.setAttribute("x2", ax);
        d.anchorLine.style.opacity = rv.toFixed(3);
      }
      if (d.anchorGroup) {
        d.anchorGroup.setAttribute("transform", `translate(${anchor.x.toFixed(2)} ${anchor.y.toFixed(2)}) scale(${(0.5 + 0.5 * rv).toFixed(4)})`);
        d.anchorGroup.style.opacity = rv.toFixed(3);
      }
      if (d.anchorPulse) {
        const pp = clamp(s.pulse.p, 0, 1);
        d.anchorPulse.setAttribute("r", (3.25 + pp * 8.5).toFixed(2));
        d.anchorPulse.style.opacity = (rv * (1 - pp) * 0.42).toFixed(3);
      }

      // Gliding footer date pill (clamped within axis width) + fading static ticks
      const pillText = r.ranging
        ? `${pts[leftPt.idx].label} → ${pts[rightPt.idx].label}`
        : pts[probe.idx].label;
      if (d.footPill && pillText !== r.lastPill) {
        r.lastPill = pillText;
        d.footPill.textContent = pillText;
      }
      if (d.axisRow) d.axisRow.style.opacity = lerp(1, 0.16, pv).toFixed(3);
      if (d.footPill) {
        const pillW = d.footPill.offsetWidth || 52;
        const rawCenter = r.ranging ? (leftPt.x + rightPt.x) / 2 : probe.x;
        const clampedCenter = clamp(rawCenter, pillW / 2, g.w - pillW / 2);
        if (!s.pillSeeded || pv < 0.04) {
          s.pillX.p = s.pillX.t = clampedCenter;
          s.pillX.v = 0;
          s.pillSeeded = pv >= 0.04;
        } else {
          s.pillX.t = clampedCenter;
        }
        const tx = clamp(s.pillX.p, pillW / 2, g.w - pillW / 2) - pillW / 2;
        d.footPill.style.opacity = pv.toFixed(3);
        d.footPill.style.transform = `translate(${tx.toFixed(2)}px, ${((1 - pv) * 3).toFixed(2)}px) scale(${(0.92 + 0.08 * pv).toFixed(4)})`;
      }

      // Instantaneous mode-aware header readout (smooth value glide back to rest on hover exit)
      let headline: string, delta: number, pct: number, subLeft: string, subRight: string;
      let curveTone: "neutral" | "up" | "down" = "neutral";

      if (r.ranging) {
        delta = rightPt.value - leftPt.value;
        pct = pctOf(delta, leftPt.value);
        headline = r.formatDelta(delta);
        const span = Math.max(1, rightPt.idx - leftPt.idx);
        subLeft = `${r.formatValue(leftPt.value)} → ${r.formatValue(rightPt.value)}`;
        subRight = `${span} ${span === 1 ? "day" : "days"}`;
        curveTone = delta >= 0 ? "up" : "down";
      } else if (r.active) {
        s.valDisp.p = s.valDisp.t = probe.value;
        s.valDisp.v = 0;
        delta = probe.value - first.value;
        pct = pctOf(delta, first.value);
        headline = r.formatValue(probe.value);
        subLeft = `vs ${first.label}`;
        subRight = r.formatDelta(delta);
      } else {
        const disp = s.valDisp.p;
        delta = disp - first.value;
        pct = pctOf(delta, first.value);
        headline = r.formatValue(disp);
        subLeft = r.resolvedPeriod;
        subRight = r.formatDelta(delta);
      }

      const signTone: "up" | "down" = delta >= 0 ? "up" : "down";
      const badge = fmtPct(pct);
      const key = `${curveTone}|${signTone}|${headline}|${badge}|${subLeft}|${subRight}`;
      if (key !== r.lastKey) {
        r.lastKey = key;
        if (d.root) { d.root.dataset.curve = curveTone; d.root.dataset.sign = signTone; }
        if (d.val) d.val.textContent = headline;
        if (d.badge) d.badge.textContent = badge;
        if (d.subL) d.subL.textContent = subLeft;
        if (d.subR) d.subR.textContent = subRight;
      }
    }, []);

    const snapAll = useCallback(() => {
      const s = sp.current;
      for (const a of [s.probeU, s.anchorU, s.probeVis, s.rangeVis, s.beadScale, s.dimMix, s.refY, s.valDisp, s.pulse, s.pillX]) {
        a.p = a.t;
        a.v = 0;
      }
      applyFrame();
    }, [applyFrame]);

    const emitState = useCallback((mode: "idle" | "single" | "range") => {
      const r = rt.current, cb = r.onScrubChange;
      if (!cb) return;
      const pts = r.points;
      if (mode === "idle") {
        const d = pts[pts.length - 1].value - pts[0].value;
        cb({ mode, startIndex: 0, endIndex: pts.length - 1, value: pts[pts.length - 1].value, delta: d, percent: pctOf(d, pts[0].value) });
        return;
      }
      const probe = sampleSpline(r.geom, sp.current.probeU.t);
      if (mode === "single") {
        const d = probe.value - pts[0].value;
        cb({ mode, startIndex: 0, endIndex: probe.idx, value: probe.value, delta: d, percent: pctOf(d, pts[0].value) });
        return;
      }
      const anchor = sampleSpline(r.geom, sp.current.anchorU.t);
      const lo = anchor.x <= probe.x ? anchor : probe, hi = anchor.x <= probe.x ? probe : anchor;
      const d = hi.value - lo.value;
      cb({ mode, startIndex: lo.idx, endIndex: hi.idx, value: hi.value, delta: d, percent: pctOf(d, lo.value) });
    }, []);

    const setHoverNorm = useCallback((u: number | null, snapIfClosed = true) => {
      const s = sp.current, r = rt.current;
      if (u === null) {
        r.active = r.ranging = r.touchPinned = false;
        s.probeVis.t = s.rangeVis.t = s.dimMix.t = 0;
        s.beadScale.t = 1;
        s.valDisp.t = r.points[r.points.length - 1].value;
        emitState("idle");
      } else {
        const clamped = clamp(u, 0, 1);
        if (snapIfClosed && s.probeVis.p < 0.04) { s.probeU.p = clamped; s.probeU.v = 0; }
        r.active = true; r.ranging = false;
        s.probeU.t = clamped; s.probeVis.t = 1; s.rangeVis.t = 0; s.dimMix.t = 1;
        s.refY.t = r.geom.ys[0];
        if (!s.refSeeded) { s.refY.p = r.geom.ys[0]; s.refSeeded = true; }
        emitState("single");
      }
      if (r.reduced) snapAll(); else r.wake();
    }, [emitState, snapAll]);

    const setRangeNorm = useCallback((startU: number, endU: number) => {
      const s = sp.current, r = rt.current;
      const su = clamp(startU, 0, 1), eu = clamp(endU, 0, 1);
      const enteringRange = !r.ranging;
      if (s.probeVis.p < 0.04) { s.probeU.p = eu; s.probeU.v = 0; }
      if (s.rangeVis.p < 0.04) { s.anchorU.p = su; s.anchorU.v = 0; }
      if (enteringRange) { s.pulse.p = 0; s.pulse.v = 1.4; s.pulse.t = 1; }
      r.active = r.ranging = true;
      s.anchorU.t = su; s.probeU.t = eu; s.probeVis.t = s.rangeVis.t = s.dimMix.t = 1;
      const leftY = sampleSpline(r.geom, Math.min(su, eu)).y;
      s.refY.t = leftY;
      if (!s.refSeeded) { s.refY.p = leftY; s.refSeeded = true; }
      emitState("range");
      if (r.reduced) snapAll(); else r.wake();
    }, [emitState, snapAll]);

    useLayoutEffect(() => {
      const r = rt.current;
      Object.assign(r, { geom, points, resolvedPeriod, formatValue, formatDelta, onScrubChange, lastKey: "", lastPill: "" });
      if (!r.active) { sp.current.valDisp.p = sp.current.valDisp.t = points[points.length - 1].value; sp.current.valDisp.v = 0; }
      if (!sp.current.refSeeded) { sp.current.refY.p = sp.current.refY.t = geom.ys[0]; sp.current.refSeeded = true; }
      applyFrame();
    }, [geom, points, resolvedPeriod, formatValue, formatDelta, onScrubChange, applyFrame]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => { rt.current.reduced = mq.matches; if (mq.matches) snapAll(); };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [snapAll]);

    useEffect(() => {
      const el = dom.current.chart;
      if (!el || typeof ResizeObserver === "undefined") return;
      const sync = () => {
        const w = Math.round(el.getBoundingClientRect().width);
        if (w > 0) setChartW((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
      };
      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    useEffect(() => {
      if (!disabled) return;
      const r = rt.current;
      if (r.pressed && dom.current.chart && r.pointerId >= 0) {
        try { if (dom.current.chart.hasPointerCapture(r.pointerId)) dom.current.chart.releasePointerCapture(r.pointerId); } catch {}
      }
      r.pressed = false; r.pointerId = -1; r.kbAnchor = null;
      setHoverNorm(null);
    }, [disabled, setHoverNorm]);

    useEffect(() => {
      const onDocDown = (e: PointerEvent) => {
        if (rt.current.touchPinned && dom.current.root && !dom.current.root.contains(e.target as Node)) setHoverNorm(null);
      };
      document.addEventListener("pointerdown", onDocDown);
      return () => document.removeEventListener("pointerdown", onDocDown);
    }, [setHoverNorm]);

    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        if (r.reduced) { snapAll(); lastTs = 0; return; }
        const s = sp.current;
        const moving = [
          stepSpring(s.probeU, SP.probe, dt, 0.00025, 0.0015),
          stepSpring(s.anchorU, SP.probe, dt, 0.00025, 0.0015),
          stepSpring(s.probeVis, SP.vis, dt, 0.0015, 0.008),
          stepSpring(s.rangeVis, SP.range, dt, 0.0015, 0.008),
          stepSpring(s.beadScale, SP.scale, dt, 0.001, 0.008),
          stepSpring(s.dimMix, SP.dim, dt, 0.002, 0.01),
          stepSpring(s.refY, SP.vis, dt, 0.08, 0.4),
          stepSpring(s.valDisp, SP.val, dt, 0.3, 2),
          stepSpring(s.pulse, SP.pulse, dt, 0.004, 0.02),
          stepSpring(s.pillX, SP.probe, dt, 0.1, 0.6),
        ].some(Boolean);
        applyFrame();
        if (moving) rafId = requestAnimationFrame(tick); else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll]);

    useImperativeHandle(ref, () => ({
      previewHover: (normX) => setHoverNorm(normX),
      previewRange: (startNorm, endNorm) => setRangeNorm(startNorm, endNorm),
      reset: () => { rt.current.kbAnchor = null; setHoverNorm(null); },
    }), [setHoverNorm, setRangeNorm]);

    const normFromClientX = (clientX: number) => {
      const rect = dom.current.chart?.getBoundingClientRect();
      return !rect || rect.width <= PAD_X * 2 ? 0 : clamp((clientX - rect.left - PAD_X) / (rect.width - PAD_X * 2), 0, 1);
    };

    const endPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const r = rt.current;
      if (!r.pressed || e.pointerId !== r.pointerId) return;
      try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
      r.pressed = false; r.pointerId = -1; sp.current.beadScale.t = 1;
      if (cancelled) return setHoverNorm(null);
      if (e.pointerType === "touch") {
        if (r.moved) return setHoverNorm(null);
        r.touchPinned = true;
        return setHoverNorm(normFromClientX(e.clientX));
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      if (inside) {
        if (r.ranging) sp.current.beadScale.v = -1.6;
        setHoverNorm(normFromClientX(e.clientX), false);
      } else setHoverNorm(null);
    };

    const lastPt = points[points.length - 1];
    const restDelta = lastPt.value - points[0].value;
    const restPct = pctOf(restDelta, points[0].value);

    return (
      <div
        ref={(el) => { dom.current.root = el; }}
        data-testid="range-scrub-sparkline"
        data-curve="neutral"
        data-sign={restDelta >= 0 ? "up" : "down"}
        className={`group/spark flex w-[280px] max-w-full flex-col select-none [--sp-bg:#FFFFFF] [--sp-down:#DC2626] [--sp-ink:#141414] [--sp-up:#16A34A] dark:[--sp-bg:#141414] dark:[--sp-down:#F87171] dark:[--sp-ink:#FAFAFA] dark:[--sp-up:#34D399] data-[curve=down]:[--sp-accent:var(--sp-down)] data-[curve=neutral]:[--sp-accent:var(--sp-ink)] data-[curve=up]:[--sp-accent:var(--sp-up)] ${className}`}
      >
        <div className="flex items-baseline justify-between gap-2 px-[2px]">
          <span ref={(el) => { dom.current.val = el; }} className="text-[25px] leading-none font-semibold tracking-[-0.035em] text-[var(--sp-accent)] tabular-nums transition-colors duration-150 motion-reduce:transition-none">
            {formatValue(lastPt.value)}
          </span>
          <span ref={(el) => { dom.current.badge = el; }} className="inline-flex items-center rounded-full px-[7px] py-[3px] text-[11px] leading-none font-medium tabular-nums transition-colors duration-150 motion-reduce:transition-none group-data-[sign=down]/spark:bg-[#DC2626]/10 group-data-[sign=down]/spark:text-[#DC2626] group-data-[sign=up]/spark:bg-[#16A34A]/10 group-data-[sign=up]/spark:text-[#16A34A] dark:group-data-[sign=down]/spark:bg-[#F87171]/14 dark:group-data-[sign=down]/spark:text-[#F87171] dark:group-data-[sign=up]/spark:bg-[#34D399]/14 dark:group-data-[sign=up]/spark:text-[#34D399]">
            {fmtPct(restPct)}
          </span>
        </div>

        <div className="mt-[6px] mb-[8px] flex h-[14px] items-center justify-between gap-2 px-[2px] text-[11px] leading-none font-medium text-[#6E6E6E] tabular-nums dark:text-[#8A8A8A]">
          <span ref={(el) => { dom.current.subL = el; }} className="truncate">{resolvedPeriod}</span>
          <span ref={(el) => { dom.current.subR = el; }} className="shrink-0">{formatDelta(restDelta)}</span>
        </div>

        <div
          ref={(el) => { dom.current.chart = el; }}
          data-sparkline-interactive=""
          role="application"
          tabIndex={disabled ? -1 : 0}
          aria-label="Interactive sparkline chart. Hover to inspect values, drag across two points to compare range, or use Left and Right arrows with optional Shift."
          onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch" && !rt.current.pressed) setHoverNorm(normFromClientX(e.clientX), true); }}
          onPointerDown={(e) => {
            if (disabled || e.button !== 0) return;
            e.stopPropagation();
            const r = rt.current, u = normFromClientX(e.clientX);
            Object.assign(r, { pressed: true, pointerId: e.pointerId, downX: e.clientX, moved: false, touchPinned: false, kbAnchor: null });
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            sp.current.anchorU.p = sp.current.anchorU.t = u;
            sp.current.anchorU.v = 0;
            sp.current.beadScale.t = 1.18;
            setHoverNorm(u, true);
          }}
          onPointerMove={(e) => {
            if (disabled) return;
            const r = rt.current, u = normFromClientX(e.clientX);
            if (r.pressed && e.pointerId === r.pointerId) {
              if (!r.moved && Math.abs(e.clientX - r.downX) >= DRAG_THRESHOLD_PX) r.moved = true;
              if (r.moved) setRangeNorm(sp.current.anchorU.t, u); else setHoverNorm(u, false);
              return;
            }
            if (e.pointerType !== "touch") setHoverNorm(u, true);
          }}
          onPointerUp={(e) => endPointer(e, false)}
          onPointerCancel={(e) => endPointer(e, true)}
          onPointerLeave={() => { if (!disabled && !rt.current.pressed && !rt.current.touchPinned) setHoverNorm(null); }}
          onBlur={() => { if (!rt.current.pressed) { rt.current.kbAnchor = null; setHoverNorm(null); } }}
          onKeyDown={(e) => {
            if (disabled) return;
            const r = rt.current, maxIdx = points.length - 1;
            if (e.key === "Escape") {
              e.preventDefault(); r.kbAnchor = null; setHoverNorm(null);
              setLiveStatus(`${resolvedPeriod}: ${formatValue(lastPt.value)}, ${fmtPct(restPct)}`);
              return;
            }
            const nextMap: Record<string, number> = {
              ArrowRight: clamp((r.active ? r.kbIdx : 0) + 1, 0, maxIdx),
              ArrowLeft: clamp((r.active ? r.kbIdx : maxIdx) - 1, 0, maxIdx),
              Home: 0, End: maxIdx,
            };
            if (!(e.key in nextMap)) return;
            e.preventDefault();
            const nextIdx = nextMap[e.key];
            if (e.shiftKey) {
              if (r.kbAnchor === null) r.kbAnchor = r.active ? r.kbIdx : nextIdx;
              r.kbIdx = nextIdx;
              setRangeNorm(r.kbAnchor / maxIdx, nextIdx / maxIdx);
              const lo = Math.min(r.kbAnchor, nextIdx), hi = Math.max(r.kbAnchor, nextIdx);
              const d = points[hi].value - points[lo].value;
              setLiveStatus(`${points[lo].label} to ${points[hi].label}: ${formatDelta(d)}, ${fmtPct(pctOf(d, points[lo].value))}`);
            } else {
              r.kbAnchor = null; r.kbIdx = nextIdx;
              setHoverNorm(nextIdx / maxIdx, false);
              setLiveStatus(`${points[nextIdx].label}: ${formatValue(points[nextIdx].value)}`);
            }
          }}
          className={`relative h-[96px] w-full touch-none rounded-[10px] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${disabled ? "pointer-events-none" : "cursor-crosshair"}`}
        >
          <svg width={geom.w} height={CHART_H} viewBox={`0 0 ${geom.w} ${CHART_H}`} aria-hidden="true" className="block h-full w-full overflow-visible text-[var(--sp-accent)] transition-colors duration-150 motion-reduce:transition-none">
            <defs>
              <linearGradient id={baseGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--sp-ink)" }} stopOpacity="0.16" />
                <stop offset="100%" style={{ stopColor: "var(--sp-ink)" }} stopOpacity="0" />
              </linearGradient>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.19" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={lineGradId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={CHART_H}>
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.12" />
                <stop offset="18%" stopColor="currentColor" stopOpacity="0.38" />
                <stop offset="84%" stopColor="currentColor" stopOpacity="0.34" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
              </linearGradient>
              <clipPath id={clipId}>
                <rect ref={(el) => { dom.current.clipRect = el; }} x="0" y="0" width={geom.w} height={CHART_H} />
              </clipPath>
            </defs>

            <rect ref={(el) => { dom.current.rangeBand = el; }} x={PAD_X} y="2" width="0" height={CHART_H - 4} rx="4" fill="currentColor" style={{ opacity: 0 }} />
            <path ref={(el) => { dom.current.baseArea = el; }} d={geom.areaPath} fill={`url(#${baseGradId})`} style={{ opacity: 0.56 }} />
            <line ref={(el) => { dom.current.refLine = el; }} x1={PAD_X} x2={geom.w - PAD_X} y1={geom.ys[0]} y2={geom.ys[0]} stroke="var(--sp-ink)" strokeWidth="1" strokeDasharray="2.5 3" style={{ opacity: 0 }} />
            <path ref={(el) => { dom.current.basePath = el; }} d={geom.linePath} fill="none" stroke="var(--sp-ink)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />

            <g clipPath={`url(#${clipId})`}>
              <path ref={(el) => { dom.current.areaPath = el; }} d={geom.areaPath} fill={`url(#${gradId})`} style={{ opacity: 0 }} />
              <path ref={(el) => { dom.current.activeLine = el; }} d={geom.linePath} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0 }} />
            </g>

            <path ref={(el) => { dom.current.caliper = el; }} d="" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0 }} />

            <g ref={(el) => { dom.current.restGroup = el; }}>
              <circle cx={geom.xs[geom.xs.length - 1]} cy={geom.ys[geom.ys.length - 1]} r="6.5" fill="var(--sp-ink)" style={{ opacity: 0.1 }} />
              <circle cx={geom.xs[geom.xs.length - 1]} cy={geom.ys[geom.ys.length - 1]} r="3" fill="var(--sp-ink)" stroke="var(--sp-bg)" strokeWidth="1.5" />
            </g>

            <line ref={(el) => { dom.current.anchorLine = el; }} x1={PAD_X} x2={PAD_X} y1={3} y2={CHART_H - 1} stroke={`url(#${lineGradId})`} strokeWidth="1" style={{ opacity: 0 }} />
            <line ref={(el) => { dom.current.probeLine = el; }} x1={geom.w - PAD_X} x2={geom.w - PAD_X} y1={3} y2={CHART_H - 1} stroke={`url(#${lineGradId})`} strokeWidth="1" style={{ opacity: 0 }} />

            <g ref={(el) => { dom.current.anchorGroup = el; }} style={{ opacity: 0 }}>
              <circle ref={(el) => { dom.current.anchorPulse = el; }} r="3.25" fill="none" stroke="currentColor" strokeWidth="1.25" style={{ opacity: 0 }} />
              <circle r="3.25" fill="var(--sp-bg)" stroke="currentColor" strokeWidth="2" />
            </g>
            <g ref={(el) => { dom.current.probeGroup = el; }} style={{ opacity: 0 }}>
              <circle ref={(el) => { dom.current.probeHalo = el; }} r="8" fill="currentColor" style={{ opacity: 0.14 }} />
              <circle r="3.75" fill="currentColor" stroke="var(--sp-bg)" strokeWidth="2" />
            </g>
          </svg>
        </div>

        <div className="relative mt-[6px] h-[18px] w-full">
          <div ref={(el) => { dom.current.axisRow = el; }} aria-hidden="true" className="flex h-full items-center justify-between px-[2px] text-[10px] leading-none font-medium text-[#9A9A9A] tabular-nums dark:text-[#5E5E5E]">
            <span>{points[0].label}</span>
            <span>{midLabel}</span>
            <span>{lastPt.label}</span>
          </div>
          <span
            ref={(el) => { dom.current.footPill = el; }}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className="pointer-events-none absolute top-0 left-0 inline-flex h-[18px] items-center rounded-[5px] bg-[#F2F2F2] px-[6px] text-[10px] leading-none font-medium whitespace-nowrap text-[#141414] tabular-nums dark:bg-[#242424] dark:text-[#FAFAFA]"
          >
            {lastPt.label}
          </span>
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveStatus}</span>
      </div>
    );
  }
);
