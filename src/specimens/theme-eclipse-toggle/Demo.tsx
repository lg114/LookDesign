"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { clamp, easeOutExpo } from "@/lib/motion";
import { ThemeEclipseToggle } from "./ThemeEclipseToggle";

const WAVE_START_R = 6.2;
const WAVE_END_R = 76;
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

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const revealMaskId = useId();

  const [siteIsLight, setSiteIsLight] = useState(false);
  const [isLight, setIsLight] = useState(false);
  const [surface, setSurface] = useState<SurfaceState>({ baseLight: false, waves: [] });

  const siteIsLightRef = useRef(false);
  const isLightRef = useRef(false);
  const reducedRef = useRef(false);
  const nextWaveIdRef = useRef(1);
  const wavesRef = useRef<RadialWave[]>([]);
  const rafIdRef = useRef(0);
  const circleRefs = useRef(new Map<number, SVGCircleElement>());

  useLayoutEffect(() => {
    const syncSiteTheme = () => {
      const nextSiteLight = !document.documentElement.classList.contains("dark");
      if (nextSiteLight === siteIsLightRef.current) return;
      siteIsLightRef.current = nextSiteLight;
      isLightRef.current = nextSiteLight;
      setSiteIsLight(nextSiteLight);
      setIsLight(nextSiteLight);
      setSurface({ baseLight: nextSiteLight, waves: [] });
    };

    syncSiteTheme();
    const mo = new MutationObserver(syncSiteTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    isLightRef.current = isLight;
  }, [isLight]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      setSurface((prev) =>
        prev.waves.length === 0 ? prev : { baseLight: isLightRef.current, waves: [] }
      );
    }
  }, [reducedMotion]);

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
        return { baseLight: evicted.toLight, waves: nextWaves.slice(dropCount) };
      }
      return { baseLight: prev.baseLight, waves: nextWaves };
    });
  }, []);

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
        circleRefs.current.get(wave.id)?.setAttribute("r", r.toFixed(2));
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
    if (surface.waves.length > 0) runWaveLoop();
    else if (rafIdRef.current !== 0) {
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

  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) launchTransition(siteIsLightRef.current);
      return;
    }

    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      if (!document.hidden) launchTransition(!siteIsLightRef.current);
      intervalId = window.setInterval(() => {
        if (!document.hidden) launchTransition(!isLightRef.current);
      }, 2200);
    }, 360);

    return () => {
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [runAutoDemo, userTookControl, launchTransition, siteIsLight]);

  const { baseLight, waves } = surface;
  const settledLight = baseLight && waves.length === 0;
  const lightSurfaceHex = siteIsLight ? "#FFFFFF" : "#EAEAEA";

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className={`relative isolate flex h-full w-full items-center justify-center overflow-hidden rounded-[inherit] select-none ${
        settledLight ? (siteIsLight ? "bg-[#FFFFFF]" : "bg-[#EAEAEA]") : "bg-[#141414]"
      }`}
    >
      {waves.length > 0 ? (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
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
          <rect x="0" y="0" width="100" height="100" fill={lightSurfaceHex} mask={`url(#${revealMaskId})`} />
        </svg>
      ) : null}

      <ThemeEclipseToggle
        isLight={isLight}
        disabled={!interactive}
        className={
          siteIsLight && isLight
            ? "!bg-[#EFEFEF] [@media(hover:hover)]:hover:!bg-[#E4E4E4]"
            : ""
        }
        onChange={(next) => {
          stopAutoDemo();
          launchTransition(next);
        }}
      />
    </div>
  );
}
