"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface MinimapTocSection {
  id: string;
  title: string;
  body: string;
  level?: 0 | 1;
}

export interface MinimapTocRailHandle {
  setPreviewIndex: (index: number | null, scrollTo?: boolean) => void;
  scrollToIndex: (index: number) => void;
  reset: () => void;
}

export interface MinimapTocRailProps {
  sections?: readonly MinimapTocSection[];
  defaultActiveIndex?: number;
  onActiveChange?: (index: number, section: MinimapTocSection) => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MinimapTocRailHandle>;
}

const DEFAULT_SECTIONS: readonly MinimapTocSection[] = [
  { id: "overview", title: "Overview", body: "Quiet navigation keeps long documents legible without crowding the margin.", level: 0 },
  { id: "scale", title: "Scale", body: "Type size steps calmly so hierarchy reads clearly at a single glance.", level: 0 },
  { id: "spacing", title: "Spacing", body: "Consistent vertical rhythm separates sections without extra divider rules.", level: 1 },
  { id: "motion", title: "Motion", body: "Spring interpolation links scroll progress directly to the outline rail.", level: 0 },
  { id: "spring", title: "Spring", body: "Critically damped settling avoids distracting bounce on quick jumps.", level: 1 },
  { id: "focus", title: "Focus", body: "Keyboard arrows move cleanly between headings with synced active state.", level: 0 },
];

const SLOT_H = 20;
const RAIL_PAD_Y = 8;
const GAUSS_SIGMA = 28;
const TICK_K = 420, TICK_DAMP = 2 * Math.sqrt(TICK_K) * 0.78;
const LABEL_K = 440, LABEL_DAMP = 2 * Math.sqrt(LABEL_K) * 0.86;
const ALPHA_K = 360, ALPHA_DAMP = 2 * Math.sqrt(ALPHA_K) * 0.9;
const SCROLL_K = 240, SCROLL_DAMP = 2 * Math.sqrt(SCROLL_K) * 0.92;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const baseW = (level?: 0 | 1) => (level === 1 ? 10 : 16);

function step1D(v: number, dv: number, t: number, k: number, c: number, dt: number, eps: number, dvEps: number): [number, number, boolean] {
  dv += ((t - v) * k - dv * c) * dt;
  v += dv * dt;
  if (Math.abs(t - v) < eps && Math.abs(dv) < dvEps) return [t, 0, true];
  return [v, dv, false];
}

