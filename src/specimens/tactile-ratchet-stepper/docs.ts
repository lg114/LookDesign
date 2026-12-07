import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone minimalist monochrome tactile pill number stepper (default range 0–12, initial 5) with ±1 taps, accelerating hold-to-repeat, rubber-band horizontal drag scrubbing, 2nd-order damped spring snap-back, and per-digit vertical rolling transitions. Every token and constant below matches the live demo verbatim — adapt colors only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, icon library, existing form/slider/button primitives, theme tokens, and reduced-motion helper) and tell me briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact dark monochrome demo styling or adapt to my project's existing tokens, (b) min/max bounds and default value (default 0–12, initial 5), and (c) whether the stepper should be standalone or connected to an existing state/display. Wait for my go-ahead.

1. Geometry, Palette & Flat Monochrome States (strictly R = G = B, zero 3D bevels, zero red/blue flashes)
- Smooth flat pill track: 208×52px rounded-full (p-[4px], bg-[#0C0C0C], select-none), transition-shadow 200ms, focus-visible 2px outline-white/40 outline-offset-4. Hairline 1px ring via box-shadow: 0 0 0 1px rgba(255,255,255,0.08) idle, 0.14 while dragging/engaged, 0.22 for 320ms when blocked at min/max bounds. No inset shadows or drop shadows.
- ± buttons: 52×44px rounded-full with 17px stroke-1.65 Minus/Plus icons (lucide-react). Monochrome opacity hierarchy: text-white/45 idle (hover text-white/90 bg-white/[0.035]), text-white active/pressed/dragging (bg-white/[0.06]), text-white/[0.22] locked at min/max (no hover halo), and text-white/40 for 320ms when blocked at bounds.
- Flat smooth capsule thumb: h-[44px] min-w-[70px] px-4 rounded-full, touch-action: none, transition-[background-color,box-shadow] 150ms. Uniform neutral fill #1E1E1E idle → #262626 while dragging/engaged, with an even 1px hairline ring 0 0 0 1px rgba(255,255,255,0.07) idle → 0.14 engaged. No vertical gradient, no top specular inset highlight, no drop shadow.

2. Interaction, Timing & Physics (defaults: stiffness 300, resistance 1.0, rate 1.0)
- Run a demand-driven rAF simulation (stops when settled; dt clamped <= 0.032s). Support:
  - ±1 tap & hold-to-repeat: 320ms initial delay, subsequent intervals max(58, 170 - stepCount * 14) / rate ms, while leaning targetShellX = side * 2.2 and targetThumbX = side * 1.4.
  - Mouse wheel: axis = |deltaX| > |deltaY| ? deltaX : -deltaY, ignore |delta| < 2.
  - Keyboard: ArrowRight/ArrowUp (+1), ArrowLeft/ArrowDown (-1) on the single focusable pill track (tabIndex={0}, role="spinbutton"); keep ± buttons tabIndex={-1}.
  - Double-click on thumb: toggle between defaultValue (5) and min (0) with tickVel += 1.8.
- Horizontal drag scrubbing: call setPointerCapture on pointerdown and prime lastRatchetTs = now - 160ms. Map raw horizontal delta dx to rubber = sign(dx) * 28 * |dx| / (|dx| + 32 * resistance); smooth chase thumbX += (rubber - thumbX) * min(1, dt * 28); pull outer track 16% (targetShellX = rubber * 0.16). Beyond a 10px deadzone, step every (320 - min(1, (|dx| - 10) / 86)^1.3 * 255) / rate ms.
- Release & secondary impulses: snap thumb back via 2nd-order spring (ratio = 0.58 + ((k - 140) / 320) * 0.2, damping = 2 * sqrt(k) * ratio, settle < 0.02px & |vel| < 0.1); track spring shellK = 0.9 * k (damping ratio 0.78); each step adds shellVel += dir * 30 and thumb tickVel += 1.8 against (1 - tickScale) * (360 + 0.6 * k) - tickVel * 28.
- Glyph avoidance & boundary recoil: normalize pull norm = clamp(-1, 1, pullPx / 28); fade opposing ± opacity to 1 - pull * 0.45 while nudging active ± outward ±1.8px and scale 1 - pull * 0.08. On blocked step at min/max, shake track via sin(t * 48) * exp(-t * 12) * 5 * dir over 0.34s alongside the neutral 0.22 hairline rim pulse.

3. Digit Rolling Drum
- Render luminous white (#FAFAFA) digits right-to-left keyed by place value (ones=0, tens=1) inside 14×30px overflow-hidden slots (21px font-medium leading-none tracking-[-0.025em] tabular-nums). Animate digit wrapper width (digits.length * 14px) over 220ms cubic-bezier(0.22, 1, 0.36, 1) so 9 ↔ 10 expands seamlessly.
- Vertical mask: linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%). Track {digit, previous, dir, version} per slot with 24ms carry stagger and roll duration clamp(130, 320, round(360 - k * 0.52))ms cubic-bezier(0.22, 1, 0.36, 1): keyframes ratchet-in with fill-mode backwards (so finished digits release GPU compositing and stay pixel-aligned on the same baseline) and ratchet-out with forwards.

4. Keep it cheap & Fallbacks
- Animate only transform and opacity/filter on composited elements; never mutate layout geometry inside rAF. Clear hold/blocked timers and cancel rAF on unmount or pointercancel/blur.
- Under prefers-reduced-motion: reduce, disable spring overshoot, shake, and digit roll blur/keyframes while keeping instant numeric stepping, hold-to-repeat, and drag stepping.

5. Check
- Visuals match the flat monochrome studio aesthetic: #0C0C0C track, #1E1E1E→#262626 flat thumb, crisp 1px hairlines, zero 3D gradients/shadows, zero red/blue flashes.
- Tapping ±, holding to accelerate, wheeling, Arrow keys, double-clicking, and dragging outside the thumb all step smoothly and snap cleanly to center; 9 ↔ 10 widens smoothly with 24ms stagger; hitting 0 or 12 pulses the hairline rim neutrally and recoils cleanly.`,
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
  const prev = useRef({ digit, previous: null as string | null, dir, v: 0 });
  if (prev.current.digit !== digit) {
    prev.current = { digit, previous: prev.current.digit, dir, v: prev.current.v + 1 };
  }
  const s = prev.current;
  const ease = \`cubic-bezier(0.22, 1, 0.36, 1) \${delayMs}ms\`;

  return (
    <span
      className="relative inline-flex h-[30px] w-[14px] shrink-0 items-center justify-center overflow-hidden text-[21px] font-medium leading-none tracking-[-0.025em] text-[#FAFAFA] tabular-nums"
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      {s.previous !== null ? (
        <span
          key={\`o-\${s.v}\`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center leading-none text-[#FAFAFA] motion-reduce:hidden"
          style={{
            "--ry": s.dir === 1 ? "-72%" : "72%",
            animation: \`ratchet-out \${durationMs}ms \${ease} forwards\`,
          } as React.CSSProperties}
        >
          {s.previous}
        </span>
      ) : null}
      <span
        key={\`i-\${s.v}\`}
        className="flex h-full w-full items-center justify-center leading-none text-[#FAFAFA] motion-reduce:!animate-none"
        style={
          s.v > 0
            ? ({
                "--ry": s.dir === 1 ? "72%" : "-72%",
                animation: \`ratchet-in \${durationMs}ms \${ease} backwards\`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {s.digit}
      </span>
    </span>
  );
}

export function TactileStepper({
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
  const [pressedSide, setPressedSide] = useState<-1 | 0 | 1>(0);
  const [blockedSide, setBlockedSide] = useState<-1 | 0 | 1>(0);
  const [dragDir, setDragDir] = useState<-1 | 0 | 1>(0);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const minusRef = useRef<HTMLButtonElement | null>(null);
  const plusRef = useRef<HTMLButtonElement | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const holdTimer = useRef<number | null>(null);
  const blockedTimer = useRef<number | null>(null);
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
    shakeTime: -1,
    shakeDir: 1 as 1 | -1,
    lastRatchetTs: 0,
  });

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = Math.max(-1, Math.min(1, pullPx / 28));
    const rp = Math.max(0, norm);
    const lp = Math.max(0, -norm);
    if (shellRef.current) {
      shellRef.current.style.transform = \`translate3d(\${shellTotalX.toFixed(2)}px, 0, 0)\`;
    }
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

  const stepValue = useCallback(
    (dir: 1 | -1) => {
      const next = valueRef.current + dir;
      if (next < min || next > max) {
        setBlockedSide(dir);
        if (blockedTimer.current) window.clearTimeout(blockedTimer.current);
        blockedTimer.current = window.setTimeout(() => setBlockedSide(0), 320);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          phys.current.shakeTime = 0;
          phys.current.shakeDir = dir;
          wakeRef.current();
        }
        return;
      }
      valueRef.current = next;
      setLastDir(dir);
      if (controlledValue === undefined) setInternal(next);
      onChange?.(next);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        phys.current.tickVel += 1.8;
        phys.current.shellVel += dir * 30;
        wakeRef.current();
      }
    },
    [controlledValue, max, min, onChange]
  );

  const clearHold = useCallback(() => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      clearHold();
      if (blockedTimer.current) window.clearTimeout(blockedTimer.current);
    },
    [clearHold]
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reduced()) {
        p.thumbX = p.thumbVel = p.shellX = p.shellVel = p.tickVel = 0;
        p.tickScale = 1;
        p.shakeTime = -1;
        const absDx = Math.abs(p.rawDx);
        if (p.dragging && absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / rate;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            stepValue(p.rawDx > 0 ? 1 : -1);
          }
        }
        syncVisuals(0, 1, 0);
        if (p.dragging) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      const damp = 2 * Math.sqrt(stiffness) * (0.58 + ((stiffness - 140) / 320) * 0.2);
      if (p.dragging) {
        const absDx = Math.abs(p.rawDx);
        const rubber = (Math.sign(p.rawDx) * 28 * absDx) / (absDx + 32 * resistance);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;
        if (absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / rate;
          if (now - p.lastRatchetTs >= interval) {
            p.lastRatchetTs = now;
            stepValue(p.rawDx > 0 ? 1 : -1);
          }
        }
      } else {
        p.thumbVel += ((p.targetThumbX - p.thumbX) * stiffness - p.thumbVel * damp) * dt;
        p.thumbX += p.thumbVel * dt;
      }

      const sk = stiffness * 0.9;
      p.shellVel += ((p.targetShellX - p.shellX) * sk - p.shellVel * 2 * Math.sqrt(sk) * 0.78) * dt;
      p.shellX += p.shellVel * dt;
      p.tickVel += ((1 - p.tickScale) * (360 + stiffness * 0.6) - p.tickVel * 28) * dt;
      p.tickScale += p.tickVel * dt;

      let shake = 0;
      if (p.shakeTime >= 0) {
        p.shakeTime += dt;
        if (p.shakeTime > 0.34) p.shakeTime = -1;
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 5 * p.shakeDir;
      }

      const settled =
        !p.dragging &&
        p.shakeTime < 0 &&
        Math.abs(p.thumbX - p.targetThumbX) < 0.02 &&
        Math.abs(p.thumbVel) < 0.1 &&
        Math.abs(p.shellX - p.targetShellX) < 0.02 &&
        Math.abs(p.shellVel) < 0.1 &&
        Math.abs(p.tickScale - 1) < 0.001 &&
        Math.abs(p.tickVel) < 0.01;

      if (settled) {
        p.thumbX = p.targetThumbX;
        p.shellX = p.targetShellX;
        p.tickScale = 1;
        p.thumbVel = p.shellVel = p.tickVel = 0;
      }
      syncVisuals(p.thumbX, p.tickScale, p.shellX + shake);
      if (!settled) rafId = requestAnimationFrame(tick);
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
  }, [rate, resistance, stepValue, stiffness, syncVisuals]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    setIsDragging(false);
    setDragDir(0);
    wakeRef.current();
  };

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));

  const renderBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const atLimit = side === -1 ? value <= min : value >= max;
    const color =
      blockedSide === side
        ? "text-white/40"
        : dragDir === side || pressedSide === side
          ? "text-white"
          : atLimit
            ? "text-white/[0.22]"
            : "text-white/45 hover:text-white/90";

    return (
      <button
        key={side}
        ref={side === -1 ? minusRef : plusRef}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        onPointerDown={() => {
          setPressedSide(side);
          phys.current.targetShellX = side * 2.2;
          phys.current.targetThumbX = side * 1.4;
          stepValue(side);
          clearHold();
          let c = 0;
          const nextStep = () => {
            c += 1;
            holdTimer.current = window.setTimeout(() => {
              stepValue(side);
              nextStep();
            }, Math.max(58, 170 - c * 14) / rate);
          };
          holdTimer.current = window.setTimeout(nextStep, 320);
        }}
        onPointerUp={() => { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); }}
        onPointerLeave={() => { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); }}
        onPointerCancel={() => { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); }}
        className={\`relative z-10 inline-flex h-[44px] w-[52px] cursor-pointer items-center justify-center rounded-full transition-colors duration-150 \${atLimit ? "" : pressedSide === side ? "bg-white/[0.06]" : "hover:bg-white/[0.035]"} \${color}\`}
      >
        <Icon className="h-[17px] w-[17px]" strokeWidth={1.65} aria-hidden="true" />
      </button>
    );
  };

  const engaged = isDragging || dragDir !== 0;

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
      }}
      onWheel={(e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
        if (Math.abs(d) >= 2) stepValue(d > 0 ? 1 : -1);
      }}
      className="relative flex h-[52px] w-[208px] shrink-0 items-center justify-between rounded-full bg-[#0C0C0C] p-[4px] select-none transition-shadow duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
      style={{
        boxShadow:
          blockedSide !== 0
            ? "0 0 0 1px rgba(255, 255, 255, 0.22)"
            : engaged
              ? "0 0 0 1px rgba(255, 255, 255, 0.14)"
              : "0 0 0 1px rgba(255, 255, 255, 0.08)",
      }}
    >
      {renderBtn(-1)}
      <div
        ref={thumbRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsDragging(true);
          Object.assign(phys.current, { dragging: true, startX: e.clientX, rawDx: 0, lastRatchetTs: performance.now() - 160 });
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
          const next = valueRef.current === defaultValue ? min : defaultValue;
          setLastDir(next >= valueRef.current ? 1 : -1);
          valueRef.current = next;
          if (controlledValue === undefined) setInternal(next);
          onChange?.(next);
          if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            phys.current.tickVel += 1.8;
            wakeRef.current();
          }
        }}
        className={\`relative z-20 flex h-[44px] min-w-[70px] items-center justify-center rounded-full px-4 transition-[background-color,box-shadow] duration-150 \${isDragging ? "cursor-grabbing" : "cursor-grab"}\`}
        style={{
          touchAction: "none",
          backgroundColor: engaged ? "#262626" : "#1E1E1E",
          boxShadow: engaged
            ? "0 0 0 1px rgba(255, 255, 255, 0.14)"
            : "0 0 0 1px rgba(255, 255, 255, 0.07)",
        }}
      >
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
      </div>
      {renderBtn(1)}
    </div>
  );
}`,
  skillMd: `# Tactile Number Stepper

## When to Use
- Any dark-mode numeric input, quantity selector, quota picker, or compact studio control needing crisp \`±1\` taps and fluid horizontal scrubbing with flat monochrome restraint.

## Visual & Material Tokens
- **Flat Neutral Palette (\`R = G = B\`, Zero Red/Blue)**: Outer pill track \`208×52px\` \`rounded-full p-[4px] bg-[#0C0C0C]\` with an even \`1px\` ring (\`0 0 0 1px rgba(255,255,255,0.08)\` idle, \`0.14\` engaged, \`0.22\` on boundary recoil) and \`focus-visible:outline-white/40\`.
- **± Buttons**: \`52×44px\` \`rounded-full\` with \`17×17px\` \`strokeWidth={1.65}\` icons using opacity hierarchy: \`text-white/45\` idle (\`hover:text-white/90 hover:bg-white/[0.035]\`), \`text-white\` active/dragging (\`bg-white/[0.06]\`), \`text-white/[0.22]\` at min/max (no hover halo), \`text-white/40\` during boundary recoil.
- **Flat Smooth Capsule Thumb**: \`h-[44px] min-w-[70px] px-4 rounded-full\` (\`touch-action: none\`), uniform \`#1E1E1E\` idle → \`#262626\` engaged with \`0 0 0 1px rgba(255,255,255,0.07)\` → \`0.14\` (no vertical gradient, no top specular inset, no drop shadow).
- **Typography**: Luminous white \`#FAFAFA\` \`tabular-nums\` (\`21px font-medium leading-none tracking-[-0.025em]\`) in \`14×30px\` slots with \`ratchet-in ... backwards\` (releases GPU compositing when settled); digit wrapper eases \`digits.length * 14px\` over \`220ms cubic-bezier(0.22, 1, 0.36, 1)\`.

## Physics & Rolling Number Grammar
- **Rubber-band Drag**: Capture pointer on \`pointerdown\`, prime \`lastRatchetTs = now - 160\`, clamp \`dt <= 0.032s\`, map \`dx\` via \`rubber = sign(dx) * 28 * |dx| / (|dx| + 32 * resistance)\` with fast chase (\`dt * 28\`) and \`16%\` coupled track pull. Beyond \`10px\` deadzone, step every \`(320 - min(1, (|dx| - 10) / 86)^1.3 * 255) / rate\` ms.
- **Spring Snap-back & Boundary Recoil**: 2nd-order thumb spring (\`stiffness = 300\`, \`ratio = 0.58 + ((k - 140) / 320) * 0.2\`), track spring \`0.9 * k\` (\`ratio = 0.78\`), step impulses (\`shellVel += dir * 30\`, \`tickVel += 1.8\`), glyph avoidance (\`pullPx / 28\`, opposing opacity \`1 - pull * 0.45\`, active nudge \`±1.8px\` & \`scale(1 - pull * 0.08)\`), and neutral boundary shake \`sin(t * 48) * exp(-t * 12) * 5 * dir\` over \`0.34s\`.`,
};
