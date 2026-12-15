import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-typography Directional Letter Roll component where each character sits inside its own vertically feathered overflow-hidden slot with a stacked muted resting glyph (#8C8C8C) and bright active glyph (#FAFAFA). Entering from the left side launches a left-to-right staggered 2nd-order spring roll (26ms per letter), entering from the right reverses the wave right-to-left, leaving rolls smoothly back down, and clicking cycles words letter-by-letter from the clicked side. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, target navigation links / headings / buttons, font family, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to apply Directional Letter Roll as a single-label hover link/button or a multi-word cycling display trigger, and (b) which existing copy and font size to preserve. Wait for my go-ahead.

1. Dual-Layer Per-Character Masked Grid (zero baseline shift or focus clipping)
- Keep the outer <button> (or <a>) unmasked so focus-visible outlines are never cropped; place the vertical feather mask (linear-gradient transparent 0% -> #000 12% -> #000 88% -> transparent 100%) on the inner aria-hidden character row.
- Render each character cell as relative inline-grid h-[1.24em] place-items-center overflow-hidden with two overlapping col-start-1 row-start-1 spans:
  - Top glyph (resting #8C8C8C) translates 0% -> -108% and fades 1 -> 0.1 as progress moves 0 -> 1.
  - Bottom glyph (active #FAFAFA) translates +108% -> 0% and fades 0.1 -> 1 as progress moves 0 -> 1.
- Initialize per-letter transforms imperatively inside useLayoutEffect (with zero JSX inline transform style) so React re-renders never overwrite live rAF spring frames.

2. Direction-Aware Staggered 2nd-Order Spring Engine
- Compute wave direction from pointer X relative to element midpoint (clientX < rect.left + rect.width / 2 ? "ltr" : "rtl").
- Drive each character's scalar progress inside one demand-driven rAF loop (stiffness = 310, dampingRatio = 0.72, dt clamped <= 32ms; stops cleanly when all letters settle) with per-letter start timestamps staggered by 26ms on enter and 22ms on exit.
- When cycling between words on click, reset pos = 0 synchronously inside useLayoutEffect with top = outgoing word and bottom = incoming word so letters transform smoothly with zero 1-frame flash; once settled at pos = 1 (top clipped off-screen), silently normalize top to the settled word in #8C8C8C so hover-out rolls back down seamlessly.

3. Accessibility & Reduced Motion
- Give the interactive trigger a clear aria-label and announce manual word switches via a dedicated sr-only role="status" aria-live="polite" node. Under prefers-reduced-motion: reduce, jump progress immediately without oscillation.

4. Check
- Sweeping the cursor from the left ripples letters left-to-right into crisp white with subtle spring overshoot; sweeping from the right ripples right-to-left; clicking flips letters smoothly into the next word from the clicked side with zero flicker.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface DirectionalLetterRollProps {
  /** Single label or list of equal/similar-length words to cycle on click. */
  words?: readonly string[];
  /** Optional click callback receiving the newly active word. */
  onWordChange?: (word: string, index: number) => void;
  className?: string;
}

const DEFAULT_WORDS = ["Explore", "Precise", "Kinetic", "Details"] as const;

type WaveDir = "ltr" | "rtl";

interface LetterSpring {
  pos: number;
  vel: number;
  target: number;
  startTs: number;
}

interface WordPair {
  top: string;
  bottom: string;
  topLit: boolean;
  nonce: number;
  dir: WaveDir;
  resetOnMount: boolean;
}

const CHAR_K = 310;
const CHAR_DAMP = 2 * Math.sqrt(CHAR_K) * 0.72;
const ENTER_STAGGER_MS = 26;
const EXIT_STAGGER_MS = 22;
const TRAVEL_PCT = 108;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

export function DirectionalLetterRoll({
  words = DEFAULT_WORDS,
  onWordChange,
  className = "",
}: DirectionalLetterRollProps) {
  const safeWords = words.length > 0 ? words : DEFAULT_WORDS;
  const maxLen = Math.max(...safeWords.map((w) => w.length));

  const [wordIndex, setWordIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveWord, setLiveWord] = useState("");
  const [pair, setPair] = useState<WordPair>({
    top: safeWords[0],
    bottom: safeWords[0],
    topLit: false,
    nonce: 0,
    dir: "ltr",
    resetOnMount: false,
  });

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const topRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bottomRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const wordIndexRef = useRef(0);
  const hoveredRef = useRef(false);
  const litRef = useRef(false);
  const swapPendingRef = useRef(false);
  const reducedRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const springsRef = useRef<LetterSpring[]>(
    Array.from({ length: maxLen }, () => ({ pos: 0, vel: 0, target: 0, startTs: 0 }))
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSettleTimer, [clearSettleTimer]);

  const paintChars = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      const p = springs[i].pos;
      const topEl = topRefs.current[i];
      const botEl = bottomRefs.current[i];
      if (topEl) {
        topEl.style.transform = \`translate3d(0, \${(-p * TRAVEL_PCT).toFixed(2)}%, 0)\`;
        topEl.style.opacity = clamp(1 - p * 0.9, 0, 1).toFixed(3);
      }
      if (botEl) {
        botEl.style.transform = \`translate3d(0, \${((1 - p) * TRAVEL_PCT).toFixed(2)}%, 0)\`;
        botEl.style.opacity = clamp(0.1 + p * 0.9, 0, 1).toFixed(3);
      }
    }
  }, []);

  const launchWave = useCallback(
    (target: 0 | 1, dir: WaveDir, staggerMs: number, resetPos?: number) => {
      const len = safeWords[wordIndexRef.current % safeWords.length].length;
      const now = performance.now();
      const springs = springsRef.current;
      litRef.current = target === 1;

      for (let i = 0; i < springs.length; i++) {
        const order = dir === "ltr" ? i : Math.max(0, len - 1 - i);
        if (resetPos !== undefined) {
          springs[i].pos = resetPos;
          springs[i].vel = 0;
        }
        springs[i].target = target;
        springs[i].startTs = reducedRef.current ? now : now + order * staggerMs;
      }

      if (reducedRef.current) {
        for (let i = 0; i < springs.length; i++) {
          springs[i].pos = target;
          springs[i].vel = 0;
        }
        paintChars();
        return;
      }

      paintChars();
      wakeRef.current();
    },
    [paintChars, safeWords]
  );

  const normalizeSettledSwap = useCallback(() => {
    if (!swapPendingRef.current) return;
    swapPendingRef.current = false;
    const settledWord = safeWords[wordIndexRef.current % safeWords.length];
    setPair((prev) =>
      prev.top === settledWord && !prev.topLit
        ? prev
        : { ...prev, top: settledWord, bottom: settledWord, topLit: false, resetOnMount: false }
    );
  }, [safeWords]);

  useLayoutEffect(() => {
    if (pair.resetOnMount) {
      launchWave(1, pair.dir, ENTER_STAGGER_MS, 0);
    } else {
      paintChars();
    }
  }, [pair.nonce, pair.resetOnMount, pair.dir, launchWave, paintChars]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      for (const s of springsRef.current) {
        s.pos = s.target;
        s.vel = 0;
      }
      paintChars();
      normalizeSettledSwap();
    }
  }, [reducedMotion, paintChars, normalizeSettledSwap]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        for (const s of springsRef.current) {
          s.pos = s.target;
          s.vel = 0;
        }
        paintChars();
        normalizeSettledSwap();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      for (const s of springsRef.current) {
        if (now < s.startTs) {
          allSettled = false;
          continue;
        }
        s.vel += ((s.target - s.pos) * CHAR_K - s.vel * CHAR_DAMP) * dt;
        s.pos += s.vel * dt;
        if (Math.abs(s.target - s.pos) < 0.002 && Math.abs(s.vel) < 0.015) {
          s.pos = s.target;
          s.vel = 0;
        } else {
          allSettled = false;
        }
      }

      paintChars();
      if (!allSettled) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
        if (litRef.current) normalizeSettledSwap();
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintChars, normalizeSettledSwap]);

  const getPointerDirection = (clientX: number): WaveDir => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return "ltr";
    return clientX < rect.left + rect.width / 2 ? "ltr" : "rtl";
  };

  const activeWord = safeWords[wordIndex % safeWords.length];
  const charCount = Math.max(pair.top.length, pair.bottom.length);

  return (
    <span className="inline-flex items-center select-none">
      <button
        ref={buttonRef}
        type="button"
        aria-label={\`\${activeWord} — hover to ripple\${safeWords.length > 1 ? ", click for next word" : ""}\`}
        onPointerEnter={(e) => {
          if (e.pointerType === "touch") return;
          hoveredRef.current = true;
          clearSettleTimer();
          if (swapPendingRef.current) normalizeSettledSwap();
          launchWave(1, getPointerDirection(e.clientX), ENTER_STAGGER_MS);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          hoveredRef.current = false;
          clearSettleTimer();
          if (swapPendingRef.current) normalizeSettledSwap();
          launchWave(0, getPointerDirection(e.clientX), EXIT_STAGGER_MS);
        }}
        onClick={(e) => {
          if (safeWords.length <= 1) return;
          clearSettleTimer();
          const dir = e.detail === 0 ? "ltr" : getPointerDirection(e.clientX);
          const fromWord = safeWords[wordIndexRef.current % safeWords.length];
          const nextIdx = (wordIndexRef.current + 1) % safeWords.length;
          const toWord = safeWords[nextIdx];
          wordIndexRef.current = nextIdx;
          setWordIndex(nextIdx);
          setLiveWord(toWord);
          onWordChange?.(toWord, nextIdx);

          if (reducedRef.current) {
            swapPendingRef.current = false;
            setPair((prev) => ({
              top: toWord,
              bottom: toWord,
              topLit: false,
              nonce: prev.nonce + 1,
              dir,
              resetOnMount: false,
            }));
            return;
          }

          const wasLit = litRef.current;
          swapPendingRef.current = true;
          setPair((prev) => ({
            top: fromWord,
            bottom: toWord,
            topLit: wasLit,
            nonce: prev.nonce + 1,
            dir,
            resetOnMount: true,
          }));

          if (!hoveredRef.current) {
            settleTimerRef.current = window.setTimeout(() => {
              settleTimerRef.current = null;
              if (!hoveredRef.current) {
                normalizeSettledSwap();
                launchWave(0, dir === "ltr" ? "rtl" : "ltr", EXIT_STAGGER_MS);
              }
            }, 1050);
          }
        }}
        className={\`inline-flex cursor-pointer items-center justify-center rounded-[14px] px-4 py-2.5 text-[36px] leading-[1.18] font-medium tracking-[-0.025em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/45 \${className}\`}
      >
        <span
          aria-hidden="true"
          className="inline-flex items-center [mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)]"
        >
          {Array.from({ length: charCount }, (_, idx) => (
            <span
              key={idx}
              className="relative inline-grid h-[1.24em] place-items-center overflow-hidden"
            >
              <span
                ref={(el) => {
                  topRefs.current[idx] = el;
                }}
                className="col-start-1 row-start-1 inline-block will-change-transform"
                style={{ color: pair.topLit ? "#FAFAFA" : "#8C8C8C" }}
              >
                {pair.top[idx] ?? "\u00A0"}
              </span>
              <span
                ref={(el) => {
                  bottomRefs.current[idx] = el;
                }}
                className="col-start-1 row-start-1 inline-block translate-y-[108%] text-[#FAFAFA] opacity-10 will-change-transform"
              >
                {pair.bottom[idx] ?? "\u00A0"}
              </span>
            </span>
          ))}
        </span>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </span>
  );
}`,
};
