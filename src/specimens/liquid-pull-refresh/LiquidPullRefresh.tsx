"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface LiquidPullRefreshProps {
  onRefresh?: () => Promise<void> | void;
  minRefreshMs?: number;
  children?: React.ReactNode;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<LiquidPullRefreshHandle>;
}

export interface LiquidPullRefreshHandle {
  refresh: (announce?: boolean) => void;
  reset: () => void;
}

const FEED_PRESETS = [
  [{ w1: 64, w2: 40 }, { w1: 48, w2: 68 }, { w1: 72, w2: 46 }],
  [{ w1: 52, w2: 70 }, { w1: 74, w2: 42 }, { w1: 58, w2: 50 }],
  [{ w1: 70, w2: 44 }, { w1: 56, w2: 62 }, { w1: 46, w2: 66 }],
] as const;

const CX = 120, SNAP_THRESHOLD = 66, REFRESH_HOLD_Y = 58, DROP_REST_Y = 29, DROP_R = 13.5;
const ARC_CIRC = 2 * Math.PI * 6.2, CHECK_LEN = 15.5, DONE_HOLD_MS = 460;
const FEED_K = 300, FEED_DAMP = 2 * Math.sqrt(FEED_K) * 0.78;
const DROP_K = 440, DROP_DAMP = 2 * Math.sqrt(DROP_K) * 0.54;
const RECOIL_K = 540, RECOIL_DAMP = 2 * Math.sqrt(RECOIL_K) * 0.44;

type Phase = "idle" | "pulling" | "detached" | "refreshing" | "done";

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const isReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const setAttrs = (el: Element, map: Record<string, string>) => { for (const [k, v] of Object.entries(map)) el.setAttribute(k, v); };

function step1D(v: number, dv: number, t: number, k: number, c: number, dt: number, eps: number, dvEps: number, clampZero = false): [number, number, boolean] {
  dv += ((t - v) * k - dv * c) * dt;
  v += dv * dt;
  if (clampZero && v < 0) { v = 0; dv = 0; }
  return Math.abs(t - v) < eps && Math.abs(dv) < dvEps ? [t, 0, true] : [v, dv, false];
}

function buildAttachedPath(cy: number, rx: number, ry: number, topHalfW: number, neckHalfW: number): string {
  const neckY = cy * 0.44, f = (n: number) => n.toFixed(2);
  return `M ${f(CX - topHalfW)} 0 C ${f(CX - topHalfW * 0.42)} 0, ${f(CX - neckHalfW)} ${f(neckY * 0.36)}, ${f(CX - neckHalfW)} ${f(neckY)} C ${f(CX - neckHalfW)} ${f(neckY + (cy - neckY) * 0.56)}, ${f(CX - rx)} ${f(cy - ry * 0.56)}, ${f(CX - rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 0 0 ${f(CX + rx)} ${f(cy)} C ${f(CX + rx)} ${f(cy - ry * 0.56)}, ${f(CX + neckHalfW)} ${f(neckY + (cy - neckY) * 0.56)}, ${f(CX + neckHalfW)} ${f(neckY)} C ${f(CX + neckHalfW)} ${f(neckY * 0.36)}, ${f(CX + topHalfW * 0.42)} 0, ${f(CX + topHalfW)} 0 Z`;
}

function buildStubPath(recoilY: number): string {
  const h = Math.max(0, recoilY);
  if (h < 0.25) return "";
  const hw = 14 + h * 1.1, f = (n: number) => n.toFixed(2);
  return `M ${f(CX - hw)} 0 C ${f(CX - hw * 0.38)} 0, ${f(CX - hw * 0.22)} ${f(h)}, ${CX} ${f(h)} C ${f(CX + hw * 0.22)} ${f(h)}, ${f(CX + hw * 0.38)} 0, ${f(CX + hw)} 0 Z`;
}

