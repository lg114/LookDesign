"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const WORDS = ["effortless", "tactile", "fluid", "precise"] as const;
const AUTO_ADVANCE_MS = 2150;
const EXIT_CLEANUP_MS = 420;

export function WordRoll({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [activeIndex, setActiveIndex] = useState(0);
  const [exitingIndex, setExitingIndex] = useState<number | null>(null);
  const [rollKey, setRollKey] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const [livePhrase, setLivePhrase] = useState("");

  const rowRef = useRef<HTMLSpanElement | null>(null);
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeIndexRef = useRef(0);
  const exitTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(reducedMotion);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearExitTimer, [clearExitTimer]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle any in-flight exit cleanly
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      clearExitTimer();
      setExitingIndex(null);
    }
  }, [reducedMotion, clearExitTimer]);

  // Reset manual live announcement when interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setLivePhrase("");
    }
  }, [interactive]);

  const measureWords = useCallback(() => {
    const next = WORDS.map((_, idx) => {
      const el = measureRefs.current[idx];
      if (!el) return 0;
      return Math.ceil(el.getBoundingClientRect().width + 0.5);
    });
    if (next.every((w) => w > 0)) {
      setWidths(next);
    }
  }, []);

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

  const rollToIndex = useCallback(
    (nextIndex: number) => {
      const normalized = ((nextIndex % WORDS.length) + WORDS.length) % WORDS.length;
      const prevIndex = activeIndexRef.current;
      if (normalized === prevIndex) return;

      clearExitTimer();
      activeIndexRef.current = normalized;
      setActiveIndex(normalized);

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

  // Autonomous gallery cadence: roll calmly through descriptors on idle preview
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearExitTimer();
        activeIndexRef.current = 0;
        setActiveIndex(0);
        setExitingIndex(null);
      }
      return;
    }

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        rollToIndex(activeIndexRef.current + 1);
        schedule(AUTO_ADVANCE_MS);
      }, delayMs);
    };

    schedule(680);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, rollToIndex, clearExitTimer]);

  const handleAdvance = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!interactive) return;
      e.stopPropagation();
      stopAutoDemo();
      const nextIndex = (activeIndexRef.current + 1) % WORDS.length;
      rollToIndex(nextIndex);
      setLivePhrase(`Built to feel ${WORDS[nextIndex]}.`);
    },
    [interactive, stopAutoDemo, rollToIndex]
  );

  const activeWord = WORDS[activeIndex];
  const slotWidth = widths[activeIndex];

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <button
        type="button"
        data-testid="word-roll"
        data-word={activeWord}
        data-index={activeIndex}
        disabled={!interactive}
        aria-label={`Built to feel ${activeWord}. Click to roll next word.`}
        onClick={handleAdvance}
        className={`group inline-flex max-w-full items-center justify-center rounded-[14px] px-3 py-2 text-[clamp(18px,6cqi,21px)] leading-[1.35] tracking-[-0.02em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 transition-transform duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <span
          ref={rowRef}
          className="inline-flex items-center whitespace-nowrap"
        >
          <span className="mr-[0.26em] font-normal text-[#858585] transition-colors duration-200 [@media(hover:hover)]:group-hover:text-[#969696]">
            Built to feel
          </span>

          <span
            data-testid="word-roll-slot"
            className="word-roll-mask word-roll-width-anim relative inline-flex h-[1.9em] items-center overflow-hidden font-medium text-[#FAFAFA]"
            style={{
              width: slotWidth ? `${slotWidth}px` : undefined,
            }}
          >
            {/* Hidden metric spans inside flex-col items-start ensure intrinsic per-word glyph width */}
            <span
              aria-hidden="true"
              className="pointer-events-none invisible absolute top-0 left-0 -z-10 flex flex-col items-start"
            >
              {WORDS.map((word, idx) => (
                <span
                  key={word}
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
                className="word-roll-exit-anim pointer-events-none absolute inset-0 flex items-center whitespace-nowrap will-change-transform"
              >
                {WORDS[exitingIndex]}
              </span>
            ) : null}

            <span
              key={`enter-${rollKey}`}
              className={
                rollKey > 0
                  ? "word-roll-enter-anim relative flex h-full items-center whitespace-nowrap will-change-transform"
                  : "relative flex h-full items-center whitespace-nowrap"
              }
            >
              {activeWord}
            </span>
          </span>

          <span className="font-normal text-[#858585] transition-colors duration-200 [@media(hover:hover)]:group-hover:text-[#969696]">
            .
          </span>
        </span>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {livePhrase}
      </span>
    </div>
  );
}
