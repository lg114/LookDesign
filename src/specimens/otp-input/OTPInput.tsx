"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

type OtpStatus = "idle" | "success" | "error";

const CODE_LENGTH = 4;
const VALID_CODE = "2048";
const DEMO_ERROR_CODE = "1284";

// Underdamped horizontal shake spring for crisp physical error recoil
const SHAKE_STIFFNESS = 980;
const SHAKE_DAMP = springDamp(SHAKE_STIFFNESS, 0.22);

export function OTPInput({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const inputId = useId();
  const errorId = useId();

  const [userValue, setUserValue] = useState("");
  const [previewValue, setPreviewValue] = useState<string | null>(null);
  const [status, setStatus] = useState<OtpStatus>("idle");
  const [focused, setFocused] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const previewCycleRef = useRef(0);
  const wakeShakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);
  const prevInteractiveRef = useRef(interactive);

  const shakePhys = useRef({ x: 0, vx: 0 });

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active shake immediately when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      shakePhys.current = { x: 0, vx: 0 };
      if (rowRef.current) rowRef.current.style.transform = "translate3d(0px, 0, 0)";
    }
  }, [reducedMotion]);

  // Clear focus, pending timers, and manual announcements whenever interactivity turns off
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (!interactive) {
      setFocused(false);
      if (wasInteractive) {
        clearAllTimers();
        shakePhys.current = { x: 0, vx: 0 };
        if (rowRef.current) rowRef.current.style.transform = "translate3d(0px, 0, 0)";
        setStatus("idle");
        setLiveStatus("");
      }
    }
  }, [interactive, clearAllTimers]);

  // Demand-driven 2nd-order underdamped shake spring
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const applyX = (x: number) => {
      if (rowRef.current) {
        rowRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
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

      const settled = Math.abs(p.x) < 0.08 && Math.abs(p.vx) < 0.8;
      if (settled) {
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

  const triggerOutcome = useCallback(
    (code: string, isPreview: boolean, focusOnReset: boolean) => {
      clearAllTimers();
      // Return focus for the next attempt, but never steal it from another control the user moved to
      const refocus = () => {
        const input = inputRef.current;
        const active = document.activeElement;
        if (focusOnReset && input && (active === input || active === document.body)) input.focus();
      };
      if (code === VALID_CODE) {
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
    [clearAllTimers]
  );

  const playPreviewClip = useCallback(
    (code: string, leadDelayMs: number, onComplete?: () => void) => {
      clearAllTimers();
      setStatus("idle");
      setPreviewValue("");

      const run = () => {
        if (reducedRef.current) {
          setPreviewValue(code);
          triggerOutcome(code, true, false);
          if (onComplete) {
            timersRef.current.push(window.setTimeout(onComplete, code === VALID_CODE ? 1500 : 820));
          }
          return;
        }

        const stepMs = 70;
        for (let i = 0; i < CODE_LENGTH; i++) {
          timersRef.current.push(
            window.setTimeout(() => {
              const slice = code.slice(0, i + 1);
              setPreviewValue(slice);
              if (i === CODE_LENGTH - 1) {
                triggerOutcome(slice, true, false);
                if (onComplete) {
                  timersRef.current.push(
                    window.setTimeout(onComplete, code === VALID_CODE ? 1520 : 840)
                  );
                }
              }
            }, i * stepMs)
          );
        }
      };

      timersRef.current.push(window.setTimeout(run, leadDelayMs));
    },
    [clearAllTimers, triggerOutcome]
  );

  // Autonomous gallery choreography: briskly alternate Error shake -> Success wave directly
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        clearAllTimers();
        shakePhys.current = { x: 0, vx: 0 };
        if (rowRef.current) rowRef.current.style.transform = "translate3d(0px, 0, 0)";
        setPreviewValue(null);
        setUserValue("");
        setStatus("idle");
      }
      return;
    }

    let cancelled = false;

    const launch = (delayMs: number) => {
      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled) return;
          if (document.hidden) {
            launch(800);
            return;
          }
          const code = previewCycleRef.current % 2 === 0 ? DEMO_ERROR_CODE : VALID_CODE;
          previewCycleRef.current += 1;
          playPreviewClip(code, 0, () => {
            if (!cancelled) launch(260);
          });
        }, delayMs)
      );
    };

    launch(120);
    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [runAutoDemo, userTookControl, clearAllTimers, playPreviewClip]);

  const yieldDemoForInput = useCallback(() => {
    stopAutoDemo();
    clearAllTimers();
    if (previewValue !== null) {
      shakePhys.current = { x: 0, vx: 0 };
      if (rowRef.current) rowRef.current.style.transform = "translate3d(0px, 0, 0)";
      setPreviewValue(null);
      setStatus("idle");
    }
  }, [stopAutoDemo, clearAllTimers, previewValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!interactive) return;
    stopAutoDemo();
    clearAllTimers();

    const cleanedAll = e.target.value.replace(/\D/g, "");
    if (previewValue !== null) {
      setPreviewValue(null);
      setStatus("idle");
      const fresh = cleanedAll.slice(-CODE_LENGTH);
      setUserValue(fresh);
      if (fresh.length === CODE_LENGTH) triggerOutcome(fresh, false, true);
      return;
    }

    if (status === "error") {
      setStatus("idle");
      setLiveStatus("");
      const nextVal = cleanedAll.slice(userValue.length).slice(0, CODE_LENGTH) || cleanedAll.slice(-1);
      setUserValue(nextVal);
      if (nextVal.length === CODE_LENGTH) {
        triggerOutcome(nextVal, false, true);
      }
      return;
    }

    if (status === "success") return;

    const cleaned = cleanedAll.slice(0, CODE_LENGTH);
    setUserValue(cleaned);
    if (cleaned.length === CODE_LENGTH) {
      triggerOutcome(cleaned, false, true);
    }
  };

  const displayValue = previewValue ?? userValue;
  const isPreviewActive = previewValue !== null;
  const activeSlot =
    !isPreviewActive && status === "idle" ? Math.min(displayValue.length, CODE_LENGTH - 1) : -1;
  const showHint = interactive && focused && !isPreviewActive && status === "idle";

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-[12px] overflow-hidden px-4 select-none">
      {/* Keep top 18px spacer balanced with bottom status slot so row sits optically dead-center */}
      <div className="h-[18px]" aria-hidden="true" />

      <div className="relative flex items-center justify-center">
        <label htmlFor={inputId} className="sr-only">
          4-digit verification code
        </label>

        <div
          ref={rowRef}
          data-testid="otp-slots-row"
          data-status={status}
          data-value={displayValue}
          className="relative flex items-center gap-[10px] will-change-transform"
        >
          {Array.from({ length: CODE_LENGTH }, (_, idx) => {
            const ch = displayValue[idx] ?? "";
            const isSlotActive = interactive && focused && idx === activeSlot;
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
              status === "success"
                ? "#4ADE80"
                : status === "error"
                  ? "#F87171"
                  : "#FAFAFA";

            return (
              <div
                key={idx}
                aria-hidden="true"
                data-testid={`otp-slot-${idx}`}
                className={`relative flex h-[54px] w-[46px] items-center justify-center rounded-[12px] transition-[background-color,transform] duration-150 ease-out motion-reduce:transition-none ${
                  status === "success" ? "otp-success-hop-anim" : ""
                }`}
                style={{
                  backgroundColor: bgColor,
                  animationDelay: status === "success" ? `${idx * 48}ms` : undefined,
                }}
              >
                {ch ? (
                  <span
                    key={`${idx}-${ch}-${previewValue !== null ? "p" : "u"}`}
                    className="otp-digit-in-anim text-[20px] leading-none font-medium tabular-nums"
                    style={{
                      color: inkColor,
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {ch}
                  </span>
                ) : isSlotActive ? (
                  <span className="otp-caret-anim h-[18px] w-[1.5px] rounded-full bg-[#FAFAFA]" />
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
            pattern="\d{4}"
            maxLength={status === "error" || previewValue !== null ? undefined : CODE_LENGTH}
            value={userValue}
            disabled={!interactive}
            data-testid="otp-input"
            aria-invalid={status === "error" && !isPreviewActive ? "true" : "false"}
            aria-describedby={status === "error" && !isPreviewActive ? errorId : undefined}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              yieldDemoForInput();
            }}
            onFocus={(e) => {
              if (!interactive) return;
              yieldDemoForInput();
              setFocused(true);
              // currentTarget is nulled once the handler returns, so hold on to the element itself
              const input = e.currentTarget;
              const len = input.value.length;
              requestAnimationFrame(() => input.setSelectionRange(len, len));
            }}
            onBlur={() => setFocused(false)}
            onChange={handleChange}
            className={`absolute inset-0 z-10 h-full w-full rounded-[12px] bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-white/35 ${
              interactive ? "cursor-text" : "pointer-events-none"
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
          <span className="inline-flex items-center gap-[5px] text-[#4ADE80] transition-opacity duration-150">
            <Check className="h-[12px] w-[12px]" strokeWidth={2.4} aria-hidden="true" />
            <span>Verified</span>
          </span>
        ) : status === "error" ? (
          <span className="text-[#F87171] transition-opacity duration-150">
            Incorrect code
          </span>
        ) : showHint ? (
          <span className="text-[#808080] tabular-nums transition-opacity duration-150">
            Try {VALID_CODE}
          </span>
        ) : null}
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
