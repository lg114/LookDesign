import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-tonal dark 4-digit OTP Verification input backed by a single semantic <input type="text" inputMode="numeric" autoComplete="one-time-code"> underneath 4 discrete tonal digit slots (#1D1D1D idle, #2B2B2B focused with blinking #FAFAFA caret, #242424 filled), featuring digit pop-in entry, a 2nd-order underdamped horizontal spring shake with muted crimson tint (#F87171) on error, and a left-to-right 48ms staggered wave hop with crisp emerald verification (#4ADE80 + Check icon) on success. Icons use lucide-react (Check). Every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, OTP verification endpoint / callback, monospace font variable, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact tonal dark surfaces (#1D1D1D / #242424 / #2B2B2B, #4ADE80 success, #F87171 error) or bind to my theme tokens, and (b) digit count (default 4) and verification handler (onVerify async callback or demo auto-play). Wait for my go-ahead.

1. Architecture & Accessibility (single-input rule, never 4 split DOM inputs)
- Render one full-overlay transparent <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\\d{4}"> over 4 aria-hidden visual slot boxes so native SMS autofill, paste, backspace, and screen reader narration work seamlessly. Clicking or focusing an empty input enters manual typing directly without triggering a demo preview clip.
- Sync aria-invalid="true" strictly during active error feedback and announce status changes via a single fixed-height aria-live="polite" region below the slots.

2. Visual Tokens & Dual-State Animations
- Slots row: 4 slots of w-[46px] h-[54px] rounded-[12px] gap-[10px], text-[20px] font-mono tabular-nums.
- Digit pop-in: from { opacity: 0; transform: translate3d(0, 5px, 0) scale(0.84); } to resting over 160ms cubic-bezier(0.22, 1, 0.36, 1).
- Error physics (underdamped horizontal spring, single rAF loop, dt <= 0.032s):
  - Kick row translateX to -8px with initial velocity +370px/s, integrate with stiffness = 980, zeta = 0.22 (~13.8 damping) for crisp physical oscillation, tint slots rgba(248, 113, 113, 0.14) / #F87171, show "Incorrect code", and auto-clear for fast retry after 580ms.
- Success wave:
  - Tint slots rgba(74, 222, 128, 0.14) / #4ADE80, stagger each slot's vertical wave hop (translateY -5px scale 1.045) by index * 48ms over 340ms, and show Check + "Verified" in the status line.

3. Check
- Typing or pasting a 4-digit code animates each digit smoothly; entering an invalid code triggers the crisp spring shake and auto-clears for retry; entering the valid code triggers the left-to-right green wave hop and Verified confirmation.`,
  code: `"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";

export interface OTPInputProps {
  length?: number;
  expectedCode?: string;
  onVerify?: (code: string) => boolean | Promise<boolean>;
  className?: string;
}

const SHAKE_STIFFNESS = 980;
const SHAKE_DAMP = 2 * Math.sqrt(SHAKE_STIFFNESS) * 0.22;

export function OTPInput({
  length = 4,
  expectedCode = "2048",
  onVerify,
  className = "",
}: OTPInputProps) {
  const inputId = useId();
  const errorId = useId();

  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const wakeShakeRef = useRef<() => void>(() => {});
  const onVerifyRef = useRef(onVerify);
  const reducedRef = useRef(false);

  const shakePhys = useRef({ x: 0, vx: 0 });

  useEffect(() => {
    onVerifyRef.current = onVerify;
  }, [onVerify]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      shakePhys.current = { x: 0, vx: 0 };
      if (rowRef.current) rowRef.current.style.transform = "translate3d(0px, 0, 0)";
    }
  }, [reducedMotion]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const applyX = (x: number) => {
      if (rowRef.current) {
        rowRef.current.style.transform = \`translate3d(\${x.toFixed(2)}px, 0, 0)\`;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = shakePhys.current;

      if (reducedRef.current) {
        p.x = 0; p.vx = 0; applyX(0); lastTs = 0;
        return;
      }

      p.vx += (-p.x * SHAKE_STIFFNESS - p.vx * SHAKE_DAMP) * dt;
      p.x += p.vx * dt;

      if (Math.abs(p.x) < 0.08 && Math.abs(p.vx) < 0.8) {
        p.x = 0; p.vx = 0; applyX(0); lastTs = 0;
        return;
      }

      applyX(p.x);
      rafId = requestAnimationFrame(tick);
    };

    wakeShakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeShakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const evaluateCode = useCallback(
    async (code: string) => {
      clearAllTimers();
      // Return focus for the next attempt, but never steal it from another control the user moved to
      const refocus = () => {
        const input = inputRef.current;
        const active = document.activeElement;
        if (input && (active === input || active === document.body)) input.focus();
      };
      const valid = onVerifyRef.current ? await onVerifyRef.current(code) : code === expectedCode;

      if (valid) {
        setStatus("success");
        timersRef.current.push(
          window.setTimeout(() => {
            setValue("");
            setStatus("idle");
            refocus();
          }, 1250)
        );
      } else {
        setStatus("error");
        if (!reducedRef.current) {
          shakePhys.current.x = -8;
          shakePhys.current.vx = 370;
          wakeShakeRef.current();
        }
        timersRef.current.push(
          window.setTimeout(() => {
            setValue("");
            setStatus("idle");
            refocus();
          }, 580)
        );
      }
    },
    [clearAllTimers, expectedCode]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleanedAll = e.target.value.replace(/\\D/g, "");
    if (status === "error") {
      clearAllTimers();
      setStatus("idle");
      const nextVal = cleanedAll.slice(value.length).slice(0, length) || cleanedAll.slice(-1);
      setValue(nextVal);
      if (nextVal.length === length) void evaluateCode(nextVal);
      return;
    }
    if (status === "success") return;

    const cleaned = cleanedAll.slice(0, length);
    setValue(cleaned);
    if (cleaned.length === length) void evaluateCode(cleaned);
  };

  const activeSlot = status === "idle" ? Math.min(value.length, length - 1) : -1;

  return (
    <div className={\`inline-flex flex-col items-center gap-[12px] select-none \${className}\`}>
      <style>{\`
        @keyframes ld-otp-in {
          from { opacity: 0; transform: translate3d(0, 5px, 0) scale(0.84); }
          to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        @keyframes ld-otp-hop {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          42% { transform: translate3d(0, -5px, 0) scale(1.045); }
        }
        @keyframes ld-otp-caret {
          0%, 45% { opacity: 1; }
          55%, 100% { opacity: 0; }
        }
        .ld-otp-in { animation: ld-otp-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .ld-otp-hop { animation: ld-otp-hop 340ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .ld-otp-caret { animation: ld-otp-caret 1.05s steps(1, end) infinite; }
        @media (prefers-reduced-motion: reduce) {
          .ld-otp-in, .ld-otp-hop, .ld-otp-caret { animation: none !important; }
        }
      \`}</style>

      <div className="relative flex items-center justify-center">
        <label htmlFor={inputId} className="sr-only">
          {length}-digit verification code
        </label>

        <div
          ref={rowRef}
          className="relative flex items-center gap-[10px] will-change-transform"
        >
          {Array.from({ length }, (_, idx) => {
            const ch = value[idx] ?? "";
            const isSlotActive = focused && idx === activeSlot;
            const isFilled = ch !== "";
            const bgColor =
              status === "success"
                ? "rgba(74, 222, 128, 0.14)"
                : status === "error"
                  ? "rgba(248, 113, 113, 0.14)"
                  : isSlotActive
                    ? "#2B2B2B"
                    : isFilled
                      ? "#242424"
                      : "#1D1D1D";
            const inkColor =
              status === "success" ? "#4ADE80" : status === "error" ? "#F87171" : "#FAFAFA";

            return (
              <div
                key={idx}
                aria-hidden="true"
                className={\`relative flex h-[54px] w-[46px] items-center justify-center rounded-[12px] transition-[background-color,transform] duration-150 ease-out motion-reduce:transition-none \${
                  status === "success" ? "ld-otp-hop" : ""
                }\`}
                style={{
                  backgroundColor: bgColor,
                  animationDelay: status === "success" ? \`\${idx * 48}ms\` : undefined,
                }}
              >
                {ch ? (
                  <span
                    key={\`\${idx}-\${ch}\`}
                    className="ld-otp-in font-mono text-[20px] leading-none font-medium tabular-nums"
                    style={{ color: inkColor }}
                  >
                    {ch}
                  </span>
                ) : isSlotActive ? (
                  <span className="ld-otp-caret h-[18px] w-[1.5px] rounded-full bg-[#FAFAFA]" />
                ) : null}
              </div>
            );
          })}

          <input
            ref={inputRef}
            id={inputId}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern={\`\\\\d{\${length}}\`}
            maxLength={status === "error" ? undefined : length}
            value={value}
            aria-invalid={status === "error" ? "true" : "false"}
            aria-describedby={status === "error" ? errorId : undefined}
            onFocus={(e) => {
              setFocused(true);
              // currentTarget is nulled once the handler returns, so hold on to the element itself
              const input = e.currentTarget;
              const len = input.value.length;
              requestAnimationFrame(() => input.setSelectionRange(len, len));
            }}
            onBlur={() => setFocused(false)}
            onChange={handleChange}
            className="absolute inset-0 z-10 h-full w-full cursor-text rounded-[12px] bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-white/35"
          />
        </div>
      </div>

      <div
        id={errorId}
        role="status"
        aria-live="polite"
        className="flex h-[18px] items-center justify-center text-[11.5px] leading-none font-medium tracking-[-0.01em]"
      >
        {status === "success" ? (
          <span className="inline-flex items-center gap-[5px] text-[#4ADE80]">
            <Check className="h-[12px] w-[12px]" strokeWidth={2.4} aria-hidden="true" />
            <span>Verified</span>
          </span>
        ) : status === "error" ? (
          <span className="text-[#F87171]">Incorrect code</span>
        ) : null}
      </div>
    </div>
  );
}`,
};
