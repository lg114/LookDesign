"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const DEFAULT_WORDS = ["effortless", "tactile", "fluid", "precise"] as const;
const EXIT_CLEANUP_MS = 420;
const AFFIX_CLS =
  "font-normal text-[#737373] transition-colors duration-200 [@media(hover:hover)]:group-hover:text-[#555555] dark:text-[#858585] dark:[@media(hover:hover)]:group-hover:text-[#969696]";

const ROLL_STYLES = `@keyframes ld-word-roll-move{from{transform:translate(0,88%) scale(0.96)}to{transform:translate(0,0) scale(1)}}@keyframes ld-word-roll-fade{from{opacity:0;filter:blur(2px)}to{opacity:1;filter:blur(0)}}@keyframes ld-word-roll-exit{from{opacity:1;transform:translate(0,0) scale(1);filter:blur(0)}to{opacity:0;transform:translate(0,-88%) scale(0.96);filter:blur(2px)}}.ld-word-roll-mask{mask-image:linear-gradient(to bottom,transparent 0%,#000 16%,#000 84%,transparent 100%);-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 16%,#000 84%,transparent 100%)}.ld-word-roll-width{transition:width 380ms cubic-bezier(0.22,1,0.36,1)}.ld-word-roll-enter{animation:ld-word-roll-move 440ms cubic-bezier(0.22,1,0.36,1) both,ld-word-roll-fade 240ms cubic-bezier(0.22,1,0.36,1) both;animation-timing-function:linear(0,0.089 3.6%,0.305 7.7%,0.816 16.5%,1.01 21.8%,1.052 27.6%,1.032 35%,1.002 47%,0.996 58%,1),cubic-bezier(0.22,1,0.36,1)}.ld-word-roll-exit{animation:ld-word-roll-exit 290ms cubic-bezier(0.32,0,0.2,1) both}@media(prefers-reduced-motion:reduce){.ld-word-roll-enter,.ld-word-roll-exit{animation:none!important}.ld-word-roll-width{transition:none!important}}`;

export interface WordRollProps {
  prefix?: React.ReactNode;
  words?: readonly string[];
  suffix?: React.ReactNode;
  activeIndex?: number;
  defaultIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  intervalMs?: number;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

const buildPhrase = (prefix: React.ReactNode, word: string, suffix: React.ReactNode) =>
  `${typeof prefix === "string" ? prefix + " " : ""}${word}${typeof suffix === "string" ? suffix : ""}`;

export function WordRoll({
  prefix = "Built to feel",
  words = DEFAULT_WORDS,
  suffix = ".",
  activeIndex: controlledIndex,
  defaultIndex = 0,
  onActiveIndexChange,
  intervalMs = 2200,
  disabled = false,
  style,
  className = "",
}: WordRollProps) {
  const safeWords = words.length > 0 ? words : DEFAULT_WORDS;
  const len = safeWords.length;
  const norm = (idx: number) => ((idx % len) + len) % len;

  const [internalIndex, setInternalIndex] = useState(() => norm(defaultIndex));
  const activeIndex = norm(controlledIndex ?? internalIndex);
  const [exitingIndex, setExitingIndex] = useState<number | null>(null);
  const [rollKey, setRollKey] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [livePhrase, setLivePhrase] = useState("");

  const dom = useRef({ row: null as HTMLSpanElement | null, measures: [] as Array<HTMLSpanElement | null> });
  const rt = useRef({ committedIdx: activeIndex, exitTimer: null as number | null, reduced: false });

  const clearExitTimer = useCallback(() => {
    if (rt.current.exitTimer !== null) {
      window.clearTimeout(rt.current.exitTimer);
      rt.current.exitTimer = null;
    }
  }, []);

  const measureWords = useCallback(() => {
    const next = safeWords.map((_, i) => {
      const el = dom.current.measures[i];
      return el ? Math.ceil(el.getBoundingClientRect().width + 0.5) : 0;
    });
    if (next.every((w) => w > 0)) setWidths(next);
  }, [safeWords]);

  const triggerRoll = useCallback((prevIdx: number) => {
    clearExitTimer();
    if (rt.current.reduced) return setExitingIndex(null);
    setExitingIndex(prevIdx);
    setRollKey((k) => k + 1);
    rt.current.exitTimer = window.setTimeout(() => {
      rt.current.exitTimer = null;
      setExitingIndex(null);
    }, EXIT_CLEANUP_MS);
  }, [clearExitTimer]);

  const rollToIndex = useCallback((nextIndex: number) => {
    if (len <= 1) return;
    const normalized = ((nextIndex % len) + len) % len;
    const prev = rt.current.committedIdx;
    if (normalized === prev) return;
    if (controlledIndex === undefined) {
      rt.current.committedIdx = normalized;
      setInternalIndex(normalized);
      triggerRoll(prev);
    }
    onActiveIndexChange?.(normalized);
  }, [len, controlledIndex, triggerRoll, onActiveIndexChange]);

  useEffect(() => clearExitTimer, [clearExitTimer]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) { clearExitTimer(); setExitingIndex(null); }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [clearExitTimer]);

