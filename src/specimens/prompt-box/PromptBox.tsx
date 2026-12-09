"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type SubmitPhase = "idle" | "thinking";

const DEMO_PROMPT = "Explain 2nd-order spring damping in dark UI.";

export function PromptBox({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const inputId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const sendTimerRef = useRef<number | null>(null);

  const [value, setValue] = useState("");
  const [phase, setPhase] = useState<SubmitPhase>("idle");

  const clearSendTimer = useCallback(() => {
    if (sendTimerRef.current !== null) {
      window.clearTimeout(sendTimerRef.current);
      sendTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSendTimer, [clearSendTimer]);

  const hasContent = value.trim().length > 0;
  const isThinking = phase === "thinking";

  const stopThinking = useCallback(
    (focusInput = false) => {
      clearSendTimer();
      setPhase("idle");
      if (focusInput) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [clearSendTimer]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!interactive) return;
      stopAutoDemo();

      if (isThinking) {
        stopThinking(true);
        return;
      }
      if (!hasContent) {
        textareaRef.current?.focus();
        return;
      }

      textareaRef.current?.blur();
      setValue("");
      setPhase("thinking");
      clearSendTimer();
      sendTimerRef.current = window.setTimeout(() => {
        sendTimerRef.current = null;
        setPhase("idle");
      }, 2400);
    },
    [interactive, isThinking, hasContent, stopAutoDemo, stopThinking, clearSendTimer]
  );

  // IME-safe Enter-to-submit (guards both standard isComposing and Safari keyCode 229)
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
          return;
        }
        formRef.current?.requestSubmit();
      }
    },
    []
  );

  // Autonomous gallery choreography: fill multi-line prompt -> thinking -> settle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearSendTimer();
        setValue("");
        setPhase("idle");
      }
      return;
    }

    let timerId: number | null = null;
    let step = 0;

    const schedule = (delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (document.hidden) {
          schedule(900);
          return;
        }
        const stage = step % 3;
        if (stage === 0) {
          setValue(DEMO_PROMPT);
          step += 1;
          schedule(1350);
        } else if (stage === 1) {
          setValue("");
          setPhase("thinking");
          step += 1;
          schedule(2200);
        } else {
          setPhase("idle");
          step += 1;
          schedule(1100);
        }
      }, delayMs);
    };

    schedule(650);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, clearSendTimer]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        data-testid="prompt-box-form"
        data-phase={phase}
        className={`flex w-[264px] max-w-full items-end gap-[8px] rounded-[23px] py-[8px] pr-[8px] pl-[16px] transition-colors duration-200 focus-within:bg-[#262626] ${
          isThinking ? "bg-[#252525]" : "bg-[#222222]"
        }`}
      >
        <div className="relative flex min-h-[30px] flex-1 items-center">
          <label htmlFor={inputId} className="sr-only">
            Prompt
          </label>
          <textarea
            ref={textareaRef}
            id={inputId}
            rows={1}
            value={value}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            disabled={!interactive}
            tabIndex={isThinking ? -1 : 0}
            aria-hidden={isThinking || undefined}
            data-testid="prompt-textarea"
            placeholder="Ask anything…"
            onClick={(e) => {
              e.stopPropagation();
              if (isThinking) {
                stopAutoDemo();
                stopThinking(true);
              }
            }}
            onChange={(e) => {
              stopAutoDemo();
              if (isThinking) stopThinking();
              setValue(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            className={`h-auto max-h-[96px] min-h-[30px] w-full resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA] outline-none transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-text placeholder:text-[#6C6C6C] [field-sizing:content] motion-reduce:transition-none ${
              isThinking
                ? "pointer-events-none -translate-y-[3px] opacity-0"
                : "translate-y-0 opacity-100"
            }`}
          />

          <div
            data-testid="prompt-thinking-indicator"
            aria-live="polite"
            aria-hidden={!isThinking}
            onClick={(e) => {
              if (!interactive || !isThinking) return;
              e.stopPropagation();
              stopAutoDemo();
              stopThinking(true);
            }}
            className={`absolute inset-0 flex items-center gap-[8px] transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isThinking
                ? "pointer-events-auto translate-y-0 cursor-text opacity-100"
                : "pointer-events-none translate-y-[4px] opacity-0"
            }`}
          >
            <span className="inline-flex items-center gap-[3px]" aria-hidden="true">
              <span
                className="prompt-dot-anim h-[3.5px] w-[3.5px] rounded-full bg-[#D8D8D8]"
                style={{ animationDelay: "0ms" }}
              />
              <span
                className="prompt-dot-anim h-[3.5px] w-[3.5px] rounded-full bg-[#D8D8D8]"
                style={{ animationDelay: "150ms" }}
              />
              <span
                className="prompt-dot-anim h-[3.5px] w-[3.5px] rounded-full bg-[#D8D8D8]"
                style={{ animationDelay: "300ms" }}
              />
            </span>
            <span className="stream-shimmer-text text-[12.5px] leading-none font-medium tracking-[-0.01em]">
              Thinking…
            </span>
          </div>
        </div>

        <button
          type="submit"
          data-testid="prompt-submit"
          aria-label={isThinking ? "Stop thinking" : "Send prompt"}
          disabled={!interactive}
          onClick={(e) => e.stopPropagation()}
          className={`group/btn relative inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 motion-reduce:transition-none ${
            interactive ? "cursor-pointer active:scale-[0.9]" : "pointer-events-none"
          } ${
            isThinking
              ? "scale-100 bg-[#2E2E2E] text-[#FAFAFA] [@media(hover:hover)]:hover:bg-[#383838]"
              : hasContent
                ? "scale-100 bg-[#FAFAFA] text-[#141414]"
                : "scale-[0.96] bg-[#2D2D2D] text-[#666666]"
          }`}
        >
          <svg
            viewBox="0 0 30 30"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 motion-reduce:transition-none"
            style={{ opacity: isThinking ? 1 : 0 }}
          >
            <circle
              cx="15"
              cy="15"
              r="13.5"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
            />
            <circle
              cx="15"
              cy="15"
              r="13.5"
              fill="none"
              stroke="#FAFAFA"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="24 61"
              className="prompt-orbit-anim origin-center"
            />
          </svg>

          <ArrowUp
            className="absolute h-[14px] w-[14px] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            strokeWidth={2.2}
            aria-hidden="true"
            style={{
              opacity: isThinking ? 0 : 1,
              transform: isThinking ? "scale(0.55) rotate(-45deg)" : "scale(1) rotate(0deg)",
            }}
          />

          <Square
            className="absolute h-[10.5px] w-[10.5px] fill-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:group-hover/btn:scale-110 motion-reduce:transition-none"
            strokeWidth={2.2}
            strokeLinejoin="round"
            aria-hidden="true"
            style={{
              opacity: isThinking ? 1 : 0,
              transform: isThinking ? "scale(1)" : "scale(0.5)",
            }}
          />
        </button>
      </form>
    </div>
  );
}
