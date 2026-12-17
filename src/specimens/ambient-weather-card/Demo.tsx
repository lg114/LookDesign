"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  AmbientWeatherCard,
  WEATHER_PRESETS,
  type WeatherId,
} from "./AmbientWeatherCard";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const [weather, setWeather] = useState<WeatherId>("clear");
  const prevInteractiveRef = useRef(interactive);

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setWeather("clear");
    }
  }, [interactive]);

  // Autonomous showcase: smoothly tours all 6 weather states
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        setWeather("clear");
      }
      return;
    }

    let active = true;
    let timerId: number | null = null;

    const schedule = (waitMs: number) => {
      timerId = window.setTimeout(() => {
        timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        setWeather((prev) => {
          const idx = WEATHER_PRESETS.findIndex((p) => p.id === prev);
          const nextIdx = idx >= 0 ? (idx + 1) % WEATHER_PRESETS.length : 0;
          return WEATHER_PRESETS[nextIdx].id;
        });
        schedule(2250);
      }, waitMs);
    };

    schedule(1250);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <AmbientWeatherCard
        weather={weather}
        disabled={!interactive}
        onWeatherChange={setWeather}
        onInteract={stopAutoDemo}
      />
    </div>
  );
}
