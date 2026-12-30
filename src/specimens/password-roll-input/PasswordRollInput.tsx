"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type PasswordRevealMode = "hidden" | "peeking" | "visible";

export interface PasswordRollInputProps {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  revealMode?: PasswordRevealMode;
  defaultRevealMode?: PasswordRevealMode;
  onRevealModeChange?: (mode: PasswordRevealMode) => void;
  placeholder?: string;
  maxLength?: number;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

interface CharSlot { progress: number; vel: number; target: number; delay: number; }

const HOLD_THRESHOLD_MS = 230, TYPE_PEEK_MS = 450, ROLL_DISTANCE = 17;
const CLOSED_EYE_D = "M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12";
const CLOSED_CLIP_D = `${CLOSED_EYE_D} C 18.8 14.5 15.6 15.6 12 15.6 C 8.4 15.6 5.2 14.5 2.5 12 Z`;
const LASH_SPECS: readonly [number, number, number, number][] = [[7.4, 13.9, -1.1, 2.2], [12.0, 14.8, 0.0, 2.5], [16.6, 13.9, 1.1, 2.2]];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const targetEyeForMode = (m: PasswordRevealMode) => (m === "hidden" ? 0 : m === "peeking" ? 0.88 : 1);
const modeStatusText = (m: PasswordRevealMode) => (m === "hidden" ? "Password hidden" : m === "peeking" ? "Peeking at password" : "Password visible");

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - v) * k - vel * c) * dt;
  return [v + nextVel * dt, nextVel];
}

function setSlot(s: CharSlot | undefined, progress: number, target = progress) {
  if (s) { s.progress = progress; s.target = target; s.vel = 0; s.delay = 0; }
}

