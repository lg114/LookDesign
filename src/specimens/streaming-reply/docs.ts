import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Add a smooth Ink-Settle Streaming Text effect directly into my existing text or message UI (do NOT wrap it in a new chat bubble or dialog box unless I ask). Focus purely on the word-by-word streaming typography animation: each newly mounted word enters with a calm liquid-ink focus trail (opacity 0.12 -> 0.86 -> 1, filter blur 3.5px -> 0.6px -> 0, translateY 3px -> 0 over 380ms) while prior words stay completely still, paired with readable pacing (~96–130ms per word so 3–4 trailing words soften into focus together) and a gently pulsing inline cursor dot that collapses cleanly when streaming ends.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing message/reply component, streaming source such as Vercel AI SDK / SSE / fetch ReadableStream, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which existing message or text element should adopt this streaming effect, (b) whether it will consume live incremental chunks from an API stream or simulate streaming from a complete string, and (c) whether to include the subtle pulsing inline cursor dot while streaming. Wait for my go-ahead.

1. Core Ink-Settle Streaming Mechanics (container-agnostic — inherits parent font, color & layout)
- Token-level rendering (never harsh character-by-character slicing):
  - Split text into word tokens and key each word stably by \`\${streamId}-\${index}\` so existing words never re-mount or flicker when new tokens append (including mid-word SSE updates).
  - Animate each newly mounted word with a calm ink-settle focus curve:
    - \`0% { opacity: 0.12; filter: blur(3.5px); transform: translate3d(0, 3px, 0); }\`
    - \`55% { opacity: 0.86; filter: blur(0.6px); transform: translate3d(0, 0, 0); }\`
    - \`100% { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); }\`
    - Duration: \`380ms cubic-bezier(0.16, 1, 0.3, 1) both\` on \`display: inline-block\`. Paired with a ~96–130ms token rhythm, 3–4 newest words stay simultaneously in a soft trailing focus gradient ahead of the dot instead of flashing abruptly.
- Natural pacing (when simulating a stream from a full string):
  - Base interval \`96–130ms\` per word, adding \`+150ms\` after commas/colons/semicolons and \`+260ms\` after sentence-ending punctuation (\`.!?\`), plus a calm ~\`340ms\` settle beat after the last word before the cursor collapses.
- Breathing inline cursor dot + zero-footprint exit:
  - While \`streaming\` is active, render a subtle \`5.5×5.5px\` \`rounded-full bg-current align-middle relative -top-[0.5px]\` dot pulsing gently (\`opacity 0.48 <-> 0.95\`, \`scale 0.86 <-> 1.06\`, \`1.1s ease-in-out infinite\`).
  - On stream completion, transition width, margin, opacity, and scale down to \`0\` cleanly over \`200ms\` so the finished paragraph never shifts or wraps onto a trailing empty line.

2. Accessibility & Reduced Motion
- Set \`aria-live="polite"\` and \`aria-busy={isStreaming}\` on the streaming text container so assistive technology reads the settled text once streaming finishes instead of interrupting every partial word.
- Under \`prefers-reduced-motion: reduce\`, disable word dissolve, cursor pulse, and exit transitions, revealing simulated text immediately without delay.

3. Check
- Incoming words settle like ink onto the surface with zero invisible gap ahead of the cursor dot; prior tokens never re-animate on chunk appends; the cursor pulses smoothly at optical mid-height and shrinks away cleanly once finished; typography and color match the host container automatically.`,
  code: `"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

export interface StreamingTextProps {
  /** Incrementally growing streamed text (live mode) or complete text (simulate mode). */
  text: string;
  /** Whether the upstream stream is still active (used in live mode). */
  streaming?: boolean;
  /** Play back a complete \`text\` string word-by-word with natural punctuation cadence. */
  simulate?: boolean;
  /** Show a subtle breathing inline cursor dot while streaming. Default: true. */
  showCursor?: boolean;
  className?: string;
}

function tokenDelayMs(word: string, index: number): number {
  const base = 96 + ((index * 23) % 34);
  if (/[.!?]$/.test(word)) return base + 260;
  if (/[,;:]$/.test(word)) return base + 150;
  return base;
}

export function StreamingText({
  text,
  streaming = false,
  simulate = false,
  showCursor = true,
  className = "",
}: StreamingTextProps) {
  const tokens = useMemo(() => (text.trim() ? text.trim().split(/\\s+/) : []), [text]);

  const [visibleCount, setVisibleCount] = useState(() => (simulate ? 0 : tokens.length));
  const [simActive, setSimActive] = useState(simulate);
  const [streamId, setStreamId] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const prevLenRef = useRef(text.length);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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

    if (reducedMotion || tokens.length === 0) {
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
        timersRef.current.push(window.setTimeout(() => setSimActive(false), 340));
        return;
      }
      timersRef.current.push(window.setTimeout(step, tokenDelayMs(tokens[idx - 1], idx)));
    };

    timersRef.current.push(window.setTimeout(step, 280));

    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, [simulate, tokens, reducedMotion]);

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
          0% { opacity: 0.12; filter: blur(3.5px); transform: translate3d(0, 3px, 0); }
          55% { opacity: 0.86; filter: blur(0.6px); transform: translate3d(0, 0, 0); }
          100% { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); }
        }
        @keyframes ld-stream-cursor {
          0%, 100% { opacity: 0.48; transform: scale(0.86); }
          50% { opacity: 0.95; transform: scale(1.06); }
        }
        .ld-stream-word {
          display: inline-block;
          animation: ld-stream-word 380ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .ld-stream-cursor {
          animation: ld-stream-cursor 1.1s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-stream-word, .ld-stream-cursor { animation: none !important; }
        }
      \`}</style>

      {renderedTokens.map((word, idx) => (
        <React.Fragment key={\`\${streamId}-\${idx}\`}>
          <span className="ld-stream-word">{word}</span>
          {idx < renderedTokens.length - 1 ? " " : ""}
        </React.Fragment>
      ))}
      {showCursor ? (
        <span
          aria-hidden="true"
          className={\`inline-block h-[5.5px] rounded-full bg-current align-middle transition-[width,margin,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
            isStreaming
              ? \`ld-stream-cursor relative -top-[0.5px] w-[5.5px] opacity-90 scale-100 \${
                  renderedTokens.length > 0 ? "ml-[5px]" : "ml-0"
                }\`
              : "pointer-events-none ml-0 w-0 opacity-0 scale-0 overflow-hidden"
          }\`}
        />
      ) : null}
    </p>
  );
}`,
};
