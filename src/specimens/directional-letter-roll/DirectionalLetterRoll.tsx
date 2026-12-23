"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type WaveDir = "ltr" | "rtl";

export interface DirectionalLetterRollHandle {
  wave: (lit: boolean, dir?: WaveDir) => void;
  swapNext: (dir?: WaveDir, autoRelax?: boolean) => void;
  reset: () => void;
}

export interface DirectionalLetterRollProps {
  /** Single label or list of equal/similar-length words to cycle on click. */
  words?: readonly string[];
  /** Optional click callback receiving the newly active word. */
  onWordChange?: (word: string, index: number) => void;
  disabled?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<DirectionalLetterRollHandle>;
  className?: string;
}

const DEFAULT_WORDS = ["Explore", "Precise", "Kinetic", "Details"] as const;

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
  disabled = false,
  style,
  ref,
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

  useEffect(() => {
    if (disabled) {
      hoveredRef.current = false;
      setLiveWord("");
    }
  }, [disabled]);

  const paintChars = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      const p = springs[i].pos;
      const topEl = topRefs.current[i];
      const botEl = bottomRefs.current[i];
      if (topEl) {
        topEl.style.transform = `translate(0, ${(-p * TRAVEL_PCT).toFixed(2)}%)`;
        topEl.style.opacity = clamp(1 - p * 0.9, 0, 1).toFixed(3);
      }
      if (botEl) {
        botEl.style.transform = `translate(0, ${((1 - p) * TRAVEL_PCT).toFixed(2)}%)`;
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

  const triggerWordSwap = useCallback(
    (nextIndex: number, dir: WaveDir, { announce = false, autoRelax = false } = {}) => {
      if (safeWords.length <= 1) return;
      clearSettleTimer();
      const bounded = ((nextIndex % safeWords.length) + safeWords.length) % safeWords.length;
      const fromWord = safeWords[wordIndexRef.current % safeWords.length];
      const toWord = safeWords[bounded];
      wordIndexRef.current = bounded;
      setWordIndex(bounded);

      if (announce) setLiveWord(toWord);
      onWordChange?.(toWord, bounded);

      if (reducedRef.current) {
        swapPendingRef.current = false;
        litRef.current = hoveredRef.current;
        setPair((prev) => ({
          top: toWord,
          bottom: toWord,
          topLit: false,
          nonce: prev.nonce + 1,
          dir,
          resetOnMount: false,
        }));
        const targetPos = hoveredRef.current ? 1 : 0;
        for (const s of springsRef.current) {
          s.pos = targetPos;
          s.vel = 0;
          s.target = targetPos;
        }
        paintChars();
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

      if (autoRelax) {
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = null;
          if (!hoveredRef.current) {
            normalizeSettledSwap();
            launchWave(0, dir === "ltr" ? "rtl" : "ltr", EXIT_STAGGER_MS);
          }
        }, 1050);
      }
    },
    [clearSettleTimer, launchWave, normalizeSettledSwap, onWordChange, paintChars, safeWords]
  );

  useImperativeHandle(
    ref,
    () => ({
      wave(lit, dir = "ltr") {
        if (swapPendingRef.current) normalizeSettledSwap();
        launchWave(lit ? 1 : 0, dir, lit ? ENTER_STAGGER_MS : EXIT_STAGGER_MS);
      },
      swapNext(dir = "ltr", autoRelax = true) {
        triggerWordSwap(wordIndexRef.current + 1, dir, { announce: false, autoRelax });
      },
      reset() {
        clearSettleTimer();
        swapPendingRef.current = false;
        litRef.current = false;
        wordIndexRef.current = 0;
        setWordIndex(0);
        setPair((prev) => ({
          top: safeWords[0],
          bottom: safeWords[0],
          topLit: false,
          nonce: prev.nonce + 1,
          dir: "ltr",
          resetOnMount: false,
        }));
        for (let i = 0; i < springsRef.current.length; i++) {
          springsRef.current[i] = { pos: 0, vel: 0, target: 0, startTs: 0 };
        }
        paintChars();
      },
    }),
    [clearSettleTimer, launchWave, normalizeSettledSwap, paintChars, safeWords, triggerWordSwap]
  );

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
        disabled={disabled}
        data-word={activeWord}
        data-index={wordIndex}
        aria-label={`${activeWord} — hover to ripple${safeWords.length > 1 ? ", click for next word" : ""}`}
        onPointerEnter={(e) => {
          if (disabled || e.pointerType === "touch") return;
          hoveredRef.current = true;
          clearSettleTimer();
          if (swapPendingRef.current) normalizeSettledSwap();
          launchWave(1, getPointerDirection(e.clientX), ENTER_STAGGER_MS);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          hoveredRef.current = false;
          if (disabled) return;
          clearSettleTimer();
          if (swapPendingRef.current) normalizeSettledSwap();
          launchWave(0, getPointerDirection(e.clientX), EXIT_STAGGER_MS);
        }}
        onClick={(e) => {
          if (disabled || safeWords.length <= 1) return;
          e.stopPropagation();
          const dir = e.detail === 0 ? "ltr" : getPointerDirection(e.clientX);
          triggerWordSwap(wordIndexRef.current + 1, dir, {
            announce: true,
            autoRelax: !hoveredRef.current,
          });
        }}
        className={`inline-flex max-w-full items-center justify-center rounded-[14px] px-4 py-2.5 text-[36px] leading-[1.18] font-medium tracking-[-0.025em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
          disabled ? "pointer-events-none" : "cursor-pointer"
        } ${className}`}
        style={style}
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
                className={`col-start-1 row-start-1 inline-block ${
                  pair.topLit
                    ? "text-[#141414] dark:text-[#FAFAFA]"
                    : "text-[#6E6E6E] dark:text-[#B8B8B8]"
                }`}
              >
                {pair.top[idx] ?? "\u00A0"}
              </span>
              <span
                ref={(el) => {
                  bottomRefs.current[idx] = el;
                }}
                className="col-start-1 row-start-1 inline-block text-[#141414] opacity-0 dark:text-[#FAFAFA]"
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
}
