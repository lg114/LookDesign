import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-tonal dark Prompt Box capsule component with subtle top-lit catchlight, tonal focus lift, auto-growing textarea (CSS field-sizing: content), IME-safe Enter-to-submit, "Launch into Send" text exit transition, and a monochrome Thinking state (4-bar harmonic equalizer + anodized capsule surface sheen + metallic shimmer + variable-speed orbital Stop button). All UI icons use lucide-react (ArrowUp, Square). Zero external CSS required; every token below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, submit handler / streaming abort hook, theme tokens) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the borderless pure-tonal capsule tokens (#1E1E1E resting, #232323 ready, #272727 focus-within, #242424 thinking) or bind to my theme tokens, and (b) whether to connect onSubmit/onStop to an existing chat API. Wait for my go-ahead.

1. Borderless Pure-Tonal Hierarchy & Top Catchlight (zero outer halos or 4-sided strokes)
- Capsule shell (<form>): flex w-[264px] max-w-full items-end gap-[8px] overflow-hidden rounded-[24px] py-[8px] pr-[8px] pl-[16px].
  - Resting empty: bg-[#1E1E1E] with a whisper-subtle top catchlight (inset 0 1px 0 rgba(255,255,255,0.06)).
  - Ready (has text): bg-[#232323] with inset 0 1px 0 rgba(255,255,255,0.075).
  - Focus-within: cleanly lifts one tonal step to bg-[#272727] (inset 0 1px 0 rgba(255,255,255,0.095)) with zero outer halo or border; the submit button retains focus-visible:outline-white/75 for keyboard navigation.
  - Launching / Thinking: bg-[#242424] (inset 0 1px 0 rgba(255,255,255,0.075)).
- Auto-growing <textarea>: w-full height-auto resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] text-[#FAFAFA] placeholder:text-[#7D7D7D] min-h-[30px] max-h-[96px] [field-sizing:content]. Explicit w-full guarantees zero horizontal shift while vertical height adapts to multi-line content.
- Launch into Send (190ms transition on submit):
  - Keep a single-line ghost copy of the submitted prompt translating up-right toward the send button (translate3d(18px, -6px, 0) scale(0.95), 2px soft blur-fade) as the textarea fades out and the action circle briefly recoils (scale-[0.88]).
- Monochrome Equalizer + Anodized Sheen Thinking State:
  - Subtle left-to-right surface sheen band (w-[44%], rgba(255,255,255,0.055), 2.1s infinite translate3d sweep) masked inside the rounded capsule.
  - 4 harmonic vertical equalizer hairline bars (w-[2px], heights 9/13/11/8px animating scaleY 0.38->1 with 140ms stagger) + "Thinking…" metallic shimmer (#686868 -> #FAFAFA -> #686868).
- 3-state Morphing Action / Stop Button (30×30 rounded-full shrink-0):
  - Empty idle: bg-[#292929] text-[#757575] scale-[0.96] with ArrowUp.
  - Ready (has text): crisp white bg-[#FAFAFA] text-[#141414] scale-100 with hover:scale-[1.04].
  - Launching / Thinking: ArrowUp fires upward (-translate-y-[6px] opacity-0) while button settles to bg-[#2E2E2E] (hover #3A3A3A) ringed by an organic variable-speed orbital arc (1.1s cubic-bezier(0.55,0.15,0.45,0.85)) over a 14% white track, framing a centered rounded white Square (10×10).

2. IME-Safe Keyboard & Accessibility
- Associate <textarea> with a visually hidden <label htmlFor={useId()}> and keep an explicit <button type="submit"> with focus-visible:outline-white/75.
- Guard Enter without Shift using e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 before formRef.current?.requestSubmit().
- Under prefers-reduced-motion: reduce, disable launch blur/motion, surface sheen sweep, equalizer pulse, shimmer sweep, and orbital rotation cleanly.

3. Check
- Resting pill shows whisper-subtle top bevel without any side borders; clicking to focus cleanly lifts surface lightness with zero outer halo; typing lights up the white Send button; submitting sweeps text toward the firing ArrowUp, triggers equalizer bars + capsule sheen + orbital Stop button; clicking Stop cancels cleanly and focuses the input.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";

const EQUALIZER_BARS = [
  { height: 9, delay: 0 },
  { height: 13, delay: 140 },
  { height: 11, delay: 280 },
  { height: 8, delay: 420 },
] as const;

export interface PromptBoxProps {
  placeholder?: string;
  thinking?: boolean;
  onSubmit?: (prompt: string) => void;
  onStop?: () => void;
  className?: string;
}

export function PromptBox({
  placeholder = "Ask anything…",
  thinking,
  onSubmit,
  onStop,
  className = "",
}: PromptBoxProps) {
  const inputId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const launchTimerRef = useRef<number | null>(null);
  const sendTimerRef = useRef<number | null>(null);

  const [value, setValue] = useState("");
  const [launchedPrompt, setLaunchedPrompt] = useState("");
  const [isLaunching, setIsLaunching] = useState(false);
  const [internalThinking, setInternalThinking] = useState(false);

  const rawThinking = thinking ?? internalThinking;
  const isBusy = isLaunching || rawThinking;
  const isThinking = !isLaunching && rawThinking;
  const hasContent = value.trim().length > 0;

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

  const stopThinking = useCallback(
    (focusInput = false) => {
      clearTimers();
      setIsLaunching(false);
      setLaunchedPrompt("");
      setInternalThinking(false);
      onStop?.();
      if (focusInput) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [clearTimers, onStop]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (isBusy) {
        stopThinking(true);
        return;
      }
      if (!hasContent) {
        textareaRef.current?.focus();
        return;
      }

      const nextPrompt = value.trim();
      textareaRef.current?.blur();
      setLaunchedPrompt(nextPrompt);
      setValue("");
      setIsLaunching(true);
      clearTimers();

      launchTimerRef.current = window.setTimeout(() => {
        launchTimerRef.current = null;
        setIsLaunching(false);
        setLaunchedPrompt("");
      }, 190);

      onSubmit?.(nextPrompt);

      if (thinking === undefined) {
        setInternalThinking(true);
        sendTimerRef.current = window.setTimeout(() => {
          sendTimerRef.current = null;
          setInternalThinking(false);
        }, 2540);
      }
    },
    [isBusy, hasContent, value, thinking, onSubmit, stopThinking, clearTimers]
  );

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  }, []);

  const shellToneClass = isBusy
    ? "bg-[#242424] shadow-[inset_0_1px_0_rgba(255,255,255,0.075)]"
    : hasContent
      ? "bg-[#232323] shadow-[inset_0_1px_0_rgba(255,255,255,0.075)] focus-within:bg-[#272727] focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.095)]"
      : "bg-[#1E1E1E] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] focus-within:bg-[#272727] focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.095)]";

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={\`relative flex w-[264px] max-w-full items-end gap-[8px] overflow-hidden rounded-[24px] py-[8px] pr-[8px] pl-[16px] transition-[background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none motion-reduce:transition-none \${shellToneClass} \${className}\`}
    >
      <style>{\`
        @keyframes ld-prompt-launch {
          from { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0px); }
          to { opacity: 0; transform: translate3d(18px, -6px, 0) scale(0.95); filter: blur(2px); }
        }
        @keyframes ld-prompt-bar {
          0%, 100% { opacity: 0.36; transform: scaleY(0.38); }
          45% { opacity: 1; transform: scaleY(1); }
        }
        @keyframes ld-prompt-sheen {
          0% { opacity: 0; transform: translate3d(-130%, 0, 0); }
          20% { opacity: 1; }
          80% { opacity: 1; }
          100% { opacity: 0; transform: translate3d(260%, 0, 0); }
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
          background: linear-gradient(90deg, #686868 0%, #686868 34%, #fafafa 50%, #686868 66%, #686868 100%);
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
          .ld-prompt-shimmer { background: none; color: #9a9a9a; }
        }
      \`}</style>

      <div
        aria-hidden="true"
        className={\`pointer-events-none absolute inset-y-0 left-0 w-[44%] transition-opacity duration-200 motion-reduce:hidden \${
          isThinking ? "opacity-100" : "opacity-0"
        }\`}
      >
        <span
          className={isThinking ? "ld-prompt-sheen block h-full w-full" : "block h-full w-full"}
          style={{
            background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.055) 50%, transparent 100%)",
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
          tabIndex={isBusy ? -1 : 0}
          aria-hidden={isBusy || undefined}
          placeholder={placeholder}
          onChange={(e) => {
            if (isBusy && thinking === undefined) stopThinking();
            setValue(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={\`h-auto max-h-[96px] min-h-[30px] w-full resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA] outline-none transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] select-text placeholder:text-[#7D7D7D] [field-sizing:content] motion-reduce:transition-none \${
            isBusy ? "pointer-events-none opacity-0" : "opacity-100"
          }\`}
        />

        {isLaunching && launchedPrompt ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden motion-reduce:hidden"
          >
            <span className="ld-prompt-launch block w-full truncate text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA]">
              {launchedPrompt}
            </span>
          </div>
        ) : null}

        <div
          aria-live="polite"
          aria-hidden={!isThinking}
          onClick={() => {
            if (isThinking) stopThinking(true);
          }}
          className={\`absolute inset-0 flex items-center gap-[9px] transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
            isThinking ? "pointer-events-auto translate-y-0 cursor-text opacity-100" : "pointer-events-none translate-y-[4px] opacity-0"
          }\`}
        >
          <span className="inline-flex h-[14px] items-center gap-[2.5px]" aria-hidden="true">
            {EQUALIZER_BARS.map((bar, idx) => (
              <span
                key={idx}
                className="ld-prompt-bar w-[2px] origin-center rounded-full bg-[#E4E4E4]"
                style={{ height: \`\${bar.height}px\`, animationDelay: \`\${bar.delay}ms\` }}
              />
            ))}
          </span>
          <span className="ld-prompt-shimmer text-[12.5px] leading-none font-medium tracking-[-0.01em]">
            Thinking…
          </span>
        </div>
      </div>

      <button
        type="submit"
        aria-label={isBusy ? "Stop thinking" : "Send prompt"}
        className={\`group/btn relative z-10 inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
          isLaunching
            ? "scale-[0.88] bg-[#363636] text-[#FAFAFA]"
            : isThinking
              ? "scale-100 bg-[#2E2E2E] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#3A3A3A]"
              : hasContent
                ? "scale-100 bg-[#FAFAFA] text-[#141414] hover:scale-[1.04]"
                : "scale-[0.96] bg-[#292929] text-[#757575] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
        }\`}
      >
        <svg
          viewBox="0 0 30 30"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 motion-reduce:transition-none"
          style={{ opacity: isThinking ? 1 : 0 }}
        >
          <circle cx="15" cy="15" r="13.5" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
          <circle
            cx="15"
            cy="15"
            r="13.5"
            fill="none"
            stroke="#FAFAFA"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="24 61"
            className="ld-prompt-orbit origin-center"
          />
        </svg>

        <ArrowUp
          className="absolute h-[14px] w-[14px] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          strokeWidth={2.2}
          aria-hidden="true"
          style={{
            opacity: isBusy ? 0 : 1,
            transform: isBusy ? "translate3d(0, -6px, 0) scale(0.65)" : "translate3d(0, 0, 0) scale(1)",
          }}
        />

        <Square
          className="absolute h-[10px] w-[10px] fill-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/btn:scale-110 motion-reduce:transition-none"
          strokeWidth={2.2}
          strokeLinejoin="round"
          aria-hidden="true"
          style={{
            opacity: isBusy ? 1 : 0,
            transform: isBusy ? "scale(1)" : "scale(0.5)",
          }}
        />
      </button>
    </form>
  );
}`,
};
