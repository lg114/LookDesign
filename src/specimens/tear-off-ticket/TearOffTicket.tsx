"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowDown, Check } from "lucide-react";

export type TearDir = "down" | "up";

export interface TearOffTicketHandle {
  tear: (dir?: TearDir) => void;
  reset: () => void;
  snap: (torn: boolean) => void;
}

export interface TearOffTicketProps {
  eyebrow?: string;
  title?: string;
  meta?: string;
  tearLabel?: string;
  checkedInLabel?: string;
  /** Fired once when the stub rips free. */
  onCheckIn?: () => void;
  /** Allow clicking the checked-in ticket to re-attach a fresh stub. Default: true. */
  allowReset?: boolean;
  disabled?: boolean;
  ref?: React.Ref<TearOffTicketHandle>;
  className?: string;
}

const TICKET_W = 252;
const TICKET_H = 114;
const MAIN_W = 178;
const CENTERED_MAIN_X = (TICKET_W - MAIN_W) / 2;
const TEAR_DISTANCE = 68;
const PERF_COUNT = 8;

const MAIN_K = 270;
const MAIN_DAMP = 2 * Math.sqrt(MAIN_K) * 0.74;
const PEEL_K = 360;
const PEEL_DAMP = 2 * Math.sqrt(PEEL_K) * 0.74;
const STUB_GRAVITY = 720;

const MAIN_NOTCH_MASK =
  "radial-gradient(circle 7px at 100% 0%, transparent 98%, #000 100%), radial-gradient(circle 7px at 100% 100%, transparent 98%, #000 100%)";
const STUB_NOTCH_MASK =
  "radial-gradient(circle 7px at 0% 0%, transparent 98%, #000 100%), radial-gradient(circle 7px at 0% 100%, transparent 98%, #000 100%)";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

type TicketMode = "intact" | "peeling" | "flying" | "torn";

