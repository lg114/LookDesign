"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Cloud } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";
import { capturePointer, clamp, releasePointer, springDamp, stepDt } from "@/lib/motion";

const TRACK_W = 62;
const PAD = 3;
const THUMB_BASE_W = 28;
const THUMB_PRESS_W = 37;
const THUMB_DRAG_W = 33;
const BASE_TRAVEL = TRACK_W - PAD * 2 - THUMB_BASE_W; // 28

const POS_K = 360;
const POS_DAMP = springDamp(POS_K, 0.76);
const WIDTH_K = 460;
const WIDTH_DAMP = springDamp(WIDTH_K, 0.78);
const SCALE_K = 420;
const SCALE_DAMP = springDamp(SCALE_K, 0.8);

// Track color endpoints: flat neutral dark #262626 -> restrained emerald #22C55E
const OFF_RGB = [38, 38, 38] as const;
const ON_RGB = [34, 197, 94] as const;

export function ElasticPillSwitch({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );
  const labelId = useId();
  const descId = useId();

  const [checked, setChecked] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const trackRef = useRef<HTMLButtonElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);

  const checkedRef = useRef(false);
  const pressedRef = useRef(false);
  const reducedRef = useRef(reducedMotion);
  const wakeRef = useRef<() => void>(() => {});
  const suppressClickRef = useRef(false);

  const dragRef = useRef({
    tracking: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startT: 0,
    lastX: 0,
    lastTs: 0,
    velT: 0,
  });

  const phys = useRef({
    t: 0,
    tVel: 0,
    tTarget: 0,
    w: THUMB_BASE_W,
    wVel: 0,
    wTarget: THUMB_BASE_W,
    scale: 1,
    scaleVel: 0,
    scaleTarget: 1,
  });

  const paintSwitch = useCallback(() => {
    const p = phys.current;
    const width = clamp(p.w, THUMB_BASE_W - 2, THUMB_PRESS_W + 3);
    const travel = Math.max(0, TRACK_W - PAD * 2 - width);
    const rawX = PAD + p.t * travel;
    const x = clamp(rawX, PAD - 1, TRACK_W - PAD - width + 1);

    const colorT = clamp(p.t, 0, 1);
    const r = Math.round(OFF_RGB[0] + (ON_RGB[0] - OFF_RGB[0]) * colorT);
    const g = Math.round(OFF_RGB[1] + (ON_RGB[1] - OFF_RGB[1]) * colorT);
    const b = Math.round(OFF_RGB[2] + (ON_RGB[2] - OFF_RGB[2]) * colorT);

    if (trackRef.current) {
      trackRef.current.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
      trackRef.current.style.transform = `scale(${p.scale.toFixed(4)})`;
    }
    if (thumbRef.current) {
      thumbRef.current.style.width = `${width.toFixed(2)}px`;
      thumbRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    }
  }, []);

  const snapToRest = useCallback(
    (nextChecked: boolean) => {
      const p = phys.current;
      p.t = nextChecked ? 1 : 0;
      p.tVel = 0;
      p.tTarget = p.t;
      p.w = THUMB_BASE_W;
      p.wVel = 0;
      p.wTarget = THUMB_BASE_W;
      p.scale = 1;
      p.scaleVel = 0;
      p.scaleTarget = 1;
      paintSwitch();
    },
    [paintSwitch]
  );

  const commitChecked = useCallback(
    (next: boolean, { announce = false, kickVel = 0 } = {}) => {
      checkedRef.current = next;
      setChecked(next);
      if (announce) {
        setLiveStatus(next ? "Auto-save on" : "Auto-save off");
      }

      const p = phys.current;
      p.tTarget = next ? 1 : 0;
      p.wTarget = THUMB_BASE_W;
      p.scaleTarget = 1;

      if (reducedRef.current) {
        snapToRest(next);
        return;
      }

      if (kickVel !== 0) {
        p.tVel = clamp(p.tVel + kickVel, -14, 14);
      }
      wakeRef.current();
    },
    [snapToRest]
  );

  // Initialize track fill and thumb position before first paint so React re-renders never overwrite live rAF styles
  useLayoutEffect(() => {
    paintSwitch();
  }, [paintSwitch]);

  // Sync reduced-motion ref in an effect (StrictMode-safe) and settle active springs cleanly when enabled
  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      pressedRef.current = false;
      dragRef.current.tracking = false;
      dragRef.current.dragging = false;
      snapToRest(checkedRef.current);
    }
  }, [reducedMotion, snapToRest]);

  // Abort any in-flight drag or press and reset manual live status whenever interactivity turns off
  useEffect(() => {
    if (!interactive) {
      const d = dragRef.current;
      if (d.tracking || d.dragging) {
        if (d.dragging && trackRef.current) {
          releasePointer(trackRef.current, d.pointerId);
        }
        d.tracking = false;
        d.dragging = false;
        d.pointerId = -1;
      }
      pressedRef.current = false;
      suppressClickRef.current = false;
      setLiveStatus("");
      const p = phys.current;
      p.tTarget = checkedRef.current ? 1 : 0;
      p.wTarget = THUMB_BASE_W;
      p.scaleTarget = 1;
      if (reducedRef.current) {
        snapToRest(checkedRef.current);
      } else {
        wakeRef.current();
      }
    }
  }, [interactive, snapToRest]);

  // Demand-driven 2nd-order rAF spring loop driving thumb position, elastic press elongation, and track scale
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;

      const p = phys.current;
      if (reducedRef.current) {
        snapToRest(checkedRef.current);
        lastTs = 0;
        return;
      }

      let allSettled = true;

      if (!dragRef.current.dragging) {
        p.tVel += ((p.tTarget - p.t) * POS_K - p.tVel * POS_DAMP) * dt;
        p.t += p.tVel * dt;
        if (Math.abs(p.tTarget - p.t) < 0.0015 && Math.abs(p.tVel) < 0.01) {
          p.t = p.tTarget;
          p.tVel = 0;
        } else {
          allSettled = false;
        }
      } else {
        allSettled = false;
      }

      p.wVel += ((p.wTarget - p.w) * WIDTH_K - p.wVel * WIDTH_DAMP) * dt;
      p.w += p.wVel * dt;
      if (Math.abs(p.wTarget - p.w) < 0.04 && Math.abs(p.wVel) < 0.2) {
        p.w = p.wTarget;
        p.wVel = 0;
      } else {
        allSettled = false;
      }

      p.scaleVel += ((p.scaleTarget - p.scale) * SCALE_K - p.scaleVel * SCALE_DAMP) * dt;
      p.scale += p.scaleVel * dt;
      if (Math.abs(p.scaleTarget - p.scale) < 0.0008 && Math.abs(p.scaleVel) < 0.008) {
        p.scale = p.scaleTarget;
        p.scaleVel = 0;
      } else {
        allSettled = false;
      }

      paintSwitch();
      if (!allSettled) {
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

    return () => {
      wakeRef.current = () => {};
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [paintSwitch, snapToRest]);

  // Autonomous gallery choreography: press-elongate anticipation -> spring snap ON -> pause -> press-elongate -> snap OFF
  useEffect(() => {
    if (!runAutoDemo) {
      if (!userTookControl) {
        pressedRef.current = false;
        checkedRef.current = false;
        setChecked(false);
        snapToRest(false);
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

      // Anticipation press stretch before releasing into opposite state
      const p = phys.current;
      p.wTarget = THUMB_PRESS_W;
      p.scaleTarget = 0.975;
      wakeRef.current();

      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          const next = !checkedRef.current;
          commitChecked(next, { kickVel: next ? 3.2 : -3.2 });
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
  }, [runAutoDemo, userTookControl, commitChecked, snapToRest]);

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d.tracking || d.pointerId !== e.pointerId) return;

    const wasDragging = d.dragging;
    d.tracking = false;
    d.dragging = false;
    d.pointerId = -1;
    pressedRef.current = false;
    releasePointer(e.currentTarget, e.pointerId);

    const p = phys.current;
    p.wTarget = THUMB_BASE_W;
    p.scaleTarget = 1;

    if (cancelled) {
      p.tTarget = checkedRef.current ? 1 : 0;
      wakeRef.current();
      return;
    }

    // Suppress the subsequent synthetic click event because pointerUp already resolved the toggle
    suppressClickRef.current = true;
    requestAnimationFrame(() => {
      suppressClickRef.current = false;
    });

    if (wasDragging) {
      const projected = p.t + d.velT * 0.08;
      const next = projected >= 0.5;
      p.tVel = clamp(d.velT * 0.45, -10, 10);
      commitChecked(next, { announce: next !== checkedRef.current });
      return;
    }

    // Check pointer stayed within button bounds on tap so dragging away cancels gracefully
    const rect = e.currentTarget.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left - 12 &&
      e.clientX <= rect.right + 12 &&
      e.clientY >= rect.top - 12 &&
      e.clientY <= rect.bottom + 12;

    if (inside) {
      const next = !checkedRef.current;
      commitChecked(next, { announce: true, kickVel: next ? 3.4 : -3.4 });
    } else {
      p.tTarget = checkedRef.current ? 1 : 0;
      wakeRef.current();
    }
  };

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
            commitChecked(next, { announce: true, kickVel: next ? 3.4 : -3.4 });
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

        <button
          ref={trackRef}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={labelId}
          aria-describedby={descId}
          data-testid="elastic-pill-switch"
          data-checked={checked ? "true" : "false"}
          disabled={!interactive}
          onPointerDown={(e) => {
            if (!interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
            e.stopPropagation();
            stopAutoDemo();
            capturePointer(e.currentTarget, e.pointerId);
            pressedRef.current = true;
            const now = performance.now();
            dragRef.current = {
              tracking: true,
              dragging: false,
              pointerId: e.pointerId,
              startX: e.clientX,
              startT: phys.current.t,
              lastX: e.clientX,
              lastTs: now,
              velT: 0,
            };
            if (!reducedRef.current) {
              phys.current.wTarget = THUMB_PRESS_W;
              phys.current.scaleTarget = 0.975;
              wakeRef.current();
            }
          }}
          onPointerMove={(e) => {
            const d = dragRef.current;
            if (!d.tracking || d.pointerId !== e.pointerId) return;
            const dx = e.clientX - d.startX;

            if (!d.dragging && Math.abs(dx) > 4) {
              d.dragging = true;
              if (!reducedRef.current) {
                phys.current.wTarget = THUMB_DRAG_W;
                wakeRef.current();
              }
            }
            if (!d.dragging) return;

            const now = performance.now();
            const dtSec = Math.max(0.001, (now - d.lastTs) / 1000);
            const rawT = d.startT + dx / BASE_TRAVEL;
            const dampedT =
              rawT < 0 ? rawT * 0.18 : rawT > 1 ? 1 + (rawT - 1) * 0.18 : rawT;

            const instantVel = ((e.clientX - d.lastX) / BASE_TRAVEL) / dtSec;
            d.velT = d.velT * 0.5 + instantVel * 0.5;
            d.lastX = e.clientX;
            d.lastTs = now;

            phys.current.t = dampedT;
            phys.current.tVel = 0;
            paintSwitch();
          }}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            if (suppressClickRef.current) return;
            stopAutoDemo();
            const next = !checkedRef.current;
            commitChecked(next, { announce: true, kickVel: next ? 3.4 : -3.4 });
          }}
          className={`relative h-[34px] w-[62px] shrink-0 rounded-full bg-[#262626] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white/50 ${
            interactive ? "cursor-pointer" : "pointer-events-none"
          }`}
          style={{ touchAction: "none" }}
        >
          <span
            ref={thumbRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] left-0 h-[28px] w-[28px] rounded-full bg-[#FAFAFA] will-change-transform"
          />
        </button>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
