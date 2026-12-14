import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone Text Scramble Decode typography component that cycles or replays a crisp monospace word through a left-to-right cipher scramble wave (muted #7D7D7D glyphs locking sequentially into luminous #FAFAFA letters with a subtle scale-pop detent), using fixed 1ch character slots for zero horizontal layout jitter. Zero external CSS required; every timing and luminance token below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, loaded monospace font variable, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which word or list of words to cycle through (same-length uppercase words recommended for zero width shift), (b) whether decoding should trigger on hover, click, or both (both recommended: hover replays current word, click advances to next word), and (c) whether to keep the exact dark monochrome palette (#7D7D7D scrambling → #FFFFFF lock flash → #FAFAFA settled) or bind to my existing text tokens. Wait for my go-ahead.

1. Visual & Typographic Tokens (strictly monochrome, pure typography, zero layout jitter)
- Container button: focusable <button type="button"> with rounded-[12px] px-4 py-2.5, leading-none font-medium tracking-[0.06em] text-[#FAFAFA], fontFamily bound to a clean monospace face (e.g. IBM Plex Mono, JetBrains Mono, ui-monospace) — no border, inner highlight, or background fill.
- Fixed-width glyph cells & imperative DOM boundary: render each slot as an inline-block span with style={{ width: "1ch" }} and text-align: center (never hardcode color on the per-character JSX style). Render the initial word's characters as static JSX text so the SSR first frame shows the initial word immediately, and initialize settled glyph color/transform imperatively in useLayoutEffect via paintSettled so React re-renders never overwrite in-flight rAF text or color mutations.
- Three-tone kinetic state:
  - Unlocked scrambling glyph: #7D7D7D, translate3d(0, 1px, 0) scale(0.985).
  - Lock-in flash (150ms cubic ease-out after locking): #FFFFFF → #FAFAFA, scale(1.045) → scale(1).
  - Settled locked glyph: #FAFAFA, scale(1).

2. Wave-Front Cipher Engine (Single rAF Loop, Interruptible, React 19 StrictMode-Safe)
- Glyph pool: clean architectural characters "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_".
- Timing constants: LEAD_IN_MS = 160, LOCK_STAGGER_MS = 58 per character, SCRAMBLE_STEP_MS = 38 (~26fps cadence avoids chaotic 120Hz blur), LOCK_FLASH_MS = 150.
- Clicking mid-decode cancels the in-flight rAF cleanly and launches a fresh decode into the next word immediately.
- Desktop non-touch pointer enter (ignore e.pointerType === "touch") immediately yields any autonomous demo timer unconditionally so a background cycle cannot overwrite the word mid-decode, and replays the scramble on the current word when idle.
- Subscribe to prefers-reduced-motion: reduce via matchMedia inside useEffect and mirror it into reducedRef inside useEffect (never write refs during render); whenever reduced motion is enabled, cancel any in-flight rAF immediately and settle activeWord in #FAFAFA with zero flicker.

3. Accessibility
- Expose the full readable target word via aria-label on the <button> and set aria-hidden="true" on the visual per-character <span> strip so screen readers never announce scrambled glyphs.
- Render a dedicated <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveWord}</span> region that updates only when the user manually switches words via click or keyboard activation (never during hover replays or autonomous demo cycles).

4. Check
- Hovering on desktop smoothly decodes left to right with crisp #7D7D7D → #FAFAFA contrast and zero horizontal jitter; clicking or pressing Enter/Space advances cleanly even mid-animation and announces the new word via the sr-only live region; prefers-reduced-motion cancels active animations and switches words instantaneously.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface TextScrambleDecodeProps {
  /** Words to cycle through on click (equal-length words prevent horizontal shift) */
  words?: readonly string[];
  /** Custom glyph pool shown while scrambling */
  glyphPool?: string;
  /** Replay scramble on desktop pointer hover */
  scrambleOnHover?: boolean;
  /** Optional CSS font-family override (defaults to monospace) */
  fontFamily?: string;
  className?: string;
}

const DEFAULT_WORDS = ["DESIGN", "MOTION", "DETAIL"] as const;
const DEFAULT_GLYPH_POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-_";

const SETTLED_COLOR = "#FAFAFA";
const SCRAMBLE_COLOR = "#7D7D7D";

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
  fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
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

  const paintSettled = useCallback(
    (word: string) => {
      for (let i = 0; i < slotCount; i++) {
        const el = charRefs.current[i];
        if (!el) continue;
        el.textContent = word[i] ?? "\\u00A0";
        el.style.color = SETTLED_COLOR;
        el.style.transform = "translate3d(0px, 0px, 0) scale(1)";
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
              el.textContent = targetChar || "\\u00A0";
            }
            const sinceLock = Math.min(1, (elapsed - lockTimes[i]) / LOCK_FLASH_MS);
            const easeOut = 1 - Math.pow(1 - sinceLock, 3);
            const scale = 1 + 0.045 * (1 - easeOut);
            const lum = Math.round(255 - 5 * easeOut);
            el.style.color = \`rgb(\${lum}, \${lum}, \${lum})\`;
            el.style.transform = \`translate3d(0px, 0px, 0) scale(\${scale.toFixed(4)})\`;
          } else {
            if (now - lastSwap[i] >= SCRAMBLE_STEP_MS) {
              lastSwap[i] = now;
              el.textContent = targetChar ? pickGlyph(glyphPool, targetChar) : "\\u00A0";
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
    [glyphPool, paintSettled, slotCount]
  );

  // Initialize settled glyph styles imperatively before first paint so React re-renders never overwrite live rAF color/text
  useLayoutEffect(() => {
    if (!isAnimatingRef.current) {
      paintSettled(initialWord);
    }
  }, [initialWord, paintSettled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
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
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      isAnimatingRef.current = false;
    };
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label={\`\${activeWord} — click to decode next word\`}
        onPointerEnter={(e) => {
          if (!scrambleOnHover || e.pointerType === "touch" || isAnimatingRef.current) return;
          runDecode(activeWord);
        }}
        onClick={() => {
          const nextIdx = (wordIndex + 1) % safeWords.length;
          const nextWord = safeWords[nextIdx];
          setWordIndex(nextIdx);
          setLiveWord(nextWord);
          runDecode(nextWord);
        }}
        className={\`inline-flex cursor-pointer items-center justify-center rounded-[12px] px-4 py-2.5 text-[40px] leading-none font-medium tracking-[0.06em] text-[#FAFAFA] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 \${className}\`}
        style={{ fontFamily }}
      >
        <span aria-hidden="true" className="inline-flex items-baseline">
          {Array.from({ length: slotCount }, (_, idx) => (
            <span
              key={idx}
              ref={(el) => {
                charRefs.current[idx] = el;
              }}
              className="inline-block text-center will-change-transform"
              style={{ width: "1ch" }}
            >
              {initialWord[idx] ?? "\\u00A0"}
            </span>
          ))}
        </span>
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </>
  );
}`,
};
