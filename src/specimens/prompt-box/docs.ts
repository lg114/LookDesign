import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a minimal, borderless dark Prompt Box capsule component with a native auto-growing textarea (CSS field-sizing: content), IME-safe Enter-to-submit, an animated monochrome Thinking state (staggered 3-dot wave + metallic shimmer), and a 3-state morphing action button (muted idle -> crisp white ArrowUp -> dark circle with spinning white orbital progress arc and rounded white Square stop icon). All UI icons use lucide-react (ArrowUp, Square). Zero external CSS required; every token below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, submit handler / streaming abort hook, theme tokens) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#222222 / #252525 thinking / #262626 focus-within, #FAFAFA active send button, #2E2E2E orbital stop button) or bind to my theme tokens, and (b) whether to connect onSubmit/onStop to an existing chat API. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Capsule shell (<form>): flex w-[264px] max-w-full items-end gap-[8px] rounded-[23px] bg-[#222222] py-[8px] pr-[8px] pl-[16px], lifts to #262626 on focus-within and #252525 while thinking. On a single line it forms a crisp 46px capsule pill; on multi-line input it expands vertically while keeping the action circle pinned bottom-right.
- Auto-growing <textarea>: w-full resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] text-[#FAFAFA] placeholder:text-[#6C6C6C] min-h-[30px] max-h-[96px] [field-sizing:content].
- Animated Thinking overlay (cross-fades cleanly in place of the textarea with zero height shift):
  - 3 staggered monochrome breathing dots (3.5×3.5px #D8D8D8, 150ms stagger, 1.15s wave) + "Thinking…" metallic text shimmer (#686868 -> #FAFAFA -> #686868, 1.45s linear sweep).
- 3-state morphing action button (30×30 rounded-full shrink-0):
  - Empty idle: bg-[#2D2D2D] text-[#666666] scale-[0.96] with ArrowUp.
  - Ready (has text): bg-[#FAFAFA] text-[#141414] scale-100 with ArrowUp.
  - Thinking: morphs into bg-[#2E2E2E] (hover #383838) ringed by a spinning 1.5px #FAFAFA orbital SVG arc over a faint 12% white track, with a crisp white rounded Square (10.5×10.5, fill-current, strokeWidth 2.2) centered inside.

2. IME-Safe Keyboard & Accessibility
- Associate <textarea> with a visually hidden <label htmlFor={useId()}> and keep an explicit <button type="submit">.
- Handle Enter without Shift by calling e.preventDefault(), returning early if e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 (protects Chinese/Japanese/Korean IME confirmation including Safari), then calling formRef.current?.requestSubmit().
- Respect prefers-reduced-motion: reduce by disabling dot wave, shimmer, and orbital spin animations.

3. Check
- Typing grows the textarea vertically up to max-h without horizontal jitter; submitting smoothly cross-fades to the 3-dot wave + shimmering "Thinking…" status while the right circle transforms into the orbital spinning stop button; clicking Stop immediately cancels and focuses the input.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";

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
  const timerRef = useRef<number | null>(null);

  const [value, setValue] = useState("");
  const [internalThinking, setInternalThinking] = useState(false);

  const isThinking = thinking ?? internalThinking;
  const hasContent = value.trim().length > 0;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const stopThinking = useCallback(
    (focusInput = false) => {
      clearTimer();
      setInternalThinking(false);
      onStop?.();
      if (focusInput) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
    },
    [clearTimer, onStop]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (isThinking) {
        stopThinking(true);
        return;
      }
      if (!hasContent) {
        textareaRef.current?.focus();
        return;
      }

      const nextPrompt = value.trim();
      textareaRef.current?.blur();
      setValue("");
      onSubmit?.(nextPrompt);

      if (thinking === undefined) {
        setInternalThinking(true);
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setInternalThinking(false);
        }, 2400);
      }
    },
    [isThinking, hasContent, value, thinking, onSubmit, stopThinking, clearTimer]
  );

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  }, []);

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={\`flex w-[264px] max-w-full items-end gap-[8px] rounded-[23px] py-[8px] pr-[8px] pl-[16px] transition-colors duration-200 focus-within:bg-[#262626] select-none \${
        isThinking ? "bg-[#252525]" : "bg-[#222222]"
      } \${className}\`}
    >
      <style>{\`
        @keyframes ld-prompt-shimmer {
          from { background-position: 100% 0; }
          to { background-position: -100% 0; }
        }
        @keyframes ld-prompt-dot {
          0%, 80%, 100% { opacity: 0.3; transform: translate3d(0, 0, 0) scale(0.82); }
          40% { opacity: 1; transform: translate3d(0, -2px, 0) scale(1); }
        }
        @keyframes ld-prompt-orbit {
          to { transform: rotate(360deg); }
        }
        .ld-prompt-shimmer {
          background: linear-gradient(90deg, #686868 0%, #686868 34%, #fafafa 50%, #686868 66%, #686868 100%);
          background-size: 220% 100%;
          background-clip: text;
          -webkit-background-clip: text;
          color: transparent;
          animation: ld-prompt-shimmer 1.45s linear infinite;
        }
        .ld-prompt-dot {
          animation: ld-prompt-dot 1.15s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
        }
        .ld-prompt-orbit {
          animation: ld-prompt-orbit 0.9s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .ld-prompt-shimmer, .ld-prompt-dot, .ld-prompt-orbit { animation: none !important; }
          .ld-prompt-shimmer { background: none; color: #9a9a9a; }
        }
      \`}</style>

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
          tabIndex={isThinking ? -1 : 0}
          aria-hidden={isThinking || undefined}
          placeholder={placeholder}
          onChange={(e) => {
            if (isThinking && thinking === undefined) stopThinking();
            setValue(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={\`h-auto max-h-[96px] min-h-[30px] w-full resize-none bg-transparent py-[5px] text-[13px] leading-[1.45] tracking-[-0.01em] text-[#FAFAFA] outline-none transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-text placeholder:text-[#6C6C6C] [field-sizing:content] motion-reduce:transition-none \${
            isThinking ? "pointer-events-none -translate-y-[3px] opacity-0" : "translate-y-0 opacity-100"
          }\`}
        />

        <div
          aria-live="polite"
          aria-hidden={!isThinking}
          onClick={() => {
            if (isThinking) stopThinking(true);
          }}
          className={\`absolute inset-0 flex items-center gap-[8px] transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
            isThinking ? "pointer-events-auto translate-y-0 cursor-text opacity-100" : "pointer-events-none translate-y-[4px] opacity-0"
          }\`}
        >
          <span className="inline-flex items-center gap-[3px]" aria-hidden="true">
            <span className="ld-prompt-dot h-[3.5px] w-[3.5px] rounded-full bg-[#D8D8D8]" style={{ animationDelay: "0ms" }} />
            <span className="ld-prompt-dot h-[3.5px] w-[3.5px] rounded-full bg-[#D8D8D8]" style={{ animationDelay: "150ms" }} />
            <span className="ld-prompt-dot h-[3.5px] w-[3.5px] rounded-full bg-[#D8D8D8]" style={{ animationDelay: "300ms" }} />
          </span>
          <span className="ld-prompt-shimmer text-[12.5px] leading-none font-medium tracking-[-0.01em]">
            Thinking…
          </span>
        </div>
      </div>

      <button
        type="submit"
        aria-label={isThinking ? "Stop thinking" : "Send prompt"}
        className={\`group/btn relative inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.9] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/40 motion-reduce:transition-none \${
          isThinking
            ? "scale-100 bg-[#2E2E2E] text-[#FAFAFA] hover:bg-[#383838]"
            : hasContent
              ? "scale-100 bg-[#FAFAFA] text-[#141414]"
              : "scale-[0.96] bg-[#2D2D2D] text-[#666666]"
        }\`}
      >
        <svg
          viewBox="0 0 30 30"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 motion-reduce:transition-none"
          style={{ opacity: isThinking ? 1 : 0 }}
        >
          <circle cx="15" cy="15" r="13.5" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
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
            opacity: isThinking ? 0 : 1,
            transform: isThinking ? "scale(0.55) rotate(-45deg)" : "scale(1) rotate(0deg)",
          }}
        />

        <Square
          className="absolute h-[10.5px] w-[10.5px] fill-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/btn:scale-110 motion-reduce:transition-none"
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
  );
}`,
};