export function LiquidPullRefresh({
  onRefresh,
  minRefreshMs = 980,
  children,
  disabled = false,
  className = "h-[236px] w-[256px]",
  ref,
}: LiquidPullRefreshProps) {
  const [presetIdx, setPresetIdx] = useState(0);
  const [phaseLabel, setPhaseLabel] = useState<Phase>("idle");
  const [liveMessage, setLiveMessage] = useState("");

  const dom = useRef<{
    container: HTMLDivElement | null; feed: HTMLDivElement | null;
    attached: SVGPathElement | null; stub: SVGPathElement | null; detached: SVGGElement | null;
    circle: SVGCircleElement | null; arc: SVGCircleElement | null; check: SVGPathElement | null;
  }>({ container: null, feed: null, attached: null, stub: null, detached: null, circle: null, arc: null, check: null });

  const rt = useRef({
    onRefresh, dragPointerId: null as number | null, announceManual: false, refreshReady: false, wake: () => {},
    phase: "idle" as Phase, dragging: false, guidedPull: false, guidedStartTs: 0, startY: 0, movedPx: 0,
    feedY: 0, feedVel: 0, dropY: -18, dropYVel: 0, dropScale: 0, dropScaleVel: 0, dropSquash: 0, dropSquashVel: 0,
    recoilY: 0, recoilVel: 0, spinAngle: 0, phaseTs: 0,
  });

  useEffect(() => { rt.current.onRefresh = onRefresh; }, [onRefresh]);

  const triggerDetach = useCallback(() => {
    const p = rt.current;
    p.phase = "detached"; p.phaseTs = performance.now();
    p.recoilY = 16; p.recoilVel = -190; p.dropY = Math.max(26, p.feedY * 0.56); p.dropYVel = -45;
    p.dropScale = 1; p.dropScaleVel = 5.4; p.dropSquash = 0.22; p.dropSquashVel = -6.5;
    setPhaseLabel("detached");
  }, []);

  const enterRefreshing = useCallback(() => {
    const p = rt.current;
    p.phase = "refreshing"; p.phaseTs = performance.now(); p.refreshReady = false;
    setPhaseLabel("refreshing");
    if (p.announceManual) setLiveMessage("Refreshing feed");
    Promise.resolve(p.onRefresh?.()).finally(() => { rt.current.refreshReady = true; rt.current.wake(); });
  }, []);

  const completeRefresh = useCallback((now: number, popScale: boolean) => {
    const p = rt.current;
    p.phase = "done"; p.phaseTs = now;
    if (popScale) p.dropScaleVel = 4.2;
    setPhaseLabel("done"); setPresetIdx((n) => (n + 1) % FEED_PRESETS.length);
    if (p.announceManual) { setLiveMessage("Feed refreshed"); p.announceManual = false; }
  }, []);

  const paintVisuals = useCallback((now: number) => {
    const p = rt.current, { feed, attached, stub, detached, circle, arc, check } = dom.current;
    if (feed) feed.style.transform = `translate(0px, ${Math.max(0, p.feedY).toFixed(2)}px)`;
    if (!attached || !stub || !detached || !circle || !arc || !check) return;

    if (p.phase === "pulling" || (p.phase === "idle" && p.feedY > 1.5 && p.dropScale < 0.05)) {
      const t = clamp(p.feedY / SNAP_THRESHOLD, 0, 1), cy = clamp(p.feedY * 0.56, 4, 46);
      setAttrs(attached, { d: buildAttachedPath(cy, 13.8 - t * 2.1, 13.8 + t * 2, 42 - t * 20, Math.max(1.5, 12.5 * Math.pow(1 - t, 1.38))), opacity: clamp(p.feedY / 10, 0, 1).toFixed(3) });
      stub.setAttribute("d", ""); circle.setAttribute("opacity", "0");
      setAttrs(detached, { transform: `translate(${CX} ${cy.toFixed(2)}) scale(${clamp(p.feedY / 20, 0, 1).toFixed(3)})`, opacity: clamp((p.feedY - 12) / 16, 0, 1).toFixed(3) });
      setAttrs(arc, { "stroke-dasharray": `${(ARC_CIRC * (0.14 + 0.62 * t)).toFixed(2)} ${ARC_CIRC.toFixed(2)}`, transform: `rotate(${(-90 + t * 140).toFixed(1)})`, opacity: "1" });
      setAttrs(check, { opacity: "0", "stroke-dashoffset": `${CHECK_LEN}` });
      return;
    }

    setAttrs(attached, { d: "", opacity: "0" });
    stub.setAttribute("d", buildStubPath(p.recoilY));
    circle.setAttribute("opacity", "1");

    const vis = Math.max(0, p.dropScale);
    if (vis < 0.015) {
      detached.setAttribute("opacity", "0");
      setAttrs(arc, { "stroke-dasharray": `12 ${ARC_CIRC.toFixed(2)}`, opacity: "0" });
      setAttrs(check, { opacity: "0", "stroke-dashoffset": `${CHECK_LEN}` });
      return;
    }

    setAttrs(detached, {
      opacity: clamp(vis * 1.4, 0, 1).toFixed(3),
      transform: `translate(${CX} ${p.dropY.toFixed(2)}) scale(${(vis * (1 + p.dropSquash * 0.45)).toFixed(4)} ${(vis * (1 - p.dropSquash * 0.45)).toFixed(4)})`,
    });

    if (p.phase === "done") {
      const ct = isReduced() ? 1 : clamp((now - p.phaseTs) / 210, 0, 1);
      arc.setAttribute("opacity", Math.max(0, 1 - ct * 2.2).toFixed(3));
      setAttrs(check, { opacity: "1", "stroke-dashoffset": (CHECK_LEN * (1 - easeOutCubic(ct))).toFixed(2) });
    } else {
      setAttrs(arc, { "stroke-dasharray": `${(ARC_CIRC * (0.56 + 0.14 * Math.sin(now * 0.006))).toFixed(2)} ${ARC_CIRC.toFixed(2)}`, transform: `rotate(${p.spinAngle.toFixed(1)})`, opacity: "1" });
      setAttrs(check, { opacity: "0", "stroke-dashoffset": `${CHECK_LEN}` });
    }
  }, []);

  useLayoutEffect(() => { paintVisuals(performance.now()); }, [paintVisuals]);

  useEffect(() => {
    if (!disabled) return;
    setLiveMessage("");
    const p = rt.current; p.announceManual = false;
    if (p.dragging) {
      p.dragging = false;
      if (p.dragPointerId !== null && dom.current.container) {
        try { if (dom.current.container.hasPointerCapture(p.dragPointerId)) dom.current.container.releasePointerCapture(p.dragPointerId); } catch {}
      }
      p.dragPointerId = null;
      if (p.phase === "pulling" || p.phase === "detached") { p.phase = "idle"; p.phaseTs = performance.now(); setPhaseLabel("idle"); }
      p.wake();
    }
  }, [disabled]);

  useEffect(() => {
    let rafId = 0, lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = rt.current;

      if (isReduced()) {
        p.feedY = p.phase === "refreshing" ? REFRESH_HOLD_Y : 0;
        p.dropY = p.phase === "refreshing" || p.phase === "done" ? DROP_REST_Y : -18;
        p.dropScale = p.phase === "refreshing" || p.phase === "done" ? 1 : 0;
        p.dropSquash = p.recoilY = p.feedVel = p.dropYVel = p.dropScaleVel = p.dropSquashVel = p.recoilVel = 0;
        if (p.phase === "refreshing" && p.refreshReady && now - p.phaseTs >= Math.min(550, minRefreshMs)) completeRefresh(now, false);
        else if (p.phase === "done" && now - p.phaseTs >= 360) { p.phase = "idle"; p.phaseTs = now; setPhaseLabel("idle"); }
        paintVisuals(now);
        if (p.phase === "refreshing" || p.phase === "done") rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      let moving = false;
      if (p.guidedPull) {
        const u = clamp((now - p.guidedStartTs) / 560, 0, 1);
        p.feedY = (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) * (SNAP_THRESHOLD + 8);
        if (p.phase === "pulling" && p.feedY >= SNAP_THRESHOLD) triggerDetach();
        if (u >= 1) { p.guidedPull = false; enterRefreshing(); }
        moving = true;
      }

      if (p.phase === "refreshing") {
        p.spinAngle = (p.spinAngle + dt * 430) % 360; moving = true;
        if (p.refreshReady && now - p.phaseTs >= minRefreshMs) completeRefresh(now, true);
      } else if (p.phase === "done") {
        moving = true;
        if (now - p.phaseTs >= DONE_HOLD_MS) { p.phase = "idle"; p.phaseTs = now; setPhaseLabel("idle"); }
      } else if (p.phase === "detached") { p.spinAngle = (p.spinAngle + dt * 340) % 360; moving = true; }

      if (!p.dragging && !p.guidedPull) {
        let done: boolean;
        [p.feedY, p.feedVel, done] = step1D(p.feedY, p.feedVel, p.phase === "refreshing" || p.phase === "done" ? REFRESH_HOLD_Y : 0, FEED_K, FEED_DAMP, dt, 0.08, 0.4, true);
        if (!done) moving = true;
      }

      if (p.phase !== "pulling") {
        const targetY = p.phase === "detached" ? clamp(p.feedY * 0.46, 26, 44) : p.phase === "idle" ? -12 : DROP_REST_Y;
        let yD: boolean, sD: boolean, qD: boolean;
        [p.dropY, p.dropYVel, yD] = step1D(p.dropY, p.dropYVel, targetY, FEED_K, FEED_DAMP, dt, 0.1, 0.4);
        [p.dropScale, p.dropScaleVel, sD] = step1D(p.dropScale, p.dropScaleVel, p.phase === "idle" ? 0 : 1, DROP_K, DROP_DAMP, dt, 0.004, 0.02, true);
        [p.dropSquash, p.dropSquashVel, qD] = step1D(p.dropSquash, p.dropSquashVel, 0, DROP_K, DROP_DAMP, dt, 0.004, 0.02);
        if (!yD || !sD || !qD) moving = true;
      }

      if (Math.abs(p.recoilY) > 0.05 || Math.abs(p.recoilVel) > 0.3) {
        let rD: boolean;
        [p.recoilY, p.recoilVel, rD] = step1D(p.recoilY, p.recoilVel, 0, RECOIL_K, RECOIL_DAMP, dt, 0.08, 0.5);
        if (!rD) moving = true;
      }

      paintVisuals(now);
      if (moving) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };
    const r = rt.current;
    r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [completeRefresh, enterRefreshing, minRefreshMs, paintVisuals, triggerDetach]);

  const launchGuidedPull = useCallback((manual = true) => {
    const p = rt.current;
    if (p.phase === "refreshing" || p.phase === "done" || p.dragging || p.guidedPull) return;
    p.announceManual = manual;
    if (isReduced()) { enterRefreshing(); p.wake(); return; }
    p.phase = "pulling"; p.phaseTs = p.guidedStartTs = performance.now(); p.guidedPull = true;
    p.feedY = p.feedVel = p.dropScale = 0; setPhaseLabel("pulling"); p.wake();
  }, [enterRefreshing]);

  useImperativeHandle(ref, () => ({
    refresh: (announce = false) => launchGuidedPull(announce),
    reset: () => {
      const p = rt.current; p.guidedPull = p.dragging = p.announceManual = false;
      p.phase = "idle"; p.feedY = p.feedVel = p.dropScale = p.recoilY = 0;
      setPhaseLabel("idle"); paintVisuals(performance.now());
    },
  }), [launchGuidedPull, paintVisuals]);

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = rt.current;
    if (!p.dragging) return;
    p.dragging = false; p.dragPointerId = null;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    if (p.movedPx < 6) { launchGuidedPull(true); return; }
    if (p.phase === "detached") { p.announceManual = true; enterRefreshing(); p.wake(); }
    else if (p.phase === "pulling") { p.phase = "idle"; p.phaseTs = performance.now(); setPhaseLabel("idle"); p.wake(); }
  };

  return (
    <div
      ref={(el) => { dom.current.container = el; }}
      role="button" tabIndex={disabled ? -1 : 0} data-testid="liquid-pull-refresh" data-phase={phaseLabel}
      aria-label="Pull down or press to refresh" aria-busy={phaseLabel === "refreshing"}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        const p = rt.current;
        if (p.phase === "refreshing" || p.phase === "done") return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        p.dragPointerId = e.pointerId; p.guidedPull = false; p.dragging = true; p.startY = e.clientY; p.movedPx = 0; p.feedVel = 0;
        if (p.phase === "idle") { p.phase = "pulling"; p.dropScale = 0; setPhaseLabel("pulling"); }
      }}
      onPointerMove={(e) => {
        const p = rt.current;
        if (!p.dragging) return;
        const rawDy = Math.max(0, e.clientY - p.startY);
        p.movedPx = Math.max(p.movedPx, rawDy);
        p.feedY = (rawDy * 108) / (rawDy + 92);
        if (p.phase === "pulling" && p.feedY >= SNAP_THRESHOLD) { triggerDetach(); p.wake(); }
        else paintVisuals(performance.now());
      }}
      onPointerUp={endDrag} onPointerCancel={endDrag}
      onKeyDown={(e) => { if (!disabled && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); launchGuidedPull(true); } }}
      className={`relative max-w-full overflow-hidden rounded-[20px] bg-[#F3F3F3] dark:bg-[#222222] select-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${disabled ? "pointer-events-none" : "cursor-grab active:cursor-grabbing"} ${className}`}
      style={{ touchAction: "none" }}
    >
      <svg viewBox="0 0 240 96" preserveAspectRatio="xMidYMin meet" aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 w-full overflow-visible">
        <path ref={(el) => { dom.current.attached = el; }} className="fill-[#141414] dark:fill-[#FAFAFA]" />
        <path ref={(el) => { dom.current.stub = el; }} className="fill-[#141414] dark:fill-[#FAFAFA]" />
        <g ref={(el) => { dom.current.detached = el; }}>
          <circle ref={(el) => { dom.current.circle = el; }} cx="0" cy="0" r={DROP_R} className="fill-[#141414] dark:fill-[#FAFAFA]" />
          <circle ref={(el) => { dom.current.arc = el; }} cx="0" cy="0" r="6.2" fill="none" strokeWidth="1.95" strokeLinecap="round" className="stroke-[#FFFFFF] dark:stroke-[#141414]" />
          <path ref={(el) => { dom.current.check = el; }} d="M -4.2 0.2 L -1.2 3.2 L 4.5 -2.8" fill="none" strokeWidth="2.05" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={CHECK_LEN} className="stroke-[#FFFFFF] dark:stroke-[#141414]" />
        </g>
      </svg>

      <div ref={(el) => { dom.current.feed = el; }} className="relative z-20 flex h-full w-full flex-col gap-[9px] px-[14px] pt-[16px] pb-[14px]">
        {children ?? FEED_PRESETS[presetIdx].map((row, idx) => (
          <div key={idx} className="flex items-center gap-[10px] rounded-[12px] bg-[#FFFFFF] dark:bg-[#2B2B2B] px-[12px] py-[11px]">
            <span className="h-[22px] w-[22px] shrink-0 rounded-full bg-[#EAEAEA] dark:bg-[#383838]" />
            <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
              <span className="block h-[6px] rounded-full bg-[#D4D4D4] dark:bg-[#474747] transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${row.w1}%` }} />
              <span className="block h-[5px] rounded-full bg-[#E6E6E6] dark:bg-[#363636] transition-[width] duration-300 ease-out motion-reduce:transition-none" style={{ width: `${row.w2}%` }} />
            </div>
          </div>
        ))}
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveMessage}</span>
    </div>
  );
}
