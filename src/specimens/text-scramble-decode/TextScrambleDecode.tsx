"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface TextScrambleDecodeHandle {
  decodeNext: () => void;
  reset: () => void;
}

export interface TextScrambleDecodeProps {
  /** Words to cycle through on click (equal-length words prevent horizontal shift) */
  words?: readonly string[];
  /** Custom glyph pool shown while scrambling */
  glyphPool?: string;
  /** Replay scramble on desktop pointer hover */
  scrambleOnHover?: boolean;
  /** Optional CSS font-family override (defaults to monospace) */
  fontFamily?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<TextScrambleDecodeHandle>;
  className?: string;
}

const DEFAULT_WORDS = ["DESIGN", "MOTION", "DETAIL"] as const;
const DEFAULT_GLYPH_POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_";

const LEAD_IN_MS = 160;
const LOCK_STAGGER_MS = 58;
const SCRAMBLE_STEP_MS = 38;
const LOCK_FLASH_MS = 150;

function pickGlyph(pool: string, exclude: string): string {
  if (!pool.length) return exclude;
  for (let tries = 0; tries < 4; tries++) {
    const ch = pool[Math.floor(Math.random() * pool.length)];
    if (ch !== exclude) return ch;
  }
  return pool[0];
}

export function TextScrambleDecode({
  words = DEFAULT_WORDS,
  glyphPool = DEFAULT_GLYPH_POOL,
  scrambleOnHover = true,
  fontFamily = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  disabled = false,
  style,
  ref,
  className = "",
}: TextScrambleDecodeProps) {
  const safeWords = words.length > 0 ? words : DEFAULT_WORDS;
  const slotCount = Math.max(...safeWords.map((w) => w.length));
  const initialWord = safeWords[0];

  const [wordIndex, setWordIndex] = useState(0);
  const [liveWord, setLiveWord] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);
  const activeWord = safeWords[wordIndex % safeWords.length];

  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const rafRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const reducedRef = useRef(false);
  const wordIdxRef = useRef(0);

  const paintSettled = useCallback(
    (word: string) => {
      for (let i = 0; i < slotCount; i++) {
        const el = charRefs.current[i];
        if (!el) continue;
        el.textContent = word[i] ?? "\u00A0";
        el.style.color = "var(--ld-settled)";
        el.style.transform = "translate(0px, 0px) scale(1)";
      }
    },
    [slotCount]
  );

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
      const lastSwap = new Float64Array(slotCount);
      const locked = new Uint8Array(slotCount);
      const lockTimes = Array.from({ length: slotCount }, (_, i) => LEAD_IN_MS + i * LOCK_STAGGER_MS);
      const totalEndMs = lockTimes[slotCount - 1] + LOCK_FLASH_MS;

      isAnimatingRef.current = true;

      const tick = (now: number) => {
        const elapsed = now - startTs;

        for (let i = 0; i < slotCount; i++) {
          const el = charRefs.current[i];
          if (!el) continue;
          const targetChar = targetWord[i] ?? "";

          if (elapsed >= lockTimes[i]) {
            if (!locked[i]) {
              locked[i] = 1;
              el.textContent = targetChar || "\u00A0";
            }
            const sinceLock = Math.min(1, (elapsed - lockTimes[i]) / LOCK_FLASH_MS);
            const easeOut = 1 - Math.pow(1 - sinceLock, 3);
            const scale = 1 + 0.045 * (1 - easeOut);
            const flashPct = ((1 - easeOut) * 100).toFixed(1);
            el.style.color = `color-mix(in srgb, var(--ld-flash) ${flashPct}%, var(--ld-settled))`;
            el.style.transform = `translate(0px, 0px) scale(${scale.toFixed(4)})`;
          } else {
            if (now - lastSwap[i] >= SCRAMBLE_STEP_MS) {
              lastSwap[i] = now;
              el.textContent = targetChar ? pickGlyph(glyphPool, targetChar) : "\u00A0";
            }
            el.style.color = "var(--ld-scramble)";
            el.style.transform = "translate(0px, 1px) scale(0.985)";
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
    [glyphPool, paintSettled, slotCount]
  );

  useLayoutEffect(() => {
    if (!isAnimatingRef.current) paintSettled(initialWord);
  }, [initialWord, paintSettled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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
    if (disabled) setLiveWord("");
  }, [disabled]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      isAnimatingRef.current = false;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      decodeNext() {
        const nextIdx = (wordIdxRef.current + 1) % safeWords.length;
        wordIdxRef.current = nextIdx;
        setWordIndex(nextIdx);
        runDecode(safeWords[nextIdx]);
      },
      reset() {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
        isAnimatingRef.current = false;
        wordIdxRef.current = 0;
        setWordIndex(0);
        setLiveWord("");
        paintSettled(safeWords[0]);
      },
    }),
    [paintSettled, runDecode, safeWords]
  );

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        data-word={activeWord}
        aria-label={`${activeWord} — click to decode next word`}
        onPointerEnter={(e) => {
          if (disabled || !scrambleOnHover || e.pointerType === "touch" || isAnimatingRef.current) return;
          runDecode(activeWord);
        }}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          const nextIdx = (wordIdxRef.current + 1) % safeWords.length;
          const nextWord = safeWords[nextIdx];
          wordIdxRef.current = nextIdx;
          setWordIndex(nextIdx);
          setLiveWord(nextWord);
          runDecode(nextWord);
        }}
        className={`inline-flex items-center justify-center rounded-[12px] px-4 py-2.5 text-[40px] leading-none font-medium tracking-[0.06em] text-[#141414] dark:text-[#FAFAFA] select-none [--ld-flash:#000000] [--ld-scramble:#8A8A8A] [--ld-settled:#141414] dark:[--ld-flash:#FFFFFF] dark:[--ld-scramble:#7D7D7D] dark:[--ld-settled:#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${
          disabled ? "pointer-events-none" : "cursor-pointer"
        } ${className}`}
        style={{ fontFamily, ...style }}
      >
        <span aria-hidden="true" className="inline-flex items-baseline">
          {Array.from({ length: slotCount }, (_, idx) => (
            <span
              key={idx}
              ref={(el) => {
                charRefs.current[idx] = el;
              }}
              className="inline-block text-center"
              style={{ width: "1ch" }}
            >
              {initialWord[idx] ?? "\u00A0"}
            </span>
          ))}
        </span>
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </>
  );
}
