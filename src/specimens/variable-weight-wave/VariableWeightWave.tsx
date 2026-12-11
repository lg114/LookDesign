"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, springDamp, stepDt } from "@/lib/motion";

const WORD = "Kinetic";
const CHARS = WORD.split("");

const MIN_WEIGHT = 260;
const MAX_WEIGHT = 880;
const REDUCED_WEIGHT = 500;

const HOVER_SIGMA = 1.15;
const RIPPLE_SPEED = 7.5; // letters per second
const RIPPLE_SIGMA = 0.85;
const RIPPLE_DURATION_MS = 760;

const CHAR_STIFFNESS = 220;
const CHAR_DAMP = springDamp(CHAR_STIFFNESS, 0.78);

const AUTO_CYCLE_MS = 3200;

interface ClickRipple {
  origin: number; // letter index (or -1.5 for left-to-right keyboard sweep)
  startTs: number;
}

interface CharSpring {
  intensity: number; // 0..1
  vel: number;
}

function applyCharStyle(el: HTMLSpanElement, intensity: number) {
  const clamped = clamp(intensity, 0, 1);
  const wght = MIN_WEIGHT + (MAX_WEIGHT - MIN_WEIGHT) * clamped;
  const lum = Math.round(140 + (250 - 140) * clamped); // #8C8C8C -> #FAFAFA
  const liftY = -2.5 * clamped;

  el.style.fontVariationSettings = `"wght" ${wght.toFixed(1)}`;
  el.style.fontWeight = `${Math.round(wght)}`;
  el.style.color = `rgb(${lum}, ${lum}, ${lum})`;
  el.style.transform = `translate3d(0px, ${liftY.toFixed(2)}px, 0)`;
}