export function MinimapTocRail({
  sections = DEFAULT_SECTIONS,
  defaultActiveIndex = 0,
  onActiveChange,
  disabled = false,
  className = "",
  ref,
}: MinimapTocRailProps) {
  const safeSections = sections.length > 0 ? sections : DEFAULT_SECTIONS;
  const count = safeSections.length;
  const initIdx = clamp(defaultActiveIndex, 0, count - 1);

  const [activeIndex, setActiveIndex] = useState(initIdx);
  const [tooltipTitle, setTooltipTitle] = useState(safeSections[initIdx].title);

  const dom = useRef<{
    scroll: HTMLDivElement | null;
    article: HTMLDivElement | null;
    sections: (HTMLElement | null)[];
    rail: HTMLDivElement | null;
    bars: (HTMLSpanElement | null)[];
    btns: (HTMLButtonElement | null)[];
    tooltip: HTMLDivElement | null;
  }>({ scroll: null, article: null, sections: [], rail: null, bars: [], btns: [], tooltip: null });

  const rt = useRef({
    activeIdx: initIdx,
    onActiveChange,
    reduced: false,
    scrubbing: false,
    hoverY: null as number | null,
    hoveredIdx: null as number | null,
    autoScroll: false,
    scrollTarget: 0,
    scrollVel: 0,
    wake: () => {},
    widths: safeSections.map((s, i) => baseW(s.level) + (i === initIdx ? 8 : 0)),
    widthVels: safeSections.map(() => 0),
    tones: safeSections.map((_, i): number => (i === initIdx ? 1 : 0)),
    toneVels: safeSections.map(() => 0),
    labelY: RAIL_PAD_Y + initIdx * SLOT_H + SLOT_H / 2,
    labelYVel: 0,
    labelAlpha: 0,
    labelAlphaVel: 0,
  });

  useEffect(() => { rt.current.onActiveChange = onActiveChange; }, [onActiveChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { rt.current.reduced = mq.matches; };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const setActive = useCallback((next: number) => {
    const c = clamp(next, 0, count - 1);
    if (c === rt.current.activeIdx) return;
    rt.current.activeIdx = c;
    setActiveIndex(c);
    rt.current.onActiveChange?.(c, safeSections[c]);
  }, [count, safeSections]);

  const sectionScrollTop = useCallback((idx: number) => {
    const sc = dom.current.scroll;
    const el = dom.current.sections[idx];
    if (!sc || !el) return 0;
    const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    if (idx === 0) return 0;
    if (idx === count - 1) return max;
    return clamp(el.offsetTop - 22, 0, max);
  }, [count]);

  const paintAll = useCallback(() => {
    const p = rt.current;
    for (let i = 0; i < count; i++) {
      const bar = dom.current.bars[i];
      if (!bar) continue;
      const tone = clamp(p.tones[i], 0, 1);
      bar.style.width = `${Math.max(6, p.widths[i]).toFixed(2)}px`;
      bar.style.height = `${lerp(2, 2.5, Math.max(0, (tone - 0.35) / 0.65)).toFixed(2)}px`;
      bar.style.opacity = lerp(0.24, 1, tone).toFixed(3);
    }
    const alpha = clamp(p.labelAlpha, 0, 1);
    if (dom.current.tooltip) {
      dom.current.tooltip.style.opacity = alpha.toFixed(3);
      dom.current.tooltip.style.transform = `translate(${((1 - alpha) * 4).toFixed(2)}px, ${p.labelY.toFixed(2)}px) translateY(-50%)`;
    }
    if (dom.current.article) dom.current.article.style.opacity = lerp(1, 0.42, alpha).toFixed(3);
  }, [count]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = rt.current;
      const py = p.hoverY;

      const targetIdx = p.hoveredIdx;
      const labelYTarget = RAIL_PAD_Y + (targetIdx ?? p.activeIdx) * SLOT_H + SLOT_H / 2;
      const labelAlphaTarget = targetIdx !== null ? 1 : 0;

      let moving = false;
      for (let i = 0; i < count; i++) {
        const centerY = RAIL_PAD_Y + i * SLOT_H + SLOT_H / 2;
        const gauss = py !== null ? Math.exp(-Math.pow((py - centerY) / GAUSS_SIGMA, 2) * 1.6) : 0;
        const isActive = i === p.activeIdx;
        const wt = baseW(safeSections[i].level) + gauss * 12 + (isActive ? 8 : 0);
        const tt = isActive ? 1 : Math.min(0.92, gauss * 0.88);

        if (p.reduced) {
          p.widths[i] = wt; p.widthVels[i] = 0; p.tones[i] = tt; p.toneVels[i] = 0;
        } else {
          let wD: boolean, tD: boolean;
          [p.widths[i], p.widthVels[i], wD] = step1D(p.widths[i], p.widthVels[i], wt, TICK_K, TICK_DAMP, dt, 0.08, 0.6);
          [p.tones[i], p.toneVels[i], tD] = step1D(p.tones[i], p.toneVels[i], tt, TICK_K, TICK_DAMP, dt, 0.006, 0.04);
          if (!wD || !tD) moving = true;
        }
      }

      if (p.reduced) {
        p.labelY = labelYTarget; p.labelYVel = 0; p.labelAlpha = labelAlphaTarget; p.labelAlphaVel = 0;
        if (p.autoScroll && dom.current.scroll) {
          dom.current.scroll.scrollTop = p.scrollTarget; p.autoScroll = false; p.scrollVel = 0;
        }
        paintAll(); lastTs = 0; return;
      }

      let lyD: boolean, laD: boolean;
      [p.labelY, p.labelYVel, lyD] = step1D(p.labelY, p.labelYVel, labelYTarget, LABEL_K, LABEL_DAMP, dt, 0.1, 0.6);
      [p.labelAlpha, p.labelAlphaVel, laD] = step1D(p.labelAlpha, p.labelAlphaVel, labelAlphaTarget, ALPHA_K, ALPHA_DAMP, dt, 0.008, 0.05);
      if (!lyD || !laD) moving = true;

      if (p.autoScroll && dom.current.scroll) {
        const [nextS, nextV, sD] = step1D(dom.current.scroll.scrollTop, p.scrollVel, p.scrollTarget, SCROLL_K, SCROLL_DAMP, dt, 0.6, 4);
        dom.current.scroll.scrollTop = nextS;
        p.scrollVel = nextV;
        if (sD) p.autoScroll = false;
        else moving = true;
      }

      paintAll();
      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const r = rt.current;
    r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); } };
    return () => { r.wake = () => {}; if (rafId) window.cancelAnimationFrame(rafId); };
  }, [count, safeSections, paintAll]);

  const jumpToIndex = useCallback((idx: number, instant = false) => {
    const c = clamp(idx, 0, count - 1);
    setActive(c);
    const targetTop = sectionScrollTop(c);
    rt.current.scrollTarget = targetTop;
    if (instant || rt.current.reduced) {
      rt.current.autoScroll = false; rt.current.scrollVel = 0;
      if (dom.current.scroll) dom.current.scroll.scrollTop = targetTop;
    } else {
      rt.current.autoScroll = true;
    }
    rt.current.wake();
  }, [sectionScrollTop, count, setActive]);

  const updatePointerFromY = useCallback((clientY: number, alsoScroll: boolean) => {
    const rail = dom.current.rail;
    if (!rail) return;
    const localY = clientY - rail.getBoundingClientRect().top;
    rt.current.hoverY = localY;
    const idx = clamp(Math.floor((localY - RAIL_PAD_Y) / SLOT_H), 0, count - 1);
    if (rt.current.hoveredIdx !== idx) { rt.current.hoveredIdx = idx; setTooltipTitle(safeSections[idx].title); }
    if (alsoScroll) jumpToIndex(idx, false);
    else rt.current.wake();
  }, [count, jumpToIndex, safeSections]);

  const clearHover = useCallback(() => {
    rt.current.hoverY = null; rt.current.hoveredIdx = null; rt.current.wake();
  }, []);

  const handleScroll = useCallback(() => {
    if (rt.current.autoScroll || rt.current.scrubbing) return;
    const sc = dom.current.scroll;
    if (!sc) return;
    const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    if (max <= 1) { setActive(0); rt.current.wake(); return; }
    if (sc.scrollTop >= max - 4) { setActive(count - 1); rt.current.wake(); return; }
    const probeY = sc.scrollTop + 46;
    let best = 0;
    for (let i = 0; i < count; i++) {
      const el = dom.current.sections[i];
      if (el && el.offsetTop <= probeY) best = i;
    }
    setActive(best);
    rt.current.wake();
  }, [count, setActive]);

  useImperativeHandle(ref, () => ({
    setPreviewIndex(index, scrollTo = true) {
      if (index === null) { clearHover(); return; }
      const c = clamp(index, 0, count - 1);
      rt.current.hoverY = RAIL_PAD_Y + c * SLOT_H + SLOT_H / 2;
      rt.current.hoveredIdx = c;
      setTooltipTitle(safeSections[c].title);
      if (scrollTo) jumpToIndex(c, false);
      else rt.current.wake();
    },
    scrollToIndex: (index) => jumpToIndex(index, false),
    reset: () => {
      rt.current.scrubbing = false; rt.current.hoverY = null; rt.current.hoveredIdx = null;
      setActive(initIdx); jumpToIndex(initIdx, true);
    },
  }), [clearHover, count, initIdx, jumpToIndex, safeSections, setActive]);

  return (
    <div data-testid="minimap-toc-rail" data-active-index={activeIndex} className={`relative flex h-[192px] w-[264px] max-w-full items-center gap-[10px] select-none ${className}`}>
      <div
        ref={(el) => { dom.current.scroll = el; }}
        onScroll={handleScroll}
        onWheel={(e) => { if (!disabled) { rt.current.autoScroll = false; rt.current.scrollVel = 0; e.stopPropagation(); } }}
        onPointerDown={() => { rt.current.autoScroll = false; rt.current.scrollVel = 0; }}
        className="h-full min-w-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,#000_14%,#000_82%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_14%,#000_82%,transparent_100%)]"
      >
        <div ref={(el) => { dom.current.article = el; }} className="flex flex-col gap-[22px] pt-[24px] pb-[108px] pr-[6px]">
          {safeSections.map((section, idx) => {
            const isActive = idx === activeIndex;
            const isNested = (section.level ?? 0) === 1;
            return (
              <section key={section.id} ref={(el) => { dom.current.sections[idx] = el; }} className={isNested ? "pl-[8px]" : ""}>
                <h3 className={`m-0 leading-[1.3] tracking-[-0.015em] transition-colors duration-200 ease-out motion-reduce:transition-none ${isNested ? "text-[12px] font-medium" : "text-[13px] font-semibold"} ${isActive ? "text-[#111111] dark:text-[#FAFAFA]" : isNested ? "text-[#6E6E6E] dark:text-[#A8A8A8]" : "text-[#4A4A4A] dark:text-[#CFCFCF]"}`}>
                  {section.title}
                </h3>
                <p className="mt-[4px] mb-0 text-[11.5px] leading-[1.48] tracking-[-0.008em] text-[#737373] dark:text-[#8E8E8E]">{section.body}</p>
              </section>
            );
          })}
        </div>
      </div>

      <nav aria-label="Table of contents" className="relative flex shrink-0 items-center justify-end">
        <div
          ref={(el) => { dom.current.rail = el; }}
          onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") updatePointerFromY(e.clientY, false); }}
          onPointerMove={(e) => {
            if (disabled) return;
            if (rt.current.scrubbing) updatePointerFromY(e.clientY, true);
            else if (e.pointerType !== "touch") updatePointerFromY(e.clientY, false);
          }}
          onPointerDown={(e) => {
            if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
            e.stopPropagation();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            rt.current.scrubbing = true;
            updatePointerFromY(e.clientY, true);
          }}
          onPointerUp={(e) => {
            if (!rt.current.scrubbing) return;
            rt.current.scrubbing = false;
            try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
            if (e.pointerType === "touch") clearHover();
          }}
          onPointerCancel={() => { rt.current.scrubbing = false; clearHover(); }}
          onPointerLeave={(e) => { if (e.pointerType !== "touch" && !rt.current.scrubbing) clearHover(); }}
          className={`relative flex w-[40px] flex-col items-end ${disabled ? "pointer-events-none" : "cursor-ns-resize"}`}
          style={{ height: `${RAIL_PAD_Y * 2 + count * SLOT_H}px`, paddingTop: `${RAIL_PAD_Y}px`, paddingBottom: `${RAIL_PAD_Y}px`, touchAction: "none" }}
        >
          <div ref={(el) => { dom.current.tooltip = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 right-[44px] z-20 whitespace-nowrap rounded-[7px] bg-[#EBEBEB] px-[8px] py-[4px] text-[11px] leading-none font-medium tracking-[-0.01em] text-[#111111] dark:bg-[#282828] dark:text-[#FAFAFA]" style={{ opacity: 0 }}>
            {tooltipTitle}
          </div>

          {safeSections.map((section, idx) => (
            <button
              key={section.id}
              ref={(el) => { dom.current.btns[idx] = el; }}
              type="button"
              disabled={disabled}
              aria-label={`Jump to ${section.title}`}
              aria-current={idx === activeIndex ? "location" : undefined}
              onFocus={() => {
                if (disabled) return;
                rt.current.hoverY = RAIL_PAD_Y + idx * SLOT_H + SLOT_H / 2;
                rt.current.hoveredIdx = idx;
                setTooltipTitle(section.title);
                rt.current.wake();
              }}
              onBlur={() => { if (!rt.current.scrubbing) clearHover(); }}
              onKeyDown={(e) => {
                if (disabled) return;
                const map: Record<string, number> = { ArrowDown: idx + 1, ArrowUp: idx - 1, Home: 0, End: count - 1 };
                if (!(e.key in map)) return;
                e.preventDefault();
                const c = clamp(map[e.key], 0, count - 1);
                dom.current.btns[c]?.focus();
                jumpToIndex(c, false);
              }}
              onClick={(e) => { e.stopPropagation(); if (!disabled) jumpToIndex(idx, false); }}
              className="flex w-full shrink-0 cursor-pointer items-center justify-end rounded-[4px] border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:focus-visible:outline-white/45"
              style={{ height: `${SLOT_H}px` }}
            >
              <span ref={(el) => { dom.current.bars[idx] = el; }} aria-hidden="true" className="block rounded-full bg-[#171717] dark:bg-[#FAFAFA]" />
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
