"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface ElasticPillSwitchHandle {
  pressAnticipation: () => void;
  impulse: (vel: number) => void;
  snap: (nextChecked: boolean) => void;
}

export interface ElasticPillSwitchProps {
  /** Controlled checked state; omit to manage state internally. */
  checked?: boolean;
  /** Initial checked state in uncontrolled mode. Default: false. */
  defaultChecked?: boolean;
  /** Fired whenever the switch toggles via click, drag, or keyboard. */
  onCheckedChange?: (checked: boolean) => void;
  /** Accessible label for screen readers (or use ariaLabelledBy). */
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ElasticPillSwitchHandle>;
}

const TRACK_W = 62;
const PAD = 3;
const THUMB_BASE_W = 28;
const THUMB_PRESS_W = 37;
const THUMB_DRAG_W = 33;
const BASE_TRAVEL = TRACK_W - PAD * 2 - THUMB_BASE_W; // 28

const POS_K = 360;
const POS_DAMP = 2 * Math.sqrt(POS_K) * 0.76;
const WIDTH_K = 460;
const WIDTH_DAMP = 2 * Math.sqrt(WIDTH_K) * 0.78;
const SCALE_K = 420;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.8;

const OFF_RGB = [38, 38, 38] as const; // #262626
const ON_RGB = [34, 197, 94] as const; // #22C55E

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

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

function capturePointer(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Unsupported or already released pointer id
  }
}

function releasePointer(el: Element, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Unsupported or already released pointer id
  }
}

