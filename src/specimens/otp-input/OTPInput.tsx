"use client";

import React, { useCallback, useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { Check } from "lucide-react";

export type OtpStatus = "idle" | "success" | "error";

export interface OTPInputHandle {
  setPreviewCode: (code: string | null) => void;
  triggerPreviewOutcome: (code: string) => void;
  reset: () => void;
}

export interface OTPInputProps {
  length?: number;
  expectedCode?: string;
  onVerify?: (code: string) => boolean | Promise<boolean>;
  hint?: React.ReactNode;
  disabled?: boolean;
  onInteract?: () => void;
  className?: string;
  ref?: React.Ref<OTPInputHandle>;
}

// Underdamped horizontal shake spring for crisp physical error recoil
const SHAKE_STIFFNESS = 980;
const SHAKE_DAMP = 2 * Math.sqrt(SHAKE_STIFFNESS) * 0.22;

export function OTPInput({
  length = 4,
  expectedCode = "2048",
  onVerify,
  hint,
  disabled = false,
  onInteract,
  className = "",
  ref,
}: OTPInputProps) {
  const inputId = useId();
  const errorId = useId();

  const [userValue, setUserValue] = useState("");
  const [previewValue, setPreviewValue] = useState<string | null>(null);
  const [status, setStatus] = useState<OtpStatus>("idle");
  const [focused, setFocused] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const verifySeqRef = useRef(0);
  const wakeShakeRef = useRef<() => void>(() => {});
  const onVerifyRef = useRef(onVerify);
  const onInteractRef = useRef(onInteract);
  const reducedRef = useRef(false);

  const shakePhys = useRef({ x: 0, vx: 0 });

  useEffect(() => {
    onVerifyRef.current = onVerify;
  }, [onVerify]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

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
      if (rowRef.current) rowRef.current.style.transform = "translate(0px, 0)";
    }
  }, [reducedMotion]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  useEffect(() => {
    if (!disabled) return;
    setFocused(false);
    verifySeqRef.current += 1;
    clearAllTimers();
    shakePhys.current = { x: 0, vx: 0 };
    if (rowRef.current) rowRef.current.style.transform = "translate(0px, 0)";
    setStatus("idle");
    setLiveStatus("");
  }, [disabled, clearAllTimers]);

  // Demand-driven 2nd-order underdamped shake spring
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const applyX = (x: number) => {
      if (rowRef.current) {
        rowRef.current.style.transform = `translate(${x.toFixed(2)}px, 0)`;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = shakePhys.current;

      if (reducedRef.current) {
        p.x = 0;
        p.vx = 0;
        applyX(0);
        lastTs = 0;
        return;
      }

      p.vx += (-p.x * SHAKE_STIFFNESS - p.vx * SHAKE_DAMP) * dt;
      p.x += p.vx * dt;

      if (Math.abs(p.x) < 0.08 && Math.abs(p.vx) < 0.8) {
        p.x = 0;
        p.vx = 0;
        applyX(0);
        lastTs = 0;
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
    async (code: string, isPreview: boolean, focusOnReset: boolean) => {
      clearAllTimers();
      const seq = ++verifySeqRef.current;

      // Return focus for the next attempt, but never steal it from another control the user moved to
      const refocus = () => {
        const input = inputRef.current;
        const active = document.activeElement;
        if (focusOnReset && input && (active === input || active === document.body)) {
          input.focus();
        }
      };

      const valid =
        !isPreview && onVerifyRef.current
          ? await onVerifyRef.current(code)
          : code === expectedCode;

      if (seq !== verifySeqRef.current) return;

      if (valid) {
        setStatus("success");
        if (!isPreview) setLiveStatus("Verified");
        timersRef.current.push(
          window.setTimeout(() => {
            if (isPreview) setPreviewValue(null);
            else {
              setUserValue("");
              setLiveStatus("");
            }
            setStatus("idle");
            refocus();
          }, 1250)
        );
      } else {
        setStatus("error");
        if (!isPreview) setLiveStatus("Incorrect code");
        if (!reducedRef.current) {
          shakePhys.current.x = -8;
          shakePhys.current.vx = 370;
          wakeShakeRef.current();
        }
        timersRef.current.push(
          window.setTimeout(() => {
            if (isPreview) setPreviewValue(null);
            else {
              setUserValue("");
              setLiveStatus("");
            }
            setStatus("idle");
            refocus();
          }, 580)
        );
      }
    },
    [clearAllTimers, expectedCode]
  );

  useImperativeHandle(
    ref,
    () => ({
      setPreviewCode: (code: string | null) => {
        verifySeqRef.current += 1;
        clearAllTimers();
        setStatus("idle");
        setPreviewValue(code);
      },
      triggerPreviewOutcome: (code: string) => {
        void evaluateCode(code, true, false);
      },
      reset: () => {
        verifySeqRef.current += 1;
        clearAllTimers();
        shakePhys.current = { x: 0, vx: 0 };
        if (rowRef.current) rowRef.current.style.transform = "translate(0px, 0)";
        setPreviewValue(null);
        setUserValue("");
        setStatus("idle");
        setLiveStatus("");
      },
    }),
    [clearAllTimers, evaluateCode]
  );

  const yieldPreviewForInput = useCallback(() => {
    onInteractRef.current?.();
    verifySeqRef.current += 1;
    clearAllTimers();
    if (previewValue !== null) {
      shakePhys.current = { x: 0, vx: 0 };
      if (rowRef.current) rowRef.current.style.transform = "translate(0px, 0)";
      setPreviewValue(null);
      setStatus("idle");
    }
  }, [clearAllTimers, previewValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    onInteractRef.current?.();
    verifySeqRef.current += 1;
    clearAllTimers();

    const cleanedAll = e.target.value.replace(/\D/g, "");
    if (previewValue !== null) {
      setPreviewValue(null);
      setStatus("idle");
      const fresh = cleanedAll.slice(-length);
      setUserValue(fresh);
      if (fresh.length === length) void evaluateCode(fresh, false, true);
      return;
    }

    if (status === "error") {
      setStatus("idle");
      setLiveStatus("");
      const nextVal = cleanedAll.slice(userValue.length).slice(0, length) || cleanedAll.slice(-1);
      setUserValue(nextVal);
      if (nextVal.length === length) void evaluateCode(nextVal, false, true);
      return;
    }

    if (status === "success") return;

    const cleaned = cleanedAll.slice(0, length);
    setUserValue(cleaned);
    if (cleaned.length === length) void evaluateCode(cleaned, false, true);
  };

  const displayValue = previewValue ?? userValue;
  const isPreviewActive = previewValue !== null;
  const activeSlot =
    !isPreviewActive && status === "idle" ? Math.min(displayValue.length, length - 1) : -1;
  const showHint = !disabled && focused && !isPreviewActive && status === "idle" && hint != null;

  return (
    <div className={`inline-flex flex-col items-center gap-[12px] select-none ${className}`}>
      <style>{`
        @keyframes ld-otp-in {
          from { opacity: 0; transform: translate(0, 5px) scale(0.84); }
          to { opacity: 1; transform: translate(0, 0) scale(1); }
        }
        @keyframes ld-otp-hop {
          0%, 100% { transform: translate(0, 0) scale(1); }
          42% { transform: translate(0, -5px) scale(1.045); }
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
      `}</style>

      <div className="relative flex items-center justify-center">
        <label htmlFor={inputId} className="sr-only">
          {length}-digit verification code
        </label>

        <div
          ref={rowRef}
          data-testid="otp-slots-row"
          data-status={status}
          data-value={displayValue}
          className="relative flex items-center gap-[10px]"
        >
          {Array.from({ length }, (_, idx) => {
            const ch = displayValue[idx] ?? "";
            const isSlotActive = !disabled && focused && idx === activeSlot;
            const isFilled = ch !== "";
            const bgClass =
              status === "success"
                ? "bg-[#16A34A]/[0.12] ring-1 ring-inset ring-[#16A34A]/30 dark:bg-[#4ADE80]/[0.14] dark:ring-0"
                : status === "error"
                  ? "bg-[#DC2626]/[0.12] ring-1 ring-inset ring-[#DC2626]/30 dark:bg-[#F87171]/[0.14] dark:ring-0"
                  : isSlotActive
                    ? "bg-[#EAEAEA] ring-1 ring-inset ring-black/[0.22] dark:bg-[#2B2B2B] dark:ring-0"
                    : isFilled
                      ? "bg-[#EFEFEF] ring-1 ring-inset ring-black/[0.10] dark:bg-[#242424] dark:ring-0"
                      : "bg-[#F5F5F5] ring-1 ring-inset ring-black/[0.08] dark:bg-[#1D1D1D] dark:ring-0";
            const inkClass =
              status === "success"
                ? "text-[#16A34A] dark:text-[#4ADE80]"
                : status === "error"
                  ? "text-[#DC2626] dark:text-[#F87171]"
                  : "text-[#141414] dark:text-[#FAFAFA]";

            return (
              <div
                key={idx}
                aria-hidden="true"
                data-testid={`otp-slot-${idx}`}
                className={`relative flex h-[54px] w-[46px] items-center justify-center rounded-[12px] transition-[background-color,transform] duration-150 ease-out motion-reduce:transition-none ${bgClass} ${
                  status === "success" ? "ld-otp-hop" : ""
                }`}
                style={{
                  animationDelay: status === "success" ? `${idx * 48}ms` : undefined,
                }}
              >
                {ch ? (
                  <span
                    key={`${idx}-${ch}-${isPreviewActive ? "p" : "u"}`}
                    className={`ld-otp-in font-mono text-[20px] leading-none font-medium tabular-nums ${inkClass}`}
                    style={{
                      fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, monospace)",
                    }}
                  >
                    {ch}
                  </span>
                ) : isSlotActive ? (
                  <span className="ld-otp-caret h-[18px] w-[1.5px] rounded-full bg-[#141414] dark:bg-[#FAFAFA]" />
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
            pattern={`\\d{${length}}`}
            maxLength={status === "error" || isPreviewActive ? undefined : length}
            value={userValue}
            disabled={disabled}
            data-testid="otp-input"
            aria-invalid={status === "error" && !isPreviewActive ? "true" : "false"}
            aria-describedby={status === "error" && !isPreviewActive ? errorId : undefined}
            onClick={(e) => {
              if (disabled) return;
              e.stopPropagation();
              yieldPreviewForInput();
            }}
            onFocus={(e) => {
              if (disabled) return;
              yieldPreviewForInput();
              setFocused(true);
              // currentTarget is nulled once the handler returns, so hold on to the element itself
              const input = e.currentTarget;
              const len = input.value.length;
              requestAnimationFrame(() => input.setSelectionRange(len, len));
            }}
            onBlur={() => setFocused(false)}
            onChange={handleChange}
            className={`absolute inset-0 z-10 h-full w-full rounded-[12px] bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-black/35 dark:focus-visible:outline-white/35 ${
              disabled ? "pointer-events-none" : "cursor-text"
            }`}
          />
        </div>
      </div>

      {/* Fixed-height status line prevents vertical shift across idle / hint / error / verified */}
      <div
        id={errorId}
        data-testid="otp-status-line"
        className="flex h-[18px] items-center justify-center text-[11.5px] leading-none font-medium tracking-[-0.01em]"
      >
        {status === "success" ? (
          <span className="inline-flex items-center gap-[5px] text-[#16A34A] transition-opacity duration-150 dark:text-[#4ADE80]">
            <Check className="h-[12px] w-[12px]" strokeWidth={2.4} aria-hidden="true" />
            <span>Verified</span>
          </span>
        ) : status === "error" ? (
          <span className="text-[#DC2626] transition-opacity duration-150 dark:text-[#F87171]">Incorrect code</span>
        ) : showHint ? (
          <span className="text-[#666666] tabular-nums transition-opacity duration-150 dark:text-[#808080]">{hint}</span>
        ) : null}
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