  useEffect(() => { if (disabled) setLivePhrase(""); }, [disabled]);
  useLayoutEffect(() => { measureWords(); }, [measureWords]);

  useEffect(() => {
    const target = dom.current.row;
    const ro = typeof ResizeObserver !== "undefined" && target
      ? new ResizeObserver(() => { if (target.getBoundingClientRect().width > 0) measureWords(); })
      : null;
    if (ro && target) ro.observe(target);
    let active = true;
    document.fonts?.ready.then(() => { if (active) measureWords(); });
    return () => { active = false; ro?.disconnect(); };
  }, [measureWords]);

  useEffect(() => {
    const prev = rt.current.committedIdx;
    if (prev === activeIndex) return;
    rt.current.committedIdx = activeIndex;
    triggerRoll(prev);
  }, [activeIndex, triggerRoll]);

  useEffect(() => {
    if (controlledIndex !== undefined || intervalMs <= 0 || reducedMotion || len <= 1) return;
    let timerId: number | null = null;
    const schedule = (ms: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) return schedule(900);
        rollToIndex(rt.current.committedIdx + 1);
        schedule(intervalMs);
      }, ms);
    };
    schedule(intervalMs);
    return () => { if (timerId !== null) window.clearTimeout(timerId); };
  }, [controlledIndex, intervalMs, reducedMotion, len, rollToIndex]);

  const activeWord = safeWords[activeIndex];
  const slotWidth = widths[activeIndex];

  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        disabled={disabled}
        data-word={activeWord}
        data-index={activeIndex}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          const nextIdx = norm(rt.current.committedIdx + 1);
          rollToIndex(nextIdx);
          setLivePhrase(buildPhrase(prefix, safeWords[nextIdx], suffix));
        }}
        aria-label={`${buildPhrase(prefix, activeWord, suffix)}. Click to advance.`}
        className={`group inline-flex max-w-full items-center justify-center rounded-[14px] px-3 py-2 text-[20px] leading-[1.35] tracking-[-0.02em] transition-transform duration-150 ease-out select-none active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 motion-reduce:transition-none ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
        style={style}
      >
        <style>{ROLL_STYLES}</style>
        <span ref={(el) => { dom.current.row = el; }} className="inline-flex items-center whitespace-nowrap">
          {prefix ? <span className={`mr-[0.26em] ${AFFIX_CLS}`}>{prefix}</span> : null}

          <span
            className="ld-word-roll-mask ld-word-roll-width relative inline-flex h-[1.9em] items-center overflow-hidden font-medium text-[#141414] dark:text-[#FAFAFA]"
            style={{ width: slotWidth ? `${slotWidth}px` : undefined }}
          >
            <span aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 -z-10 flex flex-col items-start">
              {safeWords.map((word, idx) => (
                <span key={`${idx}-${word}`} ref={(el) => { dom.current.measures[idx] = el; }} className="inline-block whitespace-nowrap font-medium">
                  {word}
                </span>
              ))}
            </span>

            {exitingIndex !== null && rollKey > 0 ? (
              <span key={`exit-${rollKey}`} aria-hidden="true" className="ld-word-roll-exit pointer-events-none absolute inset-0 flex items-center whitespace-nowrap">
                {safeWords[norm(exitingIndex)]}
              </span>
            ) : null}

            <span key={`enter-${rollKey}`} className={`${rollKey > 0 ? "ld-word-roll-enter " : ""}relative flex h-full items-center whitespace-nowrap`}>
              {activeWord}
            </span>
          </span>

          {suffix ? <span className={AFFIX_CLS}>{suffix}</span> : null}
        </span>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{livePhrase}</span>
    </span>
  );
}