export function TearOffTicket({
  eyebrow = "Design Talk",
  title = "Admit One",
  meta = "Hall B · Seat A12",
  tearLabel = "Tear",
  checkedInLabel = "Checked in",
  onCheckIn,
  allowReset = true,
  disabled = false,
  ref,
  className = "",
}: TearOffTicketProps) {
  const [torn, setTorn] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [liveStatus, setLiveStatus] = useState("");

  const hostRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);
  const stubRef = useRef<HTMLButtonElement | null>(null);
  const perfRef = useRef<HTMLDivElement | null>(null);
  const toothRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const resetBtnRef = useRef<HTMLButtonElement | null>(null);

  const modeRef = useRef<TicketMode>("intact");
  const tearDirRef = useRef<TearDir>("down");
  const tornRef = useRef(false);
  const snappedTeethRef = useRef(0);
  const reducedRef = useRef(false);
  const onCheckInRef = useRef(onCheckIn);
  const suppressClickRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const wakeRef = useRef<() => void>(() => {});

  const dragRef = useRef({
    tracking: false,
    dragging: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTs: 0,
    velP: 0,
  });

  const phys = useRef({
    mainX: 0, mainVx: 0, mainTargetX: 0,
    mainY: 0, mainVy: 0, mainTargetY: 0,
    mainRot: 0, mainVRot: 0, mainTargetRot: 0,
    peel: 0, peelVel: 0, peelTarget: 0,
    stubX: 0, stubVx: 0, stubY: 0, stubVy: 0,
    stubRot: 0, stubVRot: 0, stubOp: 1,
  });

  useEffect(() => {
    onCheckInRef.current = onCheckIn;
  }, [onCheckIn]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (disabled) setLiveStatus("");
  }, [disabled]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w <= 0) return;
      const next = Math.round(clamp(w / TICKET_W, 0.72, 1) * 1000) / 1000;
      setStageScale((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const syncPeelToStubPose = useCallback((peel: number, dir: TearDir) => {
    const p = phys.current;
    const t = clamp(peel, 0, 1.08);
    const sign = dir === "down" ? 1 : -1;
    p.stubX = t * 9.5;
    p.stubY = sign * t * 11;
    p.stubRot = sign * t * 22;
    p.stubOp = 1;
  }, []);

  const paintTicket = useCallback(() => {
    const p = phys.current;
    const mode = modeRef.current;
    const dir = tearDirRef.current;

    if (mainRef.current) {
      mainRef.current.style.transform = `translate(${p.mainX.toFixed(2)}px, ${p.mainY.toFixed(2)}px) rotate(${p.mainRot.toFixed(2)}deg)`;
    }
    if (stubRef.current) {
      stubRef.current.style.transformOrigin = dir === "down" ? "0% 100%" : "0% 0%";
      const sx = MAIN_W + p.mainX + p.stubX;
      const sy = p.mainY + p.stubY;
      stubRef.current.style.transform = `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px) rotate(${p.stubRot.toFixed(2)}deg)`;
      stubRef.current.style.opacity = clamp(p.stubOp, 0, 1).toFixed(3);
    }
    if (perfRef.current) {
      if (mode === "flying" || mode === "torn") {
        perfRef.current.style.opacity = "0";
      } else {
        perfRef.current.style.transform = `translate(${(MAIN_W + p.mainX).toFixed(2)}px, ${p.mainY.toFixed(2)}px) rotate(${p.mainRot.toFixed(2)}deg)`;
        perfRef.current.style.opacity = "1";
        const progress = clamp(p.peel, 0, 1);
        for (let i = 0; i < PERF_COUNT; i++) {
          const toothEl = toothRefs.current[i];
          if (!toothEl) continue;
          const order = dir === "down" ? i : PERF_COUNT - 1 - i;
          const threshold = (order + 0.55) / PERF_COUNT;
          const broken = progress >= threshold;
          const nearRip = !broken && progress >= threshold - 0.16;
          if (broken) {
            toothEl.style.opacity = "0";
            toothEl.style.transform = "scaleY(0.2)";
            toothEl.style.backgroundColor = "var(--perf-idle)";
          } else if (nearRip) {
            toothEl.style.opacity = "1";
            toothEl.style.transform = "scaleX(1.35)";
            toothEl.style.backgroundColor = "var(--perf-rip)";
          } else {
            toothEl.style.opacity = "1";
            toothEl.style.transform = "scale(1)";
            toothEl.style.backgroundColor = "var(--perf-idle)";
          }
        }
      }
    }
  }, []);

  const snapState = useCallback(
    (isTorn: boolean) => {
      tornRef.current = isTorn;
      modeRef.current = isTorn ? "torn" : "intact";
      snappedTeethRef.current = isTorn ? PERF_COUNT : 0;
      setTorn(isTorn);

      const p = phys.current;
      p.mainX = isTorn ? CENTERED_MAIN_X : 0;
      p.mainVx = 0; p.mainTargetX = p.mainX;
      p.mainY = 0; p.mainVy = 0; p.mainTargetY = 0;
      p.mainRot = 0; p.mainVRot = 0; p.mainTargetRot = 0;
      p.peel = isTorn ? 1 : 0; p.peelVel = 0; p.peelTarget = p.peel;
      p.stubX = isTorn ? 52 : 0; p.stubVx = 0;
      p.stubY = isTorn ? 96 : 0; p.stubVy = 0;
      p.stubRot = isTorn ? 34 : 0; p.stubVRot = 0;
      p.stubOp = isTorn ? 0 : 1;
      paintTicket();
    },
    [paintTicket]
  );

  useLayoutEffect(() => {
    paintTicket();
  }, [paintTicket]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) snapState(tornRef.current);
  }, [reducedMotion, snapState]);

  const applyToothTicks = useCallback((peel: number, dir: TearDir) => {
    const snapped = Math.min(PERF_COUNT, Math.floor(clamp(peel, 0, 1) * PERF_COUNT + 0.45));
    if (snapped > snappedTeethRef.current && !reducedRef.current) {
      const sign = dir === "down" ? 1 : -1;
      phys.current.mainVy += sign * 18;
      phys.current.mainVRot += -sign * 4.5;
    }
    snappedTeethRef.current = snapped;
  }, []);

  const triggerRip = useCallback(
    (velP = 3.2, focusReset = false, announce = true) => {
      if (tornRef.current) return;
      clearTimers();
      tornRef.current = true;
      setTorn(true);
      if (announce) setLiveStatus(checkedInLabel);
      onCheckInRef.current?.();

      if (reducedRef.current) {
        snapState(true);
        if (focusReset && allowReset) requestAnimationFrame(() => resetBtnRef.current?.focus());
        return;
      }

      const dir = tearDirRef.current;
      const sign = dir === "down" ? 1 : -1;
      modeRef.current = "flying";
      const p = phys.current;
      syncPeelToStubPose(Math.max(p.peel, 0.92), dir);

      p.mainTargetX = CENTERED_MAIN_X;
      p.mainTargetY = 0;
      p.mainTargetRot = 0;
      p.mainVx = -60;
      p.mainVy = -sign * 95;
      p.mainVRot = sign * 18;

      const speed = clamp(Math.abs(velP), 2.2, 8.5);
      p.stubVx = 95 + speed * 22;
      p.stubVy = sign === 1 ? 150 + speed * 38 : -(135 + speed * 26);
      p.stubVRot = sign * (82 + speed * 14);
      wakeRef.current();
      if (focusReset && allowReset) requestAnimationFrame(() => resetBtnRef.current?.focus());
    },
    [allowReset, checkedInLabel, clearTimers, snapState, syncPeelToStubPose]
  );

  const resetTicket = useCallback(
    (focusStub = false, announce = true) => {
      if (!allowReset) return;
      clearTimers();
      tornRef.current = false;
      snappedTeethRef.current = 0;
      tearDirRef.current = "down";
      setTorn(false);
      if (announce) setLiveStatus("Ticket reset");

      if (reducedRef.current) {
        snapState(false);
        if (focusStub) requestAnimationFrame(() => stubRef.current?.focus());
        return;
      }

      modeRef.current = "intact";
      const p = phys.current;
      p.mainTargetX = 0; p.mainTargetY = 0; p.mainTargetRot = 0;
      p.peel = 0.28; p.peelVel = 0; p.peelTarget = 0;
      syncPeelToStubPose(p.peel, "down");
      paintTicket();
      wakeRef.current();
      if (focusStub) requestAnimationFrame(() => stubRef.current?.focus());
    },
    [allowReset, clearTimers, paintTicket, snapState, syncPeelToStubPose]
  );

  const playAutoTear = useCallback(
    (dir: TearDir = "down", focusReset = false, announce = true) => {
      if (tornRef.current) return;
      clearTimers();
      tearDirRef.current = dir;
      snappedTeethRef.current = 0;
      if (reducedRef.current) {
        triggerRip(3.4, focusReset, announce);
        return;
      }
      modeRef.current = "peeling";
      phys.current.peelTarget = 0.96;
      phys.current.peelVel = 1.6;
      wakeRef.current();
      timersRef.current.push(
        window.setTimeout(() => {
          if (!tornRef.current && modeRef.current === "peeling") {
            triggerRip(3.8, focusReset, announce);
          }
        }, 390)
      );
    },
    [clearTimers, triggerRip]
  );

  useImperativeHandle(
    ref,
    () => ({
      tear(dir = "down") {
        playAutoTear(dir, false, false);
      },
      reset() {
        resetTicket(false, false);
      },
      snap(nextTorn) {
        clearTimers();
        snapState(nextTorn);
      },
    }),
    [clearTimers, playAutoTear, resetTicket, snapState]
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      if (reducedRef.current) {
        snapState(tornRef.current);
        lastTs = 0;
        return;
      }

      const p = phys.current;
      const mode = modeRef.current;
      const dir = tearDirRef.current;
      const sign = dir === "down" ? 1 : -1;
      let active = false;

      if (mode === "peeling") {
        if (!dragRef.current.dragging) {
          p.peelVel += ((p.peelTarget - p.peel) * 52 - p.peelVel * 11) * dt;
          p.peel = clamp(p.peel + p.peelVel * dt, 0, 1);
          active = true;
        }
        applyToothTicks(p.peel, dir);
        syncPeelToStubPose(p.peel, dir);

        p.mainTargetX = 0;
        p.mainTargetY = sign * p.peel * 4.2;
        p.mainTargetRot = -sign * p.peel * 1.4;

        p.mainVx += ((p.mainTargetX - p.mainX) * MAIN_K - p.mainVx * MAIN_DAMP) * dt;
        p.mainX += p.mainVx * dt;
        p.mainVy += ((p.mainTargetY - p.mainY) * MAIN_K - p.mainVy * MAIN_DAMP) * dt;
        p.mainY += p.mainVy * dt;
        p.mainVRot += ((p.mainTargetRot - p.mainRot) * MAIN_K - p.mainVRot * MAIN_DAMP) * dt;
        p.mainRot += p.mainVRot * dt;

        if (Math.abs(p.mainTargetY - p.mainY) > 0.05 || Math.abs(p.mainVy) > 0.4 || Math.abs(p.mainVRot) > 0.2) {
          active = true;
        }
      } else if (mode === "flying") {
        p.mainVx += ((p.mainTargetX - p.mainX) * MAIN_K - p.mainVx * MAIN_DAMP) * dt;
        p.mainX += p.mainVx * dt;
        p.mainVy += ((p.mainTargetY - p.mainY) * MAIN_K - p.mainVy * MAIN_DAMP) * dt;
        p.mainY += p.mainVy * dt;
        p.mainVRot += ((p.mainTargetRot - p.mainRot) * MAIN_K - p.mainVRot * MAIN_DAMP) * dt;
        p.mainRot += p.mainVRot * dt;

        const mainDone =
          Math.abs(p.mainTargetX - p.mainX) < 0.08 && Math.abs(p.mainVx) < 0.4 &&
          Math.abs(p.mainTargetY - p.mainY) < 0.08 && Math.abs(p.mainVy) < 0.4 &&
          Math.abs(p.mainRot) < 0.06 && Math.abs(p.mainVRot) < 0.25;
        if (mainDone) {
          p.mainX = p.mainTargetX; p.mainVx = 0;
          p.mainY = p.mainTargetY; p.mainVy = 0;
          p.mainRot = 0; p.mainVRot = 0;
        } else {
          active = true;
        }

        p.stubX += p.stubVx * dt;
        p.stubVy += STUB_GRAVITY * dt;
        p.stubY += p.stubVy * dt;
        p.stubRot += p.stubVRot * dt;
        p.stubOp = Math.max(0, p.stubOp - dt * 2.5);
        if (p.stubOp > 0.005) active = true;
        else {
          p.stubOp = 0;
          if (mainDone) modeRef.current = "torn";
        }
      } else if (mode === "intact") {
        p.mainVx += ((p.mainTargetX - p.mainX) * MAIN_K - p.mainVx * MAIN_DAMP) * dt;
        p.mainX += p.mainVx * dt;
        p.mainVy += ((p.mainTargetY - p.mainY) * MAIN_K - p.mainVy * MAIN_DAMP) * dt;
        p.mainY += p.mainVy * dt;
        p.mainVRot += ((p.mainTargetRot - p.mainRot) * MAIN_K - p.mainVRot * MAIN_DAMP) * dt;
        p.mainRot += p.mainVRot * dt;

        p.peelVel += ((0 - p.peel) * PEEL_K - p.peelVel * PEEL_DAMP) * dt;
        p.peel += p.peelVel * dt;

        const mainDone =
          Math.abs(p.mainTargetX - p.mainX) < 0.08 && Math.abs(p.mainVx) < 0.4 &&
          Math.abs(p.mainY) < 0.08 && Math.abs(p.mainVy) < 0.4 && Math.abs(p.mainRot) < 0.06;
        const peelDone = Math.abs(p.peel) < 0.002 && Math.abs(p.peelVel) < 0.015;
        if (mainDone) {
          p.mainX = p.mainTargetX; p.mainVx = 0;
          p.mainY = 0; p.mainVy = 0;
          p.mainRot = 0; p.mainVRot = 0;
        } else active = true;

        if (peelDone) { p.peel = 0; p.peelVel = 0; snappedTeethRef.current = 0; }
        else active = true;

        syncPeelToStubPose(Math.max(0, p.peel), dir);
      }

      paintTicket();
      if (active) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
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
  }, [applyToothTicks, paintTicket, snapState, syncPeelToStubPose]);

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const d = dragRef.current;
    if (!d.tracking || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const wasDragging = d.dragging;
    d.tracking = false;
    d.dragging = false;
    d.pointerId = -1;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    if (tornRef.current) return;
    if (cancelled) {
      modeRef.current = "intact";
      phys.current.peelTarget = 0;
      phys.current.mainTargetX = 0; phys.current.mainTargetY = 0; phys.current.mainTargetRot = 0;
      wakeRef.current();
      return;
    }

    if (wasDragging) {
      suppressClickRef.current = true;
      requestAnimationFrame(() => { suppressClickRef.current = false; });
      if (phys.current.peel + Math.max(0, d.velP) * 0.095 >= 0.88) {
        triggerRip(Math.max(3.0, Math.abs(d.velP)));
      } else {
        modeRef.current = "intact";
        phys.current.peelTarget = 0;
        phys.current.mainTargetX = 0; phys.current.mainTargetY = 0; phys.current.mainTargetRot = 0;
        wakeRef.current();
      }
    }
  };

  return (
    <div
      ref={hostRef}
      className={`w-full max-w-[252px] select-none [--perf-idle:#C8C8C8] [--perf-rip:#737373] dark:[--perf-idle:#454545] dark:[--perf-rip:#7A7A7A] ${className}`}
    >
      <div
        className="relative"
        style={{
          width: `${(TICKET_W * stageScale).toFixed(2)}px`,
          height: `${(TICKET_H * stageScale).toFixed(2)}px`,
        }}
      >
        <div
          data-torn={torn ? "true" : "false"}
          className="relative h-[114px] w-[252px]"
          style={
            stageScale < 1
              ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" }
              : undefined
          }
        >
          <div
            ref={mainRef}
            className={`absolute top-0 left-0 z-10 flex h-[114px] w-[178px] flex-col justify-between rounded-l-[14px] rounded-r-[4px] px-4 py-3.5 transition-colors duration-200 ${
              torn
                ? "bg-[#ECECEC] dark:bg-[#242424]"
                : "bg-[#F2F2F2] dark:bg-[#212121]"
            }`}
            style={{
              maskImage: MAIN_NOTCH_MASK,
              WebkitMaskImage: MAIN_NOTCH_MASK,
              maskComposite: "intersect",
              WebkitMaskComposite: "source-in",
            }}
          >
            {allowReset ? (
              <button
                ref={resetBtnRef}
                type="button"
                aria-label={`${title} ${checkedInLabel}. Click to reset ticket.`}
                disabled={disabled || !torn}
                tabIndex={!disabled && torn ? 0 : -1}
                onClick={(e) => {
                  if (disabled) return;
                  e.stopPropagation();
                  resetTicket(e.detail === 0);
                }}
                className={`absolute inset-0 z-20 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                  !disabled && torn ? "cursor-pointer" : "pointer-events-none"
                }`}
              />
            ) : null}

            <div className="pointer-events-none relative z-10 flex flex-col">
              <span className="text-[9.5px] leading-none font-semibold tracking-[0.11em] text-[#666666] uppercase dark:text-[#7D7D7D]">
                {eyebrow}
              </span>
              <span className="mt-2 text-[17.5px] leading-[1.15] font-semibold tracking-[-0.025em] text-[#141414] dark:text-[#FAFAFA]">
                {title}
              </span>
            </div>

            <div className="pointer-events-none relative z-10 h-[16px]">
              <span
                aria-hidden={torn}
                className="absolute inset-0 flex items-center text-[11px] leading-none font-medium text-[#666666] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8C8C8C]"
                style={{
                  opacity: torn ? 0 : 1,
                  transform: torn ? "translate(0, -4px)" : "translate(0, 0)",
                }}
              >
                {meta}
              </span>
              <span
                aria-hidden={!torn}
                className="absolute inset-0 flex items-center gap-1.5 text-[11.5px] leading-none font-semibold text-[#16A34A] transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#4ADE80]"
                style={{
                  opacity: torn ? 1 : 0,
                  transform: torn ? "translate(0, 0)" : "translate(0, 5px)",
                  transitionDelay: torn ? "70ms" : "0ms",
                }}
              >
                <Check className="h-[12.5px] w-[12.5px] shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span>{checkedInLabel}</span>
              </span>
            </div>
          </div>

          <div
            ref={perfRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[11px] left-[-1px] z-30 flex h-[92px] w-[2px] flex-col items-center justify-between"
          >
            {Array.from({ length: PERF_COUNT }, (_, i) => (
              <span
                key={i}
                ref={(el) => {
                  toothRefs.current[i] = el;
                }}
                className="h-[5.5px] w-[1.5px] rounded-full bg-[#C8C8C8] transition-[opacity,transform,background-color] duration-75 dark:bg-[#454545]"
              />
            ))}
          </div>

          <button
            ref={stubRef}
            type="button"
            aria-label="Pull down or click to tear ticket stub and check in"
            disabled={disabled || torn}
            tabIndex={!disabled && !torn ? 0 : -1}
            onPointerDown={(e) => {
              if (disabled || tornRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
              e.stopPropagation();
              clearTimers();
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
              const now = performance.now();
              snappedTeethRef.current = 0;
              dragRef.current = {
                tracking: true,
                dragging: false,
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                lastY: e.clientY,
                lastTs: now,
                velP: 0,
              };
            }}
            onPointerMove={(e) => {
              const d = dragRef.current;
              if (!d.tracking || d.pointerId !== e.pointerId || tornRef.current) return;
              const rawDy = e.clientY - d.startY;
              const rawDx = Math.max(0, e.clientX - d.startX);
              if (!d.dragging && (Math.abs(rawDy) > 5 || rawDx > 8)) {
                d.dragging = true;
                tearDirRef.current = rawDy < -4 ? "up" : "down";
                modeRef.current = "peeling";
              }
              if (!d.dragging) return;

              const dir = tearDirRef.current;
              const signedTravel = dir === "down" ? Math.max(0, rawDy) : Math.max(0, -rawDy);
              const progress = clamp((signedTravel + rawDx * 0.35) / TEAR_DISTANCE, 0, 1.04);

              const now = performance.now();
              const dtSec = Math.max(0.001, (now - d.lastTs) / 1000);
              const signedDeltaY = dir === "down" ? e.clientY - d.lastY : d.lastY - e.clientY;
              d.velP = d.velP * 0.45 + (signedDeltaY / TEAR_DISTANCE / dtSec) * 0.55;
              d.lastY = e.clientY;
              d.lastTs = now;

              phys.current.peel = progress;
              phys.current.peelVel = 0;

              if (progress >= 1) {
                d.tracking = false;
                d.dragging = false;
                d.pointerId = -1;
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {}
                suppressClickRef.current = true;
                requestAnimationFrame(() => { suppressClickRef.current = false; });
                triggerRip(Math.max(3.2, Math.abs(d.velP)));
                return;
              }
              wakeRef.current();
            }}
            onPointerUp={(e) => finishDrag(e, false)}
            onPointerCancel={(e) => finishDrag(e, true)}
            onClick={(e) => {
              if (disabled || tornRef.current || suppressClickRef.current) return;
              e.stopPropagation();
              playAutoTear("down", e.detail === 0);
            }}
            className={`absolute top-0 left-0 z-20 flex h-[114px] w-[74px] flex-col items-center justify-center gap-1.5 rounded-l-[4px] rounded-r-[14px] bg-[#E7E7E7] text-[#525252] transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:bg-[#292929] dark:text-[#B8B8B8] dark:focus-visible:outline-white/45 ${
              !disabled && !torn
                ? "cursor-grab [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] active:cursor-grabbing dark:[@media(hover:hover)]:hover:bg-[#313131] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                : "pointer-events-none"
            }`}
            style={{
              touchAction: "none",
              maskImage: STUB_NOTCH_MASK,
              WebkitMaskImage: STUB_NOTCH_MASK,
              maskComposite: "intersect",
              WebkitMaskComposite: "source-in",
            }}
          >
            <span className="text-[11px] leading-none font-medium tracking-[0.02em]">{tearLabel}</span>
            <ArrowDown className="h-[14px] w-[14px]" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
