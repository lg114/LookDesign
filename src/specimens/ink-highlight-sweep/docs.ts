import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Add a borderless, pure-flat Ink Highlight Sweep inline typography emphasis effect where keywords inside a dark-mode editorial sentence smoothly invert pixel-by-pixel as a crisp #FAFAFA highlight mask sweeps left-to-right across the active keyword via CSS clip-path and a 2nd-order rAF spring, while the previously highlighted keyword peels off forward from left-to-right. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing headline/quote/citation copy, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which sentence or copy block should adopt the inline ink highlight sweep and which 2–3 keywords should be highlightable, and (b) whether active highlight state should be controlled (activeIndex/onSelect) or managed internally. Wait for my go-ahead.

1. Dual-Layer Split-Contrast Inline Clip-Path Mechanics (pure flat, zero borders/shadows)
- Surrounding prose: muted neutral ink (#7E7E7E) with generous leading (1.78) so inline highlight pills never collide vertically.
- Each highlightable keyword is an inline <button type="button" role="radio"> with flat recessed background (#1E1E1E resting / #282828 hover), muted silver ink (#C4C4C4 / #F0F0F0 hover), px-[6px] py-[1px] rounded-[6px].
- Overlay layer (aria-hidden="true", pointer-events-none absolute inset-0 flex items-center justify-center rounded-[6px] bg-[#FAFAFA] text-[#141414]):
  - Sweeping IN (0 -> 1): left-to-right mask inset(0 \${(1 - progress) * 100}% 0 0 round 6px).
  - Sweeping OUT (1 -> 0): forward left-to-right peel-off inset(0 0 0 \${(1 - progress) * 100}% round 6px) so departing ink continues moving in the reading direction.
- Initialize clip-path imperatively inside useLayoutEffect (paired with default CSS clip-path classes and zero JSX inline clipPath style) so React re-renders never overwrite live rAF progress.

2. 2nd-Order Spring Physics & Accessibility
- Drive each keyword's scalar progress inside one demand-driven rAF loop (stiffness = 260, dampingRatio = 0.88, dt clamped <= 32ms; stops cleanly when settled) so the sweep feels like a calm, critically damped highlighter stroke with zero ugly overshoot.
- Use role="radiogroup" + role="radio" with roving tabIndex, ArrowLeft/ArrowRight/ArrowUp/ArrowDown/Home/End keyboard navigation, and a dedicated sr-only role="status" aria-live="polite" node announcing manual changes. Snap clip-paths immediately under prefers-reduced-motion: reduce.

3. Check
- Clicking or arrowing between keywords smoothly peels the old white highlight away left-to-right while brushing crisp #FAFAFA / #141414 inverted ink across the newly focused keyword with zero reflow or flicker.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface InkHighlightSegment {
  text: string;
  /** Mark a segment as an interactive highlightable keyword. */
  highlight?: boolean;
}

export interface InkHighlightSweepProps {
  /** Prose segments alternating plain text and highlightable keywords. */
  segments?: readonly InkHighlightSegment[];
  /** Controlled active keyword index (0-based among highlight segments). */
  activeIndex?: number;
  /** Initial active keyword index in uncontrolled mode. Default: 0. */
  defaultIndex?: number;
  /** Fired when the active highlighted keyword changes. */
  onSelect?: (keywordIndex: number, word: string) => void;
  className?: string;
}

const DEFAULT_SEGMENTS: readonly InkHighlightSegment[] = [
  { text: "Good design feels " },
  { text: "honest", highlight: true },
  { text: ", stays " },
  { text: "tactile", highlight: true },
  { text: ", and moves with quiet " },
  { text: "restraint", highlight: true },
  { text: "." },
];

type SweepDirection = "in" | "out";

interface KeywordSpring {
  progress: number;
  vel: number;
  target: number;
  dir: SweepDirection;
}

const SWEEP_K = 260;
const SWEEP_DAMP = 2 * Math.sqrt(SWEEP_K) * 0.88;
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function formatClipPath(progress: number, dir: SweepDirection): string {
  const p = clamp(progress, 0, 1);
  if (dir === "in") {
    return \`inset(0 \${((1 - p) * 100).toFixed(2)}% 0 0 round 6px)\`;
  }
  return \`inset(0 0 0 \${((1 - p) * 100).toFixed(2)}% round 6px)\`;
}

export function InkHighlightSweep({
  segments = DEFAULT_SEGMENTS,
  activeIndex: controlledIndex,
  defaultIndex = 0,
  onSelect,
  className = "",
}: InkHighlightSweepProps) {
  const keywords = segments.filter((s) => s.highlight);
  const keywordCount = keywords.length;
  const initialIdx = keywordCount > 0 ? clamp(controlledIndex ?? defaultIndex, 0, keywordCount - 1) : 0;

  const [internalIndex, setInternalIndex] = useState(initialIdx);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveWord, setLiveWord] = useState("");

  const activeIndex =
    keywordCount > 0 ? clamp(controlledIndex ?? internalIndex, 0, keywordCount - 1) : 0;

  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const overlayRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const reducedRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const springsRef = useRef<KeywordSpring[]>(
    keywords.map((_, idx) => ({
      progress: idx === initialIdx ? 1 : 0,
      vel: 0,
      target: idx === initialIdx ? 1 : 0,
      dir: idx === initialIdx ? "in" : "out",
    }))
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintAll = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      const el = overlayRefs.current[i];
      if (!el) continue;
      el.style.clipPath = formatClipPath(springs[i].progress, springs[i].dir);
    }
  }, []);

  const snapAllToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      springs[i].progress = springs[i].target;
      springs[i].vel = 0;
    }
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapAllToTargets();
  }, [reducedMotion, snapAllToTargets]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        snapAllToTargets();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      const springs = springsRef.current;

      for (let i = 0; i < springs.length; i++) {
        const s = springs[i];
        s.vel += ((s.target - s.progress) * SWEEP_K - s.vel * SWEEP_DAMP) * dt;
        s.progress += s.vel * dt;
        if (Math.abs(s.target - s.progress) < 0.002 && Math.abs(s.vel) < 0.01) {
          s.progress = s.target;
          s.vel = 0;
        } else {
          allSettled = false;
        }
      }

      paintAll();
      if (!allSettled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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
  }, [paintAll, snapAllToTargets]);

  useEffect(() => {
    const springs = springsRef.current;
    for (let i = 0; i < springs.length; i++) {
      const isTarget = i === activeIndex;
      const nextTarget = isTarget ? 1 : 0;
      if (springs[i].target !== nextTarget) {
        springs[i].target = nextTarget;
        springs[i].dir = isTarget ? "in" : "out";
      }
    }
    if (reducedMotion) {
      snapAllToTargets();
      return;
    }
    wakeRef.current();
  }, [activeIndex, reducedMotion, snapAllToTargets]);

  const selectKeyword = (idx: number, focus = false) => {
    if (keywordCount === 0) return;
    const bounded = clamp(idx, 0, keywordCount - 1);
    if (controlledIndex === undefined) setInternalIndex(bounded);
    const word = keywords[bounded].text;
    onSelect?.(bounded, word);
    setLiveWord(\`Highlighted: \${word}\`);
    if (focus) buttonRefs.current[bounded]?.focus();
  };

  let kwCursor = -1;

  return (
    <div className={\`relative select-none \${className}\`}>
      <div
        role="radiogroup"
        aria-label="Highlight keywords"
        className="w-[248px] max-w-full text-left text-[16px] leading-[1.78] font-normal tracking-[-0.018em] text-[#7E7E7E]"
      >
        {segments.map((seg, segIdx) => {
          if (!seg.highlight) {
            return <span key={segIdx}>{seg.text}</span>;
          }
          kwCursor += 1;
          const idx = kwCursor;
          const isActive = idx === activeIndex;
          const isHovered = hoveredIndex === idx && !isActive;

          return (
            <button
              key={segIdx}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={\`Highlight "\${seg.text}"\`}
              tabIndex={isActive ? 0 : -1}
              onPointerEnter={(e) => {
                if (e.pointerType !== "touch") setHoveredIndex(idx);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "touch") {
                  setHoveredIndex((prev) => (prev === idx ? null : prev));
                }
              }}
              onClick={() => {
                const nextIdx = isActive ? (idx + 1) % keywordCount : idx;
                selectKeyword(nextIdx);
              }}
              onKeyDown={(e) => {
                let next: number | null = null;
                if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % keywordCount;
                else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + keywordCount) % keywordCount;
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = keywordCount - 1;
                if (next !== null) {
                  e.preventDefault();
                  selectKeyword(next, true);
                }
              }}
              className="relative mx-[1px] inline-flex cursor-pointer items-center justify-center rounded-[6px] px-[6px] py-[1px] align-baseline font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/50"
              style={{
                backgroundColor: isHovered ? "#282828" : "#1E1E1E",
                color: isHovered ? "#F0F0F0" : "#C4C4C4",
              }}
            >
              <span className="relative z-10">{seg.text}</span>
              <span
                ref={(el) => {
                  overlayRefs.current[idx] = el;
                }}
                aria-hidden="true"
                className={\`pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[6px] bg-[#FAFAFA] font-medium text-[#141414] \${
                  idx === initialIdx
                    ? "[clip-path:inset(0_0%_0_0_round_6px)]"
                    : "[clip-path:inset(0_100%_0_0_round_6px)]"
                }\`}
              >
                {seg.text}
              </span>
            </button>
          );
        })}
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </div>
  );
}`,
};
