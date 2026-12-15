"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

interface HighlightKeyword {
  id: string;
  word: string;
}

const KEYWORDS: readonly HighlightKeyword[] = [
  { id: "honest", word: "honest" },
  { id: "tactile", word: "tactile" },
  { id: "restraint", word: "restraint" },
] as const;

type SweepDirection = "in" | "out";

interface KeywordSpring {
  progress: number; // 0 = resting muted pill, 1 = full inverted highlight
  vel: number;
  target: number;
  dir: SweepDirection;
}

const SWEEP_K = 260;
const SWEEP_DAMP = springDamp(SWEEP_K, 0.88);
const AUTO_ADVANCE_MS = 1850;

function formatClipPath(progress: number, dir: SweepDirection): string {
  const p = clamp(progress, 0, 1);
  if (dir === "in") {
    const rightPct = (1 - p) * 100;
    return `inset(0 ${rightPct.toFixed(2)}% 0 0 round 6px)`;
  }
  const leftPct = (1 - p) * 100;
  return `inset(0 0 0 ${leftPct.toFixed(2)}% round 6px)`;
}

export function InkHighlightSweep({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [liveWord, setLiveWord] = useState("");

  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const overlayRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const reducedRef = useRef(reducedMotion);
  const wakeRef = useRef<() => void>(() => {});

  const springsRef = useRef<KeywordSpring[]>(
    KEYWORDS.map((_, idx) => ({
      progress: idx === 0 ? 1 : 0,
      vel: 0,
      target: idx === 0 ? 1 : 0,
      dir: idx === 0 ? "in" : "out",
    }))
  );

  const paintAll = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < KEYWORDS.length; i++) {
      const el = overlayRefs.current[i];
      if (!el) continue;
      el.style.clipPath = formatClipPath(springs[i].progress, springs[i].dir);
    }
  }, []);

  const snapAllToTargets = useCallback(() => {
    const springs = springsRef.current;
    for (let i = 0; i < KEYWORDS.length; i++) {
      springs[i].progress = springs[i].target;
      springs[i].vel = 0;
    }
    paintAll();
  }, [paintAll]);

  // Initialize clip-path imperatively before first paint so React re-renders never flash live rAF sweeps
  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active sweeps immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapAllToTargets();
    }
  }, [reducedMotion, snapAllToTargets]);

  // Reset hover and manual screen-reader announcements when interactivity turns off
  useEffect(() => {
    if (!interactive) {
      setHoveredIndex(null);
      setLiveWord("");
    }
  }, [interactive]);

  // Demand-driven 2nd-order rAF spring loop sweeping split-contrast highlight masks
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        snapAllToTargets();
        lastTs = 0;
        return;
      }

      let allSettled = true;
      const springs = springsRef.current;

      for (let i = 0; i < KEYWORDS.length; i++) {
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
      if (!allSettled) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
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
  }, [paintAll, snapAllToTargets]);

  // Update per-keyword spring targets & sweep directions whenever activeIndex changes
  useEffect(() => {
    const springs = springsRef.current;
    for (let i = 0; i < KEYWORDS.length; i++) {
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

  // Autonomous gallery choreography: sweep sequentially through honest -> tactile -> restraint
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setActiveIndex(0);
      }
      return;
    }

    let step = 0;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) {
        step = 1;
        setActiveIndex(step);
      }
      intervalId = window.setInterval(() => {
        if (!document.hidden) {
          step = (step + 1) % KEYWORDS.length;
          setActiveIndex(step);
        }
      }, AUTO_ADVANCE_MS);
    }, 650);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl]);

  const selectKeyword = (idx: number, { focus = false, announce = false } = {}) => {
    const bounded = clamp(idx, 0, KEYWORDS.length - 1);
    setActiveIndex(bounded);
    if (announce) {
      setLiveWord(`Highlighted: ${KEYWORDS[bounded].word}`);
    }
    if (focus) {
      buttonRefs.current[bounded]?.focus();
    }
  };

  const renderKeyword = (idx: number) => {
    const kw = KEYWORDS[idx];
    const isActive = idx === activeIndex;
    const isHovered = interactive && hoveredIndex === idx && !isActive;

    return (
      <button
        key={kw.id}
        ref={(el) => {
          buttonRefs.current[idx] = el;
        }}
        type="button"
        role="radio"
        aria-checked={isActive}
        aria-label={`Highlight "${kw.word}"`}
        data-testid={`ink-highlight-${kw.id}`}
        disabled={!interactive}
        tabIndex={interactive ? (isActive ? 0 : -1) : -1}
        onPointerEnter={(e) => {
          if (interactive && e.pointerType !== "touch") setHoveredIndex(idx);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") {
            setHoveredIndex((prev) => (prev === idx ? null : prev));
          }
        }}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          const nextIdx = isActive ? (idx + 1) % KEYWORDS.length : idx;
          selectKeyword(nextIdx, { announce: true });
        }}
        onKeyDown={(e) => {
          if (!interactive) return;
          let next: number | null = null;
          if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            next = (idx + 1) % KEYWORDS.length;
          } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            next = (idx - 1 + KEYWORDS.length) % KEYWORDS.length;
          } else if (e.key === "Home") {
            next = 0;
          } else if (e.key === "End") {
            next = KEYWORDS.length - 1;
          }
          if (next !== null) {
            e.preventDefault();
            stopAutoDemo();
            selectKeyword(next, { focus: true, announce: true });
          }
        }}
        className={`relative mx-[1px] inline-flex items-center justify-center rounded-[6px] px-[6px] py-[1px] align-baseline font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/50 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
        style={{
          backgroundColor: isHovered ? "#282828" : "#1E1E1E",
          color: isHovered ? "#F0F0F0" : "#C4C4C4",
        }}
      >
        <span className="relative z-10">{kw.word}</span>
        <span
          ref={(el) => {
            overlayRefs.current[idx] = el;
          }}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[6px] bg-[#FAFAFA] font-medium text-[#141414] ${
            idx === 0
              ? "[clip-path:inset(0_0%_0_0_round_6px)]"
              : "[clip-path:inset(0_100%_0_0_round_6px)]"
          }`}
        >
          {kw.word}
        </span>
      </button>
    );
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none">
      <div
        role="radiogroup"
        aria-label="Highlight keywords"
        data-testid="ink-highlight-sweep"
        data-active-index={activeIndex}
        className="w-[248px] max-w-full text-left text-[clamp(14.5px,5.2cqi,16.5px)] leading-[1.78] font-normal tracking-[-0.018em] text-[#7E7E7E]"
      >
        <span>Good design feels </span>
        {renderKeyword(0)}
        <span>, stays </span>
        {renderKeyword(1)}
        <span>, and moves with quiet </span>
        {renderKeyword(2)}
        <span>.</span>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveWord}
      </span>
    </div>
  );
}
