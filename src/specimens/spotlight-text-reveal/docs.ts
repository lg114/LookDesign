import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a standalone Spotlight Text Reveal typography component where a legible muted dark-gray headline (#4A4A4A, default two-line left-aligned copy "Hello" / "world.") is illuminated by a soft radial CSS mask overlay (#FAFAFA) that tracks the user's pointer with critically-damped 2nd-order spring inertia, rests gracefully over the upper-left corner when idle, and sweeps diagonally across all lines on click, tap, or keyboard activation. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, display font family, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) the display lines/copy (default ["Hello", "world."]) and font size to render, (b) whether to keep the exact monochrome darkroom palette (#4A4A4A legible base + #FAFAFA radial spotlight overlay) or bind to my existing text tokens, and (c) whether the spotlight should rest softly on the upper-left corner when idle (recommended so the light effect is immediately readable at rest) or fade out completely on pointer leave. Wait for my go-ahead.

1. Visual & Typographic Tokens (strictly monochrome, pure borderless sculptural base)
- Base text layer: legible dark-neutral #4A4A4A (always readable without pointer hover; never hidden or low-visibility black-on-black), two-line left-aligned display metrics (default ["Hello", "world."]): leading-[1.06] font-semibold tracking-[-0.035em]. Keep the surface completely borderless and unadorned (no borders, inner highlights, or background fills).
- Luminous overlay layer: identical layout stacked via absolute inset-0 with pointer-events-none and aria-hidden="true" so screen readers never read the headline twice.
- Imperative mask ownership (no re-render flash): keep only maskRepeat: "no-repeat" and WebkitMaskRepeat: "no-repeat" in the overlay's JSX style prop. Omit static maskImage / WebkitMaskImage from JSX and initialize + update them imperatively via useLayoutEffect and paintMask so parent re-renders never flash the live spotlight back to its resting spot while keeping first paint jump-free.
- Soft-feathered radial mask (applied to both maskImage and webkitMaskImage):
  radial-gradient(circle <r>px at <x>px <y>px, rgba(0,0,0,1) 0%, rgba(0,0,0,0.92) 34%, rgba(0,0,0,0.32) 66%, rgba(0,0,0,0) 100%).
- Radii: REST_RADIUS = 92px at (28%, 34%), HOVER_RADIUS = 108px on pointer tracking, SWEEP_RADIUS = 114px during click/tap/keyboard sweep.

2. Cached Layout Dimensions, Inertial Pointer Follow, Visibility Pause & StrictMode Safety
- Cache lockup dimensions with ResizeObserver into a sizeRef (reading entry.borderBoxSize[0] with offsetWidth / offsetHeight fallback) so the per-frame rAF tick never triggers synchronous layout reflows.
- Track pointermove on the surrounding stage container and compute coordinates relative to the text lockup's getBoundingClientRect() so the spotlight grazes the text naturally as the cursor approaches from outside.
- Drive (x, y) with stiffness = 220, damping = 2 * sqrt(220) * 0.92 and radius r with stiffness = 180, damping = 2 * sqrt(180) * 0.92 (dt clamped <= 0.032s); sleep the rAF loop automatically once settled.
- Clicking/tapping or pressing Enter/Space launches an 860ms cubic S-curve diagonal beam sweep across the lockup so touch and keyboard users experience the full reveal too.
- Background-tab pause protection & React 19 StrictMode safety: guard the rAF loop with document.hidden and a visibilitychange listener (cancelling pending frames when hidden, shifting in-flight sweep/auto timestamps by the hidden duration on return, and resuming cleanly); never call performance.now() or mutate refs during render — mirror reactive state into refs inside useEffect.
- Under prefers-reduced-motion: reduce, remove the mask (maskImage: "none") and render crisp static #FAFAFA text at 0.94 opacity with zero animation.

3. Check
- Text remains legible at rest with a serene spotlight glow and zero first-frame jump; moving the pointer across the stage glides the light smoothly with zero stutter or per-frame layout reads; parent re-renders never snap the live beam back to rest; leaving settles back cleanly; background tabs pause rAF without phase jumps on return; clicking/tapping or keyboard Enter/Space sweeps a beam smoothly across all lines; screen readers announce "Hello world." (or custom lines) exactly once.`,
  code: `"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface SpotlightTextRevealProps {
  /** Lines of display copy to illuminate */
  lines?: readonly string[];
  /** Resting spotlight radius in pixels */
  restRadius?: number;
  /** Active hover spotlight radius in pixels */
  hoverRadius?: number;
  /** Optional CSS font-family override */
  fontFamily?: string;
  className?: string;
}

const DEFAULT_LINES = ["Hello", "world."] as const;

