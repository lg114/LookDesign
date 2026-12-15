import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Elastic Pill Switch component for system & preferences settings where pressing down smoothly elongates the white circular thumb inward toward the opposite side (28px -> 37px), releasing launches it across the track with 2nd-order spring physics and snaps it back to a crisp circle, and dragging horizontally smoothly scrubs both thumb position and track color (#262626 off <-> #22C55E emerald on) before magnetically snapping across the midline with velocity projection. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing settings/preferences rows, controlled state or form hook, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact flat dark/emerald palette (#262626 off / #22C55E on / #FAFAFA thumb) or bind to my theme tokens, and (b) whether the switch should be controlled (checked/onCheckedChange) or uncontrolled (defaultChecked). Wait for my go-ahead.

1. Track Geometry & Edge-Anchored Press Elongation (pure flat, zero borders/shadows)
- Track (<button type="button" role="switch">): w-[62px] h-[34px] rounded-full, touchAction: "none".
- Thumb (aria-hidden <span>): h-[28px] rounded-full bg-[#FAFAFA], resting width 28px, inset 3px from track edges (base travel = 28px).
- Parameterize thumb X from normalized t in [0, 1] and current width w:
  - x = 3 + t * (62 - 6 - w)
  - Because travel shrinks dynamically as w expands 28 -> 37px, pressing while OFF (t = 0) locks the left edge at 3px and stretches inward to the right; pressing while ON (t = 1) locks the right edge at 59px and stretches inward to the left.
- Interpolate track background color linearly from rgb(38, 38, 38) (#262626) to rgb(34, 197, 94) (#22C55E) directly from clamp(t, 0, 1) so scrubbing or springing shifts color seamlessly with thumb position.

2. 2nd-Order Spring Physics, Pointer Drag & Accessibility
- Drive 3 scalar channels in one demand-driven rAF loop (dt clamped <= 32ms; stops completely when settled):
  - Position t: stiffness 360, dampingRatio 0.76 (with ±3.4 velocity impulse on tap toggle).
  - Thumb width w: stiffness 460, dampingRatio 0.78 (target 37px on press, 33px while dragging, 28px at rest).
  - Track scale: stiffness 420, dampingRatio 0.80 (target 0.975 while pressed, 1 at rest).
- Support pointer capture + drag detection (> 4px threshold) with 0.18x end rubber-banding, filtered velocity tracking, and flick projection (t + vel * 0.08 >= 0.5). Tapping inside bounds toggles; dragging pointer away without exceeding drag threshold cancels cleanly.
- Initialize styles imperatively inside useLayoutEffect (zero JSX inline width/transform/backgroundColor on animated elements) so React re-renders never flash live rAF frames. Use role="switch", aria-checked, Space/Enter keyboard support, and snap immediately under prefers-reduced-motion: reduce.

3. Check
- Pressing down elongates the white thumb inward toward the destination side; releasing pops it cleanly into the emerald ON state (or back to flat dark OFF); dragging horizontally scrubs both thumb and emerald fill smoothly and snaps magnetically across the midline.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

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
  disabled?: boolean;
  className?: string;
}

const TRACK_W = 62;
const PAD = 3;
const THUMB_BASE_W = 28;
const THUMB_PRESS_W = 37;
const THUMB_DRAG_W = 33;
const BASE_TRAVEL = TRACK_W - PAD * 2 - THUMB_BASE_W;

const POS_K = 360;
const POS_DAMP = 2 * Math.sqrt(POS_K) * 0.76;
const WIDTH_K = 460;
const WIDTH_DAMP = 2 * Math.sqrt(WIDTH_K) * 0.78;
const SCALE_K = 420;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.8;

const OFF_RGB = [38, 38, 38] as const; // #262626
const ON_RGB = [34, 197, 94] as const; // #22C55E
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

export function ElasticPillSwitch({
  checked: controlledChecked,
  defaultChecked = false,
  onCheckedChange,
  ariaLabel = "Toggle setting",
  ariaLabelledBy,
  disabled = false,
  className = "",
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
      trackRef.current.style.backgroundColor = \`rgb(\${r}, \${g}, \${b})\`;
      trackRef.current.style.transform = \`scale(\${p.scale.toFixed(4)})\`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.width = \`\${width.toFixed(2)}px\`;
      thumbRef.current.style.transform = \`translate3d(\${x.toFixed(2)}px, 0, 0)\`;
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

  useLayoutEffect(() => {
    paintSwitch();
  }, [paintSwitch]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapToRest(checkedRef.current);
  }, [reducedMotion, snapToRest]);

  useEffect(() => {
    checkedRef.current = checked;
    phys.current.tTarget = checked ? 1 : 0;
    if (reducedRef.current) {
      snapToRest(checked);
    } else {
      wakeRef.current();
    }
  }, [checked, snapToRest]);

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
        p.tVel += ((p.tTarget - p.t) * POS_K - p.tVel * POS_DAMP) * dt;
        p.t += p.tVel * dt;
        if (Math.abs(p.tTarget - p.t) < 0.0015 && Math.abs(p.tVel) < 0.01) {
          p.t = p.tTarget;
          p.tVel = 0;
        } else {
          allSettled = false;
        }
      } else {
        allSettled = false;
      }

      p.wVel += ((p.wTarget - p.w) * WIDTH_K - p.wVel * WIDTH_DAMP) * dt;
      p.w += p.wVel * dt;
      if (Math.abs(p.wTarget - p.w) < 0.04 && Math.abs(p.wVel) < 0.2) {
        p.w = p.wTarget;
        p.wVel = 0;
      } else {
        allSettled = false;
      }

      p.scaleVel += ((p.scaleTarget - p.scale) * SCALE_K - p.scaleVel * SCALE_DAMP) * dt;
      p.scale += p.scaleVel * dt;
      if (Math.abs(p.scaleTarget - p.scale) < 0.0008 && Math.abs(p.scaleVel) < 0.008) {
        p.scale = p.scaleTarget;
        p.scaleVel = 0;
      } else {
        allSettled = false;
      }

      paintSwitch();
      if (!allSettled) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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

  const commitChecked = (next: boolean, kickVel = 0) => {
    if (controlledChecked === undefined) setInternalChecked(next);
    checkedRef.current = next;
    onCheckedChange?.(next);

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
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    const p = phys.current;
    p.wTarget = THUMB_BASE_W;
    p.scaleTarget = 1;

    if (cancelled) {
      p.tTarget = checkedRef.current ? 1 : 0;
      wakeRef.current();
      return;
    }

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
      disabled={disabled}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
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
      className={\`relative h-[34px] w-[62px] shrink-0 cursor-pointer rounded-full bg-[#262626] select-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white/50 disabled:cursor-not-allowed disabled:opacity-50 \${className}\`}
      style={{ touchAction: "none" }}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] left-0 h-[28px] w-[28px] rounded-full bg-[#FAFAFA] will-change-transform"
      />
    </button>
  );
}`,
};
