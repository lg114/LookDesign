import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone tactile pill number stepper (default range 0–14, initial 5) with ±1 taps, accelerating hold-to-repeat, rubber-band horizontal drag scrubbing, 2nd-order damped spring snap-back, and per-digit vertical rolling transitions. Every value below comes from the working demo and is a sensible default, not a rigid lock — match my project's theme and controls where they already exist.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, icon library, existing form/slider/button primitives, theme tokens, and reduced-motion helper) and tell me briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which existing numeric inputs to upgrade vs keeping standalone, (b) min/max bounds and default value, and (c) whether the stepper should update a companion display (e.g., goal ring, total, or counter). Wait for my go-ahead.

1. Geometry, Theme & States
- Apple Light Mode surface defaults (adapt to host surface if dark): grouped canvas #F2F2F7, card surface #FFFFFF, secondary ink #8E8E93; keep the stepper self-contained so it drops cleanly into any layout.
- Pill track: 166×46px rounded-full (p-[3px], bg-[rgba(118,118,128,0.12)]), scaling proportionally in compact (92×28px) or medium (126×36px) slots; focus-visible 2px #007AFF outline.
- ± buttons: 42×40px rounded-full with 16px stroke-2 icons — #000000 default, #C7C7CC disabled at bounds, #007AFF active/dragging, #FF3B30 320ms flash when blocked at bounds, hover bg-black/[0.035], pressed bg-black/[0.06].
- Elevated white thumb: min-w-[58px] h-[40px] px-3.5 rounded-full bg-white, touch-action: none, triple shadow idle (0 3px 8px rgba(0,0,0,0.12), 0 3px 1px rgba(0,0,0,0.04), 0 0 0 0.5px rgba(0,0,0,0.04)), deepening on drag (0 6px 16px rgba(0,0,0,0.14) + subtle layers).

2. Interaction, Timing & Physics (defaults: stiffness 300, resistance 1.0, rate 1.0)
- Run a rAF simulation with dt clamped <= 0.032s. Support ±1 tap, hold-to-repeat (320ms initial delay, next interval max(58, 170 - stepCount * 14) / rate ms, while leaning thumb ±1.4px and track ±2.2px), mouse wheel (axis |dx|>|dy|?dx:-dy, ignore |delta| < 2), Arrow keys, and double-click toggle (3 ↔ 0).
- Horizontal drag: call setPointerCapture on pointerdown and prime lastRatchetTs = now - 160ms. Map pointer delta dx to rubber = sign(dx) * 26 * |dx| / (|dx| + 26 * resistance * 1.15); smooth chase thumbX += (rubber - thumbX) * min(1, dt * 28); pull outer track 16% (targetShellX = rubber * 0.16). Beyond a 10px deadzone, step every (320 - min(1, (|dx| - 10) / 86)^1.3 * 255) / rate ms.
- Release & secondary impulses: snap thumb back via 2nd-order spring (ratio = 0.58 + ((k - 140) / 320) * 0.2, damping = 2 * sqrt(k) * ratio, settle < 0.03px); track spring shellK = 0.9 * k (damping ratio 0.78, settle < 0.02px). Each step adds shellVel += dir * 30 and thumb tickVel += 1.8 against spring (1 - scale) * (360 + 0.6 * k) - tickVel * 28.
- Glyph avoidance & bounds: fade inactive opposing ± opacity to 1 - pull * 0.65 while nudging active ± outward ±1.5px and scale 1 - pull * 0.08. On blocked step at min/max, shake track via sin(t * 48) * exp(-t * 12) * 4.5 * dir over 0.34s.
- Autonomous showcase (when idle in preview): smoothly run a 4400ms cycle and yield permanently on the user's first pointer/key/wheel interaction.

