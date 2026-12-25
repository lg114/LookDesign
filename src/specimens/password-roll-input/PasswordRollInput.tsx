"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export type PasswordRevealMode = "hidden" | "peeking" | "visible";

export interface PasswordRollInputProps {
  /** Controlled value (uncontrolled when omitted). */
  value?: string;
  /** Default password when uncontrolled. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Controlled reveal state (uncontrolled when omitted). */
  revealMode?: PasswordRevealMode;
  defaultRevealMode?: PasswordRevealMode;
  onRevealModeChange?: (mode: PasswordRevealMode) => void;
  placeholder?: string;
  maxLength?: number;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

const HOLD_THRESHOLD_MS = 230;
const TYPE_PEEK_MS = 450;
const ROLL_DISTANCE = 17;

interface CharSlotPhysics {
  progress: number;
  vel: number;
  target: number;
  delay: number;
}

function createSlots(count: number): CharSlotPhysics[] {
  return Array.from({ length: count }, () => ({
    progress: 0,
    vel: 0,
    target: 0,
    delay: 0,
  }));
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function targetEyeForMode(mode: PasswordRevealMode): number {
  if (mode === "hidden") return 0;
  return mode === "peeking" ? 0.88 : 1;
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
  const uid = useId();
  const eyeClipId = `${uid}-eye-clip`;

  const [internalValue, setInternalValue] = useState(defaultValue);
  const value = controlledValue !== undefined ? controlledValue : internalValue;

  const [internalMode, setInternalMode] = useState<PasswordRevealMode>(defaultRevealMode);
  const mode = controlledMode !== undefined ? controlledMode : internalMode;

  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const eyeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const upperLidRef = useRef<SVGPathElement | null>(null);
  const lowerLidRef = useRef<SVGPathElement | null>(null);
  const eyeClipPathRef = useRef<SVGPathElement | null>(null);
  const pupilRef = useRef<SVGCircleElement | null>(null);
  const lashRefs = useRef<Array<SVGLineElement | null>>([]);

  const disabledRef = useRef(disabled);
  const reducedRef = useRef(false);
  const modeRef = useRef<PasswordRevealMode>(mode);
  const valueLenRef = useRef(value.length);
  const typePeekTimerRef = useRef<number | null>(null);
  const pressPulseTimerRef = useRef<number | null>(null);
  const pressRef = useRef({
    active: false,
    downAt: 0,
    wasVisible: false,
    pointerId: -1,
  });

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    slots: createSlots(Math.max(maxLength, 32)),
    eyeOpen: targetEyeForMode(mode),
    eyeOpenVel: 0,
    targetEyeOpen: targetEyeForMode(mode),
    btnScale: 1,
    btnScaleVel: 0,
    targetBtnScale: 1,
    pupilX: 0,
    pupilXVel: 0,
    targetPupilX: 0,
    pupilY: 0,
    pupilYVel: 0,
    targetPupilY: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      pressRef.current.active = false;
      animRef.current.targetBtnScale = 1;
      setFocused(false);
      setLiveStatus("");
    }
  }, [disabled]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    valueLenRef.current = value.length;
  }, [value]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const len = valueLenRef.current;

    for (let i = 0; i < len; i++) {
      const s = a.slots[i];
      if (!s) continue;
      const p = clamp(s.progress, -0.15, 1.15);
      const dotEl = dotRefs.current[i];
      const charEl = charRefs.current[i];
      if (dotEl) {
        dotEl.style.transform = `translate(0, ${(-p * ROLL_DISTANCE).toFixed(2)}px)`;
        dotEl.style.opacity = clamp(1 - p * 1.38, 0, 1).toFixed(3);
      }
      if (charEl) {
        charEl.style.transform = `translate(0, ${((1 - p) * ROLL_DISTANCE).toFixed(2)}px)`;
        charEl.style.opacity = clamp(p * 1.25, 0, 1).toFixed(3);
      }
    }

    const open = clamp(a.eyeOpen, 0, 1.06);
    const openClamped = clamp(open, 0, 1);
    const closed = clamp(1 - openClamped, 0, 1);

    const cornerY = 11.2 + open * 0.8;
    const upperCtrlY = 14.6 - open * 9.2;
    const upperSideY = 13.7 - open * 6.7;
    const lowerCtrlY = 14.6 + open * 4.0;
    const lowerSideY = 13.7 + open * 3.3;

    const upperD = `M 2.5 ${cornerY.toFixed(2)} C 5.2 ${upperSideY.toFixed(2)} 8.4 ${upperCtrlY.toFixed(2)} 12 ${upperCtrlY.toFixed(2)} C 15.6 ${upperCtrlY.toFixed(2)} 18.8 ${upperSideY.toFixed(2)} 21.5 ${cornerY.toFixed(2)}`;
    const lowerD = `M 2.5 ${cornerY.toFixed(2)} C 5.2 ${lowerSideY.toFixed(2)} 8.4 ${lowerCtrlY.toFixed(2)} 12 ${lowerCtrlY.toFixed(2)} C 15.6 ${lowerCtrlY.toFixed(2)} 18.8 ${lowerSideY.toFixed(2)} 21.5 ${cornerY.toFixed(2)}`;
    const clipD = `${upperD} C 18.8 ${lowerSideY.toFixed(2)} 15.6 ${lowerCtrlY.toFixed(2)} 12 ${lowerCtrlY.toFixed(2)} C 8.4 ${lowerCtrlY.toFixed(2)} 5.2 ${lowerSideY.toFixed(2)} 2.5 ${cornerY.toFixed(2)} Z`;

    if (upperLidRef.current) {
      upperLidRef.current.setAttribute("d", upperD);
      upperLidRef.current.setAttribute("stroke-opacity", clamp(openClamped * 1.6, 0, 1).toFixed(3));
    }
    if (lowerLidRef.current) lowerLidRef.current.setAttribute("d", lowerD);
    if (eyeClipPathRef.current) eyeClipPathRef.current.setAttribute("d", clipD);

    if (pupilRef.current) {
      const px = a.pupilX * openClamped;
      const py = a.pupilY * openClamped;
      pupilRef.current.setAttribute("cx", (12 + px).toFixed(2));
      pupilRef.current.setAttribute("cy", (12 + py).toFixed(2));
      pupilRef.current.setAttribute("r", (1.6 + openClamped * 1.25).toFixed(2));
      pupilRef.current.setAttribute("opacity", clamp((openClamped - 0.1) / 0.35, 0, 1).toFixed(3));
    }

    const lashGrow = clamp((closed - 0.15) / 0.85, 0, 1);
    const lashSpecs: readonly [number, number, number, number][] = [
      [7.4, 13.9, -1.1, 2.2],
      [12.0, 14.8, 0.0, 2.5],
      [16.6, 13.9, 1.1, 2.2],
    ];
    for (let i = 0; i < lashSpecs.length; i++) {
      const lash = lashRefs.current[i];
      if (!lash) continue;
      const [x1, y1, dx, dy] = lashSpecs[i];
      lash.setAttribute("x1", x1.toFixed(2));
      lash.setAttribute("y1", y1.toFixed(2));
      lash.setAttribute("x2", (x1 + dx * lashGrow).toFixed(2));
      lash.setAttribute("y2", (y1 + dy * lashGrow).toFixed(2));
      lash.setAttribute("stroke-opacity", (lashGrow * 0.9).toFixed(3));
    }

    if (eyeBtnRef.current) {
      eyeBtnRef.current.style.transform = `scale(${a.btnScale.toFixed(4)})`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime ? Math.min(0.032, (now - a.lastTime) / 1000) : 0.016;
      a.lastTime = now;

      if (reducedRef.current) {
        for (let i = 0; i < a.slots.length; i++) {
          const s = a.slots[i];
          s.delay = 0;
          s.progress = s.target;
          s.vel = 0;
        }
        a.eyeOpen = a.targetEyeOpen;
        a.eyeOpenVel = 0;
        a.btnScale = a.targetBtnScale;
        a.btnScaleVel = 0;
        a.pupilX = 0;
        a.pupilXVel = 0;
        a.pupilY = 0;
        a.pupilYVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      let anyMoving = false;
      const len = valueLenRef.current;
      for (let i = 0; i < len; i++) {
        const s = a.slots[i];
        if (!s) continue;
        if (s.delay > 0) {
          s.delay = Math.max(0, s.delay - dt);
          anyMoving = true;
          continue;
        }
        const next = stepSpring(s.progress, s.vel, s.target, 290, 25, dt);
        s.progress = next[0];
        s.vel = next[1];
        if (Math.abs(s.progress - s.target) > 0.002 || Math.abs(s.vel) > 0.012) {
          anyMoving = true;
        } else {
          s.progress = s.target;
          s.vel = 0;
        }
      }

      const eo = stepSpring(a.eyeOpen, a.eyeOpenVel, a.targetEyeOpen, 280, 23, dt);
      a.eyeOpen = eo[0];
      a.eyeOpenVel = eo[1];
      const bs = stepSpring(a.btnScale, a.btnScaleVel, a.targetBtnScale, 420, 28, dt);
      a.btnScale = bs[0];
      a.btnScaleVel = bs[1];
      const px = stepSpring(a.pupilX, a.pupilXVel, a.targetPupilX, 170, 21, dt);
      a.pupilX = px[0];
      a.pupilXVel = px[1];
      const py = stepSpring(a.pupilY, a.pupilYVel, a.targetPupilY, 170, 21, dt);
      a.pupilY = py[0];
      a.pupilYVel = py[1];

      paintAll();

      const eyeSettled =
        Math.abs(a.eyeOpen - a.targetEyeOpen) < 0.0015 &&
        Math.abs(a.eyeOpenVel) < 0.008 &&
        Math.abs(a.btnScale - a.targetBtnScale) < 0.001 &&
        Math.abs(a.btnScaleVel) < 0.008 &&
        Math.abs(a.pupilX - a.targetPupilX) < 0.01 &&
        Math.abs(a.pupilXVel) < 0.04 &&
        Math.abs(a.pupilY - a.targetPupilY) < 0.01 &&
        Math.abs(a.pupilYVel) < 0.04;

      if (!anyMoving && eyeSettled) {
        a.eyeOpen = a.targetEyeOpen;
        a.eyeOpenVel = 0;
        a.btnScale = a.targetBtnScale;
        a.btnScaleVel = 0;
        a.pupilX = a.targetPupilX;
        a.pupilXVel = 0;
        a.pupilY = a.targetPupilY;
        a.pupilYVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const animateModeTransition = useCallback(
    (prevMode: PasswordRevealMode, next: PasswordRevealMode, announce: boolean) => {
      const a = animRef.current;
      const len = valueLenRef.current;

      if (typePeekTimerRef.current !== null) {
        window.clearTimeout(typePeekTimerRef.current);
        typePeekTimerRef.current = null;
      }

      const revealing = next !== "hidden";
      const wasRevealing = prevMode !== "hidden";
      if (revealing !== wasRevealing) {
        for (let i = 0; i < a.slots.length; i++) {
          const s = a.slots[i];
          s.target = revealing ? 1 : 0;
          s.delay =
            reducedRef.current || i >= len
              ? 0
              : revealing
                ? i * 0.017
                : (len - 1 - i) * 0.014;
        }
      }

      a.targetEyeOpen = targetEyeForMode(next);
      a.targetPupilX = 0;
      a.targetPupilY = 0;

      if (announce) {
        setLiveStatus(
          next === "hidden"
            ? "Password hidden"
            : next === "peeking"
              ? "Peeking at password"
              : "Password visible"
        );
      }
      kickLoop();
    },
    [kickLoop]
  );

  // Sync controlled revealMode transitions smoothly with subtle tactile eye press when triggered programmatically
  useEffect(() => {
    const prev = modeRef.current;
    if (prev === mode) return;
    modeRef.current = mode;

    if (!pressRef.current.active && !reducedRef.current) {
      if (pressPulseTimerRef.current !== null) {
        window.clearTimeout(pressPulseTimerRef.current);
        pressPulseTimerRef.current = null;
      }
      if (mode === "peeking") {
        animRef.current.targetBtnScale = 0.91;
      } else if (mode === "visible") {
        animRef.current.targetBtnScale = 0.91;
        pressPulseTimerRef.current = window.setTimeout(() => {
          pressPulseTimerRef.current = null;
          animRef.current.targetBtnScale = 1;
          kickLoop();
        }, 150);
      } else {
        animRef.current.targetBtnScale = 1;
      }
    }

    animateModeTransition(prev, mode, false);
  }, [mode, animateModeTransition, kickLoop]);

  const applyMode = useCallback(
    (next: PasswordRevealMode, announce = true) => {
      const prev = modeRef.current;
      if (controlledMode === undefined) {
        modeRef.current = next;
        setInternalMode(next);
        animateModeTransition(prev, next, announce);
      } else {
        if (announce) {
          setLiveStatus(
            next === "hidden"
              ? "Password hidden"
              : next === "peeking"
                ? "Peeking at password"
                : "Password visible"
          );
        }
        onRevealModeChange?.(next);
      }
    },
    [controlledMode, onRevealModeChange, animateModeTransition]
  );

  useLayoutEffect(() => {
    paintAll();
  }, [value, paintAll]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (typePeekTimerRef.current !== null) window.clearTimeout(typePeekTimerRef.current);
      if (pressPulseTimerRef.current !== null) window.clearTimeout(pressPulseTimerRef.current);
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const chars = Array.from(value);

  return (
    <div
      onPointerMove={(e) => {
        if (disabledRef.current || reducedRef.current || e.pointerType === "touch" || modeRef.current === "hidden") return;
        const eyeEl = eyeBtnRef.current;
        if (!eyeEl) return;
        const rect = eyeEl.getBoundingClientRect();
        const dx = e.clientX - (rect.left + rect.width / 2);
        const dy = e.clientY - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 18) {
          animRef.current.targetPupilX = 0;
          animRef.current.targetPupilY = 0;
        } else {
          const strength = clamp((dist - 18) / 80, 0, 1);
          animRef.current.targetPupilX = clamp((dx / dist) * 1.15 * strength, -1.15, 1.15);
          animRef.current.targetPupilY = clamp((dy / dist) * 0.65 * strength, -0.65, 0.65);
        }
        kickLoop();
      }}
      onPointerLeave={() => {
        animRef.current.targetPupilX = 0;
        animRef.current.targetPupilY = 0;
        kickLoop();
      }}
      onClick={() => {
        if (!disabled) inputRef.current?.focus();
      }}
      className={`relative flex h-[48px] w-[264px] max-w-full items-center overflow-hidden rounded-[14px] pl-[16px] pr-[8px] transition-colors duration-150 select-none ${
        focused || mode !== "hidden" ? "bg-[#EBEBEB] dark:bg-[#222222]" : "bg-[#F3F3F3] dark:bg-[#1B1B1B]"
      } ${className}`}
    >
      <div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden">
        {chars.length === 0 ? (
          <span aria-hidden="true" className="pointer-events-none font-mono text-[13.5px] text-[#8A8A8A] dark:text-[#6F6F6F]">
            {placeholder}
          </span>
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none flex h-[26px] items-center font-mono text-[14.5px] leading-none [mask-image:linear-gradient(180deg,transparent_0%,black_22%,black_78%,transparent_100%)]"
          >
            {chars.map((ch, idx) => (
              <span
                key={idx}
                className="relative inline-flex h-[26px] w-[1ch] shrink-0 items-center justify-center overflow-hidden"
              >
                <span
                  ref={(el) => {
                    dotRefs.current[idx] = el;
                  }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="h-[5px] w-[5px] rounded-full bg-[#666666] dark:bg-[#8A8A8A]" />
                </span>
                <span
                  ref={(el) => {
                    charRefs.current[idx] = el;
                  }}
                  className="absolute inset-0 flex items-center justify-center font-medium text-[#141414] dark:text-[#FAFAFA]"
                >
                  {ch}
                </span>
              </span>
            ))}
          </div>
        )}

        <input
          ref={inputRef}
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
            const prevLen = valueLenRef.current;
            const next = e.target.value.slice(0, maxLength);
            const nextLen = next.length;
            valueLenRef.current = nextLen;
            if (controlledValue === undefined) setInternalValue(next);
            onChange?.(next);

            const a = animRef.current;
            if (modeRef.current !== "hidden") {
              for (let i = 0; i < nextLen; i++) {
                if (a.slots[i]) {
                  a.slots[i].progress = 1;
                  a.slots[i].target = 1;
                  a.slots[i].vel = 0;
                  a.slots[i].delay = 0;
                }
              }
              kickLoop();
            } else if (nextLen > prevLen && !reducedRef.current) {
              for (let i = 0; i < nextLen - 1; i++) {
                if (a.slots[i]) {
                  a.slots[i].target = 0;
                  a.slots[i].delay = 0;
                }
              }
              const last = a.slots[nextLen - 1];
              if (last) {
                last.progress = 1;
                last.target = 1;
                last.vel = 0;
                last.delay = 0;
              }
              if (typePeekTimerRef.current !== null) window.clearTimeout(typePeekTimerRef.current);
              const peekIdx = nextLen - 1;
              typePeekTimerRef.current = window.setTimeout(() => {
                typePeekTimerRef.current = null;
                if (modeRef.current === "hidden" && peekIdx < valueLenRef.current && animRef.current.slots[peekIdx]) {
                  animRef.current.slots[peekIdx].target = 0;
                  animRef.current.slots[peekIdx].delay = 0;
                  kickLoop();
                }
              }, TYPE_PEEK_MS);
              kickLoop();
            } else {
              for (let i = nextLen; i < a.slots.length; i++) {
                a.slots[i].progress = 0;
                a.slots[i].target = 0;
                a.slots[i].vel = 0;
                a.slots[i].delay = 0;
              }
            }
          }}
          className={`absolute inset-0 h-full w-full bg-transparent font-mono text-[14.5px] leading-none font-medium text-transparent caret-[#141414] outline-none selection:bg-black/15 dark:caret-[#FAFAFA] dark:selection:bg-white/20 ${
            disabled ? "pointer-events-none" : "cursor-text"
          }`}
        />
      </div>

      <button
        ref={eyeBtnRef}
        type="button"
        disabled={disabled}
        aria-label={mode === "visible" ? "Hide password" : "Show password (click to lock, hold to peek)"}
        aria-pressed={mode !== "hidden"}
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          const wasVisible = modeRef.current === "visible";
          pressRef.current = { active: true, downAt: performance.now(), wasVisible, pointerId: e.pointerId };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          animRef.current.targetBtnScale = 0.91;
          if (!wasVisible) applyMode("peeking");
          else kickLoop();
        }}
        onPointerUp={(e) => {
          if (!pressRef.current.active || e.pointerId !== pressRef.current.pointerId) return;
          e.stopPropagation();
          const { downAt, wasVisible } = pressRef.current;
          pressRef.current.active = false;
          animRef.current.targetBtnScale = 1;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {}
          const heldMs = performance.now() - downAt;
          if (wasVisible) applyMode("hidden");
          else if (heldMs < HOLD_THRESHOLD_MS) applyMode("visible");
          else applyMode("hidden");
        }}
        onPointerCancel={() => {
          if (!pressRef.current.active) return;
          const { wasVisible } = pressRef.current;
          pressRef.current.active = false;
          animRef.current.targetBtnScale = 1;
          if (!wasVisible) applyMode("hidden");
          else kickLoop();
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            applyMode(modeRef.current === "hidden" ? "visible" : "hidden");
          }
        }}
        className={`relative z-10 ml-[4px] flex h-[32px] w-[32px] shrink-0 touch-none items-center justify-center rounded-[10px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-black/40 dark:focus-visible:outline-white/80 ${
          disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-black/[0.06] dark:[@media(hover:hover)]:hover:bg-white/[0.06]"
        } ${mode !== "hidden" ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#666666] dark:text-[#8E8E8E]"}`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px] overflow-visible">
          <defs>
            <clipPath id={eyeClipId}>
              <path
                ref={eyeClipPathRef}
                d="M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12 C 18.8 14.5 15.6 15.6 12 15.6 C 8.4 15.6 5.2 14.5 2.5 12 Z"
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${eyeClipId})`}>
            <circle ref={pupilRef} cx="12" cy="12" r="2.8" fill="currentColor" opacity="0" />
          </g>
          <path ref={upperLidRef} d="M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0" />
          <path ref={lowerLidRef} d="M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          <g stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
            {[0, 1, 2].map((i) => (
              <line
                key={i}
                ref={(el) => {
                  lashRefs.current[i] = el;
                }}
                x1="12"
                y1="15.8"
                x2="12"
                y2="18.4"
                strokeOpacity="0.9"
              />
            ))}
          </g>
        </svg>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
