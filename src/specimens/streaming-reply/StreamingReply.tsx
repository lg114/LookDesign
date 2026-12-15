"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type StreamPhase = "streaming" | "done";

const PASSAGES: readonly string[] = [
  "Good motion carries real weight. Each word settles with quiet clarity, guiding the eye without rushing it.",
  "Let tonal steps replace borders. Soft layers build hierarchy while bright ink marks what matters.",
] as const;

const PASSAGE_TOKENS = PASSAGES.map((text) => text.split(" "));

function tokenDelayMs(word: string, index: number): number {
  const base = 96 + ((index * 23) % 34);
  if (/[.!?]$/.test(word)) return base + 260;
  if (/[,;:]$/.test(word)) return base + 150;
  return base;
}

export function StreamingReply({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const [passageIndex, setPassageIndex] = useState(0);
  const [phase, setPhase] = useState<StreamPhase>("done");
  const [visibleCount, setVisibleCount] = useState(PASSAGE_TOKENS[0].length);
  const [runId, setRunId] = useState(0);
  const [announceManual, setAnnounceManual] = useState(false);

  const timersRef = useRef<number[]>([]);
  const demoTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(reducedMotion);
  const prevInteractiveRef = useRef(interactive);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const clearDemoTimer = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearDemoTimer();
      clearTimers();
    };
  }, [clearDemoTimer, clearTimers]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active stream immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      clearTimers();
      setPhase("done");
      setVisibleCount(PASSAGE_TOKENS[passageIndex].length);
    }
  }, [reducedMotion, clearTimers, passageIndex]);

  // Reset manual screen-reader announcements when interactivity turns off
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      clearTimers();
      setAnnounceManual(false);
    }
  }, [interactive, clearTimers]);

  const startStream = useCallback(
    (nextIndex: number, onComplete?: () => void) => {
      clearTimers();
      const tokens = PASSAGE_TOKENS[nextIndex];
      setPassageIndex(nextIndex);

      if (reducedRef.current) {
        setPhase("done");
        setVisibleCount(tokens.length);
        onComplete?.();
        return;
      }

      setRunId((n) => n + 1);
      setPhase("streaming");
      setVisibleCount(0);

      const leadTimer = window.setTimeout(() => {
        let idx = 0;

        const step = () => {
          idx += 1;
          setVisibleCount(idx);
          if (idx >= tokens.length) {
            const settleTimer = window.setTimeout(() => {
              setPhase("done");
              onComplete?.();
            }, 340);
            timersRef.current.push(settleTimer);
            return;
          }
          const nextTimer = window.setTimeout(step, tokenDelayMs(tokens[idx - 1], idx));
          timersRef.current.push(nextTimer);
        };

        step();
      }, 260);

      timersRef.current.push(leadTimer);
    },
    [clearTimers]
  );

  // Autonomous gallery choreography: stream editorial passages calmly on loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearTimers();
        setPassageIndex(0);
        setPhase("done");
        setVisibleCount(PASSAGE_TOKENS[0].length);
      }
      return;
    }

    let cancelled = false;
    let nextIdx = 0;

    const launch = (delayMs: number) => {
      clearDemoTimer();
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (cancelled) return;
        if (document.hidden) {
          launch(900);
          return;
        }
        const current = nextIdx % PASSAGES.length;
        nextIdx += 1;
        startStream(current, () => {
          if (!cancelled) launch(2200);
        });
      }, delayMs);
    };

    launch(480);
    return () => {
      cancelled = true;
      clearDemoTimer();
    };
  }, [runAutoDemo, userTookControl, startStream, clearTimers, clearDemoTimer]);

  const handleReplay = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!interactive) return;
      e.stopPropagation();
      stopAutoDemo();
      setAnnounceManual(true);
      startStream((passageIndex + 1) % PASSAGES.length);
    },
    [interactive, stopAutoDemo, startStream, passageIndex]
  );

  const passage = PASSAGES[passageIndex];
  const tokens = PASSAGE_TOKENS[passageIndex];
  const isStreaming = phase === "streaming";
  const hasWords = visibleCount > 0;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none">
      <button
        type="button"
        data-testid="streaming-reply"
        data-phase={phase}
        disabled={!interactive}
        aria-label={`${passage} — click to replay streaming text`}
        onClick={handleReplay}
        className={`w-[252px] max-w-full rounded-[12px] px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <span
          aria-hidden="true"
          className="block min-h-[76px] text-[15px] leading-[1.6] font-normal tracking-[-0.015em] text-[#EFEFEF]"
        >
          {tokens.slice(0, visibleCount).map((word, idx) => (
            <React.Fragment key={`${runId}-${idx}`}>
              <span className={runId > 0 ? "stream-word-anim" : undefined}>{word}</span>
              {idx < visibleCount - 1 ? " " : ""}
            </React.Fragment>
          ))}
          <span
            aria-hidden="true"
            className={`inline-block h-[6px] rounded-full bg-[#FAFAFA] align-middle transition-[width,margin,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isStreaming
                ? `stream-cursor-anim relative -top-[1px] w-[6px] opacity-90 scale-100 ${
                    hasWords ? "ml-[6px]" : "ml-0"
                  }`
                : "pointer-events-none ml-0 w-0 opacity-0 scale-0 overflow-hidden"
            }`}
          />
        </span>
      </button>

      <span
        role="status"
        aria-live="polite"
        aria-busy={announceManual ? isStreaming : undefined}
        className="sr-only"
      >
        {announceManual && !isStreaming ? passage : ""}
      </span>
    </div>
  );
}
