"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

export interface StreamingTextProps {
  /** Incrementally growing streamed text (live mode) or complete text (simulate mode). */
  text: string;
  /** Whether the upstream stream is still active (used in live mode). */
  streaming?: boolean;
  /** Play back a complete `text` string word-by-word with natural punctuation cadence. */
  simulate?: boolean;
  /** Show a subtle breathing inline cursor dot while streaming. Default: true. */
  showCursor?: boolean;
  onSimulateComplete?: () => void;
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
  onSimulateComplete,
  className = "",
}: StreamingTextProps) {
  const tokens = useMemo(() => (text.trim() ? text.trim().split(/\s+/) : []), [text]);

  const [visibleCount, setVisibleCount] = useState(() => (simulate ? 0 : tokens.length));
  const [simActive, setSimActive] = useState(simulate);
  const [streamId, setStreamId] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const prevLenRef = useRef(text.length);
  const timersRef = useRef<number[]>([]);
  const onCompleteRef = useRef(onSimulateComplete);

  useEffect(() => {
    onCompleteRef.current = onSimulateComplete;
  }, [onSimulateComplete]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!simulate && text.length < prevLenRef.current) {
      setStreamId((id) => id + 1);
    }
    prevLenRef.current = text.length;
  }, [text, simulate]);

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
      onCompleteRef.current?.();
      return;
    }

    setStreamId((id) => id + 1);
    setVisibleCount(0);
    setSimActive(true);

    timersRef.current.push(
      window.setTimeout(() => {
        let idx = 0;
        const step = () => {
          idx += 1;
          setVisibleCount(idx);
          if (idx >= tokens.length) {
            timersRef.current.push(
              window.setTimeout(() => {
                setSimActive(false);
                onCompleteRef.current?.();
              }, 340)
            );
            return;
          }
          timersRef.current.push(window.setTimeout(step, tokenDelayMs(tokens[idx - 1], idx)));
        };
        step();
      }, 260)
    );

    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, [simulate, tokens, reducedMotion]);

  const renderedTokens = simulate ? tokens.slice(0, visibleCount) : tokens;
  const isStreaming = simulate ? simActive : streaming;

  return (
    <p aria-live="polite" aria-busy={isStreaming} className={`m-0 ${className}`}>
      <style>{`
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
      `}</style>

      {renderedTokens.map((word, idx) => (
        <React.Fragment key={`${streamId}-${idx}`}>
          <span className={streamId > 0 ? "ld-stream-word" : undefined}>{word}</span>
          {idx < renderedTokens.length - 1 ? " " : ""}
        </React.Fragment>
      ))}
      {showCursor ? (
        <span
          aria-hidden="true"
          className={`inline-block h-[5.5px] rounded-full bg-current align-middle transition-[width,margin,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isStreaming
              ? `ld-stream-cursor relative -top-[0.5px] w-[5.5px] opacity-90 scale-100 ${
                  renderedTokens.length > 0 ? "ml-[5px]" : "ml-0"
                }`
              : "pointer-events-none ml-0 w-0 opacity-0 scale-0 overflow-hidden"
          }`}
        />
      ) : null}
    </p>
  );
}
