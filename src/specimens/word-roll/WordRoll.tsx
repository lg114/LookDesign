"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const DEFAULT_WORDS = ["effortless", "tactile", "fluid", "precise"] as const;
const EXIT_CLEANUP_MS = 420;

export interface WordRollProps {
  /** Static copy before the rolling slot. */
  prefix?: React.ReactNode;
  /** Words or short phrases to roll vertically inside the adaptive slot. */
  words?: readonly string[];
  /** Static copy or punctuation immediately following the slot. */
  suffix?: React.ReactNode;
  /** Controlled active word index (uncontrolled when omitted). */
  activeIndex?: number;
  /** Initial word index when uncontrolled. Default: 0. */
  defaultIndex?: number;
  /** Fired whenever the user advances the word by clicking. */
  onActiveIndexChange?: (index: number) => void;
  /** Auto-advance interval in ms (uncontrolled). Pass 0 to disable. Default: 2200. */
  intervalMs?: number;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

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
  const normalize = useCallback((idx: number) => ((idx % len) + len) % len, [len]);

  const [internalIndex, setInternalIndex] = useState(() => normalize(defaultIndex));
  const activeIndex = normalize(controlledIndex !== undefined ? controlledIndex : internalIndex);

  const [exitingIndex, setExitingIndex] = useState<number | null>(null);
  const [rollKey, setRollKey] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [livePhrase, setLivePhrase] = useState("");

