"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Check } from "lucide-react";

export type TearDir = "down" | "up";

export interface TearOffTicketHandle {
  tear: (dir?: TearDir) => void;
  reset: () => void;
  snap: (torn: boolean) => void;
}

export interface TearOffTicketProps {
  eyebrow?: string; title?: string; meta?: string; tearLabel?: string; checkedInLabel?: string;
  onCheckIn?: () => void; allowReset?: boolean; disabled?: boolean;
  ref?: React.Ref<TearOffTicketHandle>; className?: string;
}

type TicketMode = "intact" | "peeling" | "flying" | "torn";

const TICKET_W = 252, TICKET_H = 114, MAIN_W = 178, CENTERED_MAIN_X = 37, TEAR_DISTANCE = 68, PERF_COUNT = 8;
const MAIN_K = 270, MAIN_C = 2 * Math.sqrt(MAIN_K) * 0.74;
const PEEL_K = 360, PEEL_C = 2 * Math.sqrt(PEEL_K) * 0.74;
const STUB_GRAVITY = 720;
const MAIN_NOTCH = "radial-gradient(circle 7px at 100% 0%, transparent 98%, #000 100%), radial-gradient(circle 7px at 100% 100%, transparent 98%, #000 100%)";
const STUB_NOTCH = "radial-gradient(circle 7px at 0% 0%, transparent 98%, #000 100%), radial-gradient(circle 7px at 0% 100%, transparent 98%, #000 100%)";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