3. Digit Rolling Drum
- Render digits right-to-left keyed by place value (ones=0, tens=1) inside 12×28px overflow-hidden slots (19px font-semibold tracking-[-0.025em] tabular-nums). Animate container width (count * 12px) over 220ms cubic-bezier(0.22, 1, 0.36, 1) so 9 ↔ 10 expands seamlessly.
- Vertical mask: linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%). Track {current, previous, dir, version} per slot with 24ms carry stagger and roll duration clamp(130, 320, round(360 - k * 0.52))ms cubic-bezier(0.22, 1, 0.36, 1): dir=1 enters translateY(72%→0%) & exits 0%→-72%; dir=-1 swaps signs, with opacity 0↔1, scale 0.92↔1, and blur 2.5px↔0.

4. Keep it cheap & Fallbacks
- Animate only transform and opacity/filter on composited elements; never mutate layout geometry inside rAF. Clear all hold/blocked timers and cancel rAF on unmount or pointercancel/blur.
- Expose role="spinbutton" with aria-valuemin, aria-valuemax, aria-valuenow. Keep the pill as the single focusable tab stop: Arrow keys step the value, while the ± buttons stay pointer affordances (tabIndex = -1) so keyboard users never tab through redundant duplicate controls. Under prefers-reduced-motion: reduce, disable auto-play, blur, and spring overshoot while keeping instant numeric steps and ± bounds.

5. Check
- Tapping ±, holding to accelerate, wheeling, Arrow keys, and dragging far outside the 58px thumb all step cleanly and snap smoothly to center.
- 9 ↔ 10 rolls tens/ones with staggered 24ms timing and smooth width breathing without clipping; hitting 0 or 14 flashes #D70015 and shakes gently.
- Zero active timers/rAF work after unmount, single-tab-stop Arrow-key stepping on the pill (the ± buttons are intentionally not tab stops), and crisp behavior with reduced motion on.`,
  code: `// Required CSS keyframes (add to globals.css):
// @keyframes ratchet-in {
//   from { opacity: 0; transform: translateY(var(--ry, 72%)) scale(0.92); filter: blur(2.5px); }
//   to   { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
// }
// @keyframes ratchet-out {
//   from { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
//   to   { opacity: 0; transform: translateY(var(--ry, -72%)) scale(0.92); filter: blur(2.5px); }
// }

"use client";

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

