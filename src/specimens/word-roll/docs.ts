import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a smooth Word Roll typography component with an anchored static sentence phrase, a vertically feathered roller window, a physics-based spring roll transition (vertical overshoot on transform separated from monotonic opacity fade), and a dynamically measured adaptive width slot so surrounding words and punctuation glide seamlessly instead of snapping. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, font setup, existing hero/headline or badge copy, reduced-motion hooks) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) where to place the Word Roll and what prefix/words/suffix copy to display, and (b) whether it should auto-cycle, advance on click, or both. Wait for my go-ahead.

1. Anchored Typography & Smooth Adaptive Width Slot
- Render prefix, rolling slot, and suffix inside a single flex row (inline-flex items-center whitespace-nowrap) so text metrics align on one crisp shared baseline despite overflow-hidden on the roller slot:
  - Static prefix/suffix: muted ink (e.g. text-[#858585] font-normal) so the rolling keyword pops clearly in crisp foreground ink (text-[#FAFAFA] font-medium).
- Pre-measure every candidate word using invisible mirror spans inside the exact font/size context via useLayoutEffect, ResizeObserver, and document.fonts?.ready, adding a +0.5px rounding margin (Math.ceil(rect.width + 0.5)) so overflow-hidden never clips final glyph curves.
- Transition the slot wrapper width smoothly over 380ms cubic-bezier(0.22, 1, 0.36, 1) (critical damping — no negative overshoot that could temporarily crop shrinking words).

2. Masked Vertical Spring Roll (Separated Transform & Opacity Curves)
- Give the roller window h-[1.9em] with overflow-hidden and vertical edge feathering (mask-image: linear-gradient(to bottom, transparent 0%, #000 16%, #000 84%, transparent 100%)). Keep the outer focusable <button> unmasked so :focus-visible outlines are never clipped by mask-image.
- Mount only two spans during transition (exiting word absolute inset-0, incoming word relative h-full):
  - Incoming word transform: translate3d(0, 88%, 0) scale(0.96) -> translate3d(0, 0, 0) scale(1) over 440ms using a multi-stop CSS linear() spring easing (peak 1.052 subtle overshoot, preceded by cubic-bezier(0.22, 1, 0.36, 1) fallback).
  - Incoming word opacity & blur (separate non-overshooting animation!): opacity 0 -> 1 and blur(2px) -> 0px over 240ms cubic-bezier(0.22, 1, 0.36, 1) so opacity never overshoots or flickers.
  - Exiting word: translate3d(0, 0, 0) -> translate3d(0, -88%, 0) scale(0.96), opacity 1 -> 0, blur 2px over 290ms cubic-bezier(0.32, 0, 0.2, 1), unmounted after 420ms.

3. Interactive Control & Reduced Motion
- Advance automatically on an optional interval (pausing when document.hidden) and advance immediately on click with a gentle active:scale-[0.985] tap press; announce manual clicks via a dedicated sr-only role="status" aria-live="polite" node (without narrating automatic interval ticks).
- Under prefers-reduced-motion: reduce, disable keyframe animations and width transitions and skip timed auto-rolling while allowing direct click switches in place.

4. Check
- Rolling from short to long words ("fluid" -> "effortless") smoothly glides the trailing punctuation with zero layout snap or letter clipping; fast repeated clicks stay cleanly aligned inside the feathered slot.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const DEFAULT_WORDS = ["effortless", "tactile", "fluid", "precise"] as const;

export interface WordRollProps {
  /** Static copy before the rolling slot. */
  prefix?: React.ReactNode;
  /** Words or short phrases to roll vertically inside the adaptive slot. */
  words?: readonly string[];
  /** Static copy or punctuation immediately following the slot. */
  suffix?: React.ReactNode;
  /** Auto-advance interval in ms. Pass 0 to disable auto-cycling. Default: 2200. */
  intervalMs?: number;
  className?: string;
}

export function WordRoll({
  prefix = "Built to feel",
  words = DEFAULT_WORDS,
  suffix = ".",
  intervalMs = 2200,
  className = "",
}: WordRollProps) {
  const safeWords = words.length > 0 ? words : DEFAULT_WORDS;

  const [activeIndex, setActiveIndex] = useState(0);
  const [exitingIndex, setExitingIndex] = useState<number | null>(null);
  const [rollKey, setRollKey] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [livePhrase, setLivePhrase] = useState("");

  const rowRef = useRef<HTMLSpanElement | null>(null);
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeIndexRef = useRef(0);
  const exitTimerRef = useRef<number | null>(null);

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

  const rollToIndex = useCallback(
    (nextIndex: number) => {
      const len = safeWords.length;
      if (len <= 1) return;
      const normalized = ((nextIndex % len) + len) % len;
      const prevIndex = activeIndexRef.current;
      if (normalized === prevIndex) return;

      clearExitTimer();
      activeIndexRef.current = normalized;
      setActiveIndex(normalized);

      if (reducedMotion) {
        setExitingIndex(null);
        return;
      }

      setExitingIndex(prevIndex);
      setRollKey((k) => k + 1);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        setExitingIndex(null);
      }, 420);
    },
    [safeWords.length, reducedMotion, clearExitTimer]
  );

  useEffect(() => {
    if (intervalMs <= 0 || reducedMotion || safeWords.length <= 1) return;

    let timerId: number | null = null;
    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        rollToIndex(activeIndexRef.current + 1);
        schedule(intervalMs);
      }, delayMs);
    };

    schedule(intervalMs);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [intervalMs, reducedMotion, safeWords.length, rollToIndex]);

  const activeWord = safeWords[activeIndex % safeWords.length];
  const slotWidth = widths[activeIndex % safeWords.length];

  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        onClick={() => {
          const nextIdx = (activeIndexRef.current + 1) % safeWords.length;
          rollToIndex(nextIdx);
          const nextWord = safeWords[nextIdx];
          setLivePhrase(
            \`\${typeof prefix === "string" ? prefix + " " : ""}\${nextWord}\${typeof suffix === "string" ? suffix : ""}\`
          );
        }}
        aria-label={\`\${typeof prefix === "string" ? prefix + " " : ""}\${activeWord}\${typeof suffix === "string" ? suffix : ""}. Click to advance.\`}
        className={\`group inline-flex cursor-pointer items-center justify-center rounded-[14px] px-3 py-2 text-[20px] leading-[1.35] tracking-[-0.02em] transition-transform duration-150 ease-out select-none active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 motion-reduce:transition-none \${className}\`}
      >
      <style>{\`
        @keyframes ld-word-roll-move {
          from { transform: translate3d(0, 88%, 0) scale(0.96); }
          to { transform: translate3d(0, 0, 0) scale(1); }
        }
        @keyframes ld-word-roll-fade {
          from { opacity: 0; filter: blur(2px); }
          to { opacity: 1; filter: blur(0px); }
        }
        @keyframes ld-word-roll-exit {
          from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
          to { opacity: 0; transform: translate3d(0, -88%, 0) scale(0.96); filter: blur(2px); }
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
      \`}</style>

      <span ref={rowRef} className="inline-flex items-center whitespace-nowrap">
        {prefix ? (
          <span className="mr-[0.26em] font-normal text-[#858585] transition-colors duration-200 group-hover:text-[#969696]">
            {prefix}
          </span>
        ) : null}

        <span
          className="ld-word-roll-mask ld-word-roll-width relative inline-flex h-[1.9em] items-center overflow-hidden font-medium text-[#FAFAFA]"
          style={{ width: slotWidth ? \`\${slotWidth}px\` : undefined }}
        >
          <span aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 -z-10 flex flex-col items-start">
            {safeWords.map((word, idx) => (
              <span
                key={\`\${idx}-\${word}\`}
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
              key={\`exit-\${rollKey}\`}
              aria-hidden="true"
              className="ld-word-roll-exit pointer-events-none absolute inset-0 flex items-center whitespace-nowrap will-change-transform"
            >
              {safeWords[exitingIndex % safeWords.length]}
            </span>
          ) : null}

          <span
            key={\`enter-\${rollKey}\`}
            className={
              rollKey > 0
                ? "ld-word-roll-enter relative flex h-full items-center whitespace-nowrap will-change-transform"
                : "relative flex h-full items-center whitespace-nowrap"
            }
          >
            {activeWord}
          </span>
        </span>

        {suffix ? (
          <span className="font-normal text-[#858585] transition-colors duration-200 group-hover:text-[#969696]">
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
}`,
};
