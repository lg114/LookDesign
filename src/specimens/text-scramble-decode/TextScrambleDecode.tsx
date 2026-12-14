"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

const WORDS = ["DESIGN", "MOTION", "DETAIL"] as const;
const SLOT_COUNT = WORDS[0].length;
const GLYPH_POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_";

const SETTLED_COLOR = "#FAFAFA";
const SCRAMBLE_COLOR = "#7D7D7D";

const LEAD_IN_MS = 160;
const LOCK_STAGGER_MS = 58;
const SCRAMBLE_STEP_MS = 38;
const LOCK_FLASH_MS = 150;

function pickGlyph(exclude: string): string {
  for (let tries = 0; tries < 4; tries++) {
    const ch = GLYPH_POOL[Math.floor(Math.random() * GLYPH_POOL.length)];
    if (ch !== exclude) return ch;
  }
  return GLYPH_POOL[0];
}

export function TextScrambleDecode({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [wordIndex, setWordIndex] = useState(0);
  const [liveWord, setLiveWord] = useState("");
  const activeWord = WORDS[wordIndex];

  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const rafRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const reducedRef = useRef(reducedMotion);

  const paintSettled = useCallback((word: string) => {
    for (let i = 0; i < SLOT_COUNT; i++) {
      const el = charRefs.current[i];
      if (!el) continue;
      el.textContent = word[i] ?? "";
      el.style.color = SETTLED_COLOR;
      el.style.transform = "translate3d(0px, 0px, 0) scale(1)";
    }
  }, []);

  const runDecode = useCallback(
    (targetWord: string) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }

      if (reducedRef.current) {
        isAnimatingRef.current = false;
        paintSettled(targetWord);
        return;
      }

      const startTs = performance.now();
      const lastSwap = new Float64Array(SLOT_COUNT);
      const locked = new Uint8Array(SLOT_COUNT);
      const lockTimes = Array.from({ length: SLOT_COUNT }, (_, i) => LEAD_IN_MS + i * LOCK_STAGGER_MS);
      const totalEndMs = lockTimes[SLOT_COUNT - 1] + LOCK_FLASH_MS;

      isAnimatingRef.current = true;

      const tick = (now: number) => {
        const elapsed = now - startTs;

        for (let i = 0; i < SLOT_COUNT; i++) {
          const el = charRefs.current[i];
          if (!el) continue;
          const targetChar = targetWord[i] ?? "";

          if (elapsed >= lockTimes[i]) {
            if (!locked[i]) {
              locked[i] = 1;
              el.textContent = targetChar;
            }
            const sinceLock = Math.min(1, (elapsed - lockTimes[i]) / LOCK_FLASH_MS);
            const easeOut = 1 - Math.pow(1 - sinceLock, 3);
            const scale = 1 + 0.045 * (1 - easeOut);
            const lum = Math.round(255 - 5 * easeOut); // #FFFFFF -> #FAFAFA
            el.style.color = `rgb(${lum}, ${lum}, ${lum})`;
            el.style.transform = `translate3d(0px, 0px, 0) scale(${scale.toFixed(4)})`;
          } else {
            if (now - lastSwap[i] >= SCRAMBLE_STEP_MS) {
              lastSwap[i] = now;
              el.textContent = pickGlyph(targetChar);
            }
            el.style.color = SCRAMBLE_COLOR;
            el.style.transform = "translate3d(0px, 1px, 0) scale(0.985)";
          }
        }

        if (elapsed < totalEndMs) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = 0;
          isAnimatingRef.current = false;
          paintSettled(targetWord);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [paintSettled]
  );

  // Initialize settled glyph styles imperatively before first paint so React re-renders never overwrite live rAF color/text
  useLayoutEffect(() => {
    if (!isAnimatingRef.current) {
      paintSettled(WORDS[0]);
    }
  }, [paintSettled]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      isAnimatingRef.current = false;
    };
  }, []);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and snap immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      isAnimatingRef.current = false;
      paintSettled(activeWord);
    }
  }, [reducedMotion, activeWord, paintSettled]);

  useEffect(() => {
    if (!interactive) setLiveWord("");
  }, [interactive]);

  // Autonomous gallery cycle: smoothly decode across words before user interacts
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        // Stop an in-flight decode, or its tick would repaint the stale word after the reset
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
        isAnimatingRef.current = false;
        setWordIndex(0);
        setLiveWord("");
        paintSettled(WORDS[0]);
      }
      return;
    }

    let timerId: number | null = null;
    let idx = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        idx = (idx + 1) % WORDS.length;
        setWordIndex(idx);
        runDecode(WORDS[idx]);
        schedule(2200);
      }, delayMs);
    };

    schedule(650);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, runDecode, paintSettled]);

  const handleAdvance = () => {
    if (!interactive) return;
    stopAutoDemo();
    const nextIdx = (wordIndex + 1) % WORDS.length;
    const nextWord = WORDS[nextIdx];
    setWordIndex(nextIdx);
    setLiveWord(nextWord);
    runDecode(nextWord);
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <button
        type="button"
        data-testid="text-scramble-decode"
        data-word={activeWord}
        disabled={!interactive}
        aria-label={`${activeWord} — click to decode next word`}
        onPointerEnter={(e) => {
          if (!interactive || e.pointerType === "touch") return;
          stopAutoDemo();
          if (!isAnimatingRef.current) {
            runDecode(activeWord);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          handleAdvance();
        }}
        className={`inline-flex items-center justify-center rounded-[12px] px-4 py-2.5 text-[clamp(28px,9.2cqi,40px)] leading-none font-medium tracking-[0.06em] text-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
        style={{ fontFamily: "var(--font-mono)" }}
      >
        <span aria-hidden="true" className="inline-flex items-baseline">
          {Array.from({ length: SLOT_COUNT }, (_, idx) => (
            <span
              key={idx}
              ref={(el) => {
                charRefs.current[idx] = el;
              }}
              data-testid={`scramble-char-${idx}`}
              className="inline-block text-center will-change-transform"
              style={{ width: "1ch" }}
            >
              {WORDS[0][idx]}
            </span>
          ))}
        </span>
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </div>
  );
}
