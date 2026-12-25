"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef, useState } from "react";

export interface OpticalSpecLoupeProps {
  word?: string;
  caption?: string;
  disabled?: boolean;
  className?: string;
}

export interface OpticalSpecLoupeHandle {
  setNormalizedLoupe: (point: { nx: number; ny: number; zoom?: number } | null) => void;
  toggleZoom: () => void;
  reset: () => void;
}

interface GlyphBox {
  char: string; left: number; width: number; top: number; bottom: number;
  anatomy: "cap" | "asc" | "x-h" | "desc";
}

interface StageMetrics {
  width: number; height: number; wordLeft: number; wordRight: number;
  baselineY: number; capY: number; xHeightY: number; descenderY: number;
  subTop: number; subBottom: number; subBaselineY: number; glyphs: GlyphBox[];
}

interface Spring1D { x: number; v: number; target: number; }

const LENS_SIZE = 108;
const R = LENS_SIZE / 2;
const ZOOM_DEFAULT = 1.72;
const ZOOM_HIGH = 2.4;
const ASC = new Set(["b", "d", "f", "h", "k", "l", "t"]);
const DESC = new Set(["g", "j", "p", "q", "y"]);
const ARROWS: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
const CARDINALS_D = `M${R} 2V6M${R} ${LENS_SIZE - 6}V${LENS_SIZE - 2}M2 ${R}H6M${LENS_SIZE - 6} ${R}H${LENS_SIZE - 2}`;
const CROSSHAIR_D = `M${R - 9} ${R}H${R - 3}M${R + 3} ${R}H${R + 9}M${R} ${R - 9}V${R - 3}M${R} ${R + 3}V${R + 9}`;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const classifyGlyph = (ch: string): GlyphBox["anatomy"] =>
  ch >= "A" && ch <= "Z" ? "cap" : DESC.has(ch) ? "desc" : ASC.has(ch) ? "asc" : "x-h";

function stepSpring(s: Spring1D, k: number, zeta: number, dt: number): boolean {
  s.v += (-k * (s.x - s.target) - 2 * zeta * Math.sqrt(k) * s.v) * dt;
  s.x += s.v * dt;
  if (Math.abs(s.x - s.target) < 0.001 && Math.abs(s.v) < 0.001) { s.x = s.target; s.v = 0; return false; }
  return true;
}