export function VariableWeightWave({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  const wordRef = useRef<HTMLButtonElement | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const springsRef = useRef<CharSpring[]>(CHARS.map(() => ({ intensity: 0, vel: 0 })));
  const hoverFocusRef = useRef<number | null>(null); // continuous letter-index coordinate
  const ripplesRef = useRef<ClickRipple[]>([]);
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const runAutoDemoRef = useRef(runAutoDemo);
  runAutoDemoRef.current = runAutoDemo;
  const autoStartRef = useRef(performance.now());

  const syncStaticReduced = useCallback(() => {
    for (let i = 0; i < CHARS.length; i++) {
      const el = charRefs.current[i];
      if (!el) continue;
      if (reducedRef.current) {
        el.style.fontVariationSettings = `"wght" ${REDUCED_WEIGHT}`;
        el.style.fontWeight = `${REDUCED_WEIGHT}`;
        el.style.color = "#FAFAFA";
        el.style.transform = "translate3d(0px, 0px, 0)";
      } else {
        applyCharStyle(el, springsRef.current[i]?.intensity ?? 0);
      }
    }
  }, []);

  // Single unified demand-driven rAF simulation (handles hover wave, click ripples, and idle auto-sweep).
  // Gallery state is read through refs so the loop survives the user taking control mid-animation.
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      if (reducedRef.current) {
        syncStaticReduced();
        lastTs = 0;
        return;
      }

      // Prune expired click ripples
      if (ripplesRef.current.length > 0) {
        ripplesRef.current = ripplesRef.current.filter((r) => now - r.startTs < RIPPLE_DURATION_MS);
      }

      // Optional serene left-to-right auto-sweep when idle in gallery
      let autoCenter: number | null = null;
      let autoAmp = 0;
      if (runAutoDemoRef.current && hoverFocusRef.current === null && ripplesRef.current.length === 0) {
        const phase = ((now - autoStartRef.current) % AUTO_CYCLE_MS) / AUTO_CYCLE_MS;
        if (phase < 0.72) {
          const u = phase / 0.72;
          autoCenter = -1.6 + (CHARS.length + 2.2) * u;
          autoAmp = Math.sin(u * Math.PI) * 0.92;
        }
      }

      const hoverPos = hoverFocusRef.current;
      const ripples = ripplesRef.current;
      let anyActive = runAutoDemoRef.current || hoverPos !== null || ripples.length > 0;

      for (let i = 0; i < CHARS.length; i++) {
        let target = 0;

        if (hoverPos !== null) {
          const d = i - hoverPos;
          target = Math.max(target, Math.exp(-(d * d) / (2 * HOVER_SIGMA * HOVER_SIGMA)));
        }

        if (autoCenter !== null && autoAmp > 0.01) {
          const d = i - autoCenter;
          target = Math.max(target, autoAmp * Math.exp(-(d * d) / (2 * 1.1 * 1.1)));
        }

        for (const r of ripples) {
          const elapsedSec = (now - r.startTs) / 1000;
          const progress = Math.min(1, (now - r.startTs) / RIPPLE_DURATION_MS);
          const radius = elapsedSec * RIPPLE_SPEED;
          const dFromFront = Math.abs(Math.abs(i - r.origin) - radius);
          const envelope = Math.pow(1 - progress, 0.75);
          const val = envelope * Math.exp(-(dFromFront * dFromFront) / (2 * RIPPLE_SIGMA * RIPPLE_SIGMA));
          if (val > target) target = val;
        }

        const sp = springsRef.current[i];
        sp.vel += ((target - sp.intensity) * CHAR_STIFFNESS - sp.vel * CHAR_DAMP) * dt;
        sp.intensity += sp.vel * dt;

        const done = Math.abs(target - sp.intensity) < 0.002 && Math.abs(sp.vel) < 0.01;
        if (done) {
          sp.intensity = target;
          sp.vel = 0;
        } else {
          anyActive = true;
        }

        const el = charRefs.current[i];
        if (el) applyCharStyle(el, sp.intensity);
      }

      if (anyActive) {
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

    if (reducedMotion) {
      syncStaticReduced();
    } else {
      wakeRef.current();
    }

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, syncStaticReduced]);

  // Gallery hand-off: enter/leave auto-demo without tearing down the running simulation
  useEffect(() => {
    if (reducedMotion) return;
    if (runAutoDemo) {
      autoStartRef.current = performance.now();
      wakeRef.current();
    } else if (!userTookControl) {
      hoverFocusRef.current = null;
      ripplesRef.current = [];
      wakeRef.current();
    }
  }, [runAutoDemo, userTookControl, reducedMotion]);

  const computeLetterPos = (clientX: number): number | null => {
    const el = wordRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const norm = clamp((clientX - rect.left) / rect.width, 0, 1);
    return norm * (CHARS.length - 1);
  };

  const triggerRipple = (origin: number) => {
    if (reducedRef.current) return;
    ripplesRef.current = [
      ...ripplesRef.current.slice(-3),
      { origin, startTs: performance.now() },
    ];
    wakeRef.current();
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <button
        ref={wordRef}
        type="button"
        data-testid="variable-weight-wave"
        disabled={!interactive}
        aria-label={`${WORD} — interactive variable font weight wave`}
        onPointerMove={(e) => {
          if (!interactive || e.pointerType === "touch") return;
          stopAutoDemo();
          hoverFocusRef.current = computeLetterPos(e.clientX);
          wakeRef.current();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          hoverFocusRef.current = null;
          wakeRef.current();
        }}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          // Keyboard activation (detail === 0) launches a full left-to-right sweep; pointer clicks ripple from the clicked letter
          const origin = e.detail === 0 ? -0.5 : (computeLetterPos(e.clientX) ?? (CHARS.length - 1) / 2);
          triggerRipple(origin);
        }}
        className={`inline-flex items-center justify-center rounded-[12px] px-3 py-2 text-[clamp(36px,11.5cqi,50px)] leading-none tracking-[-0.03em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
        style={{
          fontFamily: '"Google Sans Flex Variable", var(--font-sans)',
        }}
      >
        <span aria-hidden="true" className="inline-flex items-baseline">
          {CHARS.map((ch, idx) => (
            <span
              key={idx}
              ref={(el) => {
                charRefs.current[idx] = el;
              }}
              data-testid={`wave-char-${idx}`}
              className="inline-block will-change-transform"
              style={{
                fontVariationSettings: `"wght" ${reducedMotion ? REDUCED_WEIGHT : MIN_WEIGHT}`,
                fontWeight: reducedMotion ? REDUCED_WEIGHT : MIN_WEIGHT,
                color: reducedMotion ? "#FAFAFA" : "#8C8C8C",
              }}
            >
              {ch}
            </span>
          ))}
        </span>
      </button>
    </div>
  );
}
