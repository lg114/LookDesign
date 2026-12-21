"use client";

import React, { useEffect, useRef } from "react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { MagneticDropzone, type MagneticDropzoneHandle } from "./MagneticDropzone";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );
  const dropzoneRef = useRef<MagneticDropzoneHandle | null>(null);
  const reducedRef = useRef(reducedMotion);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const handle = dropzoneRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        handle?.reset(false, false);
      }
      return;
    }

    let active = true;
    let demoTimer: number | null = null;
    let demoRaf = 0;

    const clearAll = () => {
      if (demoTimer !== null) {
        window.clearTimeout(demoTimer);
        demoTimer = null;
      }
      if (demoRaf !== 0) {
        window.cancelAnimationFrame(demoRaf);
        demoRaf = 0;
      }
    };

    const schedule = (fn: () => void, ms: number) => {
      demoTimer = window.setTimeout(() => {
        demoTimer = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runCycle = () => {
      if (!active) return;
      const d = dropzoneRef.current;
      if (!d) return;

      if (reducedRef.current) {
        d.commitSampleUpload(false);
        schedule(() => {
          if (!active) return;
          d.reset(true, false);
          schedule(runCycle, 760);
        }, 1760);
        return;
      }

      d.setDemoPose({ dragging: true, chipScale: 1.06 });

      const startTs = performance.now();
      const glideMs = 780;

      const animateApproach = (now: number) => {
        if (!active) return;
        const t = clamp((now - startTs) / glideMs, 0, 1);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        const chipX = Math.sin(t * Math.PI) * 14;
        const chipY = eased * 78;
        const proximity = clamp((chipY - 18) / 52, 0, 1);

        dropzoneRef.current?.setDemoPose({
          dragging: true,
          chipX,
          chipY,
          chipRotate: Math.cos(t * Math.PI) * -3.5,
          magnet: proximity,
          wellScale: 1 - proximity * 0.028,
          leanX: (chipX / 24) * 3.5 * proximity,
          leanY: -2.5 * proximity,
          armed: proximity > 0.65,
        });

        if (t < 1) {
          demoRaf = window.requestAnimationFrame(animateApproach);
        } else {
          demoRaf = 0;
          schedule(() => {
            if (!active) return;
            dropzoneRef.current?.commitSampleUpload(false);
            schedule(() => {
              if (!active) return;
              dropzoneRef.current?.reset(true, false);
              schedule(runCycle, 760);
            }, 2820);
          }, 220);
        }
      };

      demoRaf = window.requestAnimationFrame(animateApproach);
    };

    schedule(runCycle, 720);

    return () => {
      active = false;
      clearAll();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div
      onPointerDownCapture={stopAutoDemo}
      onDragOverCapture={stopAutoDemo}
      onDropCapture={stopAutoDemo}
      onKeyDownCapture={stopAutoDemo}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none"
    >
      <MagneticDropzone
        ref={dropzoneRef}
        hideIdleChip
        browseOnClick={false}
        disabled={!interactive}
      />
    </div>
  );
}