function RollingDigit({ digit, dir, durationMs, delayMs }: { digit: string; dir: 1 | -1; durationMs: number; delayMs: number }) {
  const prev = useRef({ digit, previous: null as string | null, dir, v: 0 });
  if (prev.current.digit !== digit) prev.current = { digit, previous: prev.current.digit, dir, v: prev.current.v + 1 };
  const s = prev.current;
  const ease = \`cubic-bezier(0.22, 1, 0.36, 1) \${delayMs}ms\`;

  return (
    <span
      className="relative inline-flex h-[28px] w-[12px] shrink-0 items-center justify-center overflow-hidden text-[19px] font-semibold tracking-[-0.025em] text-[#111111] tabular-nums"
      style={{ maskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)" }}
    >
      {s.previous !== null ? (
        <span key={\`o-\${s.v}\`} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center motion-reduce:hidden" style={{ "--ry": s.dir === 1 ? "-72%" : "72%", animation: \`ratchet-out \${durationMs}ms \${ease} forwards\` } as React.CSSProperties}>
          {s.previous}
        </span>
      ) : null}
      <span key={\`i-\${s.v}\`} className="flex h-full w-full items-center justify-center" style={s.v > 0 ? ({ "--ry": s.dir === 1 ? "72%" : "-72%", animation: \`ratchet-in \${durationMs}ms \${ease} both\` } as React.CSSProperties) : undefined}>
        {s.digit}
      </span>
    </span>
  );
}

export function TactileStepper({
  value: controlledValue,
  defaultValue = 0,
  min = 0,
  max = 8,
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
    dragging: false, startX: 0, rawDx: 0,
    thumbX: 0, thumbVel: 0, targetThumbX: 0,
    shellX: 0, shellVel: 0, targetShellX: 0,
    tickScale: 1, tickVel: 0, shakeTime: -1, shakeDir: 1 as 1 | -1, lastRatchetTs: 0,
  });

  const syncVisuals = useCallback((pullPx: number, scale = 1, shellTotalX = 0) => {
    const norm = Math.max(-1, Math.min(1, pullPx / 26));
    const rp = Math.max(0, norm), lp = Math.max(0, -norm);
    if (shellRef.current) shellRef.current.style.transform = \`translate3d(\${shellTotalX.toFixed(2)}px, 0, 0)\`;
    if (minusRef.current) { minusRef.current.style.opacity = (1 - rp * 0.65).toFixed(3); minusRef.current.style.transform = \`translate3d(\${(-lp * 1.5).toFixed(2)}px, 0, 0) scale(\${(1 - lp * 0.08).toFixed(3)})\`; }
    if (plusRef.current) { plusRef.current.style.opacity = (1 - lp * 0.65).toFixed(3); plusRef.current.style.transform = \`translate3d(\${(rp * 1.5).toFixed(2)}px, 0, 0) scale(\${(1 - rp * 0.08).toFixed(3)})\`; }
    if (thumbRef.current) thumbRef.current.style.transform = \`translate3d(\${pullPx.toFixed(2)}px, 0, 0) scale(\${scale.toFixed(4)})\`;
  }, []);

  const stepValue = useCallback((dir: 1 | -1) => {
    const next = valueRef.current + dir;
    if (next < min || next > max) {
      setBlockedSide(dir);
      if (blockedTimer.current) window.clearTimeout(blockedTimer.current);
      blockedTimer.current = window.setTimeout(() => setBlockedSide(0), 320);
      phys.current.shakeTime = 0;
      phys.current.shakeDir = dir;
      wakeRef.current();
      return;
    }
    valueRef.current = next;
    setLastDir(dir);
    if (controlledValue === undefined) setInternal(next);
    onChange?.(next);
    phys.current.tickVel += 1.8;
    phys.current.shellVel += dir * 30;
    wakeRef.current();
  }, [controlledValue, max, min, onChange]);

  const clearHold = useCallback(() => {
    if (holdTimer.current !== null) { window.clearTimeout(holdTimer.current); holdTimer.current = null; }
  }, []);

  useEffect(() => () => {
    clearHold();
    if (blockedTimer.current) window.clearTimeout(blockedTimer.current);
  }, [clearHold]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (reduced()) {
        p.thumbX = p.thumbVel = p.shellX = p.shellVel = p.tickVel = 0; p.tickScale = 1; p.shakeTime = -1;
        const absDx = Math.abs(p.rawDx);
        if (p.dragging && absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / rate;
          if (now - p.lastRatchetTs >= interval) { p.lastRatchetTs = now; stepValue(p.rawDx > 0 ? 1 : -1); }
        }
        syncVisuals(0, 1, 0);
        if (p.dragging) rafId = requestAnimationFrame(tick); else lastTs = 0;
        return;
      }

      const damp = 2 * Math.sqrt(stiffness) * (0.58 + ((stiffness - 140) / 320) * 0.2);
      if (p.dragging) {
        const absDx = Math.abs(p.rawDx);
        const rubber = (Math.sign(p.rawDx) * 26 * absDx) / (absDx + 29.9 * resistance);
        p.targetThumbX = rubber;
        p.targetShellX = rubber * 0.16;
        p.thumbX += (p.targetThumbX - p.thumbX) * Math.min(1, dt * 28);
        p.thumbVel = 0;
        if (absDx > 10) {
          const interval = (320 - Math.pow(Math.min(1, (absDx - 10) / 86), 1.3) * 255) / rate;
          if (now - p.lastRatchetTs >= interval) { p.lastRatchetTs = now; stepValue(p.rawDx > 0 ? 1 : -1); }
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
        else shake = Math.sin(p.shakeTime * 48) * Math.exp(-p.shakeTime * 12) * 4.5 * p.shakeDir;
      }

      const settled = !p.dragging && p.shakeTime < 0
        && Math.abs(p.thumbX - p.targetThumbX) < 0.02 && Math.abs(p.thumbVel) < 0.1
        && Math.abs(p.shellX - p.targetShellX) < 0.02 && Math.abs(p.shellVel) < 0.1
        && Math.abs(p.tickScale - 1) < 0.001 && Math.abs(p.tickVel) < 0.01;
      if (settled) { p.thumbX = p.targetThumbX; p.shellX = p.targetShellX; p.tickScale = 1; p.thumbVel = p.shellVel = p.tickVel = 0; }
      syncVisuals(p.thumbX, p.tickScale, p.shellX + shake);
      if (!settled) rafId = requestAnimationFrame(tick); else lastTs = 0;
    };

    wakeRef.current = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { wakeRef.current = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [rate, resistance, stepValue, stiffness, syncVisuals]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!phys.current.dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    Object.assign(phys.current, { dragging: false, rawDx: 0, targetThumbX: 0, targetShellX: 0 });
    setIsDragging(false); setDragDir(0); wakeRef.current();
  };

  const digits = String(value).split("");
  const rollMs = Math.round(Math.max(130, Math.min(320, 360 - stiffness * 0.52)));

  const renderBtn = (side: -1 | 1) => {
    const Icon = side === -1 ? Minus : Plus;
    const atLimit = side === -1 ? value <= min : value >= max;
    const color = blockedSide === side ? "text-[#FF3B30]" : dragDir === side || pressedSide === side ? "text-[#007AFF]" : atLimit ? "text-[#C7C7CC]" : "text-[#111111]";
    return (
      <button
        key={side}
        ref={side === -1 ? minusRef : plusRef}
        type="button"
        tabIndex={-1}
        aria-label={side === -1 ? "Decrease" : "Increase"}
        onPointerDown={() => {
          setPressedSide(side);
          phys.current.targetShellX = side * 2.2; phys.current.targetThumbX = side * 1.4;
          stepValue(side); clearHold();
          let c = 0;
          const nextStep = () => { c += 1; holdTimer.current = window.setTimeout(() => { stepValue(side); nextStep(); }, Math.max(58, 170 - c * 14) / rate); };
          holdTimer.current = window.setTimeout(nextStep, 320);
        }}
        onPointerUp={() => { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); }}
        onPointerLeave={() => { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); }}
        onPointerCancel={() => { clearHold(); setPressedSide(0); phys.current.targetShellX = 0; phys.current.targetThumbX = 0; wakeRef.current(); }}
        className={\`relative z-10 inline-flex h-[40px] w-[42px] cursor-pointer items-center justify-center rounded-full transition-colors duration-150 \${pressedSide === side ? "bg-black/[0.06]" : "hover:bg-black/[0.035]"} \${color}\`}
      >
        <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
    );
  };

  return (
    <div
      ref={shellRef}
      tabIndex={0}
      role="spinbutton"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); stepValue(1); }
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); stepValue(-1); }
      }}
      onWheel={(e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY; if (Math.abs(d) >= 2) stepValue(d > 0 ? 1 : -1); }}
      className="relative flex h-[46px] w-[166px] shrink-0 items-center justify-between rounded-full bg-[rgba(118,118,128,0.12)] p-[3px] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF]"
    >
      {renderBtn(-1)}
      <div
        ref={thumbRef}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setIsDragging(true); Object.assign(phys.current, { dragging: true, startX: e.clientX, rawDx: 0, lastRatchetTs: performance.now() - 160 }); wakeRef.current(); }}
        onPointerMove={(e) => { if (!phys.current.dragging) return; const dx = e.clientX - phys.current.startX; phys.current.rawDx = dx; setDragDir(Math.abs(dx) > 10 ? (dx > 0 ? 1 : -1) : 0); }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={\`relative z-20 flex h-[40px] min-w-[58px] items-center justify-center rounded-full bg-white px-3.5 transition-shadow duration-150 \${isDragging ? "cursor-grabbing" : "cursor-grab"}\`}
        style={{ touchAction: "none", boxShadow: isDragging ? "0 6px 16px rgba(0,0,0,0.14), 0 2px 2px rgba(0,0,0,0.05)" : "0 3px 8px rgba(0,0,0,0.12), 0 1px 1px rgba(0,0,0,0.04)" }}
      >
        <div className="flex items-center justify-center transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" style={{ width: \`\${digits.length * 12}px\` }}>
          {digits.map((ch, idx) => <RollingDigit key={\`p-\${digits.length - 1 - idx}\`} digit={ch} dir={lastDir} durationMs={rollMs} delayMs={(digits.length - 1 - idx) * 24} />)}
        </div>
      </div>
      {renderBtn(1)}
    </div>
  );
}`,
  skillMd: `# Tactile Number Stepper

## When to Use
- Any numeric input, quantity selector, quota picker, or compact control where a standalone pill needs both crisp \`±1\` taps and fluid horizontal scrubbing.

## Visual & Material Tokens
- **Surface Tokens (Apple Light Mode)**: Grouped canvas \`#F2F2F7\`, card surface \`#FFFFFF\`, primary ink \`#000000\`, secondary label \`#8E8E93\`, accent \`#007AFF\` (or \`#34C759\` when a goal threshold is reached).
- **Pill Track**: \`166×46px\` \`rounded-full\` (\`rgba(118, 118, 128, 0.12)\`) with \`3px\` inset padding and \`focus-visible\` \`#007AFF\` outline.
- **± Buttons**: \`42×40px\` \`rounded-full\` buttons with \`16×16px\` \`2\`-stroke icons (\`#000000\` default, \`#C7C7CC\` disabled at min/max, \`#007AFF\` while dragging/pressing, \`#FF3B30\` for \`320ms\` on blocked step, \`bg-black/[0.035]\` hover, \`bg-black/[0.06]\` active).
- **Elevated Thumb**: \`min-w-[58px] h-[40px] px-3.5\` \`bg-white rounded-full\` (\`touch-action: none\`).
  - Idle: \`0 3px 8px rgba(0, 0, 0, 0.12), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)\`.
  - Dragging: \`0 6px 16px rgba(0, 0, 0, 0.14), 0 3px 1px rgba(0, 0, 0, 0.04), 0 0 0 0.5px rgba(0, 0, 0, 0.04)\`.
- **Typography**: Crisp geometric \`tabular-nums\` (\`19px\` \`font-semibold tracking-[-0.025em] text-[#1D1D1F]\`), each digit in a \`12×28px\` slot; counter wrapper animates width \`count * 12px\` over \`220ms cubic-bezier(0.22, 1, 0.36, 1)\`.

## Physics & Rolling Number Grammar
- **Rubber-band Drag (\`resistance = 1.0\`)**: Capture pointer on \`pointerdown\`, prime \`lastRatchetTs = now - 160\`, clamp \`dt <= 0.032s\`, map \`dx\` via \`rubber = sign(dx) * 26 * |dx| / (|dx| + 26 * resistance * 1.15)\` with fast chase (\`dt * 28\`) and coupled \`16%\` track shell pull (\`shellK = stiffness * 0.9\`, ratio \`0.78\`).
- **Velocity Ratchet (\`rate = 1.0\`)**: Outside a \`10px\` deadzone, compute \`intensity = min(1, (|dx| - 10) / 86)\` and step every \`(320 - intensity^1.3 * 255) / rate\` ms.
- **Hold-to-Repeat & Secondary Inputs**: Initial \`320ms\` delay followed by \`max(58, 170 - stepCount * 14) / rate\` ms repeats while leaning \`targetThumbX = dir * 1.4\` and \`targetShellX = dir * 2.2\`; also handle wheel (\`|delta| >= 2\`, axis \`|dx| > |dy| ? dx : -dy\`), \`Arrow\` keys, and double-click toggle (\`3 ↔ 0\`).
- **Spring Snap-back, Tick Pop & Glyph Compensation**: Snap back to \`0\` via a 2nd-order spring (\`stiffness = 300\`, ratio \`0.58 + ((k - 140) / 320) * 0.2\`, settle under \`0.03px\`); on each step add \`shellVel += dir * 30\` and \`tickVel += 1.8\` against \`(1 - tickScale) * (360 + k * 0.6) - tickVel * 28\`; fade opposite glyph to \`1 - pull * 0.65\` while shifting active glyph \`±1.5px\` and scaling \`1 - pull * 0.08\`.
- **Boundary Shake**: On blocked min/max attempts, run \`sin(t * 48) * exp(-t * 12) * 4.5 * dir\` over \`0.34s\`.
- **Per-Digit Rolling Drum**: Key slots right-to-left with \`{ current, previous, dir, version }\`, \`24ms\` carry stagger, mask \`linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)\`, and duration \`clamp(130, 320, round(360 - k * 0.52))ms\` with \`cubic-bezier(0.22, 1, 0.36, 1)\` (\`dir=1\` uses \`in-up\`/\`out-up\`, \`dir=-1\` uses \`in-down\`/\`out-down\`).

## Reference Loop & Keyframes
\`\`\`css
@keyframes ratchet-digit-in-up {
  0% { opacity: 0; transform: translateY(72%) scale(0.92); filter: blur(2.5px); }
  100% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
}
@keyframes ratchet-digit-out-up {
  0% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
  100% { opacity: 0; transform: translateY(-72%) scale(0.92); filter: blur(2.5px); }
}
@keyframes ratchet-digit-in-down {
  0% { opacity: 0; transform: translateY(-72%) scale(0.92); filter: blur(2.5px); }
  100% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
}
@keyframes ratchet-digit-out-down {
  0% { opacity: 1; transform: translateY(0%) scale(1); filter: blur(0px); }
  100% { opacity: 0; transform: translateY(72%) scale(0.92); filter: blur(2.5px); }
}
\`\`\`

\`\`\`ts
const maxTravel = 26;
const absDx = Math.abs(rawDx);
const targetThumbX = dragging
  ? (Math.sign(rawDx) * maxTravel * absDx) / (absDx + maxTravel * resistance * 1.15)
  : 0;
const targetShellX = targetThumbX * 0.16;

const ratio = 0.58 + ((stiffness - 140) / 320) * 0.2;
const damping = 2 * Math.sqrt(stiffness) * ratio;
thumbVel += ((targetThumbX - thumbX) * stiffness - thumbVel * damping) * dt;
thumbX += thumbVel * dt;

shellVel += ((targetShellX - shellX) * (stiffness * 0.9) - shellVel * 2 * Math.sqrt(stiffness * 0.9) * 0.78) * dt;
shellX += shellVel * dt;
tickVel += ((1 - tickScale) * (360 + stiffness * 0.6) - tickVel * 28) * dt;
tickScale += tickVel * dt;

const shake = shakeTime >= 0 ? Math.sin(shakeTime * 48) * Math.exp(-shakeTime * 12) * 4.5 * shakeDir : 0;
\`\`\`

## Accessibility, Performance & Check
- Expose \`role="spinbutton"\` with \`aria-valuemin\`, \`aria-valuemax\`, \`aria-valuenow\` as the single keyboard tab stop: Arrow keys step the value while the \`±\` buttons stay pointer affordances (\`tabIndex={-1}\`) so keyboard users don't tab through duplicate controls. Add wheel support and \`touch-action: none\` on the draggable thumb.
- Animate composited transforms/blur only, clean up hold/blocked timers and \`rAF\` on unmount, and switch to instant updates under \`prefers-reduced-motion: reduce\`.
- **Check**: verify pointer capture works beyond thumb bounds, \`9 ↔ 10\` expands smoothly without clipping, bounds flash \`#D70015\` + shake, and \`0\` / \`14\` disable states read clearly.`,
};