export function TearOffTicket({
  eyebrow = "Design Talk", title = "Admit One", meta = "Hall B · Seat A12",
  tearLabel = "Tear", checkedInLabel = "Checked in",
  onCheckIn, allowReset = true, disabled = false, ref, className = "",
}: TearOffTicketProps) {
  const [torn, setTorn] = useState(false);
  const [hintDir, setHintDir] = useState<TearDir>("down");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [liveStatus, setLiveStatus] = useState("");

  const dom = useRef({
    host: null as HTMLDivElement | null, main: null as HTMLDivElement | null,
    stub: null as HTMLButtonElement | null, perf: null as HTMLDivElement | null,
    teeth: [] as Array<HTMLSpanElement | null>, resetBtn: null as HTMLButtonElement | null,
  });

  const rt = useRef({
    mode: "intact" as TicketMode, tearDir: "down" as TearDir, torn: false, snappedTeeth: 0,
    reduced: false, onCheckIn, suppressClick: false, timers: [] as number[], wake: () => {},
    drag: {
      tracking: false,
      dragging: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
      lastY: 0,
      lastTs: 0,
      velP: 0,
      pressDir: "down" as TearDir,
    },
    p: {
      mainX: 0, mainVx: 0, mainTargetX: 0, mainY: 0, mainVy: 0, mainTargetY: 0,
      mainRot: 0, mainVRot: 0, mainTargetRot: 0, peel: 0, peelVel: 0, peelTarget: 0,
      stubX: 0, stubVx: 0, stubY: 0, stubVy: 0, stubRot: 0, stubVRot: 0, stubOp: 1,
    },
  });

  useEffect(() => { rt.current.onCheckIn = onCheckIn; }, [onCheckIn]);
  useEffect(() => { if (disabled) setLiveStatus(""); }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = dom.current.host;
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
    for (const id of rt.current.timers) window.clearTimeout(id);
    rt.current.timers = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const syncPeelToStub = useCallback((peel: number, dir: TearDir) => {
    const p = rt.current.p, t = clamp(peel, 0, 1.08), sign = dir === "down" ? 1 : -1;
    p.stubX = t * 9.5; p.stubY = sign * t * 11; p.stubRot = sign * t * 22; p.stubOp = 1;
  }, []);

  const paintTicket = useCallback(() => {
    const { p, mode, tearDir: dir } = rt.current;
    const { main, stub, perf, teeth } = dom.current;
    if (main) main.style.transform = `translate(${p.mainX.toFixed(2)}px, ${p.mainY.toFixed(2)}px) rotate(${p.mainRot.toFixed(2)}deg)`;
    if (stub) {
      stub.style.transformOrigin = dir === "down" ? "0% 100%" : "0% 0%";
      stub.style.transform = `translate(${(MAIN_W + p.mainX + p.stubX).toFixed(2)}px, ${(p.mainY + p.stubY).toFixed(2)}px) rotate(${p.stubRot.toFixed(2)}deg)`;
      stub.style.opacity = clamp(p.stubOp, 0, 1).toFixed(3);
    }
    if (!perf) return;
    if (mode === "flying" || mode === "torn") { perf.style.opacity = "0"; return; }
    perf.style.transform = `translate(${(MAIN_W + p.mainX).toFixed(2)}px, ${p.mainY.toFixed(2)}px) rotate(${p.mainRot.toFixed(2)}deg)`;
    perf.style.opacity = "1";
    const prog = clamp(p.peel, 0, 1);
    for (let i = 0; i < PERF_COUNT; i++) {
      const tEl = teeth[i];
      if (!tEl) continue;
      const thr = ((dir === "down" ? i : PERF_COUNT - 1 - i) + 0.55) / PERF_COUNT;
      const broken = prog >= thr, near = !broken && prog >= thr - 0.16;
      tEl.style.opacity = broken ? "0" : "1";
      tEl.style.transform = broken ? "scaleY(0.2)" : near ? "scaleX(1.35)" : "scale(1)";
      tEl.style.backgroundColor = near ? "var(--perf-rip)" : "var(--perf-idle)";
    }
  }, []);

  const snapState = useCallback((isTorn: boolean) => {
    const r = rt.current;
    r.torn = isTorn; r.mode = isTorn ? "torn" : "intact"; r.snappedTeeth = isTorn ? PERF_COUNT : 0;
    setTorn(isTorn);
    Object.assign(r.p, {
      mainX: isTorn ? CENTERED_MAIN_X : 0, mainVx: 0, mainTargetX: isTorn ? CENTERED_MAIN_X : 0,
      mainY: 0, mainVy: 0, mainTargetY: 0, mainRot: 0, mainVRot: 0, mainTargetRot: 0,
      peel: isTorn ? 1 : 0, peelVel: 0, peelTarget: isTorn ? 1 : 0,
      stubX: isTorn ? 52 : 0, stubVx: 0, stubY: isTorn ? 96 : 0, stubVy: 0,
      stubRot: isTorn ? 34 : 0, stubVRot: 0, stubOp: isTorn ? 0 : 1,
    });
    paintTicket();
  }, [paintTicket]);

  useLayoutEffect(() => { paintTicket(); }, [paintTicket]);
  useEffect(() => { rt.current.reduced = reducedMotion; if (reducedMotion) snapState(rt.current.torn); }, [reducedMotion, snapState]);

  const applyToothTicks = useCallback((peel: number, dir: TearDir) => {
    const r = rt.current;
    const snapped = Math.min(PERF_COUNT, Math.floor(clamp(peel, 0, 1) * PERF_COUNT + 0.45));
    if (snapped > r.snappedTeeth && !r.reduced) {
      const sign = dir === "down" ? 1 : -1;
      r.p.mainVy += sign * 18; r.p.mainVRot += -sign * 4.5;
    }
    r.snappedTeeth = snapped;
  }, []);

  const triggerRip = useCallback((velP = 3.2, focusReset = false, announce = true) => {
    const r = rt.current;
    if (r.torn) return;
    clearTimers(); r.torn = true; setTorn(true);
    if (announce) setLiveStatus(checkedInLabel);
    r.onCheckIn?.();
    if (r.reduced) {
      snapState(true);
      if (focusReset && allowReset) requestAnimationFrame(() => dom.current.resetBtn?.focus());
      return;
    }
    const sign = r.tearDir === "down" ? 1 : -1;
    r.mode = "flying";
    syncPeelToStub(Math.max(r.p.peel, 0.92), r.tearDir);
    const speed = clamp(Math.abs(velP), 2.2, 8.5);
    Object.assign(r.p, {
      mainTargetX: CENTERED_MAIN_X, mainTargetY: 0, mainTargetRot: 0,
      mainVx: -60, mainVy: -sign * 95, mainVRot: sign * 18,
      stubVx: 95 + speed * 22, stubVy: sign === 1 ? 150 + speed * 38 : -(135 + speed * 26), stubVRot: sign * (82 + speed * 14),
    });
    r.wake();
    if (focusReset && allowReset) requestAnimationFrame(() => dom.current.resetBtn?.focus());
  }, [allowReset, checkedInLabel, clearTimers, snapState, syncPeelToStub]);

  const resetTicket = useCallback((focusStub = false, announce = true) => {
    if (!allowReset) return;
    clearTimers();
    const r = rt.current;
    const prevDir = r.tearDir;
    r.torn = false; r.snappedTeeth = 0; setTorn(false); setHintDir("down");
    if (announce) setLiveStatus("Ticket reset");
    if (r.reduced) {
      r.tearDir = "down";
      snapState(false);
      if (focusStub) requestAnimationFrame(() => dom.current.stub?.focus());
      return;
    }
    r.mode = "intact";
    Object.assign(r.p, { mainTargetX: 0, mainTargetY: 0, mainTargetRot: 0, peel: 0.28, peelVel: 0, peelTarget: 0 });
    syncPeelToStub(0.28, prevDir); paintTicket(); r.wake();
    if (focusStub) requestAnimationFrame(() => dom.current.stub?.focus());
  }, [allowReset, clearTimers, paintTicket, snapState, syncPeelToStub]);

  const playAutoTear = useCallback((dir: TearDir = "down", focusReset = false, announce = true) => {
    const r = rt.current;
    if (r.torn) return;
    clearTimers(); r.tearDir = dir; r.snappedTeeth = 0; setHintDir(dir);
    if (r.reduced) { triggerRip(3.4, focusReset, announce); return; }
    r.mode = "peeling"; r.p.peelTarget = 0.96; r.p.peelVel = 1.6; r.wake();
    r.timers.push(window.setTimeout(() => { if (!r.torn && r.mode === "peeling") triggerRip(3.8, focusReset, announce); }, 390));
  }, [clearTimers, triggerRip]);

  useImperativeHandle(ref, () => ({
    tear: (dir = "down") => playAutoTear(dir, false, false),
    reset: () => resetTicket(false, false),
    snap: (nextTorn) => { clearTimers(); snapState(nextTorn); },
  }), [clearTimers, playAutoTear, resetTicket, snapState]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const stepMain = (p: typeof rt.current.p, dt: number) => {
      p.mainVx += ((p.mainTargetX - p.mainX) * MAIN_K - p.mainVx * MAIN_C) * dt; p.mainX += p.mainVx * dt;
      p.mainVy += ((p.mainTargetY - p.mainY) * MAIN_K - p.mainVy * MAIN_C) * dt; p.mainY += p.mainVy * dt;
      p.mainVRot += ((p.mainTargetRot - p.mainRot) * MAIN_K - p.mainVRot * MAIN_C) * dt; p.mainRot += p.mainVRot * dt;
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const r = rt.current;
      if (r.reduced) { snapState(r.torn); lastTs = 0; return; }

      const { p, mode, tearDir: dir } = r;
      const sign = dir === "down" ? 1 : -1;
      let active = false;

      if (mode === "peeling") {
        if (!r.drag.dragging) {
          p.peelVel += ((p.peelTarget - p.peel) * 52 - p.peelVel * 11) * dt;
          p.peel = clamp(p.peel + p.peelVel * dt, 0, 1); active = true;
        }
        applyToothTicks(p.peel, dir); syncPeelToStub(p.peel, dir);
        p.mainTargetX = 0; p.mainTargetY = sign * p.peel * 4.2; p.mainTargetRot = -sign * p.peel * 1.4;
        stepMain(p, dt);
        if (Math.abs(p.mainTargetY - p.mainY) > 0.05 || Math.abs(p.mainVy) > 0.4 || Math.abs(p.mainVRot) > 0.2) active = true;
      } else if (mode === "flying") {
        stepMain(p, dt);
        const mainDone = Math.abs(p.mainTargetX - p.mainX) < 0.08 && Math.abs(p.mainVx) < 0.4 && Math.abs(p.mainTargetY - p.mainY) < 0.08 && Math.abs(p.mainVy) < 0.4 && Math.abs(p.mainRot) < 0.06 && Math.abs(p.mainVRot) < 0.25;
        if (mainDone) { p.mainX = p.mainTargetX; p.mainY = p.mainTargetY; p.mainRot = p.mainVx = p.mainVy = p.mainVRot = 0; } else active = true;
        p.stubX += p.stubVx * dt; p.stubVy += STUB_GRAVITY * dt; p.stubY += p.stubVy * dt;
        p.stubRot += p.stubVRot * dt; p.stubOp = Math.max(0, p.stubOp - dt * 2.5);
        if (p.stubOp > 0.005) active = true;
        else { p.stubOp = 0; if (mainDone) r.mode = "torn"; }
      } else if (mode === "intact") {
        stepMain(p, dt);
        p.peelVel += ((0 - p.peel) * PEEL_K - p.peelVel * PEEL_C) * dt; p.peel += p.peelVel * dt;
        const mainDone = Math.abs(p.mainTargetX - p.mainX) < 0.08 && Math.abs(p.mainVx) < 0.4 && Math.abs(p.mainY) < 0.08 && Math.abs(p.mainVy) < 0.4 && Math.abs(p.mainRot) < 0.06;
        const peelDone = Math.abs(p.peel) < 0.002 && Math.abs(p.peelVel) < 0.015;
        if (mainDone) { p.mainX = p.mainTargetX; p.mainY = p.mainRot = p.mainVx = p.mainVy = p.mainVRot = 0; } else active = true;
        if (peelDone) { p.peel = p.peelVel = 0; r.snappedTeeth = 0; } else active = true;
        syncPeelToStub(Math.max(0, p.peel), dir);
      }

      paintTicket();
      if (active) rafId = requestAnimationFrame(tick); else lastTs = 0;
    };

    rt.current.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    const r = rt.current;
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [applyToothTicks, paintTicket, snapState, syncPeelToStub]);

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const r = rt.current, d = r.drag;
    if (!d.tracking || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const wasDragging = d.dragging;
    d.tracking = false; d.dragging = false; d.pointerId = -1;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    if (r.torn) return;
    const springBack = () => { r.mode = "intact"; Object.assign(r.p, { peelTarget: 0, mainTargetX: 0, mainTargetY: 0, mainTargetRot: 0 }); r.wake(); };
    if (cancelled) { springBack(); return; }
    if (wasDragging) {
      r.suppressClick = true; requestAnimationFrame(() => { r.suppressClick = false; });
      if (r.p.peel + Math.max(0, d.velP) * 0.095 >= 0.88) triggerRip(Math.max(3.0, Math.abs(d.velP)));
      else springBack();
    }
  };

  return (
    <div ref={(el) => { dom.current.host = el; }} className={`w-full max-w-[252px] select-none [--perf-idle:#C8C8C8] [--perf-rip:#737373] dark:[--perf-idle:#454545] dark:[--perf-rip:#7A7A7A] ${className}`}>
      <div className="relative" style={{ width: `${(TICKET_W * stageScale).toFixed(2)}px`, height: `${(TICKET_H * stageScale).toFixed(2)}px` }}>
        <div data-torn={torn ? "true" : "false"} className="relative h-[114px] w-[252px]" style={stageScale < 1 ? { transform: `scale(${stageScale.toFixed(4)})`, transformOrigin: "top left" } : undefined}>
          <div
            ref={(el) => { dom.current.main = el; }}
            className={`absolute top-0 left-0 z-10 flex h-[114px] w-[178px] flex-col justify-between rounded-l-[14px] rounded-r-[4px] px-4 py-3.5 transition-colors duration-200 ${torn ? "bg-[#ECECEC] dark:bg-[#242424]" : "bg-[#F2F2F2] dark:bg-[#212121]"}`}
            style={{ maskImage: MAIN_NOTCH, WebkitMaskImage: MAIN_NOTCH, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}
          >
            {allowReset && (
              <button
                ref={(el) => { dom.current.resetBtn = el; }}
                type="button"
                aria-label={`${title} ${checkedInLabel}. Click to reset ticket.`}
                disabled={disabled || !torn}
                tabIndex={!disabled && torn ? 0 : -1}
                onClick={(e) => { if (!disabled) { e.stopPropagation(); resetTicket(e.detail === 0); } }}
                className={`absolute inset-0 z-20 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${!disabled && torn ? "cursor-pointer" : "pointer-events-none"}`}
              />
            )}
            <div className="pointer-events-none relative z-10 flex flex-col">
              <span className="text-[9.5px] leading-none font-semibold tracking-[0.11em] text-[#666666] uppercase dark:text-[#7D7D7D]">{eyebrow}</span>
              <span className="mt-2 text-[17.5px] leading-[1.15] font-semibold tracking-[-0.025em] text-[#141414] dark:text-[#FAFAFA]">{title}</span>
            </div>
            <div className="pointer-events-none relative z-10 h-[16px]">
              <span aria-hidden={torn} className="absolute inset-0 flex items-center text-[11px] leading-none font-medium text-[#666666] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8C8C8C]" style={{ opacity: torn ? 0 : 1, transform: torn ? "translate(0, -4px)" : "translate(0, 0)" }}>{meta}</span>
              <span aria-hidden={!torn} className="absolute inset-0 flex items-center gap-1.5 text-[11.5px] leading-none font-semibold text-[#16A34A] transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#4ADE80]" style={{ opacity: torn ? 1 : 0, transform: torn ? "translate(0, 0)" : "translate(0, 5px)", transitionDelay: torn ? "70ms" : "0ms" }}>
                <Check className="h-[12.5px] w-[12.5px] shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span>{checkedInLabel}</span>
              </span>
            </div>
          </div>

          <div ref={(el) => { dom.current.perf = el; }} aria-hidden="true" className="pointer-events-none absolute top-[11px] left-[-1px] z-30 flex h-[92px] w-[2px] flex-col items-center justify-between">
            {Array.from({ length: PERF_COUNT }, (_, i) => (
              <span key={i} ref={(el) => { dom.current.teeth[i] = el; }} className="h-[5.5px] w-[1.5px] rounded-full bg-[#C8C8C8] transition-[opacity,transform,background-color] duration-75 dark:bg-[#454545]" />
            ))}
          </div>

          <button
            ref={(el) => { dom.current.stub = el; }}
            type="button"
            aria-label="Pull down or up, or click to tear ticket stub and check in"
            disabled={disabled || torn}
            tabIndex={!disabled && !torn ? 0 : -1}
            onPointerDown={(e) => {
              const r = rt.current;
              if (disabled || r.torn || (e.pointerType === "mouse" && e.button !== 0)) return;
              e.stopPropagation(); clearTimers();
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
              const rect = e.currentTarget.getBoundingClientRect();
              const pressDir: TearDir = e.clientY > rect.top + rect.height * 0.5 ? "up" : "down";
              setHintDir(pressDir);
              r.snappedTeeth = 0;
              r.drag = { tracking: true, dragging: false, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, lastY: e.clientY, lastTs: performance.now(), velP: 0, pressDir };
            }}
            onPointerMove={(e) => {
              const r = rt.current, d = r.drag;
              if (!d.tracking || d.pointerId !== e.pointerId || r.torn) {
                if (!disabled && !r.torn && !d.tracking && e.pointerType === "mouse") {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nextDir: TearDir = e.clientY > rect.top + rect.height * 0.5 ? "up" : "down";
                  setHintDir((prev) => (prev === nextDir ? prev : nextDir));
                }
                return;
              }
              const rawDy = e.clientY - d.startY, rawDx = Math.max(0, e.clientX - d.startX);
              if (!d.dragging && (Math.abs(rawDy) > 4 || rawDx > 7)) {
                d.dragging = true;
                const initDir: TearDir = Math.abs(rawDy) >= 2 ? (rawDy < 0 ? "up" : "down") : d.pressDir;
                r.tearDir = initDir;
                setHintDir(initDir);
                r.mode = "peeling";
              }
              if (!d.dragging) return;
              // Allow seamless flip between down/up before deep unzipping so initial hand wobble never blocks upward tear
              if (r.p.peel < 0.22 && Math.abs(rawDy) > 5) {
                const wantDir: TearDir = rawDy < 0 ? "up" : "down";
                if (wantDir !== r.tearDir) {
                  r.tearDir = wantDir;
                  r.snappedTeeth = 0;
                  d.velP = 0;
                  setHintDir(wantDir);
                }
              }
              const signedTravel = r.tearDir === "down" ? Math.max(0, rawDy) : Math.max(0, -rawDy);
              const progress = clamp((signedTravel + rawDx * 0.35) / TEAR_DISTANCE, 0, 1.04);
              const now = performance.now();
              const signedDy = r.tearDir === "down" ? e.clientY - d.lastY : d.lastY - e.clientY;
              d.velP = d.velP * 0.45 + (signedDy / TEAR_DISTANCE / Math.max(0.001, (now - d.lastTs) / 1000)) * 0.55;
              d.lastY = e.clientY; d.lastTs = now; r.p.peel = progress; r.p.peelVel = 0;
              if (progress >= 1) {
                d.tracking = false; d.dragging = false; d.pointerId = -1;
                try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
                r.suppressClick = true; requestAnimationFrame(() => { r.suppressClick = false; });
                triggerRip(Math.max(3.2, Math.abs(d.velP)));
                return;
              }
              r.wake();
            }}
            onPointerLeave={() => {
              if (!rt.current.drag.tracking && !rt.current.torn) setHintDir("down");
            }}
            onPointerUp={(e) => finishDrag(e, false)}
            onPointerCancel={(e) => finishDrag(e, true)}
            onClick={(e) => {
              if (!disabled && !rt.current.torn && !rt.current.suppressClick) {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                const clickDir: TearDir = e.detail > 0 && e.clientY > rect.top + rect.height * 0.5 ? "up" : "down";
                playAutoTear(clickDir, e.detail === 0);
              }
            }}
            className={`absolute top-0 left-0 z-20 flex h-[114px] w-[74px] flex-col items-center justify-center gap-1.5 rounded-l-[4px] rounded-r-[14px] bg-[#E7E7E7] text-[#525252] transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:bg-[#292929] dark:text-[#B8B8B8] dark:focus-visible:outline-white/45 ${!disabled && !torn ? "cursor-grab [@media(hover:hover)]:hover:bg-[#DCDCDC] [@media(hover:hover)]:hover:text-[#141414] active:cursor-grabbing dark:[@media(hover:hover)]:hover:bg-[#313131] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]" : "pointer-events-none"}`}
            style={{ touchAction: "none", maskImage: STUB_NOTCH, WebkitMaskImage: STUB_NOTCH, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}
          >
            <span className="text-[11px] leading-none font-medium tracking-[0.02em]">{tearLabel}</span>
            <ArrowDown
              className={`h-[14px] w-[14px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${hintDir === "up" ? "rotate-180" : "rotate-0"}`}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveStatus}</span>
    </div>
  );
}
