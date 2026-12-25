"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type WaveDir = "ltr" | "rtl";

export interface DirectionalLetterRollHandle {
  wave: (lit: boolean, dir?: WaveDir) => void;
  swapNext: (dir?: WaveDir, autoRelax?: boolean) => void;
  reset: () => void;
}

export interface DirectionalLetterRollProps {
  words?: readonly string[];
  onWordChange?: (word: string, index: number) => void;
  disabled?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<DirectionalLetterRollHandle>;
  className?: string;
}

const DEFAULT_WORDS = ["Explore", "Precise", "Kinetic", "Details"] as const;
const CHAR_K = 310, CHAR_D = 2 * Math.sqrt(CHAR_K) * 0.72;
const ENTER_STAGGER_MS = 26, EXIT_STAGGER_MS = 22, TRAVEL_PCT = 108;
const MASK_CLS =
  "[mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)]";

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
  const [liveWord, setLiveWord] = useState("");
  const [pair, setPair] = useState({
    top: safeWords[0], bottom: safeWords[0], topLit: false, nonce: 0, dir: "ltr" as WaveDir, resetOnMount: false,
  });

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const topRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bottomRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const rt = useRef({
    wordIndex: 0, hovered: false, lit: false, swapPending: false, reduced: false,
    settleTimer: null as number | null, wake: () => {},
    springs: Array.from({ length: maxLen }, () => ({ pos: 0, vel: 0, target: 0, startTs: 0 })),
  });

  const clearSettleTimer = useCallback(() => {
    if (rt.current.settleTimer !== null) { window.clearTimeout(rt.current.settleTimer); rt.current.settleTimer = null; }
  }, []);

  useEffect(() => clearSettleTimer, [clearSettleTimer]);

  useEffect(() => {
    if (disabled) { rt.current.hovered = false; setLiveWord(""); }
  }, [disabled]);

  const paintChars = useCallback(() => {
    rt.current.springs.forEach((sp, i) => {
      const p = sp.pos, topEl = topRefs.current[i], botEl = bottomRefs.current[i];
      if (topEl) {
        topEl.style.transform = `translate(0, ${(-p * TRAVEL_PCT).toFixed(2)}%)`;
        topEl.style.opacity = clamp(1 - p * 0.9, 0, 1).toFixed(3);
      }
      if (botEl) {
        botEl.style.transform = `translate(0, ${((1 - p) * TRAVEL_PCT).toFixed(2)}%)`;
        botEl.style.opacity = clamp(0.1 + p * 0.9, 0, 1).toFixed(3);
      }
    });
  }, []);

  const launchWave = useCallback(
    (target: 0 | 1, dir: WaveDir, staggerMs: number, resetPos?: number) => {
      const s = rt.current, len = safeWords[s.wordIndex % safeWords.length].length, now = performance.now();
      s.lit = target === 1;
      s.springs.forEach((sp, i) => {
        const order = dir === "ltr" ? i : Math.max(0, len - 1 - i);
        if (s.reduced) { sp.pos = target; sp.vel = 0; }
        else if (resetPos !== undefined) { sp.pos = resetPos; sp.vel = 0; }
        sp.target = target;
        sp.startTs = s.reduced ? now : now + order * staggerMs;
      });
      paintChars();
      if (!s.reduced) s.wake();
    },
    [paintChars, safeWords]
  );

  const normalizeSwap = useCallback(() => {
    if (!rt.current.swapPending) return;
    rt.current.swapPending = false;
    const settled = safeWords[rt.current.wordIndex % safeWords.length];
    setPair((prev) =>
      prev.top === settled && !prev.topLit ? prev : { ...prev, top: settled, bottom: settled, topLit: false, resetOnMount: false }
    );
  }, [safeWords]);

  useLayoutEffect(() => {
    if (pair.resetOnMount) launchWave(1, pair.dir, ENTER_STAGGER_MS, 0);
    else paintChars();
  }, [pair.nonce, pair.resetOnMount, pair.dir, launchWave, paintChars]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) {
        for (const sp of rt.current.springs) { sp.pos = sp.target; sp.vel = 0; }
        paintChars();
        normalizeSwap();
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [paintChars, normalizeSwap]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const s = rt.current;

      if (s.reduced) {
        for (const sp of s.springs) { sp.pos = sp.target; sp.vel = 0; }
        paintChars(); normalizeSwap(); lastTs = 0; return;
      }

      let settled = true;
      for (const sp of s.springs) {
        if (now < sp.startTs) { settled = false; continue; }
        sp.vel += ((sp.target - sp.pos) * CHAR_K - sp.vel * CHAR_D) * dt;
        sp.pos += sp.vel * dt;
        if (Math.abs(sp.target - sp.pos) < 0.002 && Math.abs(sp.vel) < 0.015) { sp.pos = sp.target; sp.vel = 0; }
        else settled = false;
      }
      paintChars();
      if (!settled) rafId = requestAnimationFrame(tick);
      else { lastTs = 0; if (s.lit) normalizeSwap(); }
    };

    const state = rt.current;
    state.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { state.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [paintChars, normalizeSwap]);

  const triggerWordSwap = useCallback(
    (nextIndex: number, dir: WaveDir, { announce = false, autoRelax = false } = {}) => {
      if (safeWords.length <= 1) return;
      clearSettleTimer();
      const s = rt.current;
      const bounded = ((nextIndex % safeWords.length) + safeWords.length) % safeWords.length;
      const fromWord = safeWords[s.wordIndex % safeWords.length], toWord = safeWords[bounded];
      s.wordIndex = bounded;
      setWordIndex(bounded);
      if (announce) setLiveWord(toWord);
      onWordChange?.(toWord, bounded);

      if (s.reduced) {
        s.swapPending = false; s.lit = s.hovered;
        setPair((prev) => ({ top: toWord, bottom: toWord, topLit: false, nonce: prev.nonce + 1, dir, resetOnMount: false }));
        const target = s.hovered ? 1 : 0;
        for (const sp of s.springs) { sp.pos = sp.target = target; sp.vel = 0; }
        paintChars();
        return;
      }

      const wasLit = s.lit;
      s.swapPending = true;
      setPair((prev) => ({ top: fromWord, bottom: toWord, topLit: wasLit, nonce: prev.nonce + 1, dir, resetOnMount: true }));
      if (autoRelax) {
        s.settleTimer = window.setTimeout(() => {
          s.settleTimer = null;
          if (!s.hovered) { normalizeSwap(); launchWave(0, dir === "ltr" ? "rtl" : "ltr", EXIT_STAGGER_MS); }
        }, 1050);
      }
    },
    [clearSettleTimer, launchWave, normalizeSwap, onWordChange, paintChars, safeWords]
  );

  useImperativeHandle(
    ref,
    () => ({
      wave: (lit, dir = "ltr") => {
        if (rt.current.swapPending) normalizeSwap();
        launchWave(lit ? 1 : 0, dir, lit ? ENTER_STAGGER_MS : EXIT_STAGGER_MS);
      },
      swapNext: (dir = "ltr", autoRelax = true) =>
        triggerWordSwap(rt.current.wordIndex + 1, dir, { announce: false, autoRelax }),
      reset: () => {
        clearSettleTimer();
        const s = rt.current;
        s.swapPending = s.lit = false; s.wordIndex = 0;
        setWordIndex(0);
        setPair((prev) => ({ top: safeWords[0], bottom: safeWords[0], topLit: false, nonce: prev.nonce + 1, dir: "ltr", resetOnMount: false }));
        s.springs.forEach((sp) => { sp.pos = sp.vel = sp.target = sp.startTs = 0; });
        paintChars();
      },
    }),
    [clearSettleTimer, launchWave, normalizeSwap, paintChars, safeWords, triggerWordSwap]
  );

  const pointerDir = (clientX: number): WaveDir => {
    const rect = buttonRef.current?.getBoundingClientRect();
    return !rect || rect.width <= 0 || clientX < rect.left + rect.width / 2 ? "ltr" : "rtl";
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
          rt.current.hovered = true; clearSettleTimer();
          if (rt.current.swapPending) normalizeSwap();
          launchWave(1, pointerDir(e.clientX), ENTER_STAGGER_MS);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          rt.current.hovered = false;
          if (disabled) return;
          clearSettleTimer();
          if (rt.current.swapPending) normalizeSwap();
          launchWave(0, pointerDir(e.clientX), EXIT_STAGGER_MS);
        }}
        onClick={(e) => {
          if (disabled || safeWords.length <= 1) return;
          e.stopPropagation();
          triggerWordSwap(rt.current.wordIndex + 1, e.detail === 0 ? "ltr" : pointerDir(e.clientX), {
            announce: true, autoRelax: !rt.current.hovered,
          });
        }}
        className={`inline-flex max-w-full items-center justify-center rounded-[14px] px-4 py-2.5 text-[36px] leading-[1.18] font-medium tracking-[-0.025em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
          disabled ? "pointer-events-none" : "cursor-pointer"
        } ${className}`}
        style={style}
      >
        <span aria-hidden="true" className={`inline-flex items-center ${MASK_CLS}`}>
          {Array.from({ length: charCount }, (_, idx) => (
            <span key={idx} className="relative inline-grid h-[1.24em] place-items-center overflow-hidden">
              <span
                ref={(el) => { topRefs.current[idx] = el; }}
                className={`col-start-1 row-start-1 inline-block ${pair.topLit ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#6E6E6E] dark:text-[#B8B8B8]"}`}
              >
                {pair.top[idx] ?? "\u00A0"}
              </span>
              <span ref={(el) => { bottomRefs.current[idx] = el; }} className="col-start-1 row-start-1 inline-block text-[#141414] opacity-0 dark:text-[#FAFAFA]">
                {pair.bottom[idx] ?? "\u00A0"}
              </span>
            </span>
          ))}
        </span>
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveWord}</span>
    </span>
  );
}
