"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, easeOutExpo } from "@/lib/motion";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const WAVE_START_R = 6.2; // Starts right at the 56px button edge — zero hidden dead-zone delay
const WAVE_END_R = 76;    // Clears 70.71 corner diagonal of 100×100 viewBox cleanly
const WAVE_DURATION_MS = 520;
const MAX_CONCURRENT_WAVES = 4;

interface RadialWave {
  id: number;
  toLight: boolean;
  startTs: number;
}

interface SurfaceState {
  baseLight: boolean;
  waves: RadialWave[];
}

function computeWaveRadius(startTs: number, now: number): number {
  const t = clamp((now - startTs) / WAVE_DURATION_MS, 0, 1);
  return WAVE_START_R + (WAVE_END_R - WAVE_START_R) * easeOutExpo(t);
}

export function ThemeEclipseToggle({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const maskId = useId();
  const revealMaskId = useId();

  const [isLight, setIsLight] = useState(false);
  const [surface, setSurface] = useState<SurfaceState>({ baseLight: false, waves: [] });
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);

  const isLightRef = useRef(false);
  const reducedRef = useRef(false);
  const nextWaveIdRef = useRef(1);
  const wavesRef = useRef<RadialWave[]>([]);
  const rafIdRef = useRef(0);
  const circleRefs = useRef(new Map<number, SVGCircleElement>());

  useEffect(() => {
    isLightRef.current = isLight;
  }, [isLight]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      setSurface((prev) =>
        prev.waves.length === 0
          ? prev
          : { baseLight: isLightRef.current, waves: [] }
      );
    }
  }, [reducedMotion]);

  useEffect(() => {
    if (!interactive) {
      setIsHovered(false);
      setIsPressed(false);
    }
  }, [interactive]);

  const launchTransition = useCallback((nextLight: boolean) => {
    if (nextLight === isLightRef.current) return;
    isLightRef.current = nextLight;
    setIsLight(nextLight);

    if (reducedRef.current) {
      setSurface({ baseLight: nextLight, waves: [] });
      return;
    }

    const wave: RadialWave = {
      id: nextWaveIdRef.current++,
      toLight: nextLight,
      startTs: performance.now(),
    };
    setSurface((prev) => {
      const nextWaves = [...prev.waves, wave];
      if (nextWaves.length > MAX_CONCURRENT_WAVES) {
        const dropCount = nextWaves.length - MAX_CONCURRENT_WAVES;
        const evicted = nextWaves[dropCount - 1];
        return {
          baseLight: evicted.toLight,
          waves: nextWaves.slice(dropCount),
        };
      }
      return {
        baseLight: prev.baseLight,
        waves: nextWaves,
      };
    });
  }, []);

  const toggle = useCallback(() => {
    launchTransition(!isLightRef.current);
  }, [launchTransition]);

  // Single demand-driven rAF concentric wave loop (never torn down when appending rapid-click waves)
  const runWaveLoop = useCallback(() => {
    if (rafIdRef.current !== 0) return;

    const tick = (now: number) => {
      const current = wavesRef.current;
      if (current.length === 0) {
        rafIdRef.current = 0;
        return;
      }

      let latestDone: RadialWave | null = null;

      for (const wave of current) {
        const t = clamp((now - wave.startTs) / WAVE_DURATION_MS, 0, 1);
        const r = WAVE_START_R + (WAVE_END_R - WAVE_START_R) * easeOutExpo(t);
        const el = circleRefs.current.get(wave.id);
        if (el) el.setAttribute("r", r.toFixed(2));
        if (t >= 1) latestDone = wave;
      }

      if (latestDone) {
        const doneId = latestDone.id;
        const doneLight = latestDone.toLight;
        const remaining = current.filter((w) => w.id > doneId);
        wavesRef.current = remaining;
        setSurface((prev) => {
          const hasOlder = prev.waves.some((w) => w.id <= doneId);
          return hasOlder
            ? { baseLight: doneLight, waves: prev.waves.filter((w) => w.id > doneId) }
            : prev;
        });
        if (remaining.length === 0) {
          rafIdRef.current = 0;
          return;
        }
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    wavesRef.current = surface.waves;
    if (surface.waves.length > 0) {
      runWaveLoop();
    } else if (rafIdRef.current !== 0) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
  }, [surface.waves, runWaveLoop]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== 0) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  // Autonomous showcase loop when idle
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) launchTransition(false);
      return;
    }

    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) launchTransition(true);
      intervalId = window.setInterval(() => {
        if (!document.hidden) toggle();
      }, 2200);
    }, 360);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl, launchTransition, toggle]);

  const { baseLight, waves } = surface;
  const showLightLayer = baseLight || waves.length > 0;
  const hoverActive = interactive && isHovered;
  const pressActive = interactive && isPressed;

  const svgRotate = isLight
    ? hoverActive ? 15 : 0
    : hoverActive ? -6 : -16;

  const maskTranslate = isLight
    ? "translate3d(10px, -10px, 0)"
    : hoverActive
      ? "translate3d(0.9px, -0.9px, 0)"
      : "translate3d(0px, 0px, 0)";

  const discScale = isLight
    ? pressActive ? 0.54 : hoverActive ? 0.61 : 0.58
    : pressActive ? 0.94 : 1;

  return (
    <div className="relative isolate flex h-full w-full items-center justify-center overflow-hidden rounded-[inherit] select-none">
      {/* Single-Mask Concentric Outward Radial Surface (edge-start, rapid-click interruptible, zero dark-corner white bleed) */}
      {showLightLayer ? (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {waves.length > 0 ? (
            <>
              <defs>
                <mask id={revealMaskId}>
                  <rect x="0" y="0" width="100" height="100" fill={baseLight ? "white" : "black"} />
                  {waves.map((wave) => (
                    <circle
                      key={wave.id}
                      ref={(el) => {
                        if (el) {
                          if (!el.hasAttribute("r")) {
                            el.setAttribute("r", computeWaveRadius(wave.startTs, performance.now()).toFixed(2));
                          }
                          circleRefs.current.set(wave.id, el);
                        } else {
                          circleRefs.current.delete(wave.id);
                        }
                      }}
                      cx="50"
                      cy="50"
                      fill={wave.toLight ? "white" : "black"}
                    />
                  ))}
                </mask>
              </defs>
              <rect x="0" y="0" width="100" height="100" fill="#EAEAEA" mask={`url(#${revealMaskId})`} />
            </>
          ) : (
            <rect x="0" y="0" width="100" height="100" fill="#EAEAEA" />
          )}
        </svg>
      ) : null}

      {/* Restrained Monochrome Eclipse Disc Toggle Button */}
      <button
        type="button"
        data-testid="theme-eclipse-toggle"
        disabled={!interactive}
        aria-pressed={isLight}
        aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
        onPointerEnter={(e) => {
          if (!interactive || e.pointerType === "touch") return;
          setIsHovered(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          setIsHovered(false);
          setIsPressed(false);
        }}
        onPointerDown={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          setIsPressed(true);
        }}
        onPointerUp={() => setIsPressed(false)}
        onPointerCancel={() => setIsPressed(false)}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          stopAutoDemo();
          setIsPressed(false);
          toggle();
        }}
        className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full transition-[background-color,color,box-shadow,transform] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isLight
            ? "bg-[#FFFFFF] text-[#111111] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.06)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/40"
            : "bg-[#222222] text-[#FAFAFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.09),inset_0_0_0_1px_rgba(255,255,255,0.07),0_1px_2px_rgba(0,0,0,0.45),0_6px_16px_rgba(0,0,0,0.32)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
        } ${
          interactive
            ? isLight
              ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#F5F5F5] [@media(hover:hover)]:hover:shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.85),0_2px_4px_rgba(0,0,0,0.09),0_6px_14px_rgba(0,0,0,0.07)] active:scale-[0.91] active:shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.08)]"
              : "cursor-pointer [@media(hover:hover)]:hover:bg-[#2B2B2B] [@media(hover:hover)]:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_0_0_1px_rgba(255,255,255,0.09),0_2px_4px_rgba(0,0,0,0.5),0_8px_18px_rgba(0,0,0,0.36)] active:scale-[0.91] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_0_1px_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.45)]"
            : "pointer-events-none"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="h-[22px] w-[22px] overflow-visible motion-reduce:!transition-none"
          style={{
            transform: `rotate(${svgRotate}deg)`,
            transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="24" height="24" fill="white" />
              <circle
                cx="16.8"
                cy="7.2"
                r="6.2"
                fill="black"
                className="motion-reduce:!transition-none"
                style={{
                  transform: maskTranslate,
                  transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            </mask>
          </defs>

          {/* Central Eclipse Disc */}
          <circle
            cx="12"
            cy="12"
            r="7.4"
            fill="currentColor"
            mask={`url(#${maskId})`}
            className="motion-reduce:!transition-none"
            style={{
              transformOrigin: "12px 12px",
              transform: `scale(${discScale})`,
              transition: "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />

          {/* 8 Staggered Radial Sun Rays */}
          <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            {RAY_ANGLES.map((deg, idx) => (
              <g key={deg} transform={`rotate(${deg} 12 12)`}>
                <line
                  x1="12"
                  y1="2.2"
                  x2="12"
                  y2="4.1"
                  className="motion-reduce:!transition-none"
                  style={{
                    transformOrigin: "12px 3.15px",
                    opacity: isLight ? 1 : 0,
                    transform: isLight
                      ? `translateY(${hoverActive ? "-0.55px" : "0px"}) scaleY(1)`
                      : "translateY(4.2px) scaleY(0.35)",
                    transition: isLight
                      ? `opacity 240ms cubic-bezier(0.22, 1, 0.36, 1) ${55 + idx * 14}ms, transform 380ms cubic-bezier(0.22, 1, 0.36, 1) ${45 + idx * 14}ms`
                      : "opacity 150ms ease-out 0ms, transform 260ms cubic-bezier(0.32, 0.72, 0, 1) 0ms",
                  }}
                />
              </g>
            ))}
          </g>
        </svg>
      </button>
    </div>
  );
}
