"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface CopyButtonHandle {
  trigger: () => void;
  reset: () => void;
}

export interface CopyButtonProps {
  text?: string;
  label?: string;
  copiedLabel?: string;
  iconOnly?: boolean;
  copiedDurationMs?: number;
  onCopy?: (ok: boolean) => void;
  copied?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<CopyButtonHandle>;
}

interface Spring { v: number; vel: number; t: number; }

const WIDTH_K = 620, WIDTH_D = 2 * Math.sqrt(WIDTH_K) * 0.86;
const SCALE_K = 520, SCALE_D = 2 * Math.sqrt(SCALE_K) * 0.62;
const MORPH_K = 390, MORPH_D = 2 * Math.sqrt(MORPH_K) * 0.86;
const PEEK_K = 420, PEEK_D = 2 * Math.sqrt(PEEK_K) * 0.72;
const ICON_GAP = 6, PAD_X = 14, ICON_SIZE = 16, ICON_ONLY_SIZE = 40;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const mkSp = (v: number): Spring => ({ v, vel: 0, t: v });

function stepSp(sp: Spring, k: number, damp: number, dt: number, epsV: number, epsVel: number): boolean {
  sp.vel += ((sp.t - sp.v) * k - sp.vel * damp) * dt;
  sp.v += sp.vel * dt;
  if (Math.abs(sp.t - sp.v) < epsV && Math.abs(sp.vel) < epsVel) { sp.v = sp.t; sp.vel = 0; return false; }
  return true;
}

