"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { springDamp, stepDt } from "@/lib/motion";

const LINES = ["Sculpted", "in light."] as const;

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

  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const sweepStartRef = useRef<number | null>(null);
  const spotRef = useRef<SpotState>({
    x: 52,
    y: 34,
    r: REST_RADIUS,
    vx: 0,
    vy: 0,
    vr: 0,
    initialized: false,
  });

  const wakeRef = useRef<() => void>(() => {});
  const autoStartRef = useRef(performance.now());
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const runAutoDemoRef = useRef(runAutoDemo);
  runAutoDemoRef.current = runAutoDemo;

  const paintMask = useCallback((x: number, y: number, r: number) => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    if (reducedRef.current) {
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

  const getLockupSize = useCallback(() => {
    const el = lockupRef.current;
    if (!el) return { w: 184, h: 96 };
    return {
      w: el.offsetWidth || 184,
      h: el.offsetHeight || 96,
    };
  }, []);

  // Single unified demand-driven rAF simulation for pointer inertia, tap sweep, and idle auto-beam.
  // Gallery state is read through refs so the loop survives the user taking control mid-animation.
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const ensureInit = () => {
      const sp = spotRef.current;
      if (!sp.initialized) {
        const { w, h } = getLockupSize();
        sp.x = w * REST_NORM_X;
        sp.y = h * REST_NORM_Y;
        sp.r = REST_RADIUS;
        sp.vx = sp.vy = sp.vr = 0;
        sp.initialized = true;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        paintMask(0, 0, REST_RADIUS);
        lastTs = 0;
        return;
      }

      ensureInit();
      const sp = spotRef.current;
      const { w, h } = getLockupSize();

      let targetX = w * REST_NORM_X;
      let targetY = h * REST_NORM_Y;
      let targetR = REST_RADIUS;
      let keepRunning = false;

      const sweepStart = sweepStartRef.current;
      if (sweepStart !== null) {
        const u = Math.min(1, (now - sweepStart) / SWEEP_DURATION_MS);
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
        const theta = ((now - autoStartRef.current) / AUTO_CYCLE_MS) * Math.PI * 2;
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

      paintMask(sp.x, sp.y, sp.r);

      if (keepRunning) {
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

    ensureInit();
    if (reducedMotion) paintMask(0, 0, REST_RADIUS);
    else wakeRef.current();

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, getLockupSize, paintMask]);

  // Gallery hand-off: enter/leave auto-demo without tearing down the running simulation
  useEffect(() => {
    if (reducedMotion) return;
    if (runAutoDemo) {
      autoStartRef.current = performance.now();
      wakeRef.current();
    } else if (!userTookControl) {
      pointerPosRef.current = null;
      sweepStartRef.current = null;
      wakeRef.current();
    }
  }, [runAutoDemo, userTookControl, reducedMotion]);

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
            maskImage: reducedMotion
              ? "none"
              : `radial-gradient(circle ${REST_RADIUS}px at 28% 34%, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.92) 34%, rgba(0, 0, 0, 0.32) 66%, rgba(0, 0, 0, 0) 100%)`,
            WebkitMaskImage: reducedMotion
              ? "none"
              : `radial-gradient(circle ${REST_RADIUS}px at 28% 34%, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.92) 34%, rgba(0, 0, 0, 0.32) 66%, rgba(0, 0, 0, 0) 100%)`,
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
