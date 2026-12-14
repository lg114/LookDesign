"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

const LINES = ["Hello", "world."] as const;

const DEFAULT_WIDTH = 184;
const DEFAULT_HEIGHT = 96;

const REST_NORM_X = 0.28;
const REST_NORM_Y = 0.34;
const REST_RADIUS = 92;
const HOVER_RADIUS = 108;
const SWEEP_RADIUS = 114;

const POS_STIFFNESS = 220;
const POS_DAMP = springDamp(POS_STIFFNESS, 0.92);
const RAD_STIFFNESS = 180;
const RAD_DAMP = springDamp(RAD_STIFFNESS, 0.92);

const AUTO_CYCLE_MS = 4200;
const SWEEP_DURATION_MS = 860;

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
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const lockupRef = useRef<HTMLButtonElement | null>(null);
  const overlayRef = useRef<HTMLSpanElement | null>(null);

  const sizeRef = useRef<{ w: number; h: number }>({
    w: DEFAULT_WIDTH,
    h: DEFAULT_HEIGHT,
  });
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const sweepStartRef = useRef<number | null>(null);
  const spotRef = useRef<SpotState>({
    x: DEFAULT_WIDTH * REST_NORM_X,
    y: DEFAULT_HEIGHT * REST_NORM_Y,
    r: REST_RADIUS,
    vx: 0,
    vy: 0,
    vr: 0,
    initialized: false,
  });

  const wakeRef = useRef<() => void>(() => {});
  const autoStartRef = useRef(0);
  const hiddenAtRef = useRef<number | null>(null);
  const reducedRef = useRef(reducedMotion);
  const runAutoDemoRef = useRef(runAutoDemo);
  const prevInteractiveRef = useRef(interactive);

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
    const grad = `radial-gradient(circle ${radius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.92) 34%, rgba(0, 0, 0, 0.32) 66%, rgba(0, 0, 0, 0) 100%)`;
    overlay.style.maskImage = grad;
    overlay.style.webkitMaskImage = grad;
    overlay.style.opacity = "1";
  }, []);

  // Initialize cached dimensions and paint mask imperatively before first paint so parent
  // re-renders never flash the live rAF spotlight back to its resting coordinates.
  useLayoutEffect(() => {
    const { w, h } = readLockupSize();
    sizeRef.current = { w, h };

    const sp = spotRef.current;
    if (!sp.initialized) {
      sp.x = w * REST_NORM_X;
      sp.y = h * REST_NORM_Y;
      sp.r = REST_RADIUS;
      sp.vx = sp.vy = sp.vr = 0;
      sp.initialized = true;
    }

    if (reducedMotion) {
      paintMask(0, 0, REST_RADIUS, true);
    } else {
      paintMask(sp.x, sp.y, sp.r, false);
    }
  }, [reducedMotion, readLockupSize, paintMask]);

  // Cache lockup dimensions via ResizeObserver so the rAF loop never reads layout properties per frame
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

  // Sync reduced-motion ref in an effect (StrictMode-safe) and reset transient state when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      pointerPosRef.current = null;
      sweepStartRef.current = null;
      const sp = spotRef.current;
      const { w, h } = sizeRef.current;
      sp.x = w * REST_NORM_X;
      sp.y = h * REST_NORM_Y;
      sp.r = REST_RADIUS;
      sp.vx = sp.vy = sp.vr = 0;
      sp.initialized = true;
      paintMask(0, 0, REST_RADIUS, true);
    }
  }, [reducedMotion, paintMask]);

  // Single unified demand-driven rAF simulation for pointer inertia, tap sweep, and idle auto-beam.
  // Gallery state is read through refs so the loop survives the user taking control mid-animation.
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const ensureInit = () => {
      const sp = spotRef.current;
      if (!sp.initialized) {
        const { w, h } = sizeRef.current;
        sp.x = w * REST_NORM_X;
        sp.y = h * REST_NORM_Y;
        sp.r = REST_RADIUS;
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

      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        paintMask(0, 0, REST_RADIUS, true);
        lastTs = 0;
        return;
      }

      ensureInit();
      const sp = spotRef.current;
      const { w, h } = sizeRef.current;

      let targetX = w * REST_NORM_X;
      let targetY = h * REST_NORM_Y;
      let targetR = REST_RADIUS;
      let keepRunning = false;

      const sweepStart = sweepStartRef.current;
      if (sweepStart !== null) {
        const u = Math.min(1, Math.max(0, now - sweepStart) / SWEEP_DURATION_MS);
        if (u >= 1) {
          sweepStartRef.current = null;
        } else {
          // Smooth S-curve diagonal beam across both lines
          const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          targetX = -w * 0.12 + w * 1.24 * eased;
          targetY = h * (0.26 + 0.48 * eased);
          targetR = SWEEP_RADIUS * (0.85 + 0.15 * Math.sin(u * Math.PI));
          keepRunning = true;
        }
      } else if (pointerPosRef.current !== null) {
        targetX = pointerPosRef.current.x;
        targetY = pointerPosRef.current.y;
        targetR = HOVER_RADIUS;
      } else if (runAutoDemoRef.current) {
        if (autoStartRef.current === 0) autoStartRef.current = now;
        const elapsed = Math.max(0, now - autoStartRef.current);
        const theta = (elapsed / AUTO_CYCLE_MS) * Math.PI * 2;
        targetX = w * (0.5 + 0.38 * Math.sin(theta));
        targetY = h * (0.5 + 0.26 * Math.sin(theta * 2) * 0.85);
        targetR = 98 + 8 * Math.cos(theta);
        keepRunning = true;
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
          if (autoStartRef.current > 0) {
            autoStartRef.current += hiddenDuration;
          }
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
      paintMask(0, 0, REST_RADIUS, true);
    } else {
      wakeRef.current();
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, paintMask]);

  // Gallery hand-off: mirror runAutoDemo into ref and enter/leave auto-demo without tearing down the simulation
  useEffect(() => {
    runAutoDemoRef.current = runAutoDemo;
    if (reducedMotion) return;
    if (runAutoDemo) {
      const now = performance.now();
      autoStartRef.current = now;
      if (document.hidden) {
        hiddenAtRef.current = now;
      } else {
        hiddenAtRef.current = null;
        wakeRef.current();
      }
    } else if (!userTookControl) {
      pointerPosRef.current = null;
      sweepStartRef.current = null;
      wakeRef.current();
    }
  }, [runAutoDemo, userTookControl, reducedMotion]);

  // Reset active pointer/sweep targets when interactivity turns off so the beam springs smoothly back to rest
  useEffect(() => {
    if (prevInteractiveRef.current && !interactive) {
      pointerPosRef.current = null;
      sweepStartRef.current = null;
      if (!reducedRef.current) {
        wakeRef.current();
      }
    }
    prevInteractiveRef.current = interactive;
  }, [interactive]);

  const updatePointerFromEvent = (clientX: number, clientY: number) => {
    const lockup = lockupRef.current;
    if (!lockup) return;
    const rect = lockup.getBoundingClientRect();
    pointerPosRef.current = {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
    sweepStartRef.current = null;
    wakeRef.current();
  };

  return (
    <div
      data-testid="spotlight-stage"
      onPointerMove={(e) => {
        if (!interactive || e.pointerType === "touch") return;
        stopAutoDemo();
        updatePointerFromEvent(e.clientX, e.clientY);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        pointerPosRef.current = null;
        wakeRef.current();
      }}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <button
        ref={lockupRef}
        type="button"
        data-testid="spotlight-text-reveal"
        disabled={!interactive}
        aria-label={`${LINES.join(" ")} — interactive spotlight text reveal`}
        onClick={(e) => {
          if (!interactive || reducedRef.current) return;
          e.stopPropagation();
          stopAutoDemo();
          pointerPosRef.current = null;
          sweepStartRef.current = performance.now();
          wakeRef.current();
        }}
        className={`relative inline-flex flex-col items-start rounded-[12px] px-3 py-2 text-left text-[clamp(30px,9.8cqi,42px)] leading-[1.06] font-semibold tracking-[-0.035em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
        style={{
          fontFamily: '"Google Sans Flex Variable", var(--font-sans)',
        }}
      >
        {/* Base legible sculptural layer (always readable without pointer) */}
        <span className="flex flex-col text-[#4A4A4A]">
          {LINES.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>

        {/* Luminous masked spotlight overlay (non-essential visual enhancement) */}
        <span
          ref={overlayRef}
          aria-hidden="true"
          data-testid="spotlight-overlay"
          className="pointer-events-none absolute inset-0 flex flex-col px-3 py-2 text-[#FAFAFA]"
          style={{
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          {LINES.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      </button>
    </div>
  );
}
