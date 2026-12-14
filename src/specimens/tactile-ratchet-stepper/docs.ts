import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone minimalist monochrome tactile pill number stepper (default range 0–12, initial 5) with ±1 micro-switch taps, pointer-captured accelerating hold-to-repeat, rubber-band horizontal drag scrubbing with hard-stop wall resistance, tactile grab squeeze, 2nd-order damped spring snap-back, and per-digit vertical rolling transitions. Every token and constant below matches the live demo verbatim — adapt colors only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, icon library, existing form/slider/button primitives, theme tokens, and reduced-motion helper) and tell me briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact dark monochrome demo styling or adapt to my project's existing tokens, (b) min/max bounds and default value (default 0–12, initial 5), and (c) whether the stepper should be standalone or connected to an existing state/display. Wait for my go-ahead.

1. Geometry, Palette & Tactile Monochrome States (strictly R = G = B, restrained top catchlight, zero loud bevels, zero red/blue flashes)
- Recessed pill track: 208×52px rounded-full (p-[4px], bg-[#0C0C0C], select-none, boxShadow "inset 0 1px 0 rgba(255, 255, 255, 0.03), inset 0 1px 2px rgba(0, 0, 0, 0.55)"), focus-visible 2px outline-white/40 outline-offset-4.
- ± buttons: 52×44px rounded-full with 17px stroke-1.65 Minus/Plus icons (lucide-react). Guard hover styles with @media(hover:hover) so touch taps never leave sticky halos. Monochrome opacity & boundary hierarchy: text-white/55 idle (cursor-pointer, hover text-white/90 bg-white/[0.04]), text-white active/pressed/dragging when not at limit (bg-white/[0.07], icon scale-[0.88]), text-white/[0.22] locked at min/max (cursor-default, aria-disabled="true", no hover halo), and text-white/80 with subtle damped recoil pill bg-white/[0.08] + inset 0 0 0 1px rgba(255, 255, 255, 0.14) + icon scale-[0.86] for 320ms when blocked at bounds.
- Tactile capsule thumb: h-[44px] min-w-[70px] px-4 rounded-full, touch-action: none, transition-[background-color,box-shadow] 150ms. Uniform neutral fill #242424 idle → #2A2A2A on desktop non-touch hover → #2E2E2E while dragging/engaged, layered with a restrained top catchlight, subtle inner rim, and soft contact shadow (idle: inset 0 1px 0 rgba(255,255,255,0.09), inset 0 0 0 1px rgba(255,255,255,0.045), 0 1px 3px rgba(0,0,0,0.42); hover: 0.12 / 0.065; engaged: 0.16 / 0.09). Add symmetrical vertical micro grip notches (left-[8px] / right-[8px], 1.5×10px rounded-full, bg-white/[0.15] idle → bg-white/[0.26] hover → bg-white/[0.32] grabbed, brightening to bg-white/45 on the pulled side and softening to bg-white/[0.10] on the trailing side) to signal horizontal scrubbing. Grabbing on pointerdown springs targetScale to 0.96 and snaps back to 1.00 on release.

2. Interaction, Timing & Physics (defaults: stiffness 300, resistance 1.0, rate 1.0)
- Run a demand-driven rAF simulation (stops when settled; dt clamped <= 0.032s). Support:
  - ±1 tap & pointer-captured hold-to-repeat: call setPointerCapture on primary pointerdown and releasePointerCapture on pointerup/pointercancel (only release on pointerleave when !hasPointerCapture, plus lostpointercapture/blur/visibilitychange cleanup) so minor cursor drift outside the button never interrupts hold-to-repeat. 320ms initial delay, subsequent intervals max(58, 170 - stepCount * 14) / rate ms, while leaning targetShellX = side * 2.2 and targetThumbX = side * 1.4 when stepped. Stop repeating immediately once hitting min/max so holding at a bound produces a single clean wall thud instead of repeated jitter.
  - Native non-passive mouse wheel listener ({ passive: false }): when focus is within the stepper (shellRef.current.contains(document.activeElement)), compute axis = |deltaX| > |deltaY| ? deltaX : -deltaY; ignore |delta| < 2, and call e.preventDefault() before stepping so wheel adjustment never scrolls the page.
  - Keyboard (standard WAI-ARIA spinbutton): ArrowRight/ArrowUp (+1), ArrowLeft/ArrowDown (-1), Home (jump to min), End (jump to max) on the single focusable pill track (tabIndex={0}, role="spinbutton"); keep ± buttons tabIndex={-1}.
  - Double-click on thumb: toggle between defaultValue (5) and min (0) with tickVel += 1.8.
- Horizontal drag scrubbing & wall-stop resistance: call setPointerCapture on primary pointerdown, set targetScale = 0.96, and prime lastRatchetTs = now - 160ms. Normally map raw horizontal delta dx to rubber = sign(dx) * 28 * |dx| / (|dx| + 32 * resistance); smooth chase thumbX += (rubber - thumbX) * min(1, dt * 28); pull outer track 16% (targetShellX = rubber * 0.16). Beyond a 10px deadzone, step every (320 - min(1, (|dx| - 10) / 86)^1.3 * 255) / rate ms. When hitting min/max during a drag, fire ONE damped recoil shake and lock hitWallDir so pulling further into the wall doubles resistance (maxPull = 13, divisor = 64 * resistance) without repeating jitter; unlock as soon as the user reverses direction or releases.
- Release & secondary impulses: snap thumb back via 2nd-order spring (ratio = 0.58 + ((k - 140) / 320) * 0.2, damping = 2 * sqrt(k) * ratio, settle < 0.02px & |vel| < 0.1); track spring shellK = 0.9 * k (damping ratio 0.78); each step adds shellVel += dir * 30 and thumb tickVel += 1.5..1.8 against (targetScale - tickScale) * (360 + 0.6 * k) - tickVel * 28.
- Glyph avoidance & boundary recoil: normalize pull norm = clamp(-1, 1, pullPx / 28); fade opposing ± opacity to 1 - pull * 0.45 while nudging active ± outward ±1.8px and scale 1 - pull * 0.08. On blocked step at min/max, shake track via sin(t * 48) * exp(-t * 12) * 5 * dir over 0.34s alongside the crisp 320ms monochrome ring/icon recoil pulse.

3. Digit Rolling Drum (React 19 StrictMode safe)
- Render luminous white (#FAFAFA) digits right-to-left keyed by place value (ones=0, tens=1) inside 14×30px overflow-hidden slots (21px font-medium leading-none tracking-[-0.025em] tabular-nums). Animate digit wrapper width (digits.length * 14px) over 220ms cubic-bezier(0.22, 1, 0.36, 1) so 9 ↔ 10 expands seamlessly.
- Vertical mask: linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%). Track {digit, previous, dir, v} via useState derived from props (never mutating refs during render, keeping React 19 StrictMode / concurrent renders in sync) with 24ms carry stagger and roll duration clamp(130, 320, round(360 - k * 0.52))ms cubic-bezier(0.22, 1, 0.36, 1): keyframes ratchet-in with fill-mode backwards (so finished digits release GPU compositing and stay pixel-aligned on the same baseline) and ratchet-out with forwards.

4. Keep it cheap & Fallbacks
- Animate only transform and opacity/filter on composited elements; never mutate layout geometry inside rAF. Sync refs via useEffect rather than render-time writes. Clear hold/blocked timers and cancel rAF on unmount, blur, visibilitychange, or pointercancel.
- Under prefers-reduced-motion: reduce, disable spring overshoot, grab squeeze, shake, and digit roll blur/keyframes while keeping instant numeric stepping, hold-to-repeat, Home/End, and drag stepping.

5. Check
- Visuals match the dark minimalist monochrome tactile aesthetic: recessed #0C0C0C track, elevated #242424→#2A2A2A(hover)→#2E2E2E(drag) thumb with subtle top catchlight and directional micro grip notches, crisp boundary recoil ring/brightening at 0 and 12, cursor-default at limits, zero red/blue flashes.
- Grabbing the thumb squeezes smoothly to 0.96 and springs back on release; dragging into 0 or 12 fires one clean recoil and doubles wall resistance without continuous jitter; holding ± survives slight pointer drift via pointer capture; focused wheel stepping blocks page scroll; Arrow/Home/End keys and double-clicking all step smoothly.`,
  code: `"use client";

// Required CSS keyframes (add to globals.css):
// @keyframes ratchet-in {
//   from { opacity: 0; transform: translateY(var(--ry, 72%)) scale(0.92); filter: blur(2.5px); }
//   to   { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
// }
// @keyframes ratchet-out {
//   from { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
//   to   { opacity: 0; transform: translateY(var(--ry, -72%)) scale(0.92); filter: blur(2.5px); }
// }

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

interface TactileStepperProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  stiffness?: number;
  resistance?: number;
  rate?: number;
  onChange?: (next: number) => void;
}

function capturePointer(el: HTMLElement, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {}
}

function releasePointer(el: HTMLElement, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  } catch {}
}