export const OpticalSpecLoupe = forwardRef<OpticalSpecLoupeHandle, OpticalSpecLoupeProps>(
  function OpticalSpecLoupe(
    { word = "Typography", caption = "Rhythm, counter, and optical balance.", disabled = false, className = "" },
    ref
  ) {
    const uid = useId();
    const gridId = `${uid}-grid`;
    const specId = `${uid}-spec`;

    const dom = useRef({
      stage: null as HTMLDivElement | null, word: null as HTMLSpanElement | null, wordStrut: null as HTMLSpanElement | null,
      sub: null as HTMLSpanElement | null, subStrut: null as HTMLSpanElement | null, wrap: null as HTMLDivElement | null,
      mag: null as HTMLDivElement | null, hudPill: null as HTMLDivElement | null, hudText: null as HTMLSpanElement | null,
      glyphBox: null as SVGRectElement | null, brkGroup: null as SVGGElement | null,
      brkPath: null as SVGPathElement | null, brkLabel: null as SVGTextElement | null,
    });

    const st = useRef({
      metrics: null as StageMetrics | null, zoomHigh: false, reduced: false,
      pointerId: null as number | null, downPos: null as { x: number; y: number } | null,
      dragged: false, kbActive: false, rafId: 0, lastTs: 0, lastHud: "", lastIdx: -2, seeded: false,
      open: { x: 0, v: 0, target: 0 }, x: { x: 160, v: 0, target: 160 },
      y: { x: 110, v: 0, target: 110 }, zoom: { x: ZOOM_DEFAULT, v: 0, target: ZOOM_DEFAULT },
    });

    const [metrics, setMetrics] = useState<StageMetrics | null>(null);
    const [zoomHigh, setZoomHigh] = useState(false);
    const [loupeVisible, setLoupeVisible] = useState(false);

    const measureStage = useCallback(() => {
      const { stage, word: wordEl, wordStrut, sub, subStrut } = dom.current;
      if (!stage || !wordEl || !wordStrut) return;
      const sr = stage.getBoundingClientRect();
      if (sr.width <= 0 || sr.height <= 0) return;

      const wr = wordEl.getBoundingClientRect();
      const cs = window.getComputedStyle(wordEl);
      const fs = parseFloat(cs.fontSize) || 38;
      const baselineY = wordStrut.getBoundingClientRect().top - sr.top;

      let capAsc = fs * 0.72, xAsc = fs * 0.52, descD = fs * 0.22;
      const ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
      if (ctx) {
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        capAsc = ctx.measureText("T").actualBoundingBoxAscent || capAsc;
        xAsc = ctx.measureText("x").actualBoundingBoxAscent || xAsc;
        descD = ctx.measureText("y").actualBoundingBoxDescent || descD;
      }

      const capY = baselineY - capAsc;
      const xHeightY = baselineY - xAsc;
      const descenderY = baselineY + descD;

      const glyphs: GlyphBox[] = [];
      const tn = wordEl.firstChild;
      if (tn && tn.nodeType === Node.TEXT_NODE) {
        const str = tn.textContent ?? "";
        const range = document.createRange();
        for (let i = 0; i < str.length; i++) {
          const ch = str[i];
          if (ch === " ") continue;
          range.setStart(tn, i);
          range.setEnd(tn, i + 1);
          const r = range.getBoundingClientRect();
          if (r.width <= 0) continue;
          const anatomy = classifyGlyph(ch);
          glyphs.push({
            char: ch, left: r.left - sr.left, width: r.width,
            top: anatomy === "cap" || anatomy === "asc" ? capY : xHeightY,
            bottom: anatomy === "desc" ? descenderY : baselineY, anatomy,
          });
        }
        range.detach();
      }

      const subR = sub?.getBoundingClientRect();
      const subSR = subStrut?.getBoundingClientRect();
      const next: StageMetrics = {
        width: sr.width, height: sr.height, wordLeft: wr.left - sr.left, wordRight: wr.right - sr.left,
        baselineY, capY, xHeightY, descenderY,
        subTop: subR ? subR.top - sr.top : baselineY + 18,
        subBottom: subR ? subR.bottom - sr.top : baselineY + 34,
        subBaselineY: subSR ? subSR.top - sr.top : baselineY + 30,
        glyphs,
      };
      const s = st.current;
      s.metrics = next;
      setMetrics(next);
      if (!s.seeded) {
        s.x.x = s.x.target = next.width * 0.5;
        s.y.x = s.y.target = next.baselineY - xAsc * 0.4;
        s.seeded = true;
      }
    }, []);

    const applyFrame = useCallback(() => {
      const s = st.current;
      const m = s.metrics;
      const { wrap, mag, hudPill, hudText, glyphBox, brkGroup, brkPath, brkLabel } = dom.current;
      if (!m || !wrap || !mag) return;

      const open = clamp(s.open.x, 0, 1.15);
      const lx = s.x.x, ly = s.y.x;
      const zoom = clamp(s.zoom.x, 1.2, 3);

      if (open <= 0.008) {
        wrap.style.opacity = "0";
        wrap.style.visibility = "hidden";
        wrap.style.transform = `translate(${(lx - R).toFixed(2)}px, ${(ly - R).toFixed(2)}px) scale(0.45)`;
        return;
      }

      wrap.style.visibility = "visible";
      wrap.style.opacity = clamp(open * 1.15, 0, 1).toFixed(3);
      wrap.style.transform = `translate(${(lx - R).toFixed(2)}px, ${(ly - R).toFixed(2)}px) scale(${(0.48 + 0.52 * open).toFixed(4)})`;
      mag.style.transform = `translate(${(R - lx * zoom).toFixed(2)}px, ${(R - ly * zoom).toFixed(2)}px) scale(${zoom.toFixed(4)})`;
      if (hudPill) {
        hudPill.style.transform = ly + R + 30 > m.height ? `translate(-50%, ${-(LENS_SIZE + 28)}px)` : "translate(-50%, 7px)";
      }

      let activeIdx = -1;
      if (ly >= m.capY - 14 && ly <= m.descenderY + 14) {
        activeIdx = m.glyphs.findIndex((g) => lx >= g.left - 1.5 && lx <= g.left + g.width + 1.5);
      }

      if (activeIdx !== s.lastIdx) {
        s.lastIdx = activeIdx;
        if (activeIdx >= 0 && glyphBox && brkGroup) {
          const g = m.glyphs[activeIdx];
          const x1 = g.left.toFixed(2), x2 = (g.left + g.width).toFixed(2), by = m.capY - 6.5;
          glyphBox.setAttribute("x", x1);
          glyphBox.setAttribute("y", g.top.toFixed(2));
          glyphBox.setAttribute("width", g.width.toFixed(2));
          glyphBox.setAttribute("height", Math.max(2, g.bottom - g.top).toFixed(2));
          glyphBox.style.opacity = "1";
          brkPath?.setAttribute("d", `M${x1} ${(by - 2.2).toFixed(2)}V${(by + 2.2).toFixed(2)}M${x1} ${by.toFixed(2)}H${x2}M${x2} ${(by - 2.2).toFixed(2)}V${(by + 2.2).toFixed(2)}`);
          if (brkLabel) {
            brkLabel.setAttribute("x", (g.left + g.width / 2).toFixed(2));
            brkLabel.setAttribute("y", (by - 3.6).toFixed(2));
            brkLabel.textContent = g.width.toFixed(1);
          }
          brkGroup.style.opacity = "1";
        } else {
          if (glyphBox) glyphBox.style.opacity = "0";
          if (brkGroup) brkGroup.style.opacity = "0";
        }
      }

      if (hudText) {
        const zt = `${zoom.toFixed(1)}×`;
        const nextStr = activeIdx >= 0
          ? `‘${m.glyphs[activeIdx].char}’  ${m.glyphs[activeIdx].width.toFixed(1)}px  ·  ${m.glyphs[activeIdx].anatomy}  ·  ${zt}`
          : ly >= m.subTop - 6 && ly <= m.subBottom + 6
            ? `12px / 1.4  ·  BASE  ·  ${zt}`
            : `x:${Math.round(lx)}  y:${Math.round(ly)}  ·  ${zt}`;
        if (nextStr !== s.lastHud) { s.lastHud = nextStr; hudText.textContent = nextStr; }
      }
    }, []);

    const tick = useCallback((now: number) => {
      const s = st.current;
      const dt = s.lastTs ? Math.min(0.032, (now - s.lastTs) / 1000) : 0.016;
      s.lastTs = now;
      if (s.reduced) {
        for (const sp of [s.open, s.x, s.y, s.zoom]) { sp.x = sp.target; sp.v = 0; }
        applyFrame();
        s.rafId = 0;
        return;
      }
      const moving = [
        stepSpring(s.open, 360, 0.78, dt),
        stepSpring(s.x, 520, 0.86, dt),
        stepSpring(s.y, 520, 0.86, dt),
        stepSpring(s.zoom, 340, 0.8, dt),
      ].some(Boolean);
      applyFrame();
      if (moving) s.rafId = requestAnimationFrame(tick);
      else { s.rafId = 0; s.lastTs = 0; }
    }, [applyFrame]);

    const wake = useCallback(() => {
      const s = st.current;
      if (!s.rafId) { s.lastTs = 0; s.rafId = requestAnimationFrame(tick); }
    }, [tick]);

    const moveToPoint = useCallback((px: number, py: number, open = true, snapIfClosed = false) => {
      const s = st.current, m = s.metrics;
      if (!m) return;
      const cx = clamp(px, 16, Math.max(16, m.width - 16));
      const cy = clamp(py, 16, Math.max(16, m.height - 16));
      if (snapIfClosed && s.open.x < 0.04) { s.x.x = cx; s.x.v = 0; s.y.x = cy; s.y.v = 0; }
      s.x.target = cx; s.y.target = cy; s.open.target = open ? 1 : 0;
      setLoupeVisible(open);
      wake();
    }, [wake]);

    const dismissLoupe = useCallback(() => {
      st.current.open.target = 0;
      st.current.kbActive = false;
      setLoupeVisible(false);
      wake();
    }, [wake]);

    const toggleZoom = useCallback(() => {
      const next = !st.current.zoomHigh;
      st.current.zoomHigh = next;
      setZoomHigh(next);
      st.current.zoom.target = next ? ZOOM_HIGH : ZOOM_DEFAULT;
      wake();
    }, [wake]);

    useImperativeHandle(ref, () => ({
      setNormalizedLoupe(point) {
        const m = st.current.metrics;
        if (!point || !m) { dismissLoupe(); return; }
        if (typeof point.zoom === "number") st.current.zoom.target = point.zoom;
        moveToPoint(point.nx * m.width, point.ny * m.height, true, true);
      },
      toggleZoom,
      reset() {
        st.current.zoomHigh = false; setZoomHigh(false);
        st.current.zoom.target = ZOOM_DEFAULT; dismissLoupe();
      },
    }), [dismissLoupe, moveToPoint, toggleZoom]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => { st.current.reduced = mq.matches; };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, []);

    useEffect(() => {
      measureStage();
      const stageEl = dom.current.stage;
      if (!stageEl) return;
      const ro = new ResizeObserver((entries) => {
        const r = entries[0]?.contentRect;
        if (r && r.width > 0 && r.height > 0) measureStage();
      });
      ro.observe(stageEl);
      let cancelled = false;
      document.fonts?.ready.then(() => { if (!cancelled) measureStage(); });
      const s = st.current;
      return () => { cancelled = true; ro.disconnect(); if (s.rafId) cancelAnimationFrame(s.rafId); };
    }, [measureStage, word, caption]);

    useEffect(() => { applyFrame(); }, [metrics, applyFrame]);

    const localPt = (cx: number, cy: number) => {
      const r = dom.current.stage?.getBoundingClientRect();
      return r ? { x: cx - r.left, y: cy - r.top } : null;
    };

    const renderTypography = (isXray: boolean) => (
      <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
        <div className="relative inline-flex items-baseline">
          <span ref={isXray ? undefined : (el) => { dom.current.word = el; }} className="text-[36px] leading-[1.08] font-medium tracking-[-0.036em] text-[#141414] sm:text-[38px] dark:text-[#FAFAFA]">
            {word}
          </span>
          {!isXray && <span ref={(el) => { dom.current.wordStrut = el; }} aria-hidden="true" className="inline-block h-0 w-0 align-baseline" />}
        </div>
        <div className="relative mt-2 inline-flex items-baseline">
          <span ref={isXray ? undefined : (el) => { dom.current.sub = el; }} className={`text-[12px] leading-[1.4] tracking-[-0.005em] ${isXray ? "text-[#525252] dark:text-[#A3A3A3]" : "text-[#6E6E6E] dark:text-[#8A8A8A]"}`}>
            {caption}
          </span>
          {!isXray && <span ref={(el) => { dom.current.subStrut = el; }} aria-hidden="true" className="inline-block h-0 w-0 align-baseline" />}
        </div>
      </div>
    );

    const guides = metrics ? [
      { y: metrics.capY, label: "CAP", left: true, stroke: "stroke-[#2563EB]/55 dark:stroke-[#60A5FA]/55", fill: "fill-[#2563EB]/85 dark:fill-[#60A5FA]/85", sw: "0.6", dash: "2.5 2" },
      { y: metrics.xHeightY, label: "x-H", left: false, stroke: "stroke-[#0284C7]/50 dark:stroke-[#38BDF8]/50", fill: "fill-[#0284C7]/85 dark:fill-[#38BDF8]/85", sw: "0.6", dash: "2 2" },
      { y: metrics.baselineY, label: "BASE", left: true, stroke: "stroke-[#E11D48]/75 dark:stroke-[#FB7185]/75", fill: "fill-[#E11D48]/90 dark:fill-[#FB7185]/90", sw: "0.7" },
      { y: metrics.descenderY, label: "DESC", left: false, stroke: "stroke-black/[0.24] dark:stroke-white/[0.26]", fill: "fill-black/50 dark:fill-white/50", sw: "0.55", dash: "2 2" },
    ] : [];

    const slotXs = metrics
      ? [...metrics.glyphs.map((g) => g.left), ...(metrics.glyphs.length ? [metrics.glyphs.at(-1)!.left + metrics.glyphs.at(-1)!.width] : [])]
      : [];

    return (
      <div
        ref={(el) => { dom.current.stage = el; }}
        role="application"
        tabIndex={disabled ? -1 : 0}
        aria-label={`Optical typography loupe inspecting ${word}. Move pointer or use arrow keys to inspect metrics, click or press space to toggle magnification.`}
        aria-roledescription="optical magnifier"
        onPointerEnter={(e) => {
          if (disabled || e.pointerType === "touch") return;
          const pt = localPt(e.clientX, e.clientY);
          if (pt) moveToPoint(pt.x, pt.y, true, true);
        }}
        onPointerMove={(e) => {
          const s = st.current;
          if (disabled || (e.pointerType === "touch" && s.pointerId !== e.pointerId)) return;
          const pt = localPt(e.clientX, e.clientY);
          if (!pt) return;
          if (s.downPos && Math.hypot(pt.x - s.downPos.x, pt.y - s.downPos.y) > 6) s.dragged = true;
          moveToPoint(pt.x, pt.y, true, false);
        }}
        onPointerLeave={(e) => { if (!disabled && e.pointerType !== "touch" && !st.current.kbActive) dismissLoupe(); }}
        onPointerDown={(e) => {
          if (disabled) return;
          const pt = localPt(e.clientX, e.clientY);
          if (!pt) return;
          st.current.pointerId = e.pointerId; st.current.downPos = pt; st.current.dragged = false;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          moveToPoint(pt.x, pt.y, true, e.pointerType === "touch");
        }}
        onPointerUp={(e) => {
          if (disabled) return;
          const s = st.current;
          if (s.pointerId === e.pointerId) {
            s.pointerId = null;
            try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
          }
          if (!s.dragged) toggleZoom();
          else if (e.pointerType === "touch") dismissLoupe();
          s.downPos = null; s.dragged = false;
        }}
        onPointerCancel={() => { st.current.pointerId = null; st.current.downPos = null; st.current.dragged = false; dismissLoupe(); }}
        onFocus={() => {
          const m = st.current.metrics;
          if (disabled || !m) return;
          st.current.kbActive = true;
          moveToPoint(m.width * 0.5, (m.capY + m.baselineY) * 0.5, true, true);
        }}
        onBlur={() => { if (!disabled) dismissLoupe(); }}
        onKeyDown={(e) => {
          const s = st.current;
          if (disabled || !s.metrics) return;
          const dir = ARROWS[e.key];
          if (dir) {
            e.preventDefault(); s.kbActive = true;
            const step = e.shiftKey ? 28 : 14;
            moveToPoint(s.x.target + dir[0] * step, s.y.target + dir[1] * step, true, false);
          } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleZoom(); }
          else if (e.key === "Escape") { e.preventDefault(); dismissLoupe(); }
        }}
        className={`relative h-full w-full touch-none overflow-hidden rounded-[inherit] select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-black/25 dark:focus-visible:ring-white/30 ${
          disabled ? "cursor-default" : loupeVisible ? "cursor-none" : "cursor-crosshair"
        } ${className}`}
      >
        {renderTypography(false)}

        <div
          ref={(el) => { dom.current.wrap = el; }}
          aria-hidden="true"
          style={{ width: LENS_SIZE, height: LENS_SIZE, opacity: 0, visibility: "hidden", transformOrigin: "50% 50%" }}
          className="pointer-events-none absolute top-0 left-0 z-20"
        >
          <div className="relative h-full w-full overflow-hidden rounded-full bg-[#FFFFFF] ring-1 ring-black/[0.14] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.18),0_2px_6px_rgba(0,0,0,0.08)] dark:bg-[#191919] dark:ring-white/[0.2] dark:shadow-none">
            <div ref={(el) => { dom.current.mag = el; }} style={{ width: metrics?.width ?? 320, height: metrics?.height ?? 220, transformOrigin: "0 0" }} className="pointer-events-none absolute top-0 left-0">
              {metrics && (
                <svg width={metrics.width} height={metrics.height} viewBox={`0 0 ${metrics.width} ${metrics.height}`} className="pointer-events-none absolute inset-0 h-full w-full">
                  <defs>
                    <pattern id={gridId} width="8" height="8" patternUnits="userSpaceOnUse">
                      <path d="M 8 0 L 0 0 0 8" fill="none" className="stroke-black/[0.045] dark:stroke-white/[0.055]" strokeWidth="0.6" />
                    </pattern>
                  </defs>
                  <rect width={metrics.width} height={metrics.height} fill={`url(#${gridId})`} />
                  {slotXs.map((x, idx) => (
                    <line key={idx} x1={x} y1={metrics.capY - 3} x2={x} y2={metrics.descenderY + 3} className="stroke-black/[0.1] dark:stroke-white/[0.11]" strokeWidth="0.55" strokeDasharray="1.5 1.5" />
                  ))}
                  {guides.map((g) => (
                    <g key={g.label}>
                      <line x1={0} y1={g.y} x2={metrics.width} y2={g.y} className={g.stroke} strokeWidth={g.sw} strokeDasharray={g.dash} />
                      <text x={g.left ? metrics.wordLeft - 6 : metrics.wordRight + 5} y={g.y + 2} textAnchor={g.left ? "end" : "start"} className={`font-mono text-[5.5px] font-medium ${g.fill}`}>{g.label}</text>
                    </g>
                  ))}
                  <line x1={metrics.wordLeft - 14} y1={metrics.subBaselineY} x2={metrics.wordRight + 14} y2={metrics.subBaselineY} className="stroke-[#E11D48]/40 dark:stroke-[#FB7185]/40" strokeWidth="0.55" strokeDasharray="2 2" />
                  <rect ref={(el) => { dom.current.glyphBox = el; }} rx={1.5} style={{ opacity: 0 }} className="fill-[#E11D48]/[0.08] stroke-[#E11D48]/70 dark:fill-[#FB7185]/[0.11] dark:stroke-[#FB7185]/75" strokeWidth="0.7" />
                  <g ref={(el) => { dom.current.brkGroup = el; }} style={{ opacity: 0 }}>
                    <path ref={(el) => { dom.current.brkPath = el; }} fill="none" className="stroke-[#E11D48]/80 dark:stroke-[#FB7185]/85" strokeWidth="0.6" />
                    <text ref={(el) => { dom.current.brkLabel = el; }} textAnchor="middle" className="fill-[#E11D48] font-mono text-[5.8px] font-semibold dark:fill-[#FB7185]" />
                  </g>
                </svg>
              )}
              <div className="relative z-10 h-full w-full">{renderTypography(true)}</div>
            </div>

            <svg width={LENS_SIZE} height={LENS_SIZE} viewBox={`0 0 ${LENS_SIZE} ${LENS_SIZE}`} className="pointer-events-none absolute inset-0 z-20 h-full w-full">
              <defs>
                <linearGradient id={specId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                  <stop offset="32%" stopColor="#FFFFFF" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <circle cx={R} cy={R} r={R - 1} fill={`url(#${specId})`} className="opacity-70 dark:opacity-25" />
              <circle cx={R} cy={R} r={R - 1.5} fill="none" className="stroke-black/[0.06] dark:stroke-white/[0.09]" strokeWidth="1" />
              <path d={CARDINALS_D} fill="none" className="stroke-black/30 dark:stroke-white/35" strokeWidth="1" />
              <path d={CROSSHAIR_D} fill="none" className="stroke-[#E11D48]/65 dark:stroke-[#FB7185]/70" strokeWidth="0.9" />
            </svg>
          </div>

          <div
            ref={(el) => { dom.current.hudPill = el; }}
            style={{ transform: "translate(-50%, 7px)" }}
            className="pointer-events-none absolute top-full left-1/2 flex h-[20px] items-center rounded-full bg-[#141414] px-2 font-mono text-[9.5px] leading-none font-medium whitespace-nowrap text-[#FAFAFA] tabular-nums shadow-[0_4px_12px_rgba(0,0,0,0.16)] dark:bg-[#262626] dark:text-[#F5F5F5] dark:ring-1 dark:ring-white/[0.12] dark:shadow-none"
          >
            <span ref={(el) => { dom.current.hudText = el; }}>1.7×</span>
          </div>
        </div>

        <span className="sr-only" role="status" aria-live="polite">
          {loupeVisible ? `Magnification ${zoomHigh ? "2.4x" : "1.7x"}` : ""}
        </span>
      </div>
    );
  }
);
