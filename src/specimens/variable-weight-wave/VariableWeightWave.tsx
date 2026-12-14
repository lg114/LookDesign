"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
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
  origin: number; // letter index (or -0.5 for left-to-right keyboard sweep)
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
  const runAutoDemoRef = useRef(runAutoDemo);
  const autoStartRef = useRef(0);
  const hiddenAtRef = useRef<number | null>(null);

  const syncStaticReduced = useCallback((reduced = reducedRef.current) => {
    for (let i = 0; i < CHARS.length; i++) {
      const el = charRefs.current[i];
      if (!el) continue;
      if (reduced) {
        el.style.fontVariationSettings = `"wght" ${REDUCED_WEIGHT}`;
        el.style.fontWeight = `${REDUCED_WEIGHT}`;
        el.style.color = "#FAFAFA";
        el.style.transform = "translate3d(0px, 0px, 0)";
      } else {
        applyCharStyle(el, springsRef.current[i]?.intensity ?? 0);
      }
    }
  }, []);

  // Initialize character styles imperatively before first paint so parent re-renders never overwrite live rAF styles
  useLayoutEffect(() => {
    syncStaticReduced(reducedMotion);
  }, [reducedMotion, syncStaticReduced]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and reset transient spring state when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      hoverFocusRef.current = null;
      ripplesRef.current = [];
      for (let i = 0; i < CHARS.length; i++) {
        const sp = springsRef.current[i];
        if (sp) {
          sp.intensity = 0;
          sp.vel = 0;
        }
      }
      syncStaticReduced(true);
    }
  }, [reducedMotion, syncStaticReduced]);

  // Single unified demand-driven rAF simulation (handles hover wave, click ripples, and idle auto-sweep).
  // Gallery state is read through refs so the loop survives the user taking control mid-animation.
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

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
        syncStaticReduced(true);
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
        if (autoStartRef.current === 0) autoStartRef.current = now;
        const elapsed = Math.max(0, now - autoStartRef.current);
        const phase = (elapsed % AUTO_CYCLE_MS) / AUTO_CYCLE_MS;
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
          const elapsedMs = Math.max(0, now - r.startTs);
          const elapsedSec = elapsedMs / 1000;
          const progress = Math.min(1, elapsedMs / RIPPLE_DURATION_MS);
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
          if (autoStartRef.current > 0) {
            autoStartRef.current += Math.max(0, now - hiddenAtRef.current);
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

    if (reducedMotion) {
      syncStaticReduced(true);
    } else {
      wakeRef.current();
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, syncStaticReduced]);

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
      hoverFocusRef.current = null;
      ripplesRef.current = [];
      wakeRef.current();
    }
  }, [runAutoDemo, userTookControl, reducedMotion]);

  // Clear lingering hover focus whenever interactivity turns off so springs settle smoothly
  useEffect(() => {
    if (!interactive) {
      hoverFocusRef.current = null;
      wakeRef.current();
    }
  }, [interactive]);

  // Piecewise linear interpolation over each glyph span's actual center for accurate proportional-font mapping
  const computeLetterPos = (clientX: number): number | null => {
    const centers: { idx: number; cx: number }[] = [];
    for (let i = 0; i < CHARS.length; i++) {
      const el = charRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) continue;
      centers.push({ idx: i, cx: rect.left + rect.width / 2 });
    }

    if (centers.length === 0) {
      const el = wordRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const norm = clamp((clientX - rect.left) / rect.width, 0, 1);
      return norm * (CHARS.length - 1);
    }

    if (centers.length === 1 || clientX <= centers[0].cx) {
      return clamp(centers[0].idx, 0, CHARS.length - 1);
    }

    const last = centers[centers.length - 1];
    if (clientX >= last.cx) {
      return clamp(last.idx, 0, CHARS.length - 1);
    }

    for (let i = 0; i < centers.length - 1; i++) {
      const a = centers[i];
      const b = centers[i + 1];
      if (clientX <= b.cx) {
        const span = b.cx - a.cx;
        if (span <= 0) return clamp(a.idx, 0, CHARS.length - 1);
        const t = clamp((clientX - a.cx) / span, 0, 1);
        return clamp(a.idx + (b.idx - a.idx) * t, 0, CHARS.length - 1);
      }
    }

    return clamp(last.idx, 0, CHARS.length - 1);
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
            >
              {ch}
            </span>
          ))}
        </span>
      </button>
    </div>
  );
}
