"use client";

import React, { useCallback, useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";

type SubmitPhase = "idle" | "launching" | "thinking";

const LAUNCH_MS = 190;
const THINKING_MS = 2350;

const EQUALIZER_BARS = [
  { height: 9, delay: 0 },
  { height: 13, delay: 140 },
  { height: 11, delay: 280 },
  { height: 8, delay: 420 },
] as const;

export interface PromptBoxHandle {
  setText: (text: string) => void;
  launchDemo: (prompt: string) => void;
  reset: () => void;
}

export interface PromptBoxProps {
  placeholder?: string;
  thinking?: boolean;
  onSubmit?: (prompt: string) => void;
  onStop?: () => void;
  onInteract?: () => void;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<PromptBoxHandle>;
}

export function PromptBox({
  placeholder = "Ask anything…",
  thinking,
  onSubmit,
  onStop,
  onInteract,
  disabled = false,
  className = "w-[264px] max-w-full",
  ref,
}: PromptBoxProps) {
  const inputId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const launchTimerRef = useRef<number | null>(null);
  const sendTimerRef = useRef<number | null>(null);
  const onSubmitRef = useRef(onSubmit);
  const onStopRef = useRef(onStop);
  const onInteractRef = useRef(onInteract);

  const [value, setValue] = useState("");
  const [launchedPrompt, setLaunchedPrompt] = useState("");
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [liveStatus, setLiveStatus] = useState("");

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    onStopRef.current = onStop;
  }, [onStop]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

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

  useEffect(() => {
    if (!disabled) return;
    clearTimers();
    setLaunchedPrompt("");
    setPhase("idle");
    setLiveStatus("");
  }, [disabled, clearTimers]);

  // Synchronize external controlled `thinking` prop with local launch phase cleanly
  const isLaunching = phase === "launching";
  const effectiveThinking = thinking !== undefined ? !isLaunching && thinking : phase === "thinking";
  const effectiveBusy = isLaunching || (thinking !== undefined ? thinking : phase !== "idle");
  const effectivePhase: SubmitPhase = isLaunching ? "launching" : effectiveThinking ? "thinking" : "idle";
  const hasContent = value.trim().length > 0;

  const stopThinking = useCallback(
    (focusInput = false, announce = false) => {
      clearTimers();
      setPhase("idle");
      setLaunchedPrompt("");
      setLiveStatus(announce ? "Stopped" : "");
      onStopRef.current?.();
      if (focusInput) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [clearTimers]
  );

  const beginSubmission = useCallback(
    (promptText: string, { announce, notify }: { announce: boolean; notify: boolean }) => {
      clearTimers();
      setLaunchedPrompt(promptText);
      setValue("");
      setPhase("launching");
      if (announce) setLiveStatus("Thinking…");
      if (notify) onSubmitRef.current?.(promptText);

      launchTimerRef.current = window.setTimeout(() => {
        launchTimerRef.current = null;
        setLaunchedPrompt("");
        setPhase(thinking === undefined ? "thinking" : "idle");
      }, LAUNCH_MS);

      if (thinking === undefined) {
        sendTimerRef.current = window.setTimeout(() => {
          sendTimerRef.current = null;
          setPhase("idle");
          if (announce) setLiveStatus("");
        }, LAUNCH_MS + THINKING_MS);
      }
    },
    [clearTimers, thinking]
  );

  useImperativeHandle(
    ref,
    () => ({
      setText: (text: string) => {
        clearTimers();
        setLaunchedPrompt("");
        setPhase("idle");
        setValue(text);
      },
      launchDemo: (prompt: string) => {
        beginSubmission(prompt, { announce: false, notify: false });
      },
      reset: () => {
        clearTimers();
        setValue("");
        setLaunchedPrompt("");
        setPhase("idle");
        setLiveStatus("");
      },
    }),
    [clearTimers, beginSubmission]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (disabled) return;
      onInteractRef.current?.();

      if (effectiveBusy) {
        stopThinking(true, true);
        return;
      }
      if (!hasContent) {
        textareaRef.current?.focus();
        return;
      }

      const submitted = value.trim();
      textareaRef.current?.blur();
      beginSubmission(submitted, { announce: true, notify: true });
    },
    [disabled, effectiveBusy, hasContent, value, stopThinking, beginSubmission]
  );

  // IME-safe Enter-to-submit (guards both standard isComposing and Safari keyCode 229)
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  }, []);

  const shellToneClass = effectiveBusy
    ? "bg-[#ECECEC] dark:bg-[#242424]"
    : hasContent
      ? "bg-[#EFEFEF] focus-within:bg-[#EAEAEA] dark:bg-[#232323] dark:focus-within:bg-[#272727]"
      : "bg-[#F3F3F3] focus-within:bg-[#EAEAEA] dark:bg-[#1E1E1E] dark:focus-within:bg-[#272727]";

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      data-testid="prompt-box-form"
      data-phase={effectivePhase}
      className={`relative flex items-end gap-[8px] overflow-hidden rounded-[24px] py-[8px] pr-[8px] pl-[16px] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none [--ld-sheen:rgba(255,255,255,0.68)] [--ld-shimmer-base:#8A8A8A] [--ld-shimmer-hi:#141414] [--ld-shimmer-static:#666666] dark:[--ld-sheen:rgba(255,255,255,0.055)] dark:[--ld-shimmer-base:#686868] dark:[--ld-shimmer-hi:#fafafa] dark:[--ld-shimmer-static:#9a9a9a] motion-reduce:transition-none ${shellToneClass} ${className}`}
    >
      <style>{`
        @keyframes ld-prompt-launch {
          from { opacity: 1; transform: translate(0, 0) scale(1); filter: blur(0px); }
          to { opacity: 0; transform: translate(18px, -6px) scale(0.95); filter: blur(2px); }
        }
        @keyframes ld-prompt-bar {
          0%, 100% { opacity: 0.36; transform: scaleY(0.38); }
          45% { opacity: 1; transform: scaleY(1); }
        }
        @keyframes ld-prompt-sheen {
          0% { opacity: 0; transform: translate(-130%, 0); }
          20% { opacity: 1; }
          80% { opacity: 1; }
          100% { opacity: 0; transform: translate(260%, 0); }
        }
        @keyframes ld-prompt-shimmer {
          from { background-position: 100% 0; }
          to { background-position: -100% 0; }
        }
        @keyframes ld-prompt-orbit {
          to { transform: rotate(360deg); }
        }
        .ld-prompt-launch {
          animation: ld-prompt-launch 210ms cubic-bezier(0.32, 0, 0.2, 1) forwards;
        }
        .ld-prompt-bar {
          animation: ld-prompt-bar 1.05s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
        }
        .ld-prompt-sheen {
          animation: ld-prompt-sheen 2.1s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        .ld-prompt-shimmer {
          background: linear-gradient(90deg, var(--ld-shimmer-base) 0%, var(--ld-shimmer-base) 34%, var(--ld-shimmer-hi) 50%, var(--ld-shimmer-base) 66%, var(--ld-shimmer-base) 100%);
          background-size: 220% 100%;
          background-clip: text;
          -webkit-background-clip: text;
          color: transparent;
          animation: ld-prompt-shimmer 1.45s linear infinite;
        }
        .ld-prompt-orbit {
          animation: ld-prompt-orbit 1.1s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-prompt-launch, .ld-prompt-bar, .ld-prompt-sheen, .ld-prompt-shimmer, .ld-prompt-orbit {
            animation: none !important;
          }
          .ld-prompt-shimmer { background: none; color: var(--ld-shimmer-static); }
        }
      `}</style>

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-[44%] transition-opacity duration-200 motion-reduce:hidden ${
          effectiveThinking ? "opacity-100" : "opacity-0"
        }`}
      >
        <span
          className={effectiveThinking ? "ld-prompt-sheen block h-full w-full" : "block h-full w-full"}
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--ld-sheen) 50%, transparent 100%)",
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
          disabled={disabled}
          tabIndex={effectiveBusy ? -1 : 0}
          aria-hidden={effectiveBusy || undefined}
          data-testid="prompt-textarea"
          placeholder={placeholder}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            onInteractRef.current?.();
            if (effectiveBusy && thinking === undefined) stopThinking();
            else if (liveStatus) setLiveStatus("");
            setValue(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={`h-auto max-h-[96px] min-h-[30px] w-full resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] select-text placeholder:text-[#8A8A8A] dark:placeholder:text-[#7D7D7D] [field-sizing:content] motion-reduce:transition-none ${
            effectiveBusy ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        />

        {isLaunching && launchedPrompt ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden motion-reduce:hidden"
          >
            <span className="ld-prompt-launch block w-full truncate text-[13px] leading-[1.45] tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]">
              {launchedPrompt}
            </span>
          </div>
        ) : null}

        <div
          data-testid="prompt-thinking-indicator"
          aria-hidden={!effectiveThinking}
          onClick={(e) => {
            if (disabled || !effectiveThinking) return;
            e.stopPropagation();
            onInteractRef.current?.();
            stopThinking(true, true);
          }}
          className={`absolute inset-0 flex items-center gap-[9px] transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            effectiveThinking
              ? "pointer-events-auto translate-y-0 cursor-text opacity-100"
              : "pointer-events-none translate-y-[4px] opacity-0"
          }`}
        >
          <span className="inline-flex h-[14px] items-center gap-[2.5px]" aria-hidden="true">
            {EQUALIZER_BARS.map((bar, idx) => (
              <span
                key={idx}
                className={`${effectiveThinking ? "ld-prompt-bar " : ""}w-[2px] origin-center rounded-full bg-[#262626] dark:bg-[#E4E4E4]`}
                style={{
                  height: `${bar.height}px`,
                  animationDelay: `${bar.delay}ms`,
                }}
              />
            ))}
          </span>
          <span
            className={`${
              effectiveThinking ? "ld-prompt-shimmer" : "text-[#666666] dark:text-[#9a9a9a]"
            } text-[12.5px] leading-none font-medium tracking-[-0.01em]`}
          >
            Thinking…
          </span>
        </div>
      </div>

      <button
        type="submit"
        data-testid="prompt-submit"
        aria-label={effectiveBusy ? "Stop thinking" : "Send prompt"}
        disabled={disabled}
        onClick={(e) => e.stopPropagation()}
        className={`group/btn relative z-10 inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/45 dark:focus-visible:outline-white/75 motion-reduce:transition-none ${
          disabled ? "pointer-events-none" : "cursor-pointer active:scale-[0.9]"
        } ${
          isLaunching
            ? "scale-[0.88] bg-[#DADADA] text-[#141414] dark:bg-[#363636] dark:text-[#FAFAFA]"
            : effectiveThinking
              ? "scale-100 bg-[#E0E0E0] text-[#141414] [@media(hover:hover)]:hover:bg-[#D5D5D5] dark:bg-[#2E2E2E] dark:text-[#FAFAFA] dark:[@media(hover:hover)]:hover:bg-[#3A3A3A]"
              : hasContent
                ? "scale-100 bg-[#141414] text-[#FFFFFF] [@media(hover:hover)]:hover:scale-[1.04] dark:bg-[#FAFAFA] dark:text-[#141414]"
                : "scale-[0.96] bg-[#E3E3E3] text-[#8A8A8A] dark:bg-[#292929] dark:text-[#757575]"
        }`}
      >
        <svg
          viewBox="0 0 30 30"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 motion-reduce:transition-none"
          style={{ opacity: effectiveThinking ? 1 : 0 }}
        >
          <circle
            cx="15"
            cy="15"
            r="13.5"
            fill="none"
            strokeWidth="1.5"
            className="stroke-black/[0.14] dark:stroke-white/[0.14]"
          />
          <circle
            cx="15"
            cy="15"
            r="13.5"
            fill="none"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="24 61"
            className={`${effectiveThinking ? "ld-prompt-orbit " : ""}origin-center stroke-[#141414] dark:stroke-[#FAFAFA]`}
          />
        </svg>

        <ArrowUp
          className="absolute h-[14px] w-[14px] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          strokeWidth={2.2}
          aria-hidden="true"
          style={{
            opacity: effectiveBusy ? 0 : 1,
            transform: effectiveBusy
              ? "translate(0, -6px) scale(0.65)"
              : "translate(0, 0) scale(1)",
          }}
        />

        <Square
          className="absolute h-[10px] w-[10px] fill-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:group-hover/btn:scale-110 motion-reduce:transition-none"
          strokeWidth={2.2}
          strokeLinejoin="round"
          aria-hidden="true"
          style={{
            opacity: effectiveBusy ? 1 : 0,
            transform: effectiveBusy ? "scale(1)" : "scale(0.5)",
          }}
        />
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </form>
  );
}
