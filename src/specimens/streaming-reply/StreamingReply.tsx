"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type StreamPhase = "streaming" | "done";

interface Exchange {
  question: string;
  answer: string;
}

const EXCHANGES: readonly Exchange[] = [
  {
    question: "Why does motion feel alive?",
    answer:
      "Good motion carries real weight. Each word settles with quiet clarity, guiding the eye without rushing it.",
  },
  {
    question: "How should dark UI layer depth?",
    answer:
      "Let tonal steps replace borders. Soft layers build hierarchy while bright ink marks what matters.",
  },
] as const;

const ANSWER_TOKENS = EXCHANGES.map((item) => item.answer.split(" "));

function tokenDelayMs(word: string, index: number): number {
  const base = 52 + ((index * 17) % 22);
  if (/[.!?]$/.test(word)) return base + 140;
  if (/[,;:]$/.test(word)) return base + 90;
  return base;
}

export function StreamingReply({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [exchangeIndex, setExchangeIndex] = useState(0);
  const [phase, setPhase] = useState<StreamPhase>("done");
  const [visibleCount, setVisibleCount] = useState(ANSWER_TOKENS[0].length);
  const [runId, setRunId] = useState(0);

  const timersRef = useRef<number[]>([]);
  const demoTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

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

  const startStream = useCallback(
    (nextIndex: number, onComplete?: () => void) => {
      clearTimers();
      const tokens = ANSWER_TOKENS[nextIndex];
      setExchangeIndex(nextIndex);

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
            }, 180);
            timersRef.current.push(settleTimer);
            return;
          }
          const nextTimer = window.setTimeout(step, tokenDelayMs(tokens[idx - 1], idx));
          timersRef.current.push(nextTimer);
        };

        step();
      }, 150);

      timersRef.current.push(leadTimer);
    },
    [clearTimers]
  );

  // Autonomous gallery choreography: stream opposing Q&A bubbles on loop
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearTimers();
        setExchangeIndex(0);
        setPhase("done");
        setVisibleCount(ANSWER_TOKENS[0].length);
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
        const current = nextIdx % EXCHANGES.length;
        nextIdx += 1;
        startStream(current, () => {
          if (!cancelled) launch(1900);
        });
      }, delayMs);
    };

    launch(500);
    return () => {
      cancelled = true;
      clearDemoTimer();
    };
  }, [runAutoDemo, userTookControl, startStream, clearTimers, clearDemoTimer]);

  const handleTrigger = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!interactive) return;
      e.stopPropagation();
      stopAutoDemo();
      startStream((exchangeIndex + 1) % EXCHANGES.length);
    },
    [interactive, stopAutoDemo, startStream, exchangeIndex]
  );

  const exchange = EXCHANGES[exchangeIndex];
  const tokens = ANSWER_TOKENS[exchangeIndex];
  const isStreaming = phase === "streaming";
  const hasWords = visibleCount > 0;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <button
        type="button"
        data-testid="streaming-reply"
        data-phase={phase}
        aria-label="Replay streaming reply"
        disabled={!interactive}
        onClick={handleTrigger}
        className={`flex min-h-[126px] w-[260px] max-w-full flex-col justify-start gap-[10px] rounded-[16px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <div
          key={`q-${runId}`}
          className={`max-w-[224px] self-end rounded-[16px] rounded-br-[5px] bg-[#2C2C2C] px-[13px] py-[7px] text-[12.5px] leading-[1.45] font-medium tracking-[-0.01em] text-[#F5F5F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${
            runId > 0 ? "stream-question-anim" : ""
          }`}
        >
          {exchange.question}
        </div>

        <div
          className={`self-start overflow-hidden rounded-[16px] rounded-bl-[5px] bg-[#1E1E1E] py-[10px] shadow-[inset_0_1px_0_rgba(255,255,255,0.055)] transition-[width,padding] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            hasWords ? "w-[234px] px-[14px]" : "w-[40px] px-[12px]"
          }`}
        >
          {/* aria-busy keeps assistive tech from narrating every partial word of the stream */}
          <p
            aria-live="polite"
            aria-busy={isStreaming}
            className={`m-0 text-[12.5px] leading-[1.54] font-normal tracking-[-0.01em] text-[#EAEAEA] ${
              hasWords ? "w-[206px]" : "flex h-[19px] items-center justify-center"
            }`}
          >
            {tokens.slice(0, visibleCount).map((word, idx) => (
              <React.Fragment key={`${runId}-${idx}`}>
                <span className={runId > 0 ? "stream-word-anim" : undefined}>{word}</span>
                {idx < visibleCount - 1 ? " " : ""}
              </React.Fragment>
            ))}
            <span
              aria-hidden="true"
              className={`inline-block h-[5.5px] rounded-full bg-[#FAFAFA] align-middle transition-[width,margin,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isStreaming
                  ? `stream-cursor-anim relative -top-[0.5px] w-[5.5px] opacity-90 scale-100 ${
                      hasWords ? "ml-[5px]" : "ml-0"
                    }`
                  : "pointer-events-none ml-0 w-0 opacity-0 scale-0 overflow-hidden"
              }`}
            />
          </p>
        </div>
      </button>
    </div>
  );
}
