"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface TextScrambleDecodeHandle {
  decodeNext: () => void;
  reset: () => void;
}

export interface TextScrambleDecodeProps {
  words?: readonly string[];
  glyphPool?: string;
  scrambleOnHover?: boolean;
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
  for (let i = 0; i < 4; i++) {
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
  const rt = useRef({ rafId: 0, animating: false, reduced: false, wordIdx: 0 });

  const stopRaf = useCallback(() => {
    if (rt.current.rafId) { cancelAnimationFrame(rt.current.rafId); rt.current.rafId = 0; }
    rt.current.animating = false;
  }, []);

  const paintSettled = useCallback((word: string) => {
    for (let i = 0; i < slotCount; i++) {
      const el = charRefs.current[i];
      if (!el) continue;
      el.textContent = word[i] ?? "\u00A0";
      el.style.color = "var(--ld-settled)";
      el.style.transform = "translate(0px, 0px) scale(1)";
    }
  }, [slotCount]);

  const runDecode = useCallback((targetWord: string) => {
    stopRaf();
    if (rt.current.reduced) { paintSettled(targetWord); return; }

    const startTs = performance.now();
    const lastSwap = new Float64Array(slotCount);
    const locked = new Uint8Array(slotCount);
    const totalEndMs = LEAD_IN_MS + (slotCount - 1) * LOCK_STAGGER_MS + LOCK_FLASH_MS;
    rt.current.animating = true;

    const tick = (now: number) => {
      const elapsed = now - startTs;
      for (let i = 0; i < slotCount; i++) {
        const el = charRefs.current[i];
        if (!el) continue;
        const targetChar = targetWord[i] ?? "";
        const lockAt = LEAD_IN_MS + i * LOCK_STAGGER_MS;

        if (elapsed >= lockAt) {
          if (!locked[i]) { locked[i] = 1; el.textContent = targetChar || "\u00A0"; }
          const t = Math.min(1, (elapsed - lockAt) / LOCK_FLASH_MS);
          const easeOut = 1 - Math.pow(1 - t, 3);
          el.style.color = `color-mix(in srgb, var(--ld-flash) ${((1 - easeOut) * 100).toFixed(1)}%, var(--ld-settled))`;
          el.style.transform = `translate(0px, 0px) scale(${(1 + 0.045 * (1 - easeOut)).toFixed(4)})`;
        } else {
          if (now - lastSwap[i] >= SCRAMBLE_STEP_MS) {
            lastSwap[i] = now;
            el.textContent = targetChar ? pickGlyph(glyphPool, targetChar) : "\u00A0";
          }
          el.style.color = "var(--ld-scramble)";
          el.style.transform = "translate(0px, 1px) scale(0.985)";
        }
      }

      if (elapsed < totalEndMs) rt.current.rafId = requestAnimationFrame(tick);
      else { rt.current.rafId = 0; rt.current.animating = false; paintSettled(targetWord); }
    };
    rt.current.rafId = requestAnimationFrame(tick);
  }, [glyphPool, paintSettled, slotCount, stopRaf]);

  useLayoutEffect(() => { if (!rt.current.animating) paintSettled(initialWord); }, [initialWord, paintSettled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    rt.current.reduced = reducedMotion;
    if (reducedMotion) { stopRaf(); paintSettled(activeWord); }
  }, [reducedMotion, activeWord, paintSettled, stopRaf]);

  useEffect(() => { if (disabled) setLiveWord(""); }, [disabled]);
  useEffect(() => stopRaf, [stopRaf]);

  useImperativeHandle(ref, () => ({
    decodeNext() {
      const next = (rt.current.wordIdx + 1) % safeWords.length;
      rt.current.wordIdx = next;
      setWordIndex(next);
      runDecode(safeWords[next]);
    },
    reset() {
      stopRaf();
      rt.current.wordIdx = 0;
      setWordIndex(0);
      setLiveWord("");
      paintSettled(safeWords[0]);
    },
  }), [paintSettled, runDecode, safeWords, stopRaf]);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        data-word={activeWord}
        aria-label={`${activeWord} — click to decode next word`}
        onPointerEnter={(e) => {
          if (!disabled && scrambleOnHover && e.pointerType !== "touch" && !rt.current.animating) runDecode(activeWord);
        }}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          const next = (rt.current.wordIdx + 1) % safeWords.length;
          const nextWord = safeWords[next];
          rt.current.wordIdx = next;
          setWordIndex(next);
          setLiveWord(nextWord);
          runDecode(nextWord);
        }}
        className={`inline-flex items-center justify-center rounded-[12px] px-4 py-2.5 text-[40px] leading-none font-medium tracking-[0.06em] text-[#141414] dark:text-[#FAFAFA] select-none [--ld-flash:#000000] [--ld-scramble:#8A8A8A] [--ld-settled:#141414] dark:[--ld-flash:#FFFFFF] dark:[--ld-scramble:#7D7D7D] dark:[--ld-settled:#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/40 ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
        style={{ fontFamily, ...style }}
      >
        <span aria-hidden="true" className="inline-flex items-baseline">
          {Array.from({ length: slotCount }, (_, idx) => (
            <span key={idx} ref={(el) => { charRefs.current[idx] = el; }} className="inline-block text-center" style={{ width: "1ch" }}>
              {initialWord[idx] ?? "\u00A0"}
            </span>
          ))}
        </span>
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveWord}</span>
    </>
  );
}
