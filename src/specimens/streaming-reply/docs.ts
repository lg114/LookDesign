import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-tonal dark Streaming Reply typography component featuring a monochrome "Thinking…" metallic shimmer state that transitions cleanly into a blur-fade word stream (each word enters with opacity 0 -> 1, blur 4px -> 0, and translateY 2px -> 0 over 280ms with natural punctuation cadence), followed by fading Copy and Replay micro-actions. All icons use lucide-react (Sparkles, Copy, Check, RotateCcw). Every visual token and timing constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, streaming token source / Vercel AI SDK or SSE hook, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact monochrome dark palette (#EAEAEA body, #6E6E6E metadata, #222222 action pills) or bind to my theme tokens, (b) whether to accept live streamed chunks via props or run self-contained demo playback, and (c) whether to keep the Thinking shimmer header and Copy/Replay bar. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure editorial typography, zero card borders/shadows)
- Thinking header (h-[20px]): Sparkles (12×12) + "Thinking…" styled with a monochrome linear-gradient sweep (#686868 -> #FAFAFA -> #686868, background-size 220% 100%, background-clip: text) animating over 1.45s linear infinite, then settling into muted #6E6E6E "Thought for 0.8s".
- Blur-fade token animation (never harsh character-by-character slicing):
  - Keyframe: from { opacity: 0; filter: blur(4px); transform: translate3d(0, 2px, 0); } to { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); } over 280ms cubic-bezier(0.22, 1, 0.36, 1) both.
  - Natural cadence: 58–84ms per word, adding +95ms after commas/colons and +150ms after sentence-ending punctuation.
  - While streaming, render a crisp 6×6 #FAFAFA circular pulse dot inline after the latest token; hide it once complete.
- Settled micro-actions: Copy and Replay pills (h-[26px] rounded-full bg-[#222222] hover:bg-[#2C2C2C] text-[#9A9A9A] hover:text-[#FAFAFA]) fade and rise 4px into place once streaming finishes.

2. Accessibility & Reduced Motion
- Mark the container aria-busy while thinking/streaming and use aria-live="polite" on the reply body.
- Under prefers-reduced-motion: reduce, disable shimmer and blur-fade animations and render the full settled text immediately.

3. Check
- Clicking Replay triggers the monochrome Thinking shimmer (~820ms), transitions to "Thought for 0.8s", streams tokens smoothly with soft blur-fade and natural punctuation pauses, and reveals the Copy and Replay pills when finished.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, RotateCcw, Sparkles } from "lucide-react";

export interface StreamingReplyProps {
  text?: string;
  thinkingDurationMs?: number;
  autoPlay?: boolean;
  className?: string;
}

const DEFAULT_TEXT =
  "Motion gives quiet interfaces a pulse. Each word arrives with soft clarity, never rushing the eye.";

function tokenDelayMs(word: string, index: number): number {
  const base = 58 + ((index * 19) % 26);
  if (/[.!?]$/.test(word)) return base + 150;
  if (/[,;:]$/.test(word)) return base + 95;
  return base;
}

export function StreamingReply({
  text = DEFAULT_TEXT,
  thinkingDurationMs = 820,
  autoPlay = true,
  className = "",
}: StreamingReplyProps) {
  const tokens = text.split(" ");
  const [phase, setPhase] = useState<"thinking" | "streaming" | "done">(autoPlay ? "thinking" : "done");
  const [visibleCount, setVisibleCount] = useState(autoPlay ? 0 : tokens.length);
  const [runId, setRunId] = useState(0);
  const [copied, setCopied] = useState(false);

  const timersRef = useRef<number[]>([]);
  const copyTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const play = useCallback(() => {
    clearTimers();
    const words = text.split(" ");
    setCopied(false);

    if (isReducedMotion()) {
      setPhase("done");
      setVisibleCount(words.length);
      return;
    }

    setRunId((n) => n + 1);
    setPhase("thinking");
    setVisibleCount(0);

    const t0 = window.setTimeout(() => {
      setPhase("streaming");
      let idx = 0;

      const step = () => {
        idx += 1;
        setVisibleCount(idx);
        if (idx >= words.length) {
          timersRef.current.push(window.setTimeout(() => setPhase("done"), 220));
          return;
        }
        timersRef.current.push(window.setTimeout(step, tokenDelayMs(words[idx - 1], idx)));
      };

      step();
    }, thinkingDurationMs);

    timersRef.current.push(t0);
  }, [text, thinkingDurationMs, clearTimers]);

  useEffect(() => {
    if (autoPlay) play();
    return () => {
      clearTimers();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [autoPlay, play, clearTimers]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Ignore clipboard denial
    }
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1400);
  }, [text]);

  const isDone = phase === "done";
  const isThinking = phase === "thinking";
  const isStreaming = phase === "streaming";
  const seconds = (thinkingDurationMs / 1000).toFixed(1);

  return (
    <div
      aria-busy={!isDone}
      className={\`flex w-[264px] max-w-full flex-col gap-[10px] select-none \${className}\`}
    >
      <style>{\`
        @keyframes ld-stream-word {
          from { opacity: 0; filter: blur(4px); transform: translate3d(0, 2px, 0); }
          to { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); }
        }
        @keyframes ld-stream-shimmer {
          from { background-position: 100% 0; }
          to { background-position: -100% 0; }
        }
        .ld-stream-word {
          display: inline-block;
          animation: ld-stream-word 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .ld-stream-shimmer {
          background: linear-gradient(90deg, #686868 0%, #686868 34%, #fafafa 50%, #686868 66%, #686868 100%);
          background-size: 220% 100%;
          background-clip: text;
          -webkit-background-clip: text;
          color: transparent;
          animation: ld-stream-shimmer 1.45s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-stream-word, .ld-stream-shimmer { animation: none !important; }
          .ld-stream-shimmer { background: none; color: #9a9a9a; }
        }
      \`}</style>

      <div className="flex h-[20px] items-center gap-[6px]">
        <Sparkles
          className={\`h-[12px] w-[12px] shrink-0 transition-colors duration-200 \${
            isThinking ? "text-[#D4D4D4]" : "text-[#666666]"
          }\`}
          strokeWidth={1.85}
          aria-hidden="true"
        />
        {isThinking ? (
          <span className="ld-stream-shimmer text-[11.5px] leading-none font-medium tracking-[-0.01em]">
            Thinking…
          </span>
        ) : (
          <span className="text-[11.5px] leading-none font-medium tracking-[-0.01em] text-[#6E6E6E]">
            Thought for {seconds}s
          </span>
        )}
      </div>

      <p
        aria-live="polite"
        className="min-h-[92px] text-[14.5px] leading-[1.6] font-normal tracking-[-0.014em] text-[#EAEAEA] select-text"
      >
        {tokens.slice(0, visibleCount).map((word, idx) => (
          <React.Fragment key={\`\${runId}-\${idx}\`}>
            <span className={runId > 0 ? "ld-stream-word" : undefined}>{word}</span>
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
          pointerEvents: isDone ? "auto" : "none",
        }}
      >
        <button
          type="button"
          aria-label={copied ? "Copied reply" : "Copy reply"}
          disabled={!isDone}
          onClick={handleCopy}
          className="inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-full bg-[#222222] px-[9px] text-[11px] leading-none font-medium text-[#9A9A9A] transition-[background-color,color,transform] duration-150 hover:bg-[#2C2C2C] hover:text-[#FAFAFA] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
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
          aria-label="Replay streaming reply"
          disabled={!isDone}
          onClick={play}
          className="inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-full bg-[#222222] px-[9px] text-[11px] leading-none font-medium text-[#9A9A9A] transition-[background-color,color,transform] duration-150 hover:bg-[#2C2C2C] hover:text-[#FAFAFA] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40"
        >
          <RotateCcw className="h-[11.5px] w-[11.5px]" strokeWidth={1.85} aria-hidden="true" />
          <span>Replay</span>
        </button>
      </div>
    </div>
  );
}`,
};
