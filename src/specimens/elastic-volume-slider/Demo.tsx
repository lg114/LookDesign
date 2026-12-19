"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import {
  ElasticVolumeSlider,
  type ElasticVolumeSliderHandle,
} from "./ElasticVolumeSlider";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const sliderRef = useRef<ElasticVolumeSliderHandle | null>(null);
  const [value, setValue] = useState(64);

  useEffect(() => {
    const handle = sliderRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        setValue(64);
        handle?.reset();
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const wait = (ms: number, fn: () => void) => {
      timers.push(
        window.setTimeout(() => {
          if (!cancelled) fn();
        }, ms)
      );
    };

    const runCycle = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
      if (cancelled) return;
      if (document.hidden) {
        wait(900, runCycle);
        return;
      }

      // Sweep down to mute -> rubber-pull left -> snap release -> sweep up to 100% -> pull right -> settle
      wait(350, () => {
        setValue(0);
        wait(360, () => {
          sliderRef.current?.setStretch(-7);
          wait(420, () => {
            sliderRef.current?.releaseStretch();
            wait(820, () => {
              setValue(100);
              wait(420, () => {
                sliderRef.current?.setStretch(7);
                wait(420, () => {
                  sliderRef.current?.releaseStretch();
                  wait(900, () => {
                    setValue(64);
                    wait(1450, runCycle);
                  });
                });
              });
            });
          });
        });
      });
    };

    runCycle();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none"
    >
      <ElasticVolumeSlider
        ref={sliderRef}
        value={value}
        disabled={!interactive}
        onValueChange={(next) => {
          stopAutoDemo();
          setValue(next);
        }}
      />
    </div>
  );
}