  const rowRef = useRef<HTMLSpanElement | null>(null);
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const committedIndexRef = useRef(activeIndex);
  const exitTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearExitTimer, [clearExitTimer]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      clearExitTimer();
      setExitingIndex(null);
    }
  }, [reducedMotion, clearExitTimer]);

  useEffect(() => {
    if (disabled) setLivePhrase("");
  }, [disabled]);

  const measureWords = useCallback(() => {
    const next = safeWords.map((_, idx) => {
      const el = measureRefs.current[idx];
      return el ? Math.ceil(el.getBoundingClientRect().width + 0.5) : 0;
    });
    if (next.every((w) => w > 0)) setWidths(next);
  }, [safeWords]);

  useLayoutEffect(() => {
    measureWords();
  }, [measureWords]);

  useEffect(() => {
    const target = rowRef.current;
    const ro =
      typeof ResizeObserver !== "undefined" && target
        ? new ResizeObserver(() => measureWords())
        : null;
    if (ro && target) ro.observe(target);

    let active = true;
    document.fonts?.ready.then(() => {
      if (active) measureWords();
    });

    return () => {
      active = false;
      ro?.disconnect();
    };
  }, [measureWords]);

  const triggerRollAnimation = useCallback(
    (prevIndex: number) => {
      clearExitTimer();
      if (reducedRef.current) {
        setExitingIndex(null);
        return;
      }
      setExitingIndex(prevIndex);
      setRollKey((k) => k + 1);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        setExitingIndex(null);
      }, EXIT_CLEANUP_MS);
    },
    [clearExitTimer]
  );

  // Animate controlled prop changes smoothly while keeping initial mount static
  useEffect(() => {
    const prev = committedIndexRef.current;
    if (prev === activeIndex) return;
    committedIndexRef.current = activeIndex;
    triggerRollAnimation(prev);
  }, [activeIndex, triggerRollAnimation]);

  const rollToIndex = useCallback(
    (nextIndex: number) => {
      if (len <= 1) return;
      const normalized = normalize(nextIndex);
      const prev = committedIndexRef.current;
      if (normalized === prev) return;
      if (controlledIndex === undefined) {
        committedIndexRef.current = normalized;
        setInternalIndex(normalized);
        triggerRollAnimation(prev);
      }
      onActiveIndexChange?.(normalized);
    },
    [controlledIndex, len, normalize, onActiveIndexChange, triggerRollAnimation]
  );

  useEffect(() => {
    if (controlledIndex !== undefined || intervalMs <= 0 || reducedMotion || len <= 1) return;

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        rollToIndex(committedIndexRef.current + 1);
        schedule(intervalMs);
      }, delayMs);
    };

    schedule(intervalMs);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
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
          const nextIdx = normalize(committedIndexRef.current + 1);
          rollToIndex(nextIdx);
          const nextWord = safeWords[nextIdx];
          setLivePhrase(
            `${typeof prefix === "string" ? prefix + " " : ""}${nextWord}${typeof suffix === "string" ? suffix : ""}`
          );
        }}
        aria-label={`${typeof prefix === "string" ? prefix + " " : ""}${activeWord}${typeof suffix === "string" ? suffix : ""}. Click to advance.`}
        className={`group inline-flex max-w-full items-center justify-center rounded-[14px] px-3 py-2 text-[20px] leading-[1.35] tracking-[-0.02em] transition-transform duration-150 ease-out select-none active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 motion-reduce:transition-none ${
          disabled ? "pointer-events-none" : "cursor-pointer"
        } ${className}`}
        style={style}
      >
        <style>{`
          @keyframes ld-word-roll-move {
            from { transform: translate(0, 88%) scale(0.96); }
            to { transform: translate(0, 0) scale(1); }
          }
          @keyframes ld-word-roll-fade {
            from { opacity: 0; filter: blur(2px); }
            to { opacity: 1; filter: blur(0px); }
          }
          @keyframes ld-word-roll-exit {
            from { opacity: 1; transform: translate(0, 0) scale(1); filter: blur(0px); }
            to { opacity: 0; transform: translate(0, -88%) scale(0.96); filter: blur(2px); }
          }
          .ld-word-roll-mask {
            mask-image: linear-gradient(to bottom, transparent 0%, #000 16%, #000 84%, transparent 100%);
            -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 16%, #000 84%, transparent 100%);
          }
          .ld-word-roll-width {
            transition: width 380ms cubic-bezier(0.22, 1, 0.36, 1);
          }
          .ld-word-roll-enter {
            animation:
              ld-word-roll-move 440ms cubic-bezier(0.22, 1, 0.36, 1) both,
              ld-word-roll-fade 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
            animation-timing-function:
              linear(0, 0.089 3.6%, 0.305 7.7%, 0.816 16.5%, 1.01 21.8%, 1.052 27.6%, 1.032 35%, 1.002 47%, 0.996 58%, 1),
              cubic-bezier(0.22, 1, 0.36, 1);
          }
          .ld-word-roll-exit {
            animation: ld-word-roll-exit 290ms cubic-bezier(0.32, 0, 0.2, 1) both;
          }
          @media (prefers-reduced-motion: reduce) {
            .ld-word-roll-enter, .ld-word-roll-exit { animation: none !important; }
            .ld-word-roll-width { transition: none !important; }
          }
        `}</style>

        <span ref={rowRef} className="inline-flex items-center whitespace-nowrap">
          {prefix ? (
            <span className="mr-[0.26em] font-normal text-[#737373] transition-colors duration-200 [@media(hover:hover)]:group-hover:text-[#555555] dark:text-[#858585] dark:[@media(hover:hover)]:group-hover:text-[#969696]">
              {prefix}
            </span>
          ) : null}

          <span
            className="ld-word-roll-mask ld-word-roll-width relative inline-flex h-[1.9em] items-center overflow-hidden font-medium text-[#141414] dark:text-[#FAFAFA]"
            style={{ width: slotWidth ? `${slotWidth}px` : undefined }}
          >
            {/* Hidden metric spans inside flex-col items-start ensure intrinsic per-word glyph width */}
            <span
              aria-hidden="true"
              className="pointer-events-none invisible absolute top-0 left-0 -z-10 flex flex-col items-start"
            >
              {safeWords.map((word, idx) => (
                <span
                  key={`${idx}-${word}`}
                  ref={(el) => {
                    measureRefs.current[idx] = el;
                  }}
                  className="inline-block whitespace-nowrap font-medium"
                >
                  {word}
                </span>
              ))}
            </span>

            {exitingIndex !== null && rollKey > 0 ? (
              <span
                key={`exit-${rollKey}`}
                aria-hidden="true"
                className="ld-word-roll-exit pointer-events-none absolute inset-0 flex items-center whitespace-nowrap"
              >
                {safeWords[normalize(exitingIndex)]}
              </span>
            ) : null}

            <span
              key={`enter-${rollKey}`}
              className={
                rollKey > 0
                  ? "ld-word-roll-enter relative flex h-full items-center whitespace-nowrap"
                  : "relative flex h-full items-center whitespace-nowrap"
              }
            >
              {activeWord}
            </span>
          </span>

          {suffix ? (
            <span className="font-normal text-[#737373] transition-colors duration-200 [@media(hover:hover)]:group-hover:text-[#555555] dark:text-[#858585] dark:[@media(hover:hover)]:group-hover:text-[#969696]">
              {suffix}
            </span>
          ) : null}
        </span>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {livePhrase}
      </span>
    </span>
  );
}