export function PasswordRollInput({
  value: controlledValue,
  defaultValue = "k9#nova42",
  onChange,
  revealMode: controlledMode,
  defaultRevealMode = "hidden",
  onRevealModeChange,
  placeholder = "Password",
  maxLength = 16,
  ariaLabel = "Password",
  disabled = false,
  className = "",
}: PasswordRollInputProps) {
  const eyeClipId = `${useId()}-eye-clip`;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [internalMode, setInternalMode] = useState<PasswordRevealMode>(defaultRevealMode);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const value = controlledValue !== undefined ? controlledValue : internalValue;
  const mode = controlledMode !== undefined ? controlledMode : internalMode;

  const domRef = useRef({
    input: null as HTMLInputElement | null,
    eyeBtn: null as HTMLButtonElement | null,
    dots: [] as Array<HTMLSpanElement | null>,
    chars: [] as Array<HTMLSpanElement | null>,
    upperLid: null as SVGPathElement | null,
    lowerLid: null as SVGPathElement | null,
    clipPath: null as SVGPathElement | null,
    pupil: null as SVGCircleElement | null,
    lashes: [] as Array<SVGLineElement | null>,
  });

  const stateRef = useRef({
    disabled, reduced: false, mode, valueLen: value.length,
    typePeekTimer: null as number | null, pressPulseTimer: null as number | null,
    press: { active: false, downAt: 0, wasVisible: false, pointerId: -1 },
  });

  const animRef = useRef({
    rafId: 0, lastTime: 0,
    slots: Array.from({ length: Math.max(maxLength, 32) }, (): CharSlot => ({ progress: 0, vel: 0, target: 0, delay: 0 })),
    eyeOpen: targetEyeForMode(mode), eyeOpenVel: 0, targetEyeOpen: targetEyeForMode(mode),
    btnScale: 1, btnScaleVel: 0, targetBtnScale: 1,
    pupilX: 0, pupilXVel: 0, targetPupilX: 0,
    pupilY: 0, pupilYVel: 0, targetPupilY: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    stateRef.current.disabled = disabled;
    if (disabled) { stateRef.current.press.active = false; animRef.current.targetBtnScale = 1; setFocused(false); setLiveStatus(""); }
  }, [disabled]);

  useEffect(() => { stateRef.current.reduced = reducedMotion; }, [reducedMotion]);
  useEffect(() => { stateRef.current.valueLen = value.length; }, [value]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const d = domRef.current;
    for (let i = 0; i < stateRef.current.valueLen; i++) {
      const s = a.slots[i];
      if (!s) continue;
      const p = clamp(s.progress, -0.15, 1.15);
      const dotEl = d.dots[i], charEl = d.chars[i];
      if (dotEl) { dotEl.style.transform = `translate(0, ${(-p * ROLL_DISTANCE).toFixed(2)}px)`; dotEl.style.opacity = clamp(1 - p * 1.38, 0, 1).toFixed(3); }
      if (charEl) { charEl.style.transform = `translate(0, ${((1 - p) * ROLL_DISTANCE).toFixed(2)}px)`; charEl.style.opacity = clamp(p * 1.25, 0, 1).toFixed(3); }
    }

    const open = clamp(a.eyeOpen, 0, 1.06);
    const openC = clamp(open, 0, 1);
    const cornerY = (11.2 + open * 0.8).toFixed(2);
    const upperCtrlY = (14.6 - open * 9.2).toFixed(2), upperSideY = (13.7 - open * 6.7).toFixed(2);
    const lowerCtrlY = (14.6 + open * 4.0).toFixed(2), lowerSideY = (13.7 + open * 3.3).toFixed(2);

    const upperD = `M 2.5 ${cornerY} C 5.2 ${upperSideY} 8.4 ${upperCtrlY} 12 ${upperCtrlY} C 15.6 ${upperCtrlY} 18.8 ${upperSideY} 21.5 ${cornerY}`;
    const lowerD = `M 2.5 ${cornerY} C 5.2 ${lowerSideY} 8.4 ${lowerCtrlY} 12 ${lowerCtrlY} C 15.6 ${lowerCtrlY} 18.8 ${lowerSideY} 21.5 ${cornerY}`;
    const clipD = `${upperD} C 18.8 ${lowerSideY} 15.6 ${lowerCtrlY} 12 ${lowerCtrlY} C 8.4 ${lowerCtrlY} 5.2 ${lowerSideY} 2.5 ${cornerY} Z`;

    if (d.upperLid) { d.upperLid.setAttribute("d", upperD); d.upperLid.setAttribute("stroke-opacity", clamp(openC * 1.6, 0, 1).toFixed(3)); }
    d.lowerLid?.setAttribute("d", lowerD);
    d.clipPath?.setAttribute("d", clipD);

    if (d.pupil) {
      d.pupil.setAttribute("cx", (12 + a.pupilX * openC).toFixed(2));
      d.pupil.setAttribute("cy", (12 + a.pupilY * openC).toFixed(2));
      d.pupil.setAttribute("r", (1.6 + openC * 1.25).toFixed(2));
      d.pupil.setAttribute("opacity", clamp((openC - 0.1) / 0.35, 0, 1).toFixed(3));
    }

    const lashGrow = clamp((1 - openC - 0.15) / 0.85, 0, 1);
    LASH_SPECS.forEach(([x1, y1, dx, dy], i) => {
      const lash = d.lashes[i];
      if (!lash) return;
      lash.setAttribute("x1", x1.toFixed(2)); lash.setAttribute("y1", y1.toFixed(2));
      lash.setAttribute("x2", (x1 + dx * lashGrow).toFixed(2)); lash.setAttribute("y2", (y1 + dy * lashGrow).toFixed(2));
      lash.setAttribute("stroke-opacity", (lashGrow * 0.9).toFixed(3));
    });

    if (d.eyeBtn) d.eyeBtn.style.transform = `scale(${a.btnScale.toFixed(4)})`;
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime ? Math.min(0.032, (now - a.lastTime) / 1000) : 0.016;
      a.lastTime = now;

      if (stateRef.current.reduced) {
        a.slots.forEach((s) => setSlot(s, s.target));
        a.eyeOpen = a.targetEyeOpen; a.eyeOpenVel = 0; a.btnScale = a.targetBtnScale; a.btnScaleVel = 0;
        a.pupilX = a.pupilXVel = a.pupilY = a.pupilYVel = 0;
        paintAll(); a.rafId = 0;
        return;
      }

      let anyMoving = false;
      for (let i = 0; i < stateRef.current.valueLen; i++) {
        const s = a.slots[i];
        if (!s) continue;
        if (s.delay > 0) { s.delay = Math.max(0, s.delay - dt); anyMoving = true; continue; }
        [s.progress, s.vel] = stepSpring(s.progress, s.vel, s.target, 290, 25, dt);
        if (Math.abs(s.progress - s.target) > 0.002 || Math.abs(s.vel) > 0.012) anyMoving = true;
        else { s.progress = s.target; s.vel = 0; }
      }

      [a.eyeOpen, a.eyeOpenVel] = stepSpring(a.eyeOpen, a.eyeOpenVel, a.targetEyeOpen, 280, 23, dt);
      [a.btnScale, a.btnScaleVel] = stepSpring(a.btnScale, a.btnScaleVel, a.targetBtnScale, 420, 28, dt);
      [a.pupilX, a.pupilXVel] = stepSpring(a.pupilX, a.pupilXVel, a.targetPupilX, 170, 21, dt);
      [a.pupilY, a.pupilYVel] = stepSpring(a.pupilY, a.pupilYVel, a.targetPupilY, 170, 21, dt);
      paintAll();

      const eyeSettled =
        Math.abs(a.eyeOpen - a.targetEyeOpen) < 0.0015 && Math.abs(a.eyeOpenVel) < 0.008 &&
        Math.abs(a.btnScale - a.targetBtnScale) < 0.001 && Math.abs(a.btnScaleVel) < 0.008 &&
        Math.abs(a.pupilX - a.targetPupilX) < 0.01 && Math.abs(a.pupilXVel) < 0.04 &&
        Math.abs(a.pupilY - a.targetPupilY) < 0.01 && Math.abs(a.pupilYVel) < 0.04;

      if (!anyMoving && eyeSettled) {
        a.eyeOpen = a.targetEyeOpen; a.eyeOpenVel = 0; a.btnScale = a.targetBtnScale; a.btnScaleVel = 0;
        a.pupilX = a.targetPupilX; a.pupilXVel = 0; a.pupilY = a.targetPupilY; a.pupilYVel = 0;
        paintAll(); a.rafId = 0;
        return;
      }
      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const animateModeTransition = useCallback((prevMode: PasswordRevealMode, next: PasswordRevealMode, announce: boolean) => {
    const a = animRef.current, st = stateRef.current;
    if (st.typePeekTimer !== null) { window.clearTimeout(st.typePeekTimer); st.typePeekTimer = null; }
    const revealing = next !== "hidden";
    if (revealing !== (prevMode !== "hidden")) {
      for (let i = 0; i < a.slots.length; i++) {
        a.slots[i].target = revealing ? 1 : 0;
        a.slots[i].delay = st.reduced || i >= st.valueLen ? 0 : revealing ? i * 0.017 : (st.valueLen - 1 - i) * 0.014;
      }
    }
    a.targetEyeOpen = targetEyeForMode(next);
    a.targetPupilX = a.targetPupilY = 0;
    if (announce) setLiveStatus(modeStatusText(next));
    kickLoop();
  }, [kickLoop]);

  useEffect(() => {
    const st = stateRef.current, prev = st.mode;
    if (prev === mode) return;
    st.mode = mode;
    if (!st.press.active && !st.reduced) {
      if (st.pressPulseTimer !== null) { window.clearTimeout(st.pressPulseTimer); st.pressPulseTimer = null; }
      animRef.current.targetBtnScale = mode === "hidden" ? 1 : 0.91;
      if (mode === "visible") {
        st.pressPulseTimer = window.setTimeout(() => { st.pressPulseTimer = null; animRef.current.targetBtnScale = 1; kickLoop(); }, 150);
      }
    }
    animateModeTransition(prev, mode, false);
  }, [mode, animateModeTransition, kickLoop]);

  const applyMode = useCallback((next: PasswordRevealMode, announce = true) => {
    const prev = stateRef.current.mode;
    if (controlledMode === undefined) {
      stateRef.current.mode = next;
      setInternalMode(next);
      animateModeTransition(prev, next, announce);
    } else {
      if (announce) setLiveStatus(modeStatusText(next));
      onRevealModeChange?.(next);
    }
  }, [controlledMode, onRevealModeChange, animateModeTransition]);

  useLayoutEffect(() => { paintAll(); }, [value, paintAll]);

  useEffect(() => {
    const a = animRef.current, st = stateRef.current;
    return () => {
      if (st.typePeekTimer !== null) window.clearTimeout(st.typePeekTimer);
      if (st.pressPulseTimer !== null) window.clearTimeout(st.pressPulseTimer);
      if (a.rafId !== 0) { window.cancelAnimationFrame(a.rafId); a.rafId = 0; }
    };
  }, []);

  const eyeRectRef = useRef<DOMRect | null>(null);
  const chars = Array.from(value);

  return (
    <div
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch" && domRef.current.eyeBtn) {
          eyeRectRef.current = domRef.current.eyeBtn.getBoundingClientRect();
        }
      }}
      onPointerMove={(e) => {
        const st = stateRef.current, eyeEl = domRef.current.eyeBtn;
        if (st.disabled || st.reduced || e.pointerType === "touch" || st.mode === "hidden" || !eyeEl) return;
        const rect = eyeRectRef.current ?? (eyeRectRef.current = eyeEl.getBoundingClientRect());
        const dx = e.clientX - (rect.left + rect.width / 2), dy = e.clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const strength = dist < 18 ? 0 : clamp((dist - 18) / 80, 0, 1);
        animRef.current.targetPupilX = clamp((dx / dist) * 1.15 * strength, -1.15, 1.15);
        animRef.current.targetPupilY = clamp((dy / dist) * 0.65 * strength, -0.65, 0.65);
        kickLoop();
      }}
      onPointerLeave={() => { eyeRectRef.current = null; animRef.current.targetPupilX = 0; animRef.current.targetPupilY = 0; kickLoop(); }}
      onWheel={() => { eyeRectRef.current = null; }}
      onClick={() => { if (!disabled) domRef.current.input?.focus(); }}
      className={`relative flex h-[48px] w-[264px] max-w-full items-center overflow-hidden rounded-[14px] pl-[16px] pr-[8px] transition-colors duration-150 select-none ${
        focused || mode !== "hidden" ? "bg-[#EBEBEB] dark:bg-[#222222]" : "bg-[#F3F3F3] dark:bg-[#1B1B1B]"
      } ${className}`}
    >
      <div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden">
        {chars.length === 0 ? (
          <span aria-hidden="true" className="pointer-events-none font-mono text-[13.5px] text-[#8A8A8A] dark:text-[#6F6F6F]">{placeholder}</span>
        ) : (
          <div aria-hidden="true" className="pointer-events-none flex h-[26px] items-center font-mono text-[14.5px] leading-none [mask-image:linear-gradient(180deg,transparent_0%,black_22%,black_78%,transparent_100%)]">
            {chars.map((ch, idx) => (
              <span key={idx} className="relative inline-flex h-[26px] w-[1ch] shrink-0 items-center justify-center overflow-hidden">
                <span ref={(el) => { domRef.current.dots[idx] = el; }} className="absolute inset-0 flex items-center justify-center">
                  <span className="h-[5px] w-[5px] rounded-full bg-[#666666] dark:bg-[#8A8A8A]" />
                </span>
                <span ref={(el) => { domRef.current.chars[idx] = el; }} className="absolute inset-0 flex items-center justify-center font-medium text-[#141414] dark:text-[#FAFAFA]">{ch}</span>
              </span>
            ))}
          </div>
        )}

        <input
          ref={(el) => { domRef.current.input = el; }}
          type={mode === "hidden" ? "password" : "text"}
          value={value}
          maxLength={maxLength}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          aria-label={ariaLabel}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const st = stateRef.current, prevLen = st.valueLen;
            const next = e.target.value.slice(0, maxLength), nextLen = next.length;
            st.valueLen = nextLen;
            if (controlledValue === undefined) setInternalValue(next);
            onChange?.(next);

            const a = animRef.current;
            if (st.mode !== "hidden") {
              for (let i = 0; i < nextLen; i++) setSlot(a.slots[i], 1);
              kickLoop();
            } else if (nextLen > prevLen && !st.reduced) {
              for (let i = 0; i < nextLen - 1; i++) if (a.slots[i]) { a.slots[i].target = 0; a.slots[i].delay = 0; }
              const peekIdx = nextLen - 1;
              setSlot(a.slots[peekIdx], 1);
              if (st.typePeekTimer !== null) window.clearTimeout(st.typePeekTimer);
              st.typePeekTimer = window.setTimeout(() => {
                st.typePeekTimer = null;
                if (st.mode === "hidden" && peekIdx < st.valueLen && a.slots[peekIdx]) {
                  a.slots[peekIdx].target = 0; a.slots[peekIdx].delay = 0; kickLoop();
                }
              }, TYPE_PEEK_MS);
              kickLoop();
            } else {
              for (let i = nextLen; i < a.slots.length; i++) setSlot(a.slots[i], 0);
            }
          }}
          className={`absolute inset-0 h-full w-full bg-transparent font-mono text-[14.5px] leading-none font-medium text-transparent caret-[#141414] outline-none selection:bg-black/15 dark:caret-[#FAFAFA] dark:selection:bg-white/20 ${disabled ? "pointer-events-none" : "cursor-text"}`}
        />
      </div>

      <button
        ref={(el) => { domRef.current.eyeBtn = el; }}
        type="button"
        disabled={disabled}
        aria-label={mode === "visible" ? "Hide password" : "Show password (click to lock, hold to peek)"}
        aria-pressed={mode !== "hidden"}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          e.preventDefault(); e.stopPropagation();
          const wasVisible = stateRef.current.mode === "visible";
          stateRef.current.press = { active: true, downAt: performance.now(), wasVisible, pointerId: e.pointerId };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          animRef.current.targetBtnScale = 0.91;
          if (!wasVisible) applyMode("peeking"); else kickLoop();
        }}
        onPointerUp={(e) => {
          const p = stateRef.current.press;
          if (!p.active || e.pointerId !== p.pointerId) return;
          e.stopPropagation(); p.active = false; animRef.current.targetBtnScale = 1;
          try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
          applyMode(!p.wasVisible && performance.now() - p.downAt < HOLD_THRESHOLD_MS ? "visible" : "hidden");
        }}
        onPointerCancel={() => {
          const p = stateRef.current.press;
          if (!p.active) return;
          p.active = false; animRef.current.targetBtnScale = 1;
          if (!p.wasVisible) applyMode("hidden"); else kickLoop();
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault(); applyMode(stateRef.current.mode === "hidden" ? "visible" : "hidden");
          }
        }}
        className={`relative z-10 ml-[4px] flex h-[32px] w-[32px] shrink-0 touch-none items-center justify-center rounded-[10px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-black/40 dark:focus-visible:outline-white/80 ${
          disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-black/[0.06] dark:[@media(hover:hover)]:hover:bg-white/[0.06]"
        } ${mode !== "hidden" ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#666666] dark:text-[#8E8E8E]"}`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px] overflow-visible">
          <defs><clipPath id={eyeClipId}><path ref={(el) => { domRef.current.clipPath = el; }} d={CLOSED_CLIP_D} /></clipPath></defs>
          <g clipPath={`url(#${eyeClipId})`}><circle ref={(el) => { domRef.current.pupil = el; }} cx="12" cy="12" r="2.8" fill="currentColor" opacity="0" /></g>
          <path ref={(el) => { domRef.current.upperLid = el; }} d={CLOSED_EYE_D} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0" />
          <path ref={(el) => { domRef.current.lowerLid = el; }} d={CLOSED_EYE_D} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          <g stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
            {[0, 1, 2].map((i) => <line key={i} ref={(el) => { domRef.current.lashes[i] = el; }} x1="12" y1="15.8" x2="12" y2="18.4" strokeOpacity="0.9" />)}
          </g>
        </svg>
      </button>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