function RollingDigit({
  digit,
  dir,
  durationMs,
  delayMs,
}: {
  digit: string;
  dir: 1 | -1;
  durationMs: number;
  delayMs: number;
}) {
  const [roll, setRoll] = useState<{
    digit: string;
    previous: string | null;
    dir: 1 | -1;
    v: number;
  }>({ digit, previous: null, dir, v: 0 });

  if (roll.digit !== digit) {
    setRoll({ digit, previous: roll.digit, dir, v: roll.v + 1 });
  }

  const ease = \`cubic-bezier(0.22, 1, 0.36, 1) \${delayMs}ms\`;

  return (
    <span
      className="relative inline-flex h-[30px] w-[14px] shrink-0 items-center justify-center overflow-hidden text-[21px] font-medium leading-none tracking-[-0.025em] text-[#FAFAFA] tabular-nums"
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {roll.previous !== null ? (
        <span
          key={\`o-\${roll.v}\`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center leading-none text-[#FAFAFA] motion-reduce:hidden"
          style={
            {
              "--ry": roll.dir === 1 ? "-72%" : "72%",
              animation: \`ratchet-out \${durationMs}ms \${ease} forwards\`,
            } as React.CSSProperties
          }
        >
          {roll.previous}
        </span>
      ) : null}
      <span
        key={\`i-\${roll.v}\`}
        className="flex h-full w-full items-center justify-center leading-none text-[#FAFAFA] motion-reduce:animate-none"
        style={
          roll.v > 0
            ? ({
                "--ry": roll.dir === 1 ? "72%" : "-72%",
                animation: \`ratchet-in \${durationMs}ms \${ease} backwards\`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {roll.digit}
      </span>
    </span>
  );
}

export function TactileNumberStepper({
  value: controlledValue,
  defaultValue = 5,
  min = 0,
  max = 12,
  stiffness = 300,
  resistance = 1.0,
  rate = 1.0,
  onChange,
}: TactileStepperProps) {
  const [internal, setInternal] = useState(defaultValue);
  const value = controlledValue ?? internal;
  const [lastDir, setLastDir] = useState<1 | -1>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [isThumbHovered, setIsThumbHovered] = useState(false);
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const minusRef = useRef<HTMLButtonElement | null>(null);
  const plusRef = useRef<HTMLButtonElement | null>(null);
  const valueRef = useRef(value);
  const paramsRef = useRef({ stiffness, resistance, rate });
  const heldSideRef = useRef<-1 | 0 | 1>(0);
  const holdTimerRef = useRef<number | null>(null);
  const blockedTimerRef = useRef<number | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const phys = useRef({
    dragging: false,
    startX: 0,
    rawDx: 0,
    thumbX: 0,
    thumbVel: 0,
    targetThumbX: 0,
    shellX: 0,
    shellVel: 0,
    targetShellX: 0,
    tickScale: 1,
    tickVel: 0,
    targetScale: 1,
    shakeTime: -1,
    shakeDir: 1 as 1 | -1,
    hitWallDir: 0 as -1 | 0 | 1,
    lastRatchetTs: 0,
  });

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    paramsRef.current = { stiffness, resistance, rate };
  }, [stiffness, resistance, rate]);

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = Math.max(-1, Math.min(1, pullPx / 28));
    const rp = Math.max(0, norm);
    const lp = Math.max(0, -norm);
    if (shellRef.current) shellRef.current.style.transform = \`translate3d(\${shellTotalX.toFixed(2)}px, 0, 0)\`;
    if (minusRef.current) {
      minusRef.current.style.opacity = (1 - rp * 0.45).toFixed(3);
      minusRef.current.style.transform = \`translate3d(\${(-lp * 1.8).toFixed(2)}px, 0, 0) scale(\${(1 - lp * 0.08).toFixed(3)})\`;
    }
    if (plusRef.current) {
      plusRef.current.style.opacity = (1 - lp * 0.45).toFixed(3);
      plusRef.current.style.transform = \`translate3d(\${(rp * 1.8).toFixed(2)}px, 0, 0) scale(\${(1 - rp * 0.08).toFixed(3)})\`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.transform = \`translate3d(\${pullPx.toFixed(2)}px, 0, 0) scale(\${scale.toFixed(4)})\`;
    }
  }, []);

  const triggerBoundaryRecoil = useCallback((dir: 1 | -1) => {
    setBlockedSide(dir);
    if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
    blockedTimerRef.current = window.setTimeout(() => setBlockedSide(0), 320);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      phys.current.shakeTime = 0;
      phys.current.shakeDir = dir;
      wakeRef.current();
    }
  }, []);

  const stepValue = useCallback(
    (dir: 1 | -1): boolean => {
      const next = valueRef.current + dir;
      if (next < min || next > max) {
        triggerBoundaryRecoil(dir);
        return false;
      }
      valueRef.current = next;
      setLastDir(dir);
      if (controlledValue === undefined) setInternal(next);
      onChange?.(next);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        phys.current.tickVel += phys.current.dragging ? 1.5 : 1.8;
        phys.current.shellVel += dir * 30;
        wakeRef.current();
      }
      return true;
    },
    [controlledValue, min, max, onChange, triggerBoundaryRecoil]
  );

  const jumpToValue = useCallback(
    (target: number) => {
      const clamped = Math.max(min, Math.min(max, target));
      if (clamped === valueRef.current) {
        triggerBoundaryRecoil(clamped >= max ? 1 : -1);
        return;
      }
      const dir: 1 | -1 = clamped > valueRef.current ? 1 : -1;
      valueRef.current = clamped;
      setLastDir(dir);
      if (controlledValue === undefined) setInternal(clamped);
      onChange?.(clamped);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        phys.current.tickVel += 1.8;
        phys.current.shellVel += dir * 26;
        wakeRef.current();
      }
    },
    [controlledValue, min, max, onChange, triggerBoundaryRecoil]
  );

  const clearHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const releaseHoldState = useCallback(() => {
    clearHold();
    if (heldSideRef.current === 0) return;
    heldSideRef.current = 0;
    setPressedSide(0);
    phys.current.targetShellX = 0;
    phys.current.targetThumbX = 0;
    wakeRef.current();
  }, [clearHold]);

  useEffect(() => {
    const onBlur = () => releaseHoldState();
    const onVis = () => {
      if (document.hidden) releaseHoldState();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVis);
      clearHold();
      heldSideRef.current = 0;
      if (blockedTimerRef.current) window.clearTimeout(blockedTimerRef.current);
    };
  }, [clearHold, releaseHoldState]);

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      const active = document.activeElement;
      if (!active || !el.contains(active)) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      if (Math.abs(d) < 2) return;
      e.preventDefault();
      stepValue(d > 0 ? 1 : -1);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [stepValue]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      const { stiffness: k, resistance: res, rate: spd } = paramsRef.current;
      const damp = 2 * Math.sqrt(k) * (0.58 + ((k - 140) / 320) * 0.2);

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        p.thumbX = p.thumbVel = p.shellX = p.shellVel = p.tickVel = 0;
        p.tickScale = 1;
        p.shakeTime = -1;
        const absDx = Math.abs(p.rawDx);
        if (p.dragging && absDx > 10) {
          const dir: 1 | -1 = p.rawDx > 0 ? 1 : -1;
          if (p.hitWallDir !== dir) {
            const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
            if (now - p.lastRatchetTs >= interval) {
              p.lastRatchetTs = now;
              if (!stepValue(dir)) p.hitWallDir = dir;
            }
          }
        }
        syncVisuals(0, 1, 0);
        if (p.dragging) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      if (p.dragging) {
        const absDx = Math.abs(p.rawDx);
        const dir: 1 | -1 = p.rawDx >= 0 ? 1 : -1;
        if (p.hitWallDir !== 0 && p.hitWallDir !== dir) p.hitWallDir = 0;
        const pullingIntoWall =
          (p.rawDx > 0 && valueRef.current >= max) ||
          (p.rawDx < 0 && valueRef.current <= min);
        const maxPull = pullingIntoWall ? 13 : 28;
        const resDiv = (pullingIntoWall ? 64 : 32) * res;
        const rubber = (Math.sign(p.rawDx) * maxPull * absDx) / (absDx + resDiv);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;
        if (absDx > 10 && p.hitWallDir !== dir) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / spd;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            if (!stepValue(dir)) p.hitWallDir = dir;
          }
        }
      } else {
        p.thumbVel += ((p.targetThumbX - p.thumbX) * k - p.thumbVel * damp) * dt;
        p.thumbX += p.thumbVel * dt;
      }

      const sk = k * 0.9;
      p.shellVel += ((p.targetShellX - p.shellX) * sk - p.shellVel * 2 * Math.sqrt(sk) * 0.78) * dt;
      p.shellX += p.shellVel * dt;
      p.tickVel += ((p.targetScale - p.tickScale) * (360 + k * 0.6) - p.tickVel * 28) * dt;
      p.tickScale += p.tickVel * dt;

      let shake = 0;
      if (p.shakeTime >= 0) {
        p.shakeTime += dt;
        if (p.shakeTime > 0.34) p.shakeTime = -1;
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 5 * p.shakeDir;
      }

      const td = !p.dragging && Math.abs(p.thumbX - p.targetThumbX) < 0.02 && Math.abs(p.thumbVel) < 0.1;
      const sd = Math.abs(p.shellX - p.targetShellX) < 0.02 && Math.abs(p.shellVel) < 0.1;
      const kd = Math.abs(p.tickScale - p.targetScale) < 0.001 && Math.abs(p.tickVel) < 0.01;
      if (td) { p.thumbX = p.targetThumbX; p.thumbVel = 0; }
      if (sd) { p.shellX = p.targetShellX; p.shellVel = 0; }
      if (kd) { p.tickScale = p.targetScale; p.tickVel = 0; }

      syncVisuals(p.thumbX, p.tickScale, p.shellX + shake);
      if (!td || !sd || !kd || p.dragging || p.shakeTime >= 0) rafId = requestAnimationFrame(tick);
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
  }, [max, min, stepValue, syncVisuals]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    releasePointer(e.currentTarget, e.pointerId);
    Object.assign(phys.current, {
      dragging: false,
      rawDx: 0,
      targetThumbX: 0,
      targetShellX: 0,
      targetScale: 1,
      hitWallDir: 0,
    });
    setIsDragging(false);
    setDragDir(0);
    wakeRef.current();
  };

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));

  const renderBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const atLimit = side === -1 ? value <= min : value >= max;
    const blocked = blockedSide === side;
    const active = !atLimit && (dragDir === side || pressedSide === side);

    const color = blocked
      ? "text-white/80"
      : active
        ? "text-white"
        : atLimit
          ? "text-white/[0.22]"
          : "text-white/55 [@media(hover:hover)]:hover:text-white/90";

    const surface = blocked
      ? "bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
      : atLimit
        ? ""
        : pressedSide === side
          ? "bg-white/[0.07]"
          : "[@media(hover:hover)]:hover:bg-white/[0.04]";

    const releaseSide = (e?: React.PointerEvent<HTMLButtonElement>) => {
      if (e) releasePointer(e.currentTarget, e.pointerId);
      if (heldSideRef.current !== side) return;
      heldSideRef.current = 0;
      clearHold();
      setPressedSide(0);
      phys.current.targetShellX = 0;
      phys.current.targetThumbX = 0;
      wakeRef.current();
    };

    return (
      <button
        key={side}
        ref={side === -1 ? minusRef : plusRef}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        aria-disabled={atLimit ? true : undefined}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          capturePointer(e.currentTarget, e.pointerId);
          heldSideRef.current = side;
          setPressedSide(side);
          const stepped = stepValue(side);
          clearHold();
          if (!stepped) {
            phys.current.targetShellX = 0;
            phys.current.targetThumbX = 0;
            return;
          }
          phys.current.targetShellX = side * 2.2;
          phys.current.targetThumbX = side * 1.4;
          let c = 0;
          const nextStep = () => {
            c += 1;
            holdTimerRef.current = window.setTimeout(() => {
              if (stepValue(side)) nextStep();
              else clearHold();
            }, Math.max(58, 170 - c * 14) / paramsRef.current.rate);
          };
          holdTimerRef.current = window.setTimeout(nextStep, 320);
        }}
        onPointerUp={(e) => releaseSide(e)}
        onPointerCancel={(e) => releaseSide(e)}
        onLostPointerCapture={() => releaseSide()}
        onPointerLeave={(e) => {
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) return;
          } catch {}
          releaseSide();
        }}
        onBlur={() => releaseSide()}
        className={\`relative z-10 inline-flex h-[44px] w-[52px] items-center justify-center rounded-full transition-[color,background-color,box-shadow] duration-150 \${
          atLimit ? "cursor-default" : "cursor-pointer"
        } \${surface} \${color}\`}
      >
        <Icon
          className={\`h-[17px] w-[17px] transition-transform duration-120 motion-reduce:transition-none \${
            blocked ? "scale-[0.86]" : pressedSide === side && !atLimit ? "scale-[0.88]" : ""
          }\`}
          strokeWidth={1.65}
          aria-hidden="true"
        />
      </button>
    );
  };

  const engaged = isDragging || dragDir !== 0;
  const thumbShadow = engaged
    ? "inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.09), 0 3px 8px rgba(0, 0, 0, 0.52)"
    : isThumbHovered
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.065), 0 2px 5px rgba(0, 0, 0, 0.45)"
      : "inset 0 1px 0 rgba(255, 255, 255, 0.09), inset 0 0 0 1px rgba(255, 255, 255, 0.045), 0 1px 3px rgba(0, 0, 0, 0.42)";

  const gripTone = (side: -1 | 1) => {
    if (dragDir === side) return "bg-white/45";
    if (dragDir === -side) return "bg-white/[0.10]";
    if (isDragging) return "bg-white/[0.32]";
    if (isThumbHovered) return "bg-white/[0.26]";
    return "bg-white/[0.15]";
  };

  return (
    <div
      ref={shellRef}
      tabIndex={0}
      role="spinbutton"
      aria-label="Tactile number stepper"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); stepValue(1); }
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); stepValue(-1); }
        else if (e.key === "Home") { e.preventDefault(); jumpToValue(min); }
        else if (e.key === "End") { e.preventDefault(); jumpToValue(max); }
      }}
      className="relative flex h-[52px] w-[208px] shrink-0 items-center justify-between rounded-full bg-[#0C0C0C] p-[4px] select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
      style={{
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.03), inset 0 1px 2px rgba(0, 0, 0, 0.55)",
      }}
    >
      {renderBtn(-1)}
      <div
        ref={thumbRef}
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") setIsThumbHovered(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") setIsThumbHovered(false);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          capturePointer(e.currentTarget, e.pointerId);
          setIsDragging(true);
          Object.assign(phys.current, {
            dragging: true,
            startX: e.clientX,
            rawDx: 0,
            targetScale: 0.96,
            hitWallDir: 0,
            lastRatchetTs: performance.now() - 160,
          });
          wakeRef.current();
        }}
        onPointerMove={(e) => {
          if (!phys.current.dragging) return;
          const dx = e.clientX - phys.current.startX;
          phys.current.rawDx = dx;
          setDragDir(Math.abs(dx) > 10 ? (dx > 0 ? 1 : -1) : 0);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => {
          jumpToValue(valueRef.current === defaultValue ? min : defaultValue);
        }}
        className={\`relative z-20 flex h-[44px] min-w-[70px] items-center justify-center rounded-full px-4 transition-[background-color,box-shadow] duration-150 \${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }\`}
        style={{
          touchAction: "none",
          backgroundColor: engaged ? "#2E2E2E" : isThumbHovered ? "#2A2A2A" : "#242424",
          boxShadow: thumbShadow,
        }}
      >
        <span
          aria-hidden="true"
          className={\`pointer-events-none absolute left-[8px] h-[10px] w-[1.5px] rounded-full transition-colors duration-150 \${gripTone(-1)}\`}
        />
        <div
          className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: \`\${digits.length * 14}px\` }}
        >
          {digits.map((ch, idx) => (
            <RollingDigit
              key={\`p-\${digits.length - 1 - idx}\`}
              digit={ch}
              dir={lastDir}
              durationMs={rollMs}
              delayMs={(digits.length - 1 - idx) * 24}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className={\`pointer-events-none absolute right-[8px] h-[10px] w-[1.5px] rounded-full transition-colors duration-150 \${gripTone(1)}\`}
        />
      </div>
      {renderBtn(1)}
    </div>
  );
}`,
};
