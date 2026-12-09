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
      "Let tonal steps replace hard borders. Soft surfaces separate each layer while bright ink highlights what matters.",
  },
] as const;

const ANSWER_TOKENS = EXCHANGES.map((item) => item.answer.split(" "));

function tokenDelayMs(word: string, index: number): number {
  const base = 54 + ((index * 19) % 24);
  if (/[.!?]$/.test(word)) return base + 145;
  if (/[,;:]$/.test(word)) return base + 95;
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
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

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
            }, 200);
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
      const id = window.setTimeout(() => {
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
      timersRef.current.push(id);
    };

    launch(500);
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl, startStream, clearTimers]);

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

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none">
      <button
        type="button"
        data-testid="streaming-reply"
        data-phase={phase}
        aria-busy={isStreaming}
        aria-label="Replay streaming reply"
        disabled={!interactive}
        onClick={handleTrigger}
        className={`flex min-h-[158px] w-[272px] max-w-full flex-col justify-start gap-[10px] rounded-[16px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        <div
          key={`q-${runId}`}
          className={`max-w-[220px] self-end rounded-[16px] rounded-br-[4px] bg-[#303030] px-[13px] py-[8px] text-[12.5px] leading-[1.45] font-medium tracking-[-0.01em] text-[#FAFAFA] ${
            runId > 0 ? "stream-word-anim" : ""
          }`}
        >
          {exchange.question}
        </div>

        <div
          className={`self-start rounded-[16px] rounded-bl-[4px] bg-[#212121] px-[14px] py-[10px] text-[13px] leading-[1.56] font-normal tracking-[-0.012em] text-[#E2E2E2] ${
            visibleCount > 0 ? "w-[238px] max-w-[88%]" : "min-w-[44px]"
          }`}
        >
          <p aria-live="polite" className="m-0">
            {tokens.slice(0, visibleCount).map((word, idx) => (
              <React.Fragment key={`${runId}-${idx}`}>
                <span className={runId > 0 ? "stream-word-anim" : undefined}>{word}</span>
                {idx < visibleCount - 1 ? " " : ""}
              </React.Fragment>
            ))}
            {isStreaming ? (
              <span
                aria-hidden="true"
                className={`inline-block h-[6px] w-[6px] rounded-full bg-[#FAFAFA] align-baseline opacity-85 ${
                  visibleCount > 0 ? "ml-[4px]" : ""
                }`}
              />
            ) : null}
          </p>
        </div>
      </button>
    </div>
  );
}
