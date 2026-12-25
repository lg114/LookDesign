"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface InkHighlightSegment {
  text: string;
  highlight?: boolean;
}

export interface InkHighlightSweepProps {
  segments?: readonly InkHighlightSegment[];
  activeIndex?: number;
  defaultIndex?: number;
  onSelect?: (keywordIndex: number, word: string) => void;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

const DEFAULT_SEGMENTS: readonly InkHighlightSegment[] = [
  { text: "Good design feels " },
  { text: "honest", highlight: true },
  { text: ", stays " },
  { text: "tactile", highlight: true },
  { text: ", and moves with quiet " },
  { text: "restraint", highlight: true },
  { text: "." },
];

type KeywordSpring = { p: number; v: number; t: number; dir: "in" | "out" };
const SWEEP_K = 260;
const SWEEP_DAMP = 2 * Math.sqrt(SWEEP_K) * 0.88;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

const formatClip = (p: number, dir: "in" | "out") => {
  const pct = ((1 - clamp(p, 0, 1)) * 100).toFixed(2);
  return dir === "in" ? `inset(0 ${pct}% 0 0 round 6px)` : `inset(0 0 0 ${pct}% round 6px)`;
};

const makeSprings = (count: number, activeIdx: number): KeywordSpring[] =>
  Array.from({ length: Math.max(count, 1) }, (_, i) => ({
    p: i === activeIdx ? 1 : 0,
    v: 0,
    t: i === activeIdx ? 1 : 0,
    dir: i === activeIdx ? "in" : "out",
  }));

export function InkHighlightSweep({
  segments = DEFAULT_SEGMENTS,
  activeIndex: controlledIndex,
  defaultIndex = 0,
  onSelect,
  disabled = false,
  style,
  className = "",
}: InkHighlightSweepProps) {
  const keywords = segments.filter((s) => s.highlight);
  const kwCount = keywords.length;
  const initialIdx = kwCount > 0 ? clamp(controlledIndex ?? defaultIndex, 0, kwCount - 1) : 0;

  const [internalIndex, setInternalIndex] = useState(initialIdx);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveWord, setLiveWord] = useState("");
  const activeIndex = kwCount > 0 ? clamp(controlledIndex ?? internalIndex, 0, kwCount - 1) : 0;

  const dom = useRef({ buttons: [] as Array<HTMLButtonElement | null>, overlays: [] as Array<HTMLSpanElement | null> });
  const rt = useRef({ reduced: false, springs: makeSprings(kwCount, initialIdx), wake: () => {} });

  const paintAll = useCallback(() => {
    rt.current.springs.forEach((s, i) => {
      const el = dom.current.overlays[i];
      if (el) el.style.clipPath = formatClip(s.p, s.dir);
    });
  }, []);

  const snapAll = useCallback(() => {
    for (const s of rt.current.springs) { s.p = s.t; s.v = 0; }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) snapAll();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [snapAll]);

  useEffect(() => { if (disabled) { setHoveredIndex(null); setLiveWord(""); } }, [disabled]);

  useLayoutEffect(() => {
    if (rt.current.springs.length !== kwCount) rt.current.springs = makeSprings(kwCount, activeIndex);
    paintAll();
  }, [kwCount, activeIndex, paintAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      if (rt.current.reduced) { snapAll(); lastTs = 0; return; }
      let active = false;
      for (const s of rt.current.springs) {
        s.v += ((s.t - s.p) * SWEEP_K - s.v * SWEEP_DAMP) * dt;
        s.p += s.v * dt;
        if (Math.abs(s.t - s.p) < 0.002 && Math.abs(s.v) < 0.01) { s.p = s.t; s.v = 0; }
        else active = true;
      }
      paintAll();
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };
    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [paintAll, snapAll]);

  useEffect(() => {
    rt.current.springs.forEach((s, i) => {
      const nextT = i === activeIndex ? 1 : 0;
      if (s.t !== nextT) { s.t = nextT; s.dir = i === activeIndex ? "in" : "out"; }
    });
    if (reducedMotion) snapAll();
    else rt.current.wake();
  }, [activeIndex, reducedMotion, snapAll]);

  const selectKeyword = (idx: number, focus = false) => {
    if (kwCount === 0 || disabled) return;
    const bounded = clamp(idx, 0, kwCount - 1);
    if (controlledIndex === undefined) setInternalIndex(bounded);
    const word = keywords[bounded].text;
    onSelect?.(bounded, word);
    setLiveWord(`Highlighted: ${word}`);
    if (focus) dom.current.buttons[bounded]?.focus();
  };

  let kwCursor = -1;

  return (
    <div className={`relative select-none ${className}`}>
      <div
        role="radiogroup"
        aria-label="Highlight keywords"
        data-active-index={activeIndex}
        className="w-[248px] max-w-full text-left text-[16px] leading-[1.78] font-normal tracking-[-0.018em] text-[#6E6E6E] dark:text-[#7E7E7E]"
        style={style}
      >
        {segments.map((seg, segIdx) => {
          if (!seg.highlight) return <span key={segIdx}>{seg.text}</span>;
          const idx = ++kwCursor;
          const isActive = idx === activeIndex;
          const isHovered = !disabled && hoveredIndex === idx && !isActive;

          return (
            <button
              key={segIdx}
              ref={(el) => { dom.current.buttons[idx] = el; }}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={`Highlight "${seg.text}"`}
              disabled={disabled}
              tabIndex={disabled ? -1 : isActive ? 0 : -1}
              onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHoveredIndex(idx); }}
              onPointerLeave={(e) => { if (e.pointerType !== "touch") setHoveredIndex((p) => (p === idx ? null : p)); }}
              onClick={(e) => { if (!disabled) { e.stopPropagation(); selectKeyword(isActive ? (idx + 1) % kwCount : idx); } }}
              onKeyDown={(e) => {
                if (disabled) return;
                const next =
                  e.key === "ArrowRight" || e.key === "ArrowDown" ? (idx + 1) % kwCount
                    : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (idx - 1 + kwCount) % kwCount
                      : e.key === "Home" ? 0
                        : e.key === "End" ? kwCount - 1
                          : null;
                if (next !== null) { e.preventDefault(); selectKeyword(next, true); }
              }}
              className={`relative mx-[1px] inline-flex items-center justify-center rounded-[6px] px-[6px] py-[1px] align-baseline font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/50 ${isHovered ? "bg-[#E2E2E2] text-[#141414] dark:bg-[#282828] dark:text-[#F0F0F0]" : "bg-[#EFEFEF] text-[#333333] dark:bg-[#1E1E1E] dark:text-[#C4C4C4]"} ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
            >
              <span className="relative z-10">{seg.text}</span>
              <span
                ref={(el) => { dom.current.overlays[idx] = el; }}
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[6px] bg-[#141414] font-medium text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#141414] ${idx === initialIdx ? "[clip-path:inset(0_0%_0_0_round_6px)]" : "[clip-path:inset(0_100%_0_0_round_6px)]"}`}
              >
                {seg.text}
              </span>
            </button>
          );
        })}
      </div>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveWord}</span>
    </div>
  );
}
