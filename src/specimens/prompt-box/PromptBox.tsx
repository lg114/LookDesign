"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type SubmitPhase = "idle" | "launching" | "thinking";

const DEMO_PROMPT = "Tune dark spring damping";
const LAUNCH_MS = 190;
const THINKING_MS = 2350;

const EQUALIZER_BARS = [
  { height: 9, delay: 0 },
  { height: 13, delay: 140 },
  { height: 11, delay: 280 },
  { height: 8, delay: 420 },
] as const;

export function PromptBox({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const inputId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const launchTimerRef = useRef<number | null>(null);
  const sendTimerRef = useRef<number | null>(null);

  const [value, setValue] = useState("");
  const [launchedPrompt, setLaunchedPrompt] = useState("");
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [liveStatus, setLiveStatus] = useState("");
  const prevInteractiveRef = useRef(interactive);

  const clearTimers = useCallback(() => {
    if (launchTimerRef.current !== null) {
      window.clearTimeout(launchTimerRef.current);
      launchTimerRef.current = null;
    }
    if (sendTimerRef.current !== null) {
      window.clearTimeout(sendTimerRef.current);
      sendTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Clear pending timers and manual live announcements when interactivity turns off
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      clearTimers();
      setLaunchedPrompt("");
      setPhase("idle");
      setLiveStatus("");
    }
  }, [interactive, clearTimers]);

  const hasContent = value.trim().length > 0;
  const isLaunching = phase === "launching";
  const isThinking = phase === "thinking";
  const isBusy = phase !== "idle";

  const stopThinking = useCallback(
    (focusInput = false, announce = false) => {
      clearTimers();
      setPhase("idle");
      setLaunchedPrompt("");
      setLiveStatus(announce ? "Stopped" : "");
      if (focusInput) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [clearTimers]
  );

  const beginSubmission = useCallback(
    (promptText: string, options?: { announce?: boolean; onDone?: () => void }) => {
      const announce = options?.announce ?? false;
      clearTimers();
      setLaunchedPrompt(promptText);
      setValue("");
      setPhase("launching");
      if (announce) setLiveStatus("Thinking…");

      launchTimerRef.current = window.setTimeout(() => {
        launchTimerRef.current = null;
        setLaunchedPrompt("");
        setPhase("thinking");
      }, LAUNCH_MS);

      sendTimerRef.current = window.setTimeout(() => {
        sendTimerRef.current = null;
        setPhase("idle");
        if (announce) setLiveStatus("");
        options?.onDone?.();
      }, LAUNCH_MS + THINKING_MS);
    },
    [clearTimers]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!interactive) return;
      stopAutoDemo();

      if (isBusy) {
        stopThinking(true, true);
        return;
      }
      if (!hasContent) {
        textareaRef.current?.focus();
        return;
      }

      const submitted = value.trim();
      textareaRef.current?.blur();
      beginSubmission(submitted, { announce: true });
    },
    [interactive, isBusy, hasContent, value, stopAutoDemo, stopThinking, beginSubmission]
  );

  // IME-safe Enter-to-submit (guards both standard isComposing and Safari keyCode 229)
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      formRef.current?.requestSubmit();
    }
  }, []);

  // Autonomous showcase: steady sculpted fill -> launch swoosh -> equalizer & sheen -> settle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearTimers();
        setValue("");
        setLaunchedPrompt("");
        setPhase("idle");
      }
      return;
    }

    let timerId: number | null = null;
    let active = true;

    const runStep = (stage: number, delayMs: number) => {
      timerId = window.setTimeout(() => {
        if (!active) return;
        if (document.hidden) {
          runStep(stage, 900);
          return;
        }
        if (stage === 0) {
          setValue(DEMO_PROMPT);
          runStep(1, 1450);
        } else {
          beginSubmission(DEMO_PROMPT, {
            onDone: () => {
              if (active) runStep(0, 1050);
            },
          });
        }
      }, delayMs);
    };

    runStep(0, 650);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl, clearTimers, beginSubmission]);

  const shellToneClass = isBusy
    ? "bg-[#242424]"
    : hasContent
      ? "bg-[#232323] focus-within:bg-[#272727]"
      : "bg-[#1E1E1E] focus-within:bg-[#272727]";

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        data-testid="prompt-box-form"
        data-phase={phase}
        className={`relative flex w-[264px] max-w-full items-end gap-[8px] overflow-hidden rounded-[24px] py-[8px] pr-[8px] pl-[16px] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${shellToneClass}`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-[44%] transition-opacity duration-200 motion-reduce:hidden ${
            isThinking ? "opacity-100" : "opacity-0"
          }`}
        >
          <span
            className={isThinking ? "prompt-sheen-anim block h-full w-full" : "block h-full w-full"}
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.055) 50%, transparent 100%)",
            }}
          />
        </div>

        <div className="relative z-10 flex min-h-[30px] flex-1 items-center">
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
            tabIndex={isBusy ? -1 : 0}
            aria-hidden={isBusy || undefined}
            data-testid="prompt-textarea"
            placeholder="Ask anything…"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              stopAutoDemo();
              if (isBusy) stopThinking();
              else if (liveStatus) setLiveStatus("");
              setValue(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            className={`h-auto max-h-[96px] min-h-[30px] w-full resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] select-text placeholder:text-[#7D7D7D] [field-sizing:content] motion-reduce:transition-none ${
              isBusy ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          />

          {isLaunching && launchedPrompt ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden motion-reduce:hidden"
            >
              <span className="prompt-launch-anim block w-full truncate text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA]">
                {launchedPrompt}
              </span>
            </div>
          ) : null}

          <div
            data-testid="prompt-thinking-indicator"
            aria-hidden={!isThinking}
            onClick={(e) => {
              if (!interactive || !isThinking) return;
              e.stopPropagation();
              stopAutoDemo();
              stopThinking(true, true);
            }}
            className={`absolute inset-0 flex items-center gap-[9px] transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isThinking
                ? "pointer-events-auto translate-y-0 cursor-text opacity-100"
                : "pointer-events-none translate-y-[4px] opacity-0"
            }`}
          >
            <span className="inline-flex h-[14px] items-center gap-[2.5px]" aria-hidden="true">
              {EQUALIZER_BARS.map((bar, idx) => (
                <span
                  key={idx}
                  className="prompt-bar-anim w-[2px] origin-center rounded-full bg-[#E4E4E4]"
                  style={{
                    height: `${bar.height}px`,
                    animationDelay: `${bar.delay}ms`,
                  }}
                />
              ))}
            </span>
            <span className="stream-shimmer-text text-[12.5px] leading-none font-medium tracking-[-0.01em]">
              Thinking…
            </span>
          </div>
        </div>

        <button
          type="submit"
          data-testid="prompt-submit"
          aria-label={isBusy ? "Stop thinking" : "Send prompt"}
          disabled={!interactive}
          onClick={(e) => e.stopPropagation()}
          className={`group/btn relative z-10 inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
            interactive ? "cursor-pointer active:scale-[0.9]" : "pointer-events-none"
          } ${
            isLaunching
              ? "scale-[0.88] bg-[#363636] text-[#FAFAFA]"
              : isThinking
                ? "scale-100 bg-[#2E2E2E] text-[#FAFAFA] [@media(hover:hover)]:hover:bg-[#3A3A3A]"
                : hasContent
                  ? "scale-100 bg-[#FAFAFA] text-[#141414] [@media(hover:hover)]:hover:scale-[1.04]"
                  : "scale-[0.96] bg-[#292929] text-[#757575]"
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
              stroke="rgba(255,255,255,0.14)"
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
              opacity: isBusy ? 0 : 1,
              transform: isBusy
                ? "translate3d(0, -6px, 0) scale(0.65)"
                : "translate3d(0, 0, 0) scale(1)",
            }}
          />

          <Square
            className="absolute h-[10px] w-[10px] fill-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:group-hover/btn:scale-110 motion-reduce:transition-none"
            strokeWidth={2.2}
            strokeLinejoin="round"
            aria-hidden="true"
            style={{
              opacity: isBusy ? 1 : 0,
              transform: isBusy ? "scale(1)" : "scale(0.5)",
            }}
          />
        </button>

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </form>
    </div>
  );
}
