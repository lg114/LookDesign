"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Cloud } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { ElasticPillSwitch, type ElasticPillSwitchHandle } from "./ElasticPillSwitch";

export function Demo({ interactive = false, playing = false }: SpecimenComponentProps) {
  const { userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);
  const labelId = useId();
  const descId = useId();

  const [checked, setChecked] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const switchRef = useRef<ElasticPillSwitchHandle | null>(null);
  const checkedRef = useRef(false);
  const prevInteractiveRef = useRef(interactive);

  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setLiveStatus("");
    }
  }, [interactive]);

  // Autonomous gallery choreography: press-elongate anticipation -> spring snap ON -> pause -> press-elongate -> snap OFF
  useEffect(() => {
    const handle = switchRef.current;
    if (!runAutoDemo) {
      if (!userTookControl) {
        checkedRef.current = false;
        setChecked(false);
        handle?.snap(false);
      }
      return;
    }

    let cancelled = false;
    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const runStep = () => {
      clearTimers();
      if (cancelled) return;
      if (document.hidden) {
        timers.push(window.setTimeout(runStep, 900));
        return;
      }

      switchRef.current?.pressAnticipation();

      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          const next = !checkedRef.current;
          checkedRef.current = next;
          setChecked(next);
          switchRef.current?.impulse(next ? 3.2 : -3.2);
        }, 250)
      );

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) runStep();
        }, 1850)
      );
    };

    timers.push(window.setTimeout(runStep, 620));
    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [runAutoDemo, userTookControl]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 select-none">
      <div
        data-testid="elastic-pill-switch-row"
        className="flex w-[248px] max-w-full items-center justify-between gap-3 rounded-[16px] bg-[#1C1C1C] px-3.5 py-3"
      >
        <div
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            stopAutoDemo();
            const next = !checkedRef.current;
            checkedRef.current = next;
            setChecked(next);
            setLiveStatus(next ? "Auto-save on" : "Auto-save off");
            switchRef.current?.impulse(next ? 3.4 : -3.4);
          }}
          className={`flex min-w-0 items-center gap-2.5 ${interactive ? "cursor-pointer" : ""}`}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[10px] transition-colors duration-200"
            style={{
              backgroundColor: checked ? "rgba(34, 197, 94, 0.14)" : "#262626",
              color: checked ? "#4ADE80" : "#9A9A9A",
            }}
          >
            <Cloud className="h-[15px] w-[15px]" strokeWidth={1.85} aria-hidden="true" />
          </span>

          <div className="flex min-w-0 flex-col">
            <span
              id={labelId}
              className="truncate text-[13px] leading-[1.2] font-medium tracking-[-0.015em] text-[#F2F2F2]"
            >
              Auto-save
            </span>
            <span
              id={descId}
              className="mt-[2px] truncate text-[11px] leading-[1.2] font-normal text-[#858585]"
            >
              {checked ? "Syncing live" : "Paused"}
            </span>
          </div>
        </div>

        <div
          onPointerDownCapture={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            stopAutoDemo();
          }}
          onClickCapture={(e) => {
            if (!interactive) return;
            e.stopPropagation();
          }}
        >
          <ElasticPillSwitch
            ref={switchRef}
            checked={checked}
            disabled={!interactive}
            ariaLabelledBy={labelId}
            ariaDescribedBy={descId}
            onCheckedChange={(next) => {
              stopAutoDemo();
              checkedRef.current = next;
              setChecked(next);
              setLiveStatus(next ? "Auto-save on" : "Auto-save off");
            }}
          />
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
