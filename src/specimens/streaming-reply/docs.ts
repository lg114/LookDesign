import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Add a smooth Blur-Fade Streaming Reply text effect directly into my existing reply/message UI (do NOT wrap it in a new chat bubble or dialog box unless I ask). Focus purely on the word-by-word streaming typography animation: each incoming word/token enters with a soft blur-fade (opacity 0 -> 1, filter blur 4px -> 0, translateY 2px -> 0 over 280ms) while previously rendered words stay completely still, paired with a subtle inline cursor dot while streaming is active.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing message/reply component, streaming source such as Vercel AI SDK / SSE / fetch ReadableStream, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which existing message or text element should adopt this streaming effect, (b) whether it will consume live incremental chunks from an API stream or simulate streaming from a complete string, and (c) whether to include the subtle inline trailing dot cursor while streaming. Wait for my go-ahead.

1. Core Streaming Effect Mechanics (container-agnostic — inherits parent font, color & layout)
- Token-level rendering (never harsh character-by-character slicing):
  - Split text into word tokens and key each word stably by \`\${streamId}-\${index}\` so existing words never re-mount or flicker when new tokens append (including mid-word SSE updates).
  - Animate each newly mounted word with:
    - \`from { opacity: 0; filter: blur(4px); transform: translate3d(0, 2px, 0); }\`
    - \`to { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); }\`
    - Duration: \`280ms cubic-bezier(0.22, 1, 0.36, 1) both\` on \`display: inline-block\`.
- Natural pacing (when simulating a stream from a full string):
  - Base interval \`54–78ms\` per word, adding \`+95ms\` after commas/colons/semicolons and \`+145ms\` after sentence-ending punctuation (\`.!?\`).
- Inline trailing cursor dot:
  - While \`streaming\` is active, render a subtle \`6×6px\` \`rounded-full bg-current opacity-80\` inline dot right after the last token; remove it cleanly once streaming completes.

2. Accessibility & Reduced Motion
- Set \`aria-live="polite"\` and \`aria-busy={isStreaming}\` on the streaming text container.
- Under \`prefers-reduced-motion: reduce\`, disable the blur-fade keyframe animation and reveal simulated text immediately without delay.

3. Check
- New words arrive with soft blur-fade clarity without re-animating earlier words; mid-word chunk updates do not flicker; the inline dot follows the stream and disappears on completion; the component inherits the host container's typography and colors cleanly.`,
  code: `"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

export interface StreamingReplyProps {
  /** Incrementally growing streamed text (live mode) or complete text (simulate mode). */
  text: string;
  /** Whether the upstream stream is still active (used in live mode). */
  streaming?: boolean;
  /** Play back a complete \`text\` string word-by-word with natural punctuation cadence. */
  simulate?: boolean;
  /** Show a subtle inline circular cursor while streaming. Default: true. */
  showCursor?: boolean;
  className?: string;
}

function tokenDelayMs(word: string, index: number): number {
  const base = 54 + ((index * 19) % 24);
  if (/[.!?]$/.test(word)) return base + 145;
  if (/[,;:]$/.test(word)) return base + 95;
  return base;
}

export function StreamingReply({
  text,
  streaming = false,
  simulate = false,
  showCursor = true,
  className = "",
}: StreamingReplyProps) {
  const tokens = useMemo(() => (text.trim() ? text.trim().split(/\\s+/) : []), [text]);

  const [visibleCount, setVisibleCount] = useState(() => (simulate ? 0 : tokens.length));
  const [simActive, setSimActive] = useState(simulate);
  const [streamId, setStreamId] = useState(0);

  const prevLenRef = useRef(text.length);
  const timersRef = useRef<number[]>([]);

  // Reset animation generation if a live stream restarts from a shorter/empty string
  useEffect(() => {
    if (!simulate && text.length < prevLenRef.current) {
      setStreamId((id) => id + 1);
    }
    prevLenRef.current = text.length;
  }, [text, simulate]);

  // Optional simulated playback with natural punctuation cadence
  useEffect(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];

    if (!simulate) {
      setVisibleCount(tokens.length);
      setSimActive(false);
      return;
    }

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced || tokens.length === 0) {
      setVisibleCount(tokens.length);
      setSimActive(false);
      return;
    }

    setStreamId((id) => id + 1);
    setVisibleCount(0);
    setSimActive(true);

    let idx = 0;
    const step = () => {
      idx += 1;
      setVisibleCount(idx);
      if (idx >= tokens.length) {
        timersRef.current.push(window.setTimeout(() => setSimActive(false), 200));
        return;
      }
      timersRef.current.push(window.setTimeout(step, tokenDelayMs(tokens[idx - 1], idx)));
    };

    timersRef.current.push(window.setTimeout(step, 120));

    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, [simulate, tokens]);

  const renderedTokens = simulate ? tokens.slice(0, visibleCount) : tokens;
  const isStreaming = simulate ? simActive : streaming;

  return (
    <p
      aria-live="polite"
      aria-busy={isStreaming}
      className={\`m-0 \${className}\`}
    >
      <style>{\`
        @keyframes ld-stream-word {
          from { opacity: 0; filter: blur(4px); transform: translate3d(0, 2px, 0); }
          to { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); }
        }
        .ld-stream-word {
          display: inline-block;
          animation: ld-stream-word 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-stream-word { animation: none !important; }
        }
      \`}</style>

      {renderedTokens.map((word, idx) => (
        <React.Fragment key={\`\${streamId}-\${idx}\`}>
          <span className="ld-stream-word">{word}</span>
          {idx < renderedTokens.length - 1 ? " " : ""}
        </React.Fragment>
      ))}
      {showCursor && isStreaming ? (
        <span
          aria-hidden="true"
          className={\`inline-block h-[6px] w-[6px] rounded-full bg-current align-baseline opacity-80 \${
            renderedTokens.length > 0 ? "ml-[4px]" : ""
          }\`}
        />
      ) : null}
    </p>
  );
}`,
};
