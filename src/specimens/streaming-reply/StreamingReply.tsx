"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, RotateCcw, Sparkles } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type StreamPhase = "thinking" | "streaming" | "done";

const REPLIES = [
  "Motion gives quiet interfaces a pulse. Each word arrives with soft clarity, never rushing the eye.",
  "Good typography breathes in real time. Soft blur eases every token into place as thought takes shape.",
] as const;

const REPLY_TOKENS = REPLIES.map((text) => text.split(" "));

function tokenDelayMs(word: string, index: number): number {
  const base = 58 + ((index * 19) % 26);
  if (/[.!?]$/.test(word)) return base + 150;
  if (/[,;:]$/.test(word)) return base + 95;
  return base;
}

export function StreamingReply({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const [replyIndex, setReplyIndex] = useState(0);
  const [phase, setPhase] = useState<StreamPhase>("done");
  const [visibleCount, setVisibleCount] = useState(REPLY_TOKENS[0].length);
  const [runId, setRunId] = useState(0);
  const [copied, setCopied] = useState(false);

  const timersRef = useRef<number[]>([]);
  const copyTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [clearTimers]);

  const startStream = useCallback(
    (nextIndex: number, onComplete?: () => void) => {
      clearTimers();
      const tokens = REPLY_TOKENS[nextIndex];
      setReplyIndex(nextIndex);
      setCopied(false);

      if (reducedRef.current) {
        setPhase("done");
        setVisibleCount(tokens.length);
        onComplete?.();
        return;
      }

      setRunId((n) => n + 1);
      setPhase("thinking");
      setVisibleCount(0);

      const thinkTimer = window.setTimeout(() => {
        setPhase("streaming");
        let idx = 0;

        const step = () => {
          idx += 1;
          setVisibleCount(idx);
          if (idx >= tokens.length) {
            const settleTimer = window.setTimeout(() => {
              setPhase("done");
              onComplete?.();
            }, 220);
            timersRef.current.push(settleTimer);
            return;
          }
          const nextTimer = window.setTimeout(step, tokenDelayMs(tokens[idx - 1], idx));
          timersRef.current.push(nextTimer);
        };

        step();
      }, 820);

      timersRef.current.push(thinkTimer);
    },
    [clearTimers]
  );

  // Autonomous gallery choreography: cycle thinking -> blur-fade stream -> pause
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearTimers();
        setReplyIndex(0);
        setPhase("done");
        setVisibleCount(REPLY_TOKENS[0].length);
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
        const current = nextIdx % REPLIES.length;
        nextIdx += 1;
        startStream(current, () => {
          if (!cancelled) launch(1900);
        });
      }, delayMs);
      timersRef.current.push(id);
    };

    launch(550);
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl, startStream, clearTimers]);

  const handleReplay = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!interactive) return;
      e.stopPropagation();
      stopAutoDemo();
      startStream((replyIndex + 1) % REPLIES.length);
    },
    [interactive, stopAutoDemo, startStream, replyIndex]
  );

  const handleCopy = useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!interactive) return;
      e.stopPropagation();
      stopAutoDemo();
      const text = REPLIES[replyIndex];
      try {
        await navigator.clipboard?.writeText(text);
      } catch {
        // Ignore clipboard denial in restricted contexts
      }
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1400);
    },
    [interactive, stopAutoDemo, replyIndex]
  );

  const tokens = REPLY_TOKENS[replyIndex];
  const isDone = phase === "done";
  const isThinking = phase === "thinking";
  const isStreaming = phase === "streaming";

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-5 select-none">
      <div
        data-testid="streaming-reply"
        data-phase={phase}
        aria-busy={!isDone}
        className="flex w-[264px] max-w-full flex-col gap-[10px]"
      >
        <div className="flex h-[20px] items-center gap-[6px]">
          <Sparkles
            className={`h-[12px] w-[12px] shrink-0 transition-colors duration-200 ${
              isThinking ? "text-[#D4D4D4]" : "text-[#666666]"
            }`}
            strokeWidth={1.85}
            aria-hidden="true"
          />
          {isThinking ? (
            <span className="stream-shimmer-text text-[11.5px] leading-none font-medium tracking-[-0.01em]">
              Thinking…
            </span>
          ) : (
            <span className="text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#6E6E6E]">
              Thought for 0.8s
            </span>
          )}
        </div>

        <p
          aria-live="polite"
          className="min-h-[92px] text-[14.5px] leading-[1.6] font-normal tracking-[-0.014em] text-[#EAEAEA] select-text"
        >
          {tokens.slice(0, visibleCount).map((word, idx) => (
            <React.Fragment key={`${runId}-${idx}`}>
              <span className={runId > 0 ? "stream-word-anim" : undefined}>{word}</span>
              {idx < visibleCount - 1 ? " " : ""}
            </React.Fragment>
          ))}
          {isStreaming ? (
            <span
              aria-hidden="true"
              className="ml-[4px] inline-block h-[6px] w-[6px] rounded-full bg-[#FAFAFA] align-baseline opacity-85"
            />
          ) : null}
        </p>

        <div
          className="flex h-[26px] items-center gap-[4px] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            opacity: isDone ? 1 : 0,
            transform: isDone ? "translate3d(0px, 0px, 0)" : "translate3d(0px, 4px, 0)",
            pointerEvents: isDone && interactive ? "auto" : "none",
          }}
        >
          <button
            type="button"
            data-testid="streaming-copy"
            aria-label={copied ? "Copied reply" : "Copy reply"}
            disabled={!interactive || !isDone}
            onClick={handleCopy}
            className="inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-full bg-[#222222] px-[9px] text-[11px] leading-none font-medium text-[#9A9A9A] transition-[background-color,color,transform] duration-150 [@media(hover:hover)]:hover:bg-[#2C2C2C] [@media(hover:hover)]:hover:text-[#FAFAFA] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
          >
            {copied ? (
              <Check className="h-[11.5px] w-[11.5px] text-[#FAFAFA]" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Copy className="h-[11.5px] w-[11.5px]" strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          <button
            type="button"
            data-testid="streaming-replay"
            aria-label="Replay streaming reply"
            disabled={!interactive || !isDone}
            onClick={handleReplay}
            className="inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-full bg-[#222222] px-[9px] text-[11px] leading-none font-medium text-[#9A9A9A] transition-[background-color,color,transform] duration-150 [@media(hover:hover)]:hover:bg-[#2C2C2C] [@media(hover:hover)]:hover:text-[#FAFAFA] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
          >
            <RotateCcw className="h-[11.5px] w-[11.5px]" strokeWidth={1.85} aria-hidden="true" />
            <span>Replay</span>
          </button>
        </div>
      </div>
    </div>
  );
}
