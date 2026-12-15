"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

const WORDS = ["Explore", "Precise", "Kinetic", "Details"] as const;
const MAX_LEN = Math.max(...WORDS.map((w) => w.length));

type WaveDir = "ltr" | "rtl";

interface LetterSpring {
  pos: number; // 0 = top glyph centered, 1 = bottom glyph centered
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
const CHAR_DAMP = springDamp(CHAR_K, 0.72);
const ENTER_STAGGER_MS = 26;
const EXIT_STAGGER_MS = 22;
const TRAVEL_PCT = 108;

export function DirectionalLetterRoll({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [wordIndex, setWordIndex] = useState(0);
  const [pair, setPair] = useState<WordPair>({
    top: WORDS[0],
    bottom: WORDS[0],
    topLit: false,
    nonce: 0,
    dir: "ltr",
    resetOnMount: false,
  });
  const [liveWord, setLiveWord] = useState("");

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const topRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bottomRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const wordIndexRef = useRef(0);
  const hoveredRef = useRef(false);
  const litRef = useRef(false);
  const swapPendingRef = useRef(false);
  const reducedRef = useRef(reducedMotion);
  const settleTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  const springsRef = useRef<LetterSpring[]>(
    Array.from({ length: MAX_LEN }, () => ({
      pos: 0,
      vel: 0,
      target: 0,
      startTs: 0,
    }))
  );

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSettleTimer, [clearSettleTimer]);

  const paintChars = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < MAX_LEN; i++) {
      const p = springs[i].pos;
      const topEl = topRefs.current[i];
      const botEl = bottomRefs.current[i];
      if (topEl) {
        const ty = -p * TRAVEL_PCT;
        const topOp = clamp(1 - p * 0.9, 0, 1);
        topEl.style.transform = `translate3d(0, ${ty.toFixed(2)}%, 0)`;
        topEl.style.opacity = topOp.toFixed(3);
      }
      if (botEl) {
        const by = (1 - p) * TRAVEL_PCT;
        const botOp = clamp(0.1 + p * 0.9, 0, 1);
        botEl.style.transform = `translate3d(0, ${by.toFixed(2)}%, 0)`;
        botEl.style.opacity = botOp.toFixed(3);
      }
    }
  }, []);

  const launchWave = useCallback(
    (target: 0 | 1, dir: WaveDir, staggerMs: number, resetPos?: number) => {
      const len = WORDS[wordIndexRef.current].length;
      const now = performance.now();
      const springs = springsRef.current;
      litRef.current = target === 1;

      for (let i = 0; i < MAX_LEN; i++) {
        const order = dir === "ltr" ? i : Math.max(0, len - 1 - i);
        if (resetPos !== undefined) {
          springs[i].pos = resetPos;
          springs[i].vel = 0;
        }
        springs[i].target = target;
        springs[i].startTs = reducedRef.current ? now : now + order * staggerMs;
      }

      if (reducedRef.current) {
        for (let i = 0; i < MAX_LEN; i++) {
          springs[i].pos = target;
          springs[i].vel = 0;
        }
        paintChars();
        return;
      }

      paintChars();
      wakeRef.current();
    },
    [paintChars]
  );

  const normalizeSettledSwap = useCallback(() => {
    if (!swapPendingRef.current) return;
    swapPendingRef.current = false;
    const settledWord = WORDS[wordIndexRef.current];
    // At pos === 1, top glyph is clipped off-screen above (-108%), so resetting top to settledWord is invisible
    setPair((prev) =>
      prev.top === settledWord && !prev.topLit
        ? prev
        : {
            ...prev,
            top: settledWord,
            bottom: settledWord,
            topLit: false,
            resetOnMount: false,
          }
    );
  }, []);

  // Initialize transforms imperatively before first paint and kick off word-swap waves without 1-frame flash
  useLayoutEffect(() => {
    if (pair.resetOnMount) {
      launchWave(1, pair.dir, ENTER_STAGGER_MS, 0);
    } else {
      paintChars();
    }
  }, [pair.nonce, pair.resetOnMount, pair.dir, launchWave, paintChars]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active rolls cleanly when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      const springs = springsRef.current;
      for (let i = 0; i < MAX_LEN; i++) {
        springs[i].pos = springs[i].target;
        springs[i].vel = 0;
      }
      paintChars();
      normalizeSettledSwap();
    }
  }, [reducedMotion, paintChars, normalizeSettledSwap]);

  // Reset hover and manual screen-reader announcements when interactivity turns off
  useEffect(() => {
    if (!interactive) {
      hoveredRef.current = false;
      setLiveWord("");
    }
  }, [interactive]);

  // Demand-driven 2nd-order rAF spring loop with per-letter stagger timestamps
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        const springs = springsRef.current;
        for (let i = 0; i < MAX_LEN; i++) {
          springs[i].pos = springs[i].target;
          springs[i].vel = 0;
        }
        paintChars();
        normalizeSettledSwap();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      const springs = springsRef.current;

      for (let i = 0; i < MAX_LEN; i++) {
        const s = springs[i];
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
        if (litRef.current) {
          normalizeSettledSwap();
        }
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
      clearSettleTimer();
      const bounded = ((nextIndex % WORDS.length) + WORDS.length) % WORDS.length;
      const fromWord = WORDS[wordIndexRef.current];
      const toWord = WORDS[bounded];
      wordIndexRef.current = bounded;
      setWordIndex(bounded);

      if (announce) {
        setLiveWord(toWord);
      }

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
        for (let i = 0; i < MAX_LEN; i++) {
          springsRef.current[i].pos = targetPos;
          springsRef.current[i].vel = 0;
          springsRef.current[i].target = targetPos;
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
    [clearSettleTimer, launchWave, normalizeSettledSwap, paintChars]
  );

  // Autonomous gallery choreography: left-to-right hover wave -> right-to-left exit -> directional word swap
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearSettleTimer();
        swapPendingRef.current = false;
        litRef.current = false;
        wordIndexRef.current = 0;
        setWordIndex(0);
        setPair((prev) => ({
          top: WORDS[0],
          bottom: WORDS[0],
          topLit: false,
          nonce: prev.nonce + 1,
          dir: "ltr",
          resetOnMount: false,
        }));
        for (let i = 0; i < MAX_LEN; i++) {
          springsRef.current[i] = { pos: 0, vel: 0, target: 0, startTs: 0 };
        }
        paintChars();
      }
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const phase = step % 3;
        if (phase === 0) {
          launchWave(1, "ltr", ENTER_STAGGER_MS);
          step += 1;
          schedule(1250);
        } else if (phase === 1) {
          launchWave(0, "rtl", EXIT_STAGGER_MS);
          step += 1;
          schedule(900);
        } else {
          const dir: WaveDir = Math.floor(step / 3) % 2 === 0 ? "ltr" : "rtl";
          triggerWordSwap(wordIndexRef.current + 1, dir, { autoRelax: true });
          step += 1;
          schedule(2150);
        }
      }, delayMs);
    };

    schedule(580);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, clearSettleTimer, launchWave, triggerWordSwap, paintChars]);

  const getPointerDirection = (clientX: number): WaveDir => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return "ltr";
    return clientX < rect.left + rect.width / 2 ? "ltr" : "rtl";
  };

  const activeWord = WORDS[wordIndex];
  const charCount = Math.max(pair.top.length, pair.bottom.length);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <button
        ref={buttonRef}
        type="button"
        data-testid="directional-letter-roll"
        data-word={activeWord}
        data-index={wordIndex}
        disabled={!interactive}
        aria-label={`${activeWord} — hover to ripple, click for next word`}
        onPointerEnter={(e) => {
          if (!interactive || e.pointerType === "touch") return;
          hoveredRef.current = true;
          clearSettleTimer();
          stopAutoDemo();
          const dir = getPointerDirection(e.clientX);
          if (swapPendingRef.current) normalizeSettledSwap();
          launchWave(1, dir, ENTER_STAGGER_MS);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          hoveredRef.current = false;
          if (!interactive) return;
          clearSettleTimer();
          const dir = getPointerDirection(e.clientX);
          if (swapPendingRef.current) normalizeSettledSwap();
          launchWave(0, dir, EXIT_STAGGER_MS);
        }}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          const isKeyboard = e.detail === 0;
          const dir = isKeyboard ? "ltr" : getPointerDirection(e.clientX);
          triggerWordSwap(wordIndexRef.current + 1, dir, {
            announce: true,
            autoRelax: !hoveredRef.current,
          });
        }}
        className={`inline-flex max-w-full items-center justify-center rounded-[14px] px-4 py-2.5 text-[clamp(30px,9.6cqi,42px)] leading-[1.18] font-medium tracking-[-0.025em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/45 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <span
          aria-hidden="true"
          className="inline-flex items-center [mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)]"
        >
          {Array.from({ length: charCount }, (_, idx) => {
            const topChar = pair.top[idx] ?? "\u00A0";
            const bottomChar = pair.bottom[idx] ?? "\u00A0";

            return (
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
                  {topChar}
                </span>
                <span
                  ref={(el) => {
                    bottomRefs.current[idx] = el;
                  }}
                  className="col-start-1 row-start-1 inline-block translate-y-[108%] text-[#FAFAFA] opacity-10 will-change-transform"
                >
                  {bottomChar}
                </span>
              </span>
            );
          })}
        </span>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </div>
  );
}
