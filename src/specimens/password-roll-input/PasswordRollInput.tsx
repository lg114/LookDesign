"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

type RevealMode = "hidden" | "peeking" | "visible";

const DEFAULT_PASSWORD = "k9#nova42";
const MAX_LENGTH = 16;
const HOLD_THRESHOLD_MS = 230;
const TYPE_PEEK_MS = 450;
const ROLL_DISTANCE = 17;

interface CharSlotPhysics {
  progress: number; // 0 = masked dot, 1 = cleartext glyph
  vel: number;
  target: number;
  delay: number;
}

function createInitialSlots(): CharSlotPhysics[] {
  return Array.from({ length: MAX_LENGTH }, () => ({
    progress: 0,
    vel: 0,
    target: 0,
    delay: 0,
  }));
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

export function PasswordRollInput({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const uid = useId();
  const eyeClipId = `${uid}-eye-clip`;

  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // Imperative DOM / SVG refs (zero JSX inline style conflict with rAF)
  const inputRef = useRef<HTMLInputElement | null>(null);
  const eyeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const upperLidRef = useRef<SVGPathElement | null>(null);
  const lowerLidRef = useRef<SVGPathElement | null>(null);
  const eyeClipPathRef = useRef<SVGPathElement | null>(null);
  const pupilRef = useRef<SVGCircleElement | null>(null);
  const lashRefs = useRef<Array<SVGLineElement | null>>([]);

  const [value, setValue] = useState(DEFAULT_PASSWORD);
  const [mode, setMode] = useState<RevealMode>("hidden");
  const [focused, setFocused] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const modeRef = useRef<RevealMode>(mode);
  const valueLenRef = useRef(DEFAULT_PASSWORD.length);
  const prevInteractiveRef = useRef(interactive);

  const demoTimerRef = useRef<number | null>(null);
  const typePeekTimerRef = useRef<number | null>(null);
  const pressRef = useRef({
    active: false,
    downAt: 0,
    wasVisible: false,
    pointerId: -1,
  });

  // Demand-driven 2nd-order spring physics state
  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    slots: createInitialSlots(),
    // Living eye openness 0 (gracefully closed) -> 0.86 (peeking) -> 1 (open)
    eyeOpen: 0,
    eyeOpenVel: 0,
    targetEyeOpen: 0,
    // Tactile press squash on eye button
    btnScale: 1,
    btnScaleVel: 0,
    targetBtnScale: 1,
    // Subtle living pupil gaze offset (always rests dead-center at (12, 12))
    pupilX: 0,
    pupilXVel: 0,
    targetPupilX: 0,
    pupilY: 0,
    pupilYVel: 0,
    targetPupilY: 0,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    valueLenRef.current = value.length;
  }, [value]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const len = valueLenRef.current;

    // 1. Per-character vertical roll slots (zero light beams, pure mechanical typography)
    for (let i = 0; i < len; i++) {
      const s = a.slots[i];
      const p = clamp(s.progress, -0.15, 1.15);
      const dotEl = dotRefs.current[i];
      const charEl = charRefs.current[i];

      if (dotEl) {
        const dotY = -p * ROLL_DISTANCE;
        const dotOp = clamp(1 - p * 1.38, 0, 1);
        dotEl.style.transform = `translate3d(0, ${dotY.toFixed(2)}px, 0)`;
        dotEl.style.opacity = dotOp.toFixed(3);
      }

      if (charEl) {
        const charY = (1 - p) * ROLL_DISTANCE;
        const charOp = clamp(p * 1.25, 0, 1);
        charEl.style.transform = `translate3d(0, ${charY.toFixed(2)}px, 0)`;
        charEl.style.opacity = charOp.toFixed(3);
      }
    }

    // 2. Sculpted 24x24 cubic-Bezier eye (Lucide/SF-Symbols proportions, zero jagged slash)
    const open = clamp(a.eyeOpen, 0, 1.06);
    const openClamped = clamp(open, 0, 1);
    const closed = clamp(1 - openClamped, 0, 1);

    // Closed resting curve: optically centered downward arc (y = 11.2 -> 14.6 -> 11.2)
    // Open almond curve: symmetrical upper (y = 12 -> 5.4 -> 12) & lower (y = 12 -> 18.6 -> 12)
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
      // Fade upper lid cleanly into lower lid at rest so closed arc never double-strokes
      upperLidRef.current.setAttribute("stroke-opacity", clamp(openClamped * 1.6, 0, 1).toFixed(3));
    }
    if (lowerLidRef.current) {
      lowerLidRef.current.setAttribute("d", lowerD);
    }
    if (eyeClipPathRef.current) {
      eyeClipPathRef.current.setAttribute("d", clipD);
    }

    // Pure clean single pupil dead-centered at (12, 12)
    if (pupilRef.current) {
      const px = a.pupilX * openClamped;
      const py = a.pupilY * openClamped;
      const r = 1.6 + openClamped * 1.25;
      pupilRef.current.setAttribute("cx", (12 + px).toFixed(2));
      pupilRef.current.setAttribute("cy", (12 + py).toFixed(2));
      pupilRef.current.setAttribute("r", r.toFixed(2));
      pupilRef.current.setAttribute("opacity", clamp((openClamped - 0.1) / 0.35, 0, 1).toFixed(3));
    }

    // 3 delicate closed-eye lashes growing smoothly from the closed arc (retract to zero when open)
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

    // 3. Tactile button press scale
    if (eyeBtnRef.current) {
      eyeBtnRef.current.style.transform = `scale(${a.btnScale.toFixed(4)})`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;

      if (reducedRef.current) {
        for (let i = 0; i < MAX_LENGTH; i++) {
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

  const applyMode = useCallback(
    (next: RevealMode, announce = false) => {
      const a = animRef.current;
      const len = valueLenRef.current;
      const prevMode = modeRef.current;
      modeRef.current = next;
      setMode(next);

      if (typePeekTimerRef.current !== null) {
        window.clearTimeout(typePeekTimerRef.current);
        typePeekTimerRef.current = null;
      }

      const revealing = next !== "hidden";
      const wasRevealing = prevMode !== "hidden";

      if (revealing !== wasRevealing) {
        for (let i = 0; i < MAX_LENGTH; i++) {
          const s = a.slots[i];
          s.target = revealing ? 1 : 0;
          if (reducedRef.current || i >= len) {
            s.delay = 0;
          } else {
            // Left-to-right crisp wave on open; right-to-left tidy tuck on close
            s.delay = revealing ? i * 0.017 : (len - 1 - i) * 0.014;
          }
        }
      }

      if (next === "hidden") {
        a.targetEyeOpen = 0;
        a.targetPupilX = 0;
        a.targetPupilY = 0;
      } else if (next === "peeking") {
        a.targetEyeOpen = 0.88;
        a.targetPupilX = 0;
        a.targetPupilY = 0;
      } else {
        a.targetEyeOpen = 1;
        a.targetPupilX = 0;
        a.targetPupilY = 0;
      }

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

  // Paint synchronously before first frame and whenever character count changes
  useLayoutEffect(() => {
    paintAll();
  }, [value, paintAll]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (typePeekTimerRef.current !== null) {
        window.clearTimeout(typePeekTimerRef.current);
        typePeekTimerRef.current = null;
      }
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  // Reset cleanly when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      pressRef.current.active = false;
      animRef.current.targetBtnScale = 1;
      setFocused(false);
      setLiveStatus("");
      setValue(DEFAULT_PASSWORD);
      valueLenRef.current = DEFAULT_PASSWORD.length;
      applyMode("hidden", false);
    }
  }, [interactive, applyMode]);

  // Autonomous showcase: demonstrates Hold-to-Peek, then Click-to-Lock
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        animRef.current.targetBtnScale = 1;
        applyMode("hidden", false);
      }
      return;
    }

    let active = true;
    const steps: Array<{ wait: number; run: () => void }> = [
      // Hold-to-peek
      {
        wait: 950,
        run: () => {
          animRef.current.targetBtnScale = 0.91;
          applyMode("peeking", false);
        },
      },
      {
        wait: 1150,
        run: () => {
          animRef.current.targetBtnScale = 1;
          applyMode("hidden", false);
        },
      },
      // Click-to-lock (pupil stays dead-center)
      {
        wait: 1000,
        run: () => {
          animRef.current.targetBtnScale = 0.91;
          applyMode("visible", false);
        },
      },
      {
        wait: 150,
        run: () => {
          animRef.current.targetBtnScale = 1;
          kickLoop();
        },
      },
      {
        wait: 1850,
        run: () => {
          applyMode("hidden", false);
        },
      },
    ];

    let idx = 0;
    const schedule = () => {
      const step = steps[idx];
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule();
          return;
        }
        step.run();
        idx = (idx + 1) % steps.length;
        schedule();
      }, step.wait);
    };

    schedule();

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl, applyMode, kickLoop]);

  const handleFieldPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || reducedRef.current || e.pointerType === "touch") return;
    if (modeRef.current === "hidden") return;
    const eyeEl = eyeBtnRef.current;
    if (!eyeEl) return;
    const rect = eyeEl.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy) || 1;
    // Keep dead-centered when hovering directly on the eye button; only subtle gaze shift across the field
    if (dist < 18) {
      animRef.current.targetPupilX = 0;
      animRef.current.targetPupilY = 0;
    } else {
      const strength = clamp((dist - 18) / 80, 0, 1);
      animRef.current.targetPupilX = clamp((dx / dist) * 1.15 * strength, -1.15, 1.15);
      animRef.current.targetPupilY = clamp((dy / dist) * 0.65 * strength, -0.65, 0.65);
    }
    kickLoop();
  };

  const handleFieldPointerLeave = () => {
    animRef.current.targetPupilX = 0;
    animRef.current.targetPupilY = 0;
    kickLoop();
  };

  const handleEyePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!interactive || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    stopAutoDemo();

    const wasVisible = modeRef.current === "visible";
    pressRef.current = {
      active: true,
      downAt: performance.now(),
      wasVisible,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture(e.pointerId);

    animRef.current.targetBtnScale = 0.91;
    if (!wasVisible) {
      applyMode("peeking", true);
    } else {
      kickLoop();
    }
  };

  const handleEyePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pressRef.current.active || e.pointerId !== pressRef.current.pointerId) return;
    e.stopPropagation();
    const { downAt, wasVisible } = pressRef.current;
    pressRef.current.active = false;
    animRef.current.targetBtnScale = 1;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const heldMs = performance.now() - downAt;
    if (wasVisible) {
      applyMode("hidden", true);
    } else if (heldMs < HOLD_THRESHOLD_MS) {
      applyMode("visible", true);
    } else {
      applyMode("hidden", true);
    }
  };

  const handleEyePointerCancel = () => {
    if (!pressRef.current.active) return;
    const { wasVisible } = pressRef.current;
    pressRef.current.active = false;
    animRef.current.targetBtnScale = 1;
    if (!wasVisible) {
      applyMode("hidden", true);
    } else {
      kickLoop();
    }
  };

  const handleEyeKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!interactive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      stopAutoDemo();
      applyMode(modeRef.current === "hidden" ? "visible" : "hidden", true);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    stopAutoDemo();
    const prevLen = valueLenRef.current;
    const next = e.target.value.slice(0, MAX_LENGTH);
    const nextLen = next.length;
    valueLenRef.current = nextLen;
    setValue(next);

    const a = animRef.current;
    if (modeRef.current !== "hidden") {
      for (let i = 0; i < nextLen; i++) {
        a.slots[i].progress = 1;
        a.slots[i].target = 1;
        a.slots[i].vel = 0;
        a.slots[i].delay = 0;
      }
      kickLoop();
    } else if (nextLen > prevLen && !reducedRef.current) {
      // Native password feel: briefly show newly typed char, then roll cleanly into a dot
      for (let i = 0; i < nextLen - 1; i++) {
        a.slots[i].target = 0;
        a.slots[i].delay = 0;
      }
      const last = a.slots[nextLen - 1];
      last.progress = 1;
      last.target = 1;
      last.vel = 0;
      last.delay = 0;

      if (typePeekTimerRef.current !== null) {
        window.clearTimeout(typePeekTimerRef.current);
      }
      const peekIdx = nextLen - 1;
      typePeekTimerRef.current = window.setTimeout(() => {
        typePeekTimerRef.current = null;
        if (modeRef.current === "hidden" && peekIdx < valueLenRef.current) {
          animRef.current.slots[peekIdx].target = 0;
          animRef.current.slots[peekIdx].delay = 0;
          kickLoop();
        }
      }, TYPE_PEEK_MS);
      kickLoop();
    } else {
      for (let i = nextLen; i < MAX_LENGTH; i++) {
        a.slots[i].progress = 0;
        a.slots[i].target = 0;
        a.slots[i].vel = 0;
        a.slots[i].delay = 0;
      }
    }
  };

  const chars = Array.from(value);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      {/* Ultra-minimal pure-flat borderless password input */}
      <div
        onPointerMove={handleFieldPointerMove}
        onPointerLeave={handleFieldPointerLeave}
        onClick={() => {
          if (!interactive) return;
          stopAutoDemo();
          inputRef.current?.focus();
        }}
        className={`relative flex h-[48px] w-[264px] max-w-full items-center overflow-hidden rounded-[14px] pl-[16px] pr-[8px] transition-colors duration-150 ${
          focused || mode !== "hidden" ? "bg-[#222222]" : "bg-[#1B1B1B]"
        }`}
      >
        {/* Per-character vertical roll viewport + overlaid real input */}
        <div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden">
          {chars.length === 0 ? (
            <span
              aria-hidden="true"
              className="pointer-events-none font-mono text-[13.5px] text-[#6F6F6F]"
            >
              Password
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
                    className="absolute inset-0 flex items-center justify-center will-change-transform"
                  >
                    <span className="h-[5px] w-[5px] rounded-full bg-[#8A8A8A]" />
                  </span>
                  <span
                    ref={(el) => {
                      charRefs.current[idx] = el;
                    }}
                    className="absolute inset-0 flex items-center justify-center font-medium text-[#FAFAFA] will-change-transform"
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
            maxLength={MAX_LENGTH}
            autoComplete="off"
            spellCheck={false}
            disabled={!interactive}
            aria-label="Password"
            onFocus={() => {
              stopAutoDemo();
              setFocused(true);
            }}
            onBlur={() => setFocused(false)}
            onChange={handleChange}
            className={`absolute inset-0 h-full w-full bg-transparent font-mono text-[14.5px] leading-none font-medium text-transparent caret-[#FAFAFA] outline-none selection:bg-white/20 ${
              interactive ? "cursor-text" : "pointer-events-none"
            }`}
          />
        </div>

        {/* Living SVG Eye Trigger (Click to lock · Hold to peek) */}
        <button
          ref={eyeBtnRef}
          type="button"
          disabled={!interactive}
          aria-label={
            mode === "visible"
              ? "Hide password"
              : "Show password (click to lock, hold to peek)"
          }
          aria-pressed={mode !== "hidden"}
          onPointerDown={handleEyePointerDown}
          onPointerUp={handleEyePointerUp}
          onPointerCancel={handleEyePointerCancel}
          onKeyDown={handleEyeKeyDown}
          className={`relative z-10 ml-[4px] flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[10px] transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-white/80 ${
            interactive
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-white/[0.06]"
              : "pointer-events-none"
          } ${mode !== "hidden" ? "text-[#FAFAFA]" : "text-[#8E8E8E]"}`}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-[18px] w-[18px] overflow-visible"
          >
            <defs>
              <clipPath id={eyeClipId}>
                <path
                  ref={eyeClipPathRef}
                  d="M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12 C 18.8 14.5 15.6 15.6 12 15.6 C 8.4 15.6 5.2 14.5 2.5 12 Z"
                />
              </clipPath>
            </defs>

            {/* Clean single pupil revealed smoothly behind the lifting upper eyelid */}
            <g clipPath={`url(#${eyeClipId})`}>
              <circle
                ref={pupilRef}
                cx="12"
                cy="12"
                r="2.8"
                fill="currentColor"
                opacity="0"
              />
            </g>

            {/* Symmetrical cubic-Bezier eyelids */}
            <path
              ref={upperLidRef}
              d="M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0"
            />
            <path
              ref={lowerLidRef}
              d="M 2.5 12 C 5.2 14.5 8.4 15.6 12 15.6 C 15.6 15.6 18.8 14.5 21.5 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* 3 delicate closed-eye lashes (retract cleanly into the lid when open) */}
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
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
