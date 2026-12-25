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

const SHAKE_K = 980, SHAKE_DAMP = 2 * Math.sqrt(SHAKE_K) * 0.22;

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
  const shakeRef = useRef({ x: 0, vx: 0 });
  const stateRef = useRef({
    timers: [] as number[],
    verifySeq: 0,
    wakeShake: () => {},
    onVerify,
    onInteract,
    reduced: false,
  });

  useEffect(() => {
    stateRef.current.onVerify = onVerify;
    stateRef.current.onInteract = onInteract;
  }, [onVerify, onInteract]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const clearShake = useCallback(() => {
    shakeRef.current = { x: 0, vx: 0 };
    if (rowRef.current) rowRef.current.style.transform = "translate(0px, 0)";
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of stateRef.current.timers) window.clearTimeout(id);
    stateRef.current.timers = [];
  }, []);

  useEffect(() => {
    stateRef.current.reduced = reducedMotion;
    if (reducedMotion) clearShake();
  }, [reducedMotion, clearShake]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!disabled) return;
    setFocused(false);
    stateRef.current.verifySeq += 1;
    clearTimers();
    clearShake();
    setStatus("idle");
    setLiveStatus("");
  }, [disabled, clearTimers, clearShake]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const applyX = (x: number) => { if (rowRef.current) rowRef.current.style.transform = `translate(${x.toFixed(2)}px, 0)`; };

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = shakeRef.current;
      if (stateRef.current.reduced) { p.x = 0; p.vx = 0; applyX(0); lastTs = 0; return; }

      p.vx += (-p.x * SHAKE_K - p.vx * SHAKE_DAMP) * dt;
      p.x += p.vx * dt;
      if (Math.abs(p.x) < 0.08 && Math.abs(p.vx) < 0.8) { p.x = 0; p.vx = 0; applyX(0); lastTs = 0; return; }
      applyX(p.x);
      rafId = requestAnimationFrame(tick);
    };

    const sr = stateRef.current;
    sr.wakeShake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    return () => { sr.wakeShake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, []);

  const evaluateCode = useCallback(async (code: string, isPreview: boolean, focusOnReset: boolean) => {
    clearTimers();
    const seq = ++stateRef.current.verifySeq;
    const valid = !isPreview && stateRef.current.onVerify ? await stateRef.current.onVerify(code) : code === expectedCode;
    if (seq !== stateRef.current.verifySeq) return;

    setStatus(valid ? "success" : "error");
    if (!isPreview) setLiveStatus(valid ? "Verified" : "Incorrect code");
    if (!valid && !stateRef.current.reduced) {
      shakeRef.current = { x: -8, vx: 370 };
      stateRef.current.wakeShake();
    }

    stateRef.current.timers.push(window.setTimeout(() => {
      if (isPreview) setPreviewValue(null);
      else { setUserValue(""); setLiveStatus(""); }
      setStatus("idle");
      const input = inputRef.current, active = document.activeElement;
      if (focusOnReset && input && (active === input || active === document.body)) input.focus();
    }, valid ? 1250 : 580));
  }, [clearTimers, expectedCode]);

  useImperativeHandle(
    ref,
    () => ({
      setPreviewCode: (code) => { stateRef.current.verifySeq += 1; clearTimers(); setStatus("idle"); setPreviewValue(code); },
      triggerPreviewOutcome: (code) => { void evaluateCode(code, true, false); },
      reset: () => {
        stateRef.current.verifySeq += 1; clearTimers(); clearShake();
        setPreviewValue(null); setUserValue(""); setStatus("idle"); setLiveStatus("");
      },
    }),
    [clearTimers, clearShake, evaluateCode]
  );

  const yieldPreview = useCallback(() => {
    stateRef.current.onInteract?.();
    stateRef.current.verifySeq += 1;
    clearTimers();
    if (previewValue !== null) { clearShake(); setPreviewValue(null); setStatus("idle"); }
  }, [clearTimers, clearShake, previewValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    stateRef.current.onInteract?.();
    stateRef.current.verifySeq += 1;
    clearTimers();
    const digits = e.target.value.replace(/\D/g, "");

    if (previewValue !== null) {
      setPreviewValue(null); setStatus("idle");
      const fresh = digits.slice(-length);
      setUserValue(fresh);
      if (fresh.length === length) void evaluateCode(fresh, false, true);
      return;
    }
    if (status === "error") {
      setStatus("idle"); setLiveStatus("");
      const nextVal = digits.slice(userValue.length).slice(0, length) || digits.slice(-1);
      setUserValue(nextVal);
      if (nextVal.length === length) void evaluateCode(nextVal, false, true);
      return;
    }
    if (status === "success") return;

    const cleaned = digits.slice(0, length);
    setUserValue(cleaned);
    if (cleaned.length === length) void evaluateCode(cleaned, false, true);
  };

  const displayValue = previewValue ?? userValue;
  const isPreview = previewValue !== null;
  const activeSlot = !isPreview && status === "idle" ? Math.min(displayValue.length, length - 1) : -1;
  const showHint = !disabled && focused && !isPreview && status === "idle" && hint != null;
  const inkCls = status === "success" ? "text-[#16A34A] dark:text-[#4ADE80]" : status === "error" ? "text-[#DC2626] dark:text-[#F87171]" : "text-[#141414] dark:text-[#FAFAFA]";

  return (
    <div className={`inline-flex flex-col items-center gap-[12px] select-none ${className}`}>
      <style>{`@keyframes ld-otp-in{from{opacity:0;transform:translate(0,5px) scale(.84)}to{opacity:1;transform:translate(0,0) scale(1)}}@keyframes ld-otp-hop{0%,100%{transform:translate(0,0) scale(1)}42%{transform:translate(0,-5px) scale(1.045)}}@keyframes ld-otp-caret{0%,45%{opacity:1}55%,100%{opacity:0}}.ld-otp-in{animation:ld-otp-in 160ms cubic-bezier(.22,1,.36,1) both}.ld-otp-hop{animation:ld-otp-hop 340ms cubic-bezier(.22,1,.36,1) both}.ld-otp-caret{animation:ld-otp-caret 1.05s steps(1,end) infinite}@media(prefers-reduced-motion:reduce){.ld-otp-in,.ld-otp-hop,.ld-otp-caret{animation:none!important}}`}</style>

      <div className="relative flex items-center justify-center">
        <label htmlFor={inputId} className="sr-only">{length}-digit verification code</label>

        <div ref={rowRef} data-testid="otp-slots-row" data-status={status} data-value={displayValue} className="relative flex items-center gap-[10px]">
          {Array.from({ length }, (_, idx) => {
            const ch = displayValue[idx] ?? "";
            const isSlotActive = !disabled && focused && idx === activeSlot;
            const bgCls =
              status === "success"
                ? "bg-[#16A34A]/[0.12] ring-1 ring-inset ring-[#16A34A]/30 dark:bg-[#4ADE80]/[0.14] dark:ring-0"
                : status === "error"
                  ? "bg-[#DC2626]/[0.12] ring-1 ring-inset ring-[#DC2626]/30 dark:bg-[#F87171]/[0.14] dark:ring-0"
                  : isSlotActive
                    ? "bg-[#EAEAEA] ring-1 ring-inset ring-black/[0.22] dark:bg-[#2B2B2B] dark:ring-0"
                    : ch !== ""
                      ? "bg-[#EFEFEF] ring-1 ring-inset ring-black/[0.10] dark:bg-[#242424] dark:ring-0"
                      : "bg-[#F5F5F5] ring-1 ring-inset ring-black/[0.08] dark:bg-[#1D1D1D] dark:ring-0";

            return (
              <div
                key={idx}
                aria-hidden="true"
                data-testid={`otp-slot-${idx}`}
                className={`relative flex h-[54px] w-[46px] items-center justify-center rounded-[12px] transition-[background-color,transform] duration-150 ease-out motion-reduce:transition-none ${bgCls} ${status === "success" ? "ld-otp-hop" : ""}`}
                style={{ animationDelay: status === "success" ? `${idx * 48}ms` : undefined }}
              >
                {ch ? (
                  <span key={`${idx}-${ch}-${isPreview ? "p" : "u"}`} className={`ld-otp-in font-mono text-[20px] leading-none font-medium tabular-nums ${inkCls}`} style={{ fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, monospace)" }}>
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
            maxLength={status === "error" || isPreview ? undefined : length}
            value={userValue}
            disabled={disabled}
            data-testid="otp-input"
            aria-invalid={status === "error" && !isPreview ? "true" : "false"}
            aria-describedby={status === "error" && !isPreview ? errorId : undefined}
            onClick={(e) => { if (!disabled) { e.stopPropagation(); yieldPreview(); } }}
            onFocus={(e) => {
              if (disabled) return;
              yieldPreview(); setFocused(true);
              const input = e.currentTarget, len = input.value.length;
              requestAnimationFrame(() => input.setSelectionRange(len, len));
            }}
            onBlur={() => setFocused(false)}
            onChange={handleChange}
            className={`absolute inset-0 z-10 h-full w-full rounded-[12px] bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[5px] focus-visible:outline-black/35 dark:focus-visible:outline-white/35 ${disabled ? "pointer-events-none" : "cursor-text"}`}
          />
        </div>
      </div>

      <div id={errorId} data-testid="otp-status-line" className="flex h-[18px] items-center justify-center text-[11.5px] leading-none font-medium tracking-[-0.01em]">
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

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
