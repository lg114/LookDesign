import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone borderless monochrome Continuous Hold Like button that fires an immediate +1 on press down and streams an airy, anti-collision S-curve fountain of floating "+1" glyphs for as long as the user holds—zero outer progress rings, zero shockwave circles, zero external CSS keyframes required. Every token and physics constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing clap/like/upvote buttons, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-monochrome styling (#222222 button + #FAFAFA icon and floating +1s) or bind to my existing accent tokens, (b) whether there should be a per-user clap cap (default unlimited), and (c) whether total count should be controlled externally or managed locally. Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral R = G = B, flat borderless surfaces, zero outer rings or strokes)
- Main circle button: 56×56px rounded-full bg-[#222222] (desktop non-touch hover bg-[#2B2B2B]), touch-action: none, focus-visible 2px outline-white/40 outline-offset-4.
- Thumbs-up icon (20×20px in viewBox="0 0 24 24"): strokeWidth 1.75; muted outline #A3A3A3 at rest, crisp solid #FAFAFA fill with #222222 cuff separator line once engaged or holding.
- Floating "+1" glyphs: pure typography (font-semibold tracking-[-0.02em] tabular-nums) with subtle depth variation across 3 monochrome tints (#FAFAFA, #E4E4E4, #CCCCCC) and 13px–15px sizes; zero background pills or rings.
- Minimal centered total counter below (mt-3.5, 12.5px font-medium tabular-nums, #8A8A8A idle → #D4D4D4 engaged) with compact K formatting for >= 1,000.

2. Instant Press, Accelerating Hold Stream & Anti-Collision S-Curve +1 Fountain
- On pointerdown (with setPointerCapture) or non-repeating Space/Enter keydown: fire clap #1 immediately (+1) with zero pointerup delay.
- If held past 210ms, schedule continuous repeating claps accelerating smoothly from 162ms down to 95ms (max(95, 162 - step * 10)ms) until pointerup, pointercancel, or keyup—fast enough to feel gratifying while giving every floating "+1" clean breathing room.
- Rhythmic 2nd-order button & icon springs (demand-driven rAF, dt <= 0.032s):
  - Button spring (stiffness 520, ratio 0.58): settles at 0.94 while held, 1.00 when released, pulsing on every clap.
  - Icon spring (stiffness 460, ratio 0.50): lively bounce + alternating playful wrist tilt (-12° / -16°) on each clap.
- Anti-collision S-curve floating "+1" lifecycle (780ms, up to 12 concurrent glyphs, driven by a single persistent demand-driven rAF loop that wakes on spawn and sleeps once empty without tearing down between claps):
  - Cycle through a deterministic alternating horizontal lane table ([-20, 18, -6, 24, -14, 10, -24, 15, 2, -11, 21]) so consecutive "+1"s never stack on top of one another.
  - Trajectory: decelerating vertical rise (-26px to -92..-113px via easeOutCubic) + smooth horizontal fan-out + subtle sinusoidal air sway + gentle lean tilt (-8°..+8°).
  - 3-phase optical curve: crisp pop-in (0..14%: scale 0.55 → 1.08, opacity 0 → 1, blur 2px → 0px), weightless float (14..58%: scale settles 1.08 → 1.0), and soft mid-air dissolve (58..100%: opacity 1 → 0, scale 1.0 → 0.88, blur 0 → 1.5px).
- Accessibility: keep the button's aria-label synced to the committed post-release count (announcedCount), hide the fast-ticking visible counter with aria-hidden="true", and announce the final count once on release via a separate sr-only <span role="status" aria-live="polite" aria-atomic="true">.
- Under prefers-reduced-motion: reduce, disable springs and floating glyphs while keeping instant +1 and continuous hold increments active.

3. Check
- Tapping immediately increments +1 and floats a single crisp "+1" upward; holding continuously streams an airy, readable S-curve fountain of non-overlapping "+1"s with zero outer rings or clutter; releasing stops cleanly immediately.`,
  code: `"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";

const HOLD_INITIAL_DELAY_MS = 210;
const FLOAT_DURATION_MS = 780;

const BTN_STIFFNESS = 520;
const BTN_DAMP = 2 * Math.sqrt(BTN_STIFFNESS) * 0.58;
const ICON_STIFFNESS = 460;
const ICON_DAMP = 2 * Math.sqrt(ICON_STIFFNESS) * 0.5;

const DRIFT_LANES = [-20, 18, -6, 24, -14, 10, -24, 15, 2, -11, 21] as const;
const SHADES = ["#FAFAFA", "#E4E4E4", "#CCCCCC"] as const;

interface FloatingPlus {
  id: number;
  startTs: number;
  startX: number;
  driftX: number;
  swayAmp: number;
  swayPhase: number;
  risePx: number;
  tiltDeg: number;
  fontSize: number;
  color: string;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function formatCompactCount(count: number): string {
  if (count < 1000) return String(count);
  if (count < 100_000) {
    const tenths = Math.floor(count / 100);
    return tenths % 10 === 0 ? \`\${tenths / 10}K\` : \`\${(tenths / 10).toFixed(1)}K\`;
  }
  return \`\${Math.floor(count / 1000)}K\`;
}

function createFloatingPlus(id: number): FloatingPlus {
  const lane = DRIFT_LANES[id % DRIFT_LANES.length];
  return {
    id,
    startTs: performance.now(),
    startX: lane * 0.28,
    driftX: lane,
    swayAmp: (id % 2 === 0 ? 1 : -1) * (4.5 + (id % 3) * 1.5),
    swayPhase: (id * 1.1) % (Math.PI * 2),
    risePx: 66 + (id % 4) * 7,
    tiltDeg: Math.max(-8, Math.min(8, lane * 0.28)),
    fontSize: 13 + (id % 3) * 1,
    color: SHADES[id % SHADES.length],
  };
}

export interface HoldLikeProps {
  count?: number;
  defaultCount?: number;
  onClap?: (nextCount: number) => void;
  className?: string;
}

export function HoldLike({
  count: controlledCount,
  defaultCount = 24,
  onClap,
  className = "",
}: HoldLikeProps) {
  const [internalCount, setInternalCount] = useState(defaultCount);
  const count = controlledCount !== undefined ? controlledCount : internalCount;
  const countRef = useRef(count);

  const [engaged, setEngaged] = useState(false);
  const [isHoldingVisual, setIsHoldingVisual] = useState(false);
  const [floats, setFloats] = useState<FloatingPlus[]>([]);
  const [announcedCount, setAnnouncedCount] = useState(count);
  const [liveMessage, setLiveMessage] = useState("");

  const nextIdRef = useRef(1);
  const floatsRef = useRef<FloatingPlus[]>([]);

  const holdTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const iconWrapRef = useRef<HTMLSpanElement | null>(null);
  const floatElMapRef = useRef(new Map<number, HTMLSpanElement>());

  const wakePhysRef = useRef<() => void>(() => {});
  const wakeFloatsRef = useRef<() => void>(() => {});
  const phys = useRef({
    btnScale: 1,
    btnVel: 0,
    iconScale: 1,
    iconVel: 0,
    iconRot: 0,
    iconRotVel: 0,
  });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const stopHolding = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHoldingVisual(false);
    clearHoldTimer();
    wakePhysRef.current();
    setAnnouncedCount(countRef.current);
    setLiveMessage(\`\${countRef.current.toLocaleString("en-US")} likes\`);
  }, [clearHoldTimer]);

  useEffect(() => {
    countRef.current = count;
  }, [count]);

  useEffect(() => {
    floatsRef.current = floats;
    if (floats.length > 0) wakeFloatsRef.current();
  }, [floats]);

  useEffect(() => {
    if (controlledCount !== undefined && !holdingRef.current) {
      setAnnouncedCount(controlledCount);
    }
  }, [controlledCount]);

  useEffect(() => {
    const abort = () => stopHolding();
    const onVis = () => {
      if (document.hidden) stopHolding();
    };
    window.addEventListener("blur", abort);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", abort);
      document.removeEventListener("visibilitychange", onVis);
      clearHoldTimer();
    };
  }, [clearHoldTimer, stopHolding]);

  const fireClap = useCallback(() => {
    const id = nextIdRef.current++;
    const nextCount = countRef.current + 1;
    countRef.current = nextCount;
    setEngaged(true);
    if (controlledCount === undefined) setInternalCount(nextCount);
    onClap?.(nextCount);

    if (isReducedMotion()) return;

    const p = phys.current;
    p.btnScale = 0.92;
    p.btnVel = 3.8;
    p.iconScale = 0.87;
    p.iconVel = 10.2;
    p.iconRot = id % 2 === 0 ? -12 : -16;
    p.iconRotVel = -58;

    const nextFloats = [...floatsRef.current.slice(-11), createFloatingPlus(id)];
    floatsRef.current = nextFloats;
    setFloats(nextFloats);
    wakePhysRef.current();
    wakeFloatsRef.current();
  }, [controlledCount, onClap]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;

      if (isReducedMotion()) {
        p.btnScale = p.iconScale = 1;
        p.btnVel = p.iconVel = p.iconRot = p.iconRotVel = 0;
        if (buttonRef.current) buttonRef.current.style.transform = "scale(1)";
        if (iconWrapRef.current) iconWrapRef.current.style.transform = "scale(1) rotate(0deg)";
        lastTs = 0;
        return;
      }

      const targetBtn = holdingRef.current ? 0.94 : 1;
      p.btnVel += ((targetBtn - p.btnScale) * BTN_STIFFNESS - p.btnVel * BTN_DAMP) * dt;
      p.btnScale += p.btnVel * dt;

      p.iconVel += ((1 - p.iconScale) * ICON_STIFFNESS - p.iconVel * ICON_DAMP) * dt;
      p.iconScale += p.iconVel * dt;

      p.iconRotVel += (-p.iconRot * ICON_STIFFNESS - p.iconRotVel * ICON_DAMP) * dt;
      p.iconRot += p.iconRotVel * dt;

      const bDone = Math.abs(targetBtn - p.btnScale) < 0.001 && Math.abs(p.btnVel) < 0.01;
      const iDone = Math.abs(1 - p.iconScale) < 0.001 && Math.abs(p.iconVel) < 0.01;
      const rDone = Math.abs(p.iconRot) < 0.05 && Math.abs(p.iconRotVel) < 0.2;

      if (bDone) { p.btnScale = targetBtn; p.btnVel = 0; }
      if (iDone) { p.iconScale = 1; p.iconVel = 0; }
      if (rDone) { p.iconRot = 0; p.iconRotVel = 0; }

      if (buttonRef.current) {
        buttonRef.current.style.transform = \`scale(\${p.btnScale.toFixed(4)})\`;
      }
      if (iconWrapRef.current) {
        iconWrapRef.current.style.transform = \`scale(\${p.iconScale.toFixed(4)}) rotate(\${p.iconRot.toFixed(2)}deg)\`;
      }

      if (!bDone || !iDone || !rDone) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakePhysRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    return () => {
      wakePhysRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      rafId = 0;
      if (isReducedMotion()) {
        if (floatsRef.current.length > 0) {
          floatsRef.current = [];
          setFloats([]);
        }
        return;
      }

      const current = floatsRef.current;
      if (current.length === 0) return;

      let hasExpired = false;
      for (const f of current) {
        const elapsed = now - f.startTs;
        if (elapsed >= FLOAT_DURATION_MS) {
          hasExpired = true;
          continue;
        }
        const el = floatElMapRef.current.get(f.id);
        if (!el) continue;

        const t = Math.max(0, Math.min(1, elapsed / FLOAT_DURATION_MS));
        const y = -26 - f.risePx * easeOutCubic(t);
        const x = f.startX + f.driftX * easeOutQuad(t) + Math.sin(t * Math.PI * 1.5 + f.swayPhase) * f.swayAmp * t;
        const rot = f.tiltDeg * Math.sin(t * Math.PI);

        let scale = 1;
        let opacity = 1;
        let blur = 0;
        if (t < 0.14) {
          const u = t / 0.14;
          scale = 0.55 + 0.53 * easeOutCubic(u);
          opacity = u;
          blur = 2 * (1 - u);
        } else if (t < 0.58) {
          const u = (t - 0.14) / 0.44;
          scale = 1.08 - 0.08 * easeOutQuad(u);
          opacity = 1;
        } else {
          const u = (t - 0.58) / 0.42;
          scale = 1 - 0.12 * easeOutQuad(u);
          opacity = 1 - easeOutQuad(u);
          blur = 1.5 * u;
        }

        el.style.transform = \`translate3d(calc(-50% + \${x.toFixed(2)}px), calc(-50% + \${y.toFixed(2)}px), 0) scale(\${scale.toFixed(3)}) rotate(\${rot.toFixed(2)}deg)\`;
        el.style.opacity = Math.max(0, opacity).toFixed(3);
        el.style.filter = blur > 0.08 ? \`blur(\${blur.toFixed(2)}px)\` : "none";
      }

      if (hasExpired) {
        const cutoff = now - FLOAT_DURATION_MS;
        const remaining = floatsRef.current.filter((f) => f.startTs > cutoff);
        floatsRef.current = remaining;
        setFloats(remaining);
      }

      if (floatsRef.current.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    wakeFloatsRef.current = () => {
      if (!rafId && floatsRef.current.length > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (floatsRef.current.length > 0) {
      wakeFloatsRef.current();
    }

    return () => {
      wakeFloatsRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const startHolding = () => {
    if (holdingRef.current) return;
    holdingRef.current = true;
    setIsHoldingVisual(true);
    fireClap();

    clearHoldTimer();
    let stepCount = 0;
    const repeat = () => {
      if (!holdingRef.current) return;
      stepCount += 1;
      const interval = Math.max(95, 162 - stepCount * 10);
      holdTimerRef.current = window.setTimeout(() => {
        if (!holdingRef.current) return;
        fireClap();
        repeat();
      }, interval);
    };
    holdTimerRef.current = window.setTimeout(repeat, HOLD_INITIAL_DELAY_MS);
  };

  return (
    <div className={\`inline-flex flex-col items-center select-none \${className}\`}>
      <div className="relative flex items-center justify-center">
        {floats.map((f) => (
          <span
            key={f.id}
            ref={(el) => {
              if (el) floatElMapRef.current.set(f.id, el);
              else floatElMapRef.current.delete(f.id);
            }}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 z-20 leading-none font-semibold tracking-[-0.02em] tabular-nums opacity-0 will-change-transform"
            style={{
              fontSize: \`\${f.fontSize}px\`,
              color: f.color,
            }}
          >
            +1
          </span>
        ))}

        <button
          ref={buttonRef}
          type="button"
          aria-label={\`Hold to continuously like, \${announcedCount.toLocaleString("en-US")} likes\`}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            startHolding();
          }}
          onPointerUp={(e) => {
            try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
            stopHolding();
          }}
          onPointerCancel={(e) => {
            try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
            stopHolding();
          }}
          onBlur={stopHolding}
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault();
              startHolding();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              stopHolding();
            }
          }}
          className={\`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#222222] transition-colors duration-200 [@media(hover:hover)]:hover:bg-[#2B2B2B] [@media(hover:hover)]:hover:text-[#FAFAFA] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 \${
            engaged || isHoldingVisual ? "text-[#FAFAFA]" : "text-[#A3A3A3]"
          }\`}
          style={{ touchAction: "none" }}
        >
          <span ref={iconWrapRef} className="inline-flex items-center justify-center will-change-transform">
            <ThumbsUp
              className="h-[20px] w-[20px]"
              strokeWidth={1.75}
              fill={engaged || isHoldingVisual ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      <span
        aria-hidden="true"
        className={\`mt-3.5 text-[12.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200 \${
          engaged || isHoldingVisual ? "text-[#D4D4D4]" : "text-[#8A8A8A]"
        }\`}
      >
        {formatCompactCount(count)}
      </span>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}`,
};