async function writeClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    Object.assign(area.style, { position: "fixed", top: "-9999px", opacity: "0" });
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch { return false; }
}

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  iconOnly = false,
  copiedDurationMs = 1700,
  onCopy,
  copied: controlledCopied,
  ariaLabel,
  disabled = false,
  className = "",
  ref,
}: CopyButtonProps) {
  const [internalCopied, setInternalCopied] = useState(false);
  const [liveMsg, setLiveMsg] = useState("");
  const isCopied = controlledCopied ?? internalCopied;

  const dom = useRef({
    btn: null as HTMLButtonElement | null, copyIcon: null as SVGGElement | null,
    backSheet: null as SVGPathElement | null, checkIcon: null as SVGPathElement | null,
    labelSlot: null as HTMLSpanElement | null, idleLabel: null as HTMLSpanElement | null,
    copiedLabel: null as HTMLSpanElement | null, measureIdle: null as HTMLSpanElement | null,
    measureCopied: null as HTMLSpanElement | null,
  });

  const rt = useRef({
    resetTimer: null as number | null, reduced: false, hovered: false, pressed: false,
    copied: isCopied, disabled, iconOnly, wake: () => {},
    idleBtnW: 82, copiedBtnW: 94,
    morph: mkSp(isCopied ? 1 : 0), width: mkSp(iconOnly ? ICON_ONLY_SIZE : 82),
    scale: mkSp(1), peek: mkSp(0),
    draw: isCopied ? 1 : 0, drawStartTs: 0, drawActive: false,
  });

  const clearTimer = useCallback(() => {
    if (rt.current.resetTimer !== null) { window.clearTimeout(rt.current.resetTimer); rt.current.resetTimer = null; }
  }, []);

  const paint = useCallback(() => {
    const s = rt.current, d = dom.current;
    const m = clamp(s.morph.v, -0.08, 1.08), m01 = clamp(m, 0, 1);

    if (d.btn) {
      d.btn.style.width = `${(s.iconOnly ? ICON_ONLY_SIZE : s.width.v).toFixed(2)}px`;
      d.btn.style.transform = `scale(${s.scale.v.toFixed(4)})`;
    }
    if (d.backSheet) {
      const sh = clamp(s.peek.v, 0, 1.25) * 1.15;
      d.backSheet.style.transform = `translate(${(-sh).toFixed(2)}px, ${(-sh).toFixed(2)}px)`;
    }
    if (d.copyIcon) {
      d.copyIcon.style.opacity = clamp(1 - m01 * 1.45, 0, 1).toFixed(3);
      d.copyIcon.style.transform = `scale(${(1 - m01 * 0.34).toFixed(4)})`;
    }
    if (d.checkIcon) {
      d.checkIcon.style.opacity = clamp((m01 - 0.14) / 0.56, 0, 1).toFixed(3);
      d.checkIcon.style.transform = `scale(${(0.78 + easeOutCubic(clamp((m01 - 0.05) / 0.75, 0, 1)) * 0.22).toFixed(4)})`;
      d.checkIcon.style.strokeDashoffset = (1 - clamp(s.draw, 0, 1)).toFixed(4);
    }
    if (!s.iconOnly) {
      if (d.labelSlot) d.labelSlot.style.width = `${Math.max(0, s.width.v - PAD_X * 2 - ICON_SIZE - ICON_GAP).toFixed(2)}px`;
      if (d.idleLabel) {
        d.idleLabel.style.opacity = clamp(1 - m01 * 1.65, 0, 1).toFixed(3);
        d.idleLabel.style.transform = `translate(0, ${(-m * 62).toFixed(2)}%)`;
      }
      if (d.copiedLabel) {
        d.copiedLabel.style.opacity = clamp((m01 - 0.32) / 0.58, 0, 1).toFixed(3);
        d.copiedLabel.style.transform = `translate(0, ${((1 - m) * 62).toFixed(2)}%)`;
      }
    }
  }, []);

  const syncMetrics = useCallback(() => {
    const s = rt.current;
    const idleW = dom.current.measureIdle?.getBoundingClientRect().width ?? 0;
    const copiedW = dom.current.measureCopied?.getBoundingClientRect().width ?? 0;
    if (!s.iconOnly && (idleW <= 0 || copiedW <= 0)) return;
    const chrome = PAD_X * 2 + ICON_SIZE + ICON_GAP;
    s.idleBtnW = Math.ceil(chrome + (idleW || 32));
    s.copiedBtnW = Math.ceil(chrome + (copiedW || 44));
    s.width.t = s.iconOnly ? ICON_ONLY_SIZE : s.copied ? s.copiedBtnW : s.idleBtnW;
    if (s.reduced) { s.width.v = s.width.t; s.width.vel = 0; }
    paint();
  }, [paint]);

  useLayoutEffect(() => {
    rt.current.iconOnly = iconOnly;
    syncMetrics();
    rt.current.width.v = rt.current.width.t;
    paint();
    if (typeof ResizeObserver === "undefined" || iconOnly) return;
    const ro = new ResizeObserver(syncMetrics);
    if (dom.current.measureIdle) ro.observe(dom.current.measureIdle);
    if (dom.current.measureCopied) ro.observe(dom.current.measureCopied);
    return () => ro.disconnect();
  }, [iconOnly, label, copiedLabel, syncMetrics, paint]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { rt.current.reduced = mq.matches; };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const s = rt.current;
    s.disabled = disabled;
    if (disabled) { s.hovered = s.pressed = false; s.peek.t = 0; s.scale.t = 1; s.wake(); }
  }, [disabled]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const s = rt.current;

      if (s.reduced) {
        s.morph.v = s.morph.t; s.morph.vel = 0; s.draw = s.morph.t; s.drawActive = false;
        s.width.v = s.width.t; s.width.vel = 0; s.scale.v = s.pressed ? 0.96 : 1; s.scale.vel = 0;
        s.peek.v = s.peek.vel = 0;
        paint();
        lastTs = 0;
        return;
      }

      let moving =
        Number(stepSp(s.morph, MORPH_K, MORPH_D, dt, 0.002, 0.015)) |
        Number(stepSp(s.width, WIDTH_K, WIDTH_D, dt, 0.12, 0.8)) |
        Number(stepSp(s.scale, SCALE_K, SCALE_D, dt, 0.001, 0.01)) |
        Number(stepSp(s.peek, PEEK_K, PEEK_D, dt, 0.004, 0.02));
      if (s.drawActive) {
        const t = (now - s.drawStartTs - 35) / 230;
        if (t >= 1) { s.draw = 1; s.drawActive = false; }
        else { s.draw = t <= 0 ? 0 : easeOutCubic(t); moving = 1; }
      }
      paint();
      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const state = rt.current;
    state.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); } };
    return () => { state.wake = () => {}; if (rafId) window.cancelAnimationFrame(rafId); };
  }, [paint]);

  useEffect(() => clearTimer, [clearTimer]);

  const applyCopied = useCallback((next: boolean, retrigger = false) => {
    const s = rt.current;
    s.copied = next;
    s.morph.t = next ? 1 : 0;
    s.width.t = s.iconOnly ? ICON_ONLY_SIZE : next ? s.copiedBtnW : s.idleBtnW;

    if (next) {
      s.peek.t = 0;
      if (s.reduced) { s.draw = 1; s.drawActive = false; }
      else { s.draw = 0; s.drawStartTs = performance.now(); s.drawActive = true; s.scale.vel = retrigger ? 1.8 : 2.15; s.scale.t = 1; }
    } else {
      s.drawActive = false; s.draw = 0;
      if (s.hovered && !s.disabled) s.peek.t = 1;
    }
    s.wake();
  }, []);

  useEffect(() => {
    if (controlledCopied !== undefined && controlledCopied !== rt.current.copied) applyCopied(controlledCopied, false);
  }, [controlledCopied, applyCopied]);

  const triggerVisual = useCallback(
    (announce: boolean) => {
      const wasCopied = rt.current.copied;
      if (controlledCopied === undefined) setInternalCopied(true);
      applyCopied(true, wasCopied);
      if (announce) setLiveMsg(copiedLabel);

      clearTimer();
      if (controlledCopied === undefined) {
        rt.current.resetTimer = window.setTimeout(() => {
          rt.current.resetTimer = null;
          setInternalCopied(false);
          applyCopied(false, false);
          setLiveMsg("");
        }, copiedDurationMs);
      }
    },
    [applyCopied, clearTimer, controlledCopied, copiedDurationMs, copiedLabel]
  );

  useImperativeHandle(
    ref,
    () => ({
      trigger: () => triggerVisual(false),
      reset: () => {
        clearTimer();
        if (controlledCopied === undefined) setInternalCopied(false);
        applyCopied(false, false);
        setLiveMsg("");
      },
    }),
    [applyCopied, clearTimer, controlledCopied, triggerVisual]
  );

  const releasePress = () => { rt.current.pressed = false; rt.current.scale.t = 1; rt.current.wake(); };

  return (
    <span className="inline-flex items-center justify-center select-none">
      {!iconOnly && (
        <span aria-hidden="true" className="pointer-events-none invisible fixed top-0 left-0 inline-flex flex-col text-[13px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap">
          <span ref={(el) => { dom.current.measureIdle = el; }} className="inline-block w-fit">{label}</span>
          <span ref={(el) => { dom.current.measureCopied = el; }} className="inline-block w-fit">{copiedLabel}</span>
        </span>
      )}

      <button
        ref={(el) => { dom.current.btn = el; }}
        type="button"
        disabled={disabled}
        data-testid="copy-button"
        data-copied={isCopied ? "true" : "false"}
        aria-label={ariaLabel ?? (isCopied ? copiedLabel : label)}
        onPointerEnter={(e) => {
          if (disabled || e.pointerType === "touch") return;
          rt.current.hovered = true;
          if (!rt.current.copied) { rt.current.peek.t = 1; rt.current.wake(); }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          rt.current.hovered = rt.current.pressed = false;
          rt.current.peek.t = 0; rt.current.scale.t = 1; rt.current.wake();
        }}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          rt.current.pressed = true; rt.current.scale.t = 0.94; rt.current.wake();
        }}
        onPointerUp={releasePress}
        onPointerCancel={releasePress}
        onBlur={releasePress}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          void (async () => {
            const ok = typeof text === "string" ? await writeClipboard(text) : true;
            onCopy?.(ok);
            if (ok) triggerVisual(true);
          })();
        }}
        className={`relative inline-flex h-[40px] shrink-0 items-center justify-center rounded-[12px] text-[13px] leading-none font-medium tracking-[-0.015em] transition-[background-color,color] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 motion-reduce:transition-none dark:focus-visible:outline-white/45 ${
          iconOnly ? "w-[40px]" : "gap-[6px]"
        } ${
          isCopied
            ? "bg-[#16A34A]/12 text-[#16A34A] dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]"
            : "bg-[#EFEFEF] text-[#171717] [@media(hover:hover)]:hover:bg-[#E5E5E5] [@media(hover:hover)]:hover:text-[#0A0A0A] dark:bg-[#222222] dark:text-[#E6E6E6] dark:[@media(hover:hover)]:hover:bg-[#2B2B2B] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
        } ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
      >
        <span className="relative inline-flex h-[16px] w-[16px] shrink-0 items-center justify-center">
          <svg viewBox="0 0 24 24" className="h-[16px] w-[16px] overflow-visible" fill="none" aria-hidden="true">
            <g ref={(el) => { dom.current.copyIcon = el; }} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ transformOrigin: "12px 12px" }}>
              <path ref={(el) => { dom.current.backSheet = el; }} d="M15.5 8.5V6.6A2.6 2.6 0 0 0 12.9 4H6.6A2.6 2.6 0 0 0 4 6.6v6.3A2.6 2.6 0 0 0 6.6 15.5h1.9" />
              <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6" />
            </g>
            <path ref={(el) => { dom.current.checkIcon = el; }} d="M5.4 12.6L9.9 17.1L18.6 7.4" pathLength={1} strokeDasharray={1} strokeDashoffset={1} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ transformOrigin: "12px 12px", opacity: 0 }} />
          </svg>
        </span>
        {!iconOnly && (
          <span ref={(el) => { dom.current.labelSlot = el; }} className="relative inline-grid h-[1.3em] overflow-hidden text-left whitespace-nowrap">
            <span ref={(el) => { dom.current.idleLabel = el; }} className="col-start-1 row-start-1 inline-flex items-center">{label}</span>
            <span ref={(el) => { dom.current.copiedLabel = el; }} className="col-start-1 row-start-1 inline-flex items-center" style={{ opacity: 0 }}>{copiedLabel}</span>
          </span>
        )}
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveMsg}</span>
    </span>
  );
}