export function ElasticPillSwitch({
  checked: controlledChecked,
  defaultChecked = false,
  onCheckedChange,
  ariaLabel = "Toggle setting",
  ariaLabelledBy,
  ariaDescribedBy,
  disabled = false,
  className = "",
  ref,
}: ElasticPillSwitchProps) {
  const [internalChecked, setInternalChecked] = useState(defaultChecked);
  const checked = controlledChecked !== undefined ? controlledChecked : internalChecked;
  const [reducedMotion, setReducedMotion] = useState(false);

  const trackRef = useRef<HTMLButtonElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const checkedRef = useRef(checked);
  const reducedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const onCheckedChangeRef = useRef(onCheckedChange);

  const dragRef = useRef({
    tracking: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startT: checked ? 1 : 0,
    lastX: 0,
    lastTs: 0,
    velT: 0,
  });

  const phys = useRef({
    t: checked ? 1 : 0,
    tVel: 0,
    tTarget: checked ? 1 : 0,
    w: THUMB_BASE_W,
    wVel: 0,
    wTarget: THUMB_BASE_W,
    scale: 1,
    scaleVel: 0,
    scaleTarget: 1,
  });

  useEffect(() => {
    onCheckedChangeRef.current = onCheckedChange;
  }, [onCheckedChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintSwitch = useCallback(() => {
    const p = phys.current;
    const width = clamp(p.w, THUMB_BASE_W - 2, THUMB_PRESS_W + 3);
    const travel = Math.max(0, TRACK_W - PAD * 2 - width);
    const x = clamp(PAD + p.t * travel, PAD - 1, TRACK_W - PAD - width + 1);

    const colorT = clamp(p.t, 0, 1);
    const r = Math.round(OFF_RGB[0] + (ON_RGB[0] - OFF_RGB[0]) * colorT);
    const g = Math.round(OFF_RGB[1] + (ON_RGB[1] - OFF_RGB[1]) * colorT);
    const b = Math.round(OFF_RGB[2] + (ON_RGB[2] - OFF_RGB[2]) * colorT);

    if (trackRef.current) {
      trackRef.current.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
      trackRef.current.style.transform = `scale(${p.scale.toFixed(4)})`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.width = `${width.toFixed(2)}px`;
      thumbRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    }
  }, []);

  const snapToRest = useCallback(
    (nextChecked: boolean) => {
      const p = phys.current;
      p.t = nextChecked ? 1 : 0;
      p.tVel = 0;
      p.tTarget = p.t;
      p.w = THUMB_BASE_W;
      p.wVel = 0;
      p.wTarget = THUMB_BASE_W;
      p.scale = 1;
      p.scaleVel = 0;
      p.scaleTarget = 1;
      paintSwitch();
    },
    [paintSwitch]
  );

  // Initialize track fill and thumb position before first paint so React re-renders never overwrite live rAF styles
  useLayoutEffect(() => {
    paintSwitch();
  }, [paintSwitch]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      dragRef.current.tracking = false;
      dragRef.current.dragging = false;
      snapToRest(checkedRef.current);
    }
  }, [reducedMotion, snapToRest]);

  useEffect(() => {
    checkedRef.current = checked;
    const p = phys.current;
    p.tTarget = checked ? 1 : 0;
    p.wTarget = THUMB_BASE_W;
    p.scaleTarget = 1;
    if (reducedRef.current) {
      snapToRest(checked);
    } else {
      wakeRef.current();
    }
  }, [checked, snapToRest]);

  useEffect(() => {
    if (!disabled) return;
    const d = dragRef.current;
    if (d.tracking || d.dragging) {
      if (d.dragging && trackRef.current) {
        releasePointer(trackRef.current, d.pointerId);
      }
      d.tracking = false;
      d.dragging = false;
      d.pointerId = -1;
    }
    suppressClickRef.current = false;
    const p = phys.current;
    p.tTarget = checkedRef.current ? 1 : 0;
    p.wTarget = THUMB_BASE_W;
    p.scaleTarget = 1;
    if (reducedRef.current) {
      snapToRest(checkedRef.current);
    } else {
      wakeRef.current();
    }
  }, [disabled, snapToRest]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        snapToRest(checkedRef.current);
        lastTs = 0;
        return;
      }

      let allSettled = true;
      if (!dragRef.current.dragging) {
        [p.t, p.tVel] = stepSpring(p.t, p.tVel, p.tTarget, POS_K, POS_DAMP, dt);
        if (Math.abs(p.tTarget - p.t) < 0.0015 && Math.abs(p.tVel) < 0.01) {
          p.t = p.tTarget;
          p.tVel = 0;
        } else {
          allSettled = false;
        }
      } else {
        allSettled = false;
      }

      [p.w, p.wVel] = stepSpring(p.w, p.wVel, p.wTarget, WIDTH_K, WIDTH_DAMP, dt);
      if (Math.abs(p.wTarget - p.w) < 0.04 && Math.abs(p.wVel) < 0.2) {
        p.w = p.wTarget;
        p.wVel = 0;
      } else {
        allSettled = false;
      }

      [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.scaleTarget, SCALE_K, SCALE_DAMP, dt);
      if (Math.abs(p.scaleTarget - p.scale) < 0.0008 && Math.abs(p.scaleVel) < 0.008) {
        p.scale = p.scaleTarget;
        p.scaleVel = 0;
      } else {
        allSettled = false;
      }

      paintSwitch();
      if (!allSettled) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintSwitch, snapToRest]);

  useImperativeHandle(
    ref,
    () => ({
      pressAnticipation: () => {
        if (reducedRef.current) return;
        phys.current.wTarget = THUMB_PRESS_W;
        phys.current.scaleTarget = 0.975;
        wakeRef.current();
      },
      impulse: (vel: number) => {
        if (reducedRef.current) return;
        phys.current.tVel = clamp(phys.current.tVel + vel, -14, 14);
        wakeRef.current();
      },
      snap: (nextChecked: boolean) => {
        if (controlledChecked === undefined) setInternalChecked(nextChecked);
        checkedRef.current = nextChecked;
        snapToRest(nextChecked);
      },
    }),
    [controlledChecked, snapToRest]
  );

  const commitChecked = (next: boolean, kickVel = 0) => {
    if (controlledChecked === undefined) setInternalChecked(next);
    checkedRef.current = next;
    onCheckedChangeRef.current?.(next);

    const p = phys.current;
    p.tTarget = next ? 1 : 0;
    p.wTarget = THUMB_BASE_W;
    p.scaleTarget = 1;
    if (reducedRef.current) {
      snapToRest(next);
      return;
    }
    if (kickVel !== 0) p.tVel = clamp(p.tVel + kickVel, -14, 14);
    wakeRef.current();
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d.tracking || d.pointerId !== e.pointerId) return;

    const wasDragging = d.dragging;
    d.tracking = false;
    d.dragging = false;
    d.pointerId = -1;
    releasePointer(e.currentTarget, e.pointerId);

    const p = phys.current;
    p.wTarget = THUMB_BASE_W;
    p.scaleTarget = 1;

    if (cancelled) {
      p.tTarget = checkedRef.current ? 1 : 0;
      wakeRef.current();
      return;
    }

    // Suppress the subsequent synthetic click event because pointerUp already resolved the toggle
    suppressClickRef.current = true;
    requestAnimationFrame(() => {
      suppressClickRef.current = false;
    });

    if (wasDragging) {
      const next = p.t + d.velT * 0.08 >= 0.5;
      p.tVel = clamp(d.velT * 0.45, -10, 10);
      commitChecked(next);
      return;
    }

    // Check pointer stayed within button bounds on tap so dragging away cancels gracefully
    const rect = e.currentTarget.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left - 12 &&
      e.clientX <= rect.right + 12 &&
      e.clientY >= rect.top - 12 &&
      e.clientY <= rect.bottom + 12;

    if (inside) {
      const next = !checkedRef.current;
      commitChecked(next, next ? 3.4 : -3.4);
    } else {
      p.tTarget = checkedRef.current ? 1 : 0;
      wakeRef.current();
    }
  };

  return (
    <button
      ref={trackRef}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabelledBy ? undefined : ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      data-testid="elastic-pill-switch"
      data-checked={checked ? "true" : "false"}
      disabled={disabled}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        capturePointer(e.currentTarget, e.pointerId);
        const now = performance.now();
        dragRef.current = {
          tracking: true,
          dragging: false,
          pointerId: e.pointerId,
          startX: e.clientX,
          startT: phys.current.t,
          lastX: e.clientX,
          lastTs: now,
          velT: 0,
        };
        if (!reducedRef.current) {
          phys.current.wTarget = THUMB_PRESS_W;
          phys.current.scaleTarget = 0.975;
          wakeRef.current();
        }
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d.tracking || d.pointerId !== e.pointerId) return;
        const dx = e.clientX - d.startX;

        if (!d.dragging && Math.abs(dx) > 4) {
          d.dragging = true;
          if (!reducedRef.current) {
            phys.current.wTarget = THUMB_DRAG_W;
            wakeRef.current();
          }
        }
        if (!d.dragging) return;

        const now = performance.now();
        const dtSec = Math.max(0.001, (now - d.lastTs) / 1000);
        const rawT = d.startT + dx / BASE_TRAVEL;
        const dampedT = rawT < 0 ? rawT * 0.18 : rawT > 1 ? 1 + (rawT - 1) * 0.18 : rawT;

        const instantVel = ((e.clientX - d.lastX) / BASE_TRAVEL) / dtSec;
        d.velT = d.velT * 0.5 + instantVel * 0.5;
        d.lastX = e.clientX;
        d.lastTs = now;

        phys.current.t = dampedT;
        phys.current.tVel = 0;
        paintSwitch();
      }}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      onClick={() => {
        if (disabled || suppressClickRef.current) return;
        const next = !checkedRef.current;
        commitChecked(next, next ? 3.4 : -3.4);
      }}
      className={`relative h-[34px] w-[62px] shrink-0 rounded-full bg-[#262626] select-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white/50 ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${className}`}
      style={{ touchAction: "none" }}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] left-0 h-[28px] w-[28px] rounded-full bg-[#FAFAFA] will-change-transform"
      />
    </button>
  );
}