const DEFAULT_WIDTH = 184;
const DEFAULT_HEIGHT = 96;

const REST_NORM_X = 0.28;
const REST_NORM_Y = 0.34;
const SWEEP_DURATION_MS = 860;

const POS_STIFFNESS = 220;
const POS_DAMP = 2 * Math.sqrt(POS_STIFFNESS) * 0.92;
const RAD_STIFFNESS = 180;
const RAD_DAMP = 2 * Math.sqrt(RAD_STIFFNESS) * 0.92;

interface SpotState {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  vr: number;
  initialized: boolean;
}

export function SpotlightTextReveal({
  lines = DEFAULT_LINES,
  restRadius = 92,
  hoverRadius = 108,
  fontFamily,
  className = "",
}: SpotlightTextRevealProps) {
  const [reducedMotion, setReducedMotion] = useState(false);

  const lockupRef = useRef<HTMLButtonElement | null>(null);
  const overlayRef = useRef<HTMLSpanElement | null>(null);

  const sizeRef = useRef<{ w: number; h: number }>({
    w: DEFAULT_WIDTH,
    h: DEFAULT_HEIGHT,
  });
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const sweepStartRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const reducedRef = useRef(false);
  const spotRef = useRef<SpotState>({
    x: DEFAULT_WIDTH * REST_NORM_X,
    y: DEFAULT_HEIGHT * REST_NORM_Y,
    r: restRadius,
    vx: 0,
    vy: 0,
    vr: 0,
    initialized: false,
  });
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const readLockupSize = useCallback((entry?: ResizeObserverEntry) => {
    const borderBox = entry?.borderBoxSize?.[0];
    const el = lockupRef.current;
    const w = (borderBox ? borderBox.inlineSize : el?.offsetWidth) || DEFAULT_WIDTH;
    const h = (borderBox ? borderBox.blockSize : el?.offsetHeight) || DEFAULT_HEIGHT;
    return { w, h };
  }, []);

  const paintMask = useCallback((x: number, y: number, r: number, reduced = reducedRef.current) => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    if (reduced) {
      overlay.style.maskImage = "none";
      overlay.style.webkitMaskImage = "none";
      overlay.style.opacity = "0.94";
      return;
    }
    const radius = Math.max(0, r);
    const grad = \`radial-gradient(circle \${radius.toFixed(1)}px at \${x.toFixed(1)}px \${y.toFixed(1)}px, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.92) 34%, rgba(0, 0, 0, 0.32) 66%, rgba(0, 0, 0, 0) 100%)\`;
    overlay.style.maskImage = grad;
    overlay.style.webkitMaskImage = grad;
    overlay.style.opacity = "1";
  }, []);

  // Initialize cached size and mask imperatively before first paint so parent re-renders never flash
  useLayoutEffect(() => {
    const { w, h } = readLockupSize();
    sizeRef.current = { w, h };

    const sp = spotRef.current;
    if (!sp.initialized) {
      sp.x = w * REST_NORM_X;
      sp.y = h * REST_NORM_Y;
      sp.r = restRadius;
      sp.vx = sp.vy = sp.vr = 0;
      sp.initialized = true;
    }

    if (reducedMotion) {
      paintMask(0, 0, restRadius, true);
    } else {
      paintMask(sp.x, sp.y, sp.r, false);
    }
  }, [reducedMotion, restRadius, readLockupSize, paintMask]);

  // Cache lockup dimensions via ResizeObserver so rAF never reads layout properties per frame
  useEffect(() => {
    const el = lockupRef.current;
    if (!el) return;

    const syncSize = (entry?: ResizeObserverEntry) => {
      const next = readLockupSize(entry);
      const prev = sizeRef.current;
      if (Math.abs(next.w - prev.w) > 0.5 || Math.abs(next.h - prev.h) > 0.5) {
        sizeRef.current = next;
        if (!reducedRef.current) {
          wakeRef.current();
        }
      }
    };

    syncSize();

    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      syncSize(entries[0]);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [readLockupSize]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      pointerPosRef.current = null;
      sweepStartRef.current = null;
      const sp = spotRef.current;
      const { w, h } = sizeRef.current;
      sp.x = w * REST_NORM_X;
      sp.y = h * REST_NORM_Y;
      sp.r = restRadius;
      sp.vx = sp.vy = sp.vr = 0;
      sp.initialized = true;
      paintMask(0, 0, restRadius, true);
    }
  }, [reducedMotion, restRadius, paintMask]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const ensureInit = () => {
      const sp = spotRef.current;
      if (!sp.initialized) {
        const { w, h } = sizeRef.current;
        sp.x = w * REST_NORM_X;
        sp.y = h * REST_NORM_Y;
        sp.r = restRadius;
        sp.vx = sp.vy = sp.vr = 0;
        sp.initialized = true;
      }
    };

    const tick = (now: number) => {
      rafId = 0;

      if (document.hidden) {
        if (hiddenAtRef.current === null) hiddenAtRef.current = now;
        lastTs = 0;
        return;
      }

      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        paintMask(0, 0, restRadius, true);
        lastTs = 0;
        return;
      }

      ensureInit();
      const sp = spotRef.current;
      const { w, h } = sizeRef.current;

      let targetX = w * REST_NORM_X;
      let targetY = h * REST_NORM_Y;
      let targetR = restRadius;
      let keepRunning = false;

      const sweepStart = sweepStartRef.current;
      if (sweepStart !== null) {
        const u = Math.min(1, Math.max(0, now - sweepStart) / SWEEP_DURATION_MS);
        if (u >= 1) {
          sweepStartRef.current = null;
        } else {
          const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          targetX = -w * 0.12 + w * 1.24 * eased;
          targetY = h * (0.26 + 0.48 * eased);
          targetR = (hoverRadius + 6) * (0.85 + 0.15 * Math.sin(u * Math.PI));
          keepRunning = true;
        }
      } else if (pointerPosRef.current !== null) {
        targetX = pointerPosRef.current.x;
        targetY = pointerPosRef.current.y;
        targetR = hoverRadius;
      }

      sp.vx += ((targetX - sp.x) * POS_STIFFNESS - sp.vx * POS_DAMP) * dt;
      sp.x += sp.vx * dt;

      sp.vy += ((targetY - sp.y) * POS_STIFFNESS - sp.vy * POS_DAMP) * dt;
      sp.y += sp.vy * dt;

      sp.vr += ((targetR - sp.r) * RAD_STIFFNESS - sp.vr * RAD_DAMP) * dt;
      sp.r += sp.vr * dt;

      const settled =
        Math.abs(targetX - sp.x) < 0.25 &&
        Math.abs(targetY - sp.y) < 0.25 &&
        Math.abs(targetR - sp.r) < 0.25 &&
        Math.abs(sp.vx) < 0.8 &&
        Math.abs(sp.vy) < 0.8 &&
        Math.abs(sp.vr) < 0.8;

      if (settled && !keepRunning) {
        sp.x = targetX;
        sp.y = targetY;
        sp.r = targetR;
        sp.vx = sp.vy = sp.vr = 0;
      } else {
        keepRunning = true;
      }

      paintMask(sp.x, sp.y, sp.r, false);

      if (keepRunning) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (reducedRef.current || document.hidden || rafId) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTs = 0;
        if (hiddenAtRef.current === null) {
          hiddenAtRef.current = performance.now();
        }
      } else {
        const now = performance.now();
        if (hiddenAtRef.current !== null) {
          const hiddenDuration = Math.max(0, now - hiddenAtRef.current);
          if (sweepStartRef.current !== null) {
            sweepStartRef.current += hiddenDuration;
          }
          hiddenAtRef.current = null;
        }
        if (!reducedRef.current) {
          wakeRef.current();
        }
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    if (document.hidden) {
      if (hiddenAtRef.current === null) hiddenAtRef.current = performance.now();
    } else {
      hiddenAtRef.current = null;
    }

    ensureInit();
    if (reducedMotion) {
      paintMask(0, 0, restRadius, true);
    } else {
      wakeRef.current();
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, restRadius, hoverRadius, paintMask]);

  return (
    <div
      onPointerMove={(e) => {
        if (e.pointerType === "touch") return;
        const lockup = lockupRef.current;
        if (!lockup) return;
        const rect = lockup.getBoundingClientRect();
        pointerPosRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        sweepStartRef.current = null;
        wakeRef.current();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        pointerPosRef.current = null;
        wakeRef.current();
      }}
      className={\`relative inline-flex items-center justify-center p-6 select-none \${className}\`}
    >
      <button
        ref={lockupRef}
        type="button"
        aria-label={\`\${lines.join(" ")} — interactive spotlight text reveal\`}
        onClick={() => {
          if (reducedRef.current) return;
          pointerPosRef.current = null;
          sweepStartRef.current = performance.now();
          wakeRef.current();
        }}
        className="relative inline-flex cursor-pointer flex-col items-start rounded-[12px] px-3 py-2 text-left text-[42px] leading-[1.06] font-semibold tracking-[-0.035em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
        style={fontFamily ? { fontFamily } : undefined}
      >
        <span className="flex flex-col text-[#4A4A4A]">
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>

        <span
          ref={overlayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col px-3 py-2 text-[#FAFAFA]"
          style={{
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      </button>
    </div>
  );
}`,
};
