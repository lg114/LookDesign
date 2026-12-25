"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface FluidTextUnfoldProps {
  text?: string;
  collapsedLines?: number;
  expanded?: boolean;
  defaultExpanded?: boolean;
  onToggle?: (expanded: boolean) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_TEXT =
  "Good interfaces feel quiet before you touch them. Great motion clarifies space, carries real weight, and settles naturally without asking for attention.";
const DEFAULT_LINE_H = 22;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function measureLineHeight(el: HTMLElement): number {
  const cs = window.getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight);
  if (Number.isFinite(lh) && lh > 0) return lh;
  const fs = parseFloat(cs.fontSize);
  return Number.isFinite(fs) && fs > 0 ? fs * 1.6 : DEFAULT_LINE_H;
}

export function FluidTextUnfold({
  text = DEFAULT_TEXT,
  collapsedLines = 2,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onToggle,
  disabled = false,
  className = "",
}: FluidTextUnfoldProps) {
  const contentId = useId();
  const initialCollapsedH = Math.max(1, collapsedLines) * DEFAULT_LINE_H;

  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const expanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;
  const [liveStatus, setLiveStatus] = useState("");

  const dom = useRef({
    viewport: null as HTMLDivElement | null,
    maskWrap: null as HTMLDivElement | null,
    text: null as HTMLParagraphElement | null,
    chevron: null as HTMLSpanElement | null,
  });

  const st = useRef({
    rafId: 0,
    lastTs: 0,
    reduced: false,
    expanded,
    lineH: DEFAULT_LINE_H,
    collapsedH: initialCollapsedH,
    expandedH: initialCollapsedH * 2,
    h: { p: initialCollapsedH, v: 0, t: initialCollapsedH },
    veil: { p: expanded ? 1 : 0, v: 0, t: expanded ? 1 : 0 },
  });

  const paintAll = useCallback(() => {
    const a = st.current;
    const d = dom.current;
    const veilProg = clamp(a.veil.p, 0, 1);
    const heightProg = clamp((a.h.p - a.collapsedH) / Math.max(1, a.expandedH - a.collapsedH), 0, 1);
    const mistAlpha = clamp(1 - Math.sin(heightProg * Math.PI) * 0.55, 0.45, 1);

    if (d.viewport) d.viewport.style.height = `${Math.max(a.collapsedH, a.h.p).toFixed(2)}px`;
    if (d.maskWrap) {
      const s = d.maskWrap.style;
      if (veilProg >= 0.995 && mistAlpha >= 0.99) {
        s.maskImage = s.webkitMaskImage = "none";
      } else {
        const lh = a.lineH;
        const shift = veilProg * lh * 4.91;
        const alpha = mistAlpha.toFixed(3);
        const mask = `linear-gradient(#000,#000),linear-gradient(to right,rgba(0,0,0,${alpha}) 0%,rgba(0,0,0,${alpha}) calc(100% + ${(shift - lh * 4.36).toFixed(1)}px),rgba(0,0,0,0) calc(100% + ${(shift - lh * 2.64).toFixed(1)}px),rgba(0,0,0,0) 100%)`;
        s.maskImage = s.webkitMaskImage = mask;
        s.maskSize = s.webkitMaskSize = `100% calc(100% - ${lh}px), 100% ${lh}px`;
        s.maskPosition = s.webkitMaskPosition = "0 0, 0 100%";
        s.maskRepeat = s.webkitMaskRepeat = "no-repeat, no-repeat";
      }
    }
    if (d.chevron) d.chevron.style.transform = `rotate(${(veilProg * 180).toFixed(2)}deg)`;
  }, []);

  const kickLoop = useCallback(() => {
    const a = st.current;
    if (a.rafId !== 0) return;
    a.lastTs = 0;
    const tick = (now: number) => {
      const dt = a.lastTs ? Math.min(0.032, (now - a.lastTs) / 1000) : 0.016;
      a.lastTs = now;
      if (a.reduced) {
        a.h.p = a.h.t; a.h.v = 0;
        a.veil.p = a.veil.t; a.veil.v = 0;
        paintAll();
        a.rafId = 0;
        return;
      }
      a.h.v += ((a.h.t - a.h.p) * 240 - a.h.v * 25) * dt;
      a.h.p += a.h.v * dt;
      a.veil.v += ((a.veil.t - a.veil.p) * 280 - a.veil.v * 26) * dt;
      a.veil.p += a.veil.v * dt;
      paintAll();

      if (Math.abs(a.h.p - a.h.t) < 0.12 && Math.abs(a.h.v) < 0.5 && Math.abs(a.veil.p - a.veil.t) < 0.005 && Math.abs(a.veil.v) < 0.03) {
        a.h.p = a.h.t; a.h.v = 0;
        a.veil.p = a.veil.t; a.veil.v = 0;
        paintAll();
        a.rafId = 0;
        return;
      }
      a.rafId = window.requestAnimationFrame(tick);
    };
    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const syncMetrics = useCallback((snapIfIdle: boolean) => {
    const el = dom.current.text;
    if (!el) return;
    const lh = measureLineHeight(el);
    const nextCollapsed = Math.max(1, collapsedLines) * lh;
    const fullH = Math.max(nextCollapsed, Math.ceil(el.scrollHeight));
    const a = st.current;
    a.lineH = lh;
    a.collapsedH = nextCollapsed;
    a.expandedH = fullH;
    a.h.t = a.expanded ? fullH : nextCollapsed;
    if (snapIfIdle && a.rafId === 0) a.h.p = a.h.t;
  }, [collapsedLines]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { st.current.reduced = mq.matches; };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => { if (disabled) setLiveStatus(""); }, [disabled]);

  useLayoutEffect(() => {
    syncMetrics(true);
    paintAll();
  }, [collapsedLines, text, syncMetrics, paintAll]);

  useEffect(() => {
    const el = dom.current.text;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (el.getBoundingClientRect().width <= 0) return;
      syncMetrics(true);
      paintAll();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [collapsedLines, syncMetrics, paintAll]);

  useEffect(() => {
    const a = st.current;
    return () => { if (a.rafId !== 0) { window.cancelAnimationFrame(a.rafId); a.rafId = 0; } };
  }, []);

  useEffect(() => {
    if (st.current.expanded === expanded) return;
    st.current.expanded = expanded;
    syncMetrics(false);
    st.current.veil.t = expanded ? 1 : 0;
    kickLoop();
  }, [expanded, collapsedLines, syncMetrics, kickLoop]);

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (disabled) return;
    if (e.type === "click" && window.getSelection?.()?.toString()) return;
    e.stopPropagation();
    const next = !st.current.expanded;
    if (controlledExpanded === undefined) {
      st.current.expanded = next;
      setInternalExpanded(next);
      syncMetrics(false);
      st.current.veil.t = next ? 1 : 0;
      kickLoop();
    }
    setLiveStatus(next ? "Expanded full text" : "Collapsed text");
    onToggle?.(next);
  };

  return (
    <div onClick={handleToggle} className={`group relative w-[258px] max-w-full select-none ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}>
      <div ref={(el) => { dom.current.viewport = el; }} id={contentId} className="relative w-full overflow-hidden" style={{ height: `${initialCollapsedH}px` }}>
        <div ref={(el) => { dom.current.maskWrap = el; }} className="h-full w-full overflow-hidden">
          <p ref={(el) => { dom.current.text = el; }} className="m-0 text-[13.5px] leading-[22px] font-normal tracking-[-0.012em] text-[#333333] select-text dark:text-[#DEDEDE]">
            {text}
            <span className="inline-block w-[56px]" aria-hidden="true" />
          </p>
        </div>

        <button
          type="button"
          disabled={disabled}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={handleToggle}
          className={`absolute right-0 bottom-0 z-10 inline-flex h-[22px] items-center gap-[3px] rounded-full bg-transparent pl-[8px] text-[12.5px] leading-none font-medium tracking-[-0.01em] text-[#141414] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:text-[#FAFAFA] dark:focus-visible:outline-white/75 ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:opacity-75"}`}
        >
          <span>{expanded ? "less" : "more"}</span>
          <span ref={(el) => { dom.current.chevron = el; }} aria-hidden="true" className="inline-flex h-[12px] w-[12px] items-center justify-center text-[#666666] dark:text-[#9E9E9E]">
            <ChevronDown className="h-[11.5px] w-[11.5px]" strokeWidth={2.2} />
          </span>
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
