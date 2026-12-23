"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface LiquidPullRefreshProps {
  /** Async or sync callback triggered once refresh begins */
  onRefresh?: () => Promise<void> | void;
  /** Minimum refresh display time in ms so the spinner never flashes abruptly */
  minRefreshMs?: number;
  /** Content rendered inside the pullable feed area */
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
  [
    { w1: 64, w2: 40 },
    { w1: 48, w2: 68 },
    { w1: 72, w2: 46 },
  ],
  [
    { w1: 52, w2: 70 },
    { w1: 74, w2: 42 },
    { w1: 58, w2: 50 },
  ],
  [
    { w1: 70, w2: 44 },
    { w1: 56, w2: 62 },
    { w1: 46, w2: 66 },
  ],
] as const;

const CX = 120;
const SNAP_THRESHOLD = 66;
const REFRESH_HOLD_Y = 58;
const DROP_REST_Y = 29;
const DROP_R = 13.5;
const ARC_CIRCUMFERENCE = 2 * Math.PI * 6.2;
const CHECK_LENGTH = 15.5;
const DONE_HOLD_MS = 460;

const FEED_K = 300;
const FEED_DAMP = 2 * Math.sqrt(FEED_K) * 0.78;
const DROP_K = 440;
const DROP_DAMP = 2 * Math.sqrt(DROP_K) * 0.54;
const RECOIL_K = 540;
const RECOIL_DAMP = 2 * Math.sqrt(RECOIL_K) * 0.44;

type Phase = "idle" | "pulling" | "detached" | "refreshing" | "done";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function buildAttachedPath(cy: number, rx: number, ry: number, topHalfW: number, neckHalfW: number): string {
  const neckY = cy * 0.44;
  const f = (n: number) => n.toFixed(2);
  return [
    `M ${f(CX - topHalfW)} 0`,
    `C ${f(CX - topHalfW * 0.42)} 0, ${f(CX - neckHalfW)} ${f(neckY * 0.36)}, ${f(CX - neckHalfW)} ${f(neckY)}`,
    `C ${f(CX - neckHalfW)} ${f(neckY + (cy - neckY) * 0.56)}, ${f(CX - rx)} ${f(cy - ry * 0.56)}, ${f(CX - rx)} ${f(cy)}`,
    `A ${f(rx)} ${f(ry)} 0 0 0 ${f(CX + rx)} ${f(cy)}`,
    `C ${f(CX + rx)} ${f(cy - ry * 0.56)}, ${f(CX + neckHalfW)} ${f(neckY + (cy - neckY) * 0.56)}, ${f(CX + neckHalfW)} ${f(neckY)}`,
    `C ${f(CX + neckHalfW)} ${f(neckY * 0.36)}, ${f(CX + topHalfW * 0.42)} 0, ${f(CX + topHalfW)} 0`,
    "Z",
  ].join(" ");
}

function buildCeilingStubPath(recoilY: number): string {
  const h = Math.max(0, recoilY);
  if (h < 0.25) return "";
  const halfW = 14 + h * 1.1;
  const f = (n: number) => n.toFixed(2);
  return `M ${f(CX - halfW)} 0 C ${f(CX - halfW * 0.38)} 0, ${f(CX - halfW * 0.22)} ${f(h)}, ${CX} ${f(h)} C ${f(CX + halfW * 0.22)} ${f(h)}, ${f(CX + halfW * 0.38)} 0, ${f(CX + halfW)} 0 Z`;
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

  const containerRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const attachedPathRef = useRef<SVGPathElement | null>(null);
  const stubPathRef = useRef<SVGPathElement | null>(null);
  const detachedGroupRef = useRef<SVGGElement | null>(null);
  const dropCircleRef = useRef<SVGCircleElement | null>(null);
  const spinnerArcRef = useRef<SVGCircleElement | null>(null);
  const checkPathRef = useRef<SVGPathElement | null>(null);

  const onRefreshRef = useRef(onRefresh);
  const dragPointerIdRef = useRef<number | null>(null);
  const announceManualRef = useRef(false);
  const refreshReadyRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});

  const phys = useRef({
    phase: "idle" as Phase,
    dragging: false,
    guidedPull: false,
    guidedStartTs: 0,
    startY: 0,
    movedPx: 0,
    feedY: 0,
    feedVel: 0,
    dropY: -18,
    dropYVel: 0,
    dropScale: 0,
    dropScaleVel: 0,
    dropSquash: 0,
    dropSquashVel: 0,
    recoilY: 0,
    recoilVel: 0,
    spinAngle: 0,
    phaseTs: 0,
  });

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const triggerDetach = useCallback(() => {
    const p = phys.current;
    p.phase = "detached";
    p.phaseTs = performance.now();
    p.recoilY = 16;
    p.recoilVel = -190;
    p.dropY = Math.max(26, p.feedY * 0.56);
    p.dropYVel = -45;
    p.dropScale = 1;
    p.dropScaleVel = 5.4;
    p.dropSquash = 0.22;
    p.dropSquashVel = -6.5;
    setPhaseLabel("detached");
  }, []);

  const enterRefreshing = useCallback(() => {
    const p = phys.current;
    p.phase = "refreshing";
    p.phaseTs = performance.now();
    refreshReadyRef.current = false;
    setPhaseLabel("refreshing");
    if (announceManualRef.current) {
      setLiveMessage("Refreshing feed");
    }

    Promise.resolve(onRefreshRef.current?.()).finally(() => {
      refreshReadyRef.current = true;
      wakeRef.current();
    });
  }, []);

  const completeRefresh = useCallback((now: number, popScale: boolean) => {
    const p = phys.current;
    p.phase = "done";
    p.phaseTs = now;
    if (popScale) p.dropScaleVel = 4.2;
    setPhaseLabel("done");
    setPresetIdx((n) => (n + 1) % FEED_PRESETS.length);
    if (announceManualRef.current) {
      setLiveMessage("Feed refreshed");
      announceManualRef.current = false;
    }
  }, []);

  const paintVisuals = useCallback((now: number) => {
    const p = phys.current;
    if (feedRef.current) {
      feedRef.current.style.transform = `translate(0px, ${Math.max(0, p.feedY).toFixed(2)}px)`;
    }

    const attachedEl = attachedPathRef.current;
    const stubEl = stubPathRef.current;
    const detachedEl = detachedGroupRef.current;
    const dropCircleEl = dropCircleRef.current;
    const arcEl = spinnerArcRef.current;
    const checkEl = checkPathRef.current;
    if (!attachedEl || !stubEl || !detachedEl || !dropCircleEl || !arcEl || !checkEl) return;

    const isAttached = p.phase === "pulling" || (p.phase === "idle" && p.feedY > 1.5 && p.dropScale < 0.05);

    if (isAttached) {
      const t = clamp(p.feedY / SNAP_THRESHOLD, 0, 1);
      const cy = clamp(p.feedY * 0.56, 4, 46);
      const rx = 13.8 - t * 2.1;
      const ry = 13.8 + t * 2.0;
      const topHalfW = 42 - t * 20;
      const neckHalfW = Math.max(1.5, 12.5 * Math.pow(1 - t, 1.38));

      attachedEl.setAttribute("d", buildAttachedPath(cy, rx, ry, topHalfW, neckHalfW));
      attachedEl.setAttribute("opacity", clamp(p.feedY / 10, 0, 1).toFixed(3));
      stubEl.setAttribute("d", "");

      dropCircleEl.setAttribute("opacity", "0");
      detachedEl.setAttribute("transform", `translate(${CX} ${cy.toFixed(2)}) scale(${clamp(p.feedY / 20, 0, 1).toFixed(3)})`);
      detachedEl.setAttribute("opacity", clamp((p.feedY - 12) / 16, 0, 1).toFixed(3));
      const drawLen = ARC_CIRCUMFERENCE * (0.14 + 0.62 * t);
      arcEl.setAttribute("stroke-dasharray", `${drawLen.toFixed(2)} ${ARC_CIRCUMFERENCE.toFixed(2)}`);
      arcEl.setAttribute("transform", `rotate(${(-90 + t * 140).toFixed(1)})`);
      arcEl.setAttribute("opacity", "1");
      checkEl.setAttribute("opacity", "0");
      checkEl.setAttribute("stroke-dashoffset", `${CHECK_LENGTH}`);
      return;
    }

    attachedEl.setAttribute("d", "");
    attachedEl.setAttribute("opacity", "0");
    stubEl.setAttribute("d", buildCeilingStubPath(p.recoilY));
    dropCircleEl.setAttribute("opacity", "1");

    const visibleScale = Math.max(0, p.dropScale);
    if (visibleScale < 0.015) {
      detachedEl.setAttribute("opacity", "0");
      arcEl.setAttribute("stroke-dasharray", `12 ${ARC_CIRCUMFERENCE.toFixed(2)}`);
      arcEl.setAttribute("opacity", "0");
      checkEl.setAttribute("opacity", "0");
      checkEl.setAttribute("stroke-dashoffset", `${CHECK_LENGTH}`);
      return;
    }

    const sx = visibleScale * (1 + p.dropSquash * 0.45);
    const sy = visibleScale * (1 - p.dropSquash * 0.45);
    detachedEl.setAttribute("opacity", clamp(visibleScale * 1.4, 0, 1).toFixed(3));
    detachedEl.setAttribute(
      "transform",
      `translate(${CX} ${p.dropY.toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`
    );

    if (p.phase === "done") {
      const doneElapsed = now - p.phaseTs;
      const checkT = isReducedMotion() ? 1 : clamp(doneElapsed / 210, 0, 1);
      arcEl.setAttribute("opacity", Math.max(0, 1 - checkT * 2.2).toFixed(3));
      checkEl.setAttribute("opacity", "1");
      checkEl.setAttribute("stroke-dashoffset", (CHECK_LENGTH * (1 - easeOutCubic(checkT))).toFixed(2));
    } else {
      const breath = 0.56 + 0.14 * Math.sin(now * 0.006);
      const drawLen = ARC_CIRCUMFERENCE * breath;
      arcEl.setAttribute("stroke-dasharray", `${drawLen.toFixed(2)} ${ARC_CIRCUMFERENCE.toFixed(2)}`);
      arcEl.setAttribute("transform", `rotate(${p.spinAngle.toFixed(1)})`);
      arcEl.setAttribute("opacity", "1");
      checkEl.setAttribute("opacity", "0");
      checkEl.setAttribute("stroke-dashoffset", `${CHECK_LENGTH}`);
    }
  }, []);

  useLayoutEffect(() => {
    paintVisuals(performance.now());
  }, [paintVisuals]);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!disabled) return;
    setLiveMessage("");
    announceManualRef.current = false;

    const p = phys.current;
    if (p.dragging) {
      p.dragging = false;
      if (dragPointerIdRef.current !== null && containerRef.current) {
        try {
          if (containerRef.current.hasPointerCapture(dragPointerIdRef.current)) {
            containerRef.current.releasePointerCapture(dragPointerIdRef.current);
          }
        } catch {}
      }
      dragPointerIdRef.current = null;

      if (p.phase === "pulling" || p.phase === "detached") {
        p.phase = "idle";
        p.phaseTs = performance.now();
        setPhaseLabel("idle");
      }
      wakeRef.current();
    }
  }, [disabled]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (isReducedMotion()) {
        p.feedY = p.phase === "refreshing" ? REFRESH_HOLD_Y : 0;
        p.dropY = p.phase === "refreshing" || p.phase === "done" ? DROP_REST_Y : -18;
        p.dropScale = p.phase === "refreshing" || p.phase === "done" ? 1 : 0;
        p.dropSquash = p.recoilY = 0;
        p.feedVel = p.dropYVel = p.dropScaleVel = p.dropSquashVel = p.recoilVel = 0;
        if (p.phase === "refreshing" && refreshReadyRef.current && now - p.phaseTs >= Math.min(550, minRefreshMs)) {
          completeRefresh(now, false);
        } else if (p.phase === "done" && now - p.phaseTs >= 360) {
          p.phase = "idle";
          p.phaseTs = now;
          setPhaseLabel("idle");
        }
        paintVisuals(now);
        if (p.phase === "refreshing" || p.phase === "done") rafId = requestAnimationFrame(tick);
        else lastTs = 0;
        return;
      }

      let anyMoving = false;

      if (p.guidedPull) {
        const u = clamp((now - p.guidedStartTs) / 560, 0, 1);
        const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        p.feedY = eased * (SNAP_THRESHOLD + 8);
        if (p.phase === "pulling" && p.feedY >= SNAP_THRESHOLD) triggerDetach();
        if (u >= 1) {
          p.guidedPull = false;
          enterRefreshing();
        }
        anyMoving = true;
      }

      if (p.phase === "refreshing") {
        p.spinAngle = (p.spinAngle + dt * 430) % 360;
        anyMoving = true;
        if (refreshReadyRef.current && now - p.phaseTs >= minRefreshMs) {
          completeRefresh(now, true);
        }
      } else if (p.phase === "done") {
        anyMoving = true;
        if (now - p.phaseTs >= DONE_HOLD_MS) {
          p.phase = "idle";
          p.phaseTs = now;
          setPhaseLabel("idle");
        }
      } else if (p.phase === "detached") {
        p.spinAngle = (p.spinAngle + dt * 340) % 360;
        anyMoving = true;
      }

      if (!p.dragging && !p.guidedPull) {
        const targetFeedY = p.phase === "refreshing" || p.phase === "done" ? REFRESH_HOLD_Y : 0;
        p.feedVel += ((targetFeedY - p.feedY) * FEED_K - p.feedVel * FEED_DAMP) * dt;
        p.feedY += p.feedVel * dt;
        if (p.feedY < 0) {
          p.feedY = 0;
          p.feedVel = 0;
        }
        const feedDone = Math.abs(targetFeedY - p.feedY) < 0.08 && Math.abs(p.feedVel) < 0.4;
        if (feedDone) {
          p.feedY = targetFeedY;
          p.feedVel = 0;
        } else {
          anyMoving = true;
        }
      }

      if (p.phase !== "pulling") {
        const targetDropY =
          p.phase === "detached"
            ? clamp(p.feedY * 0.46, 26, 44)
            : p.phase === "refreshing" || p.phase === "done"
              ? DROP_REST_Y
              : -12;
        const targetDropScale = p.phase === "idle" ? 0 : 1;

        p.dropYVel += ((targetDropY - p.dropY) * FEED_K - p.dropYVel * FEED_DAMP) * dt;
        p.dropY += p.dropYVel * dt;

        p.dropScaleVel += ((targetDropScale - p.dropScale) * DROP_K - p.dropScaleVel * DROP_DAMP) * dt;
        p.dropScale += p.dropScaleVel * dt;
        if (p.dropScale < 0) {
          p.dropScale = 0;
          p.dropScaleVel = 0;
        }

        p.dropSquashVel += (-p.dropSquash * DROP_K - p.dropSquashVel * DROP_DAMP) * dt;
        p.dropSquash += p.dropSquashVel * dt;

        const yDone = Math.abs(targetDropY - p.dropY) < 0.1 && Math.abs(p.dropYVel) < 0.4;
        const sDone = Math.abs(targetDropScale - p.dropScale) < 0.004 && Math.abs(p.dropScaleVel) < 0.02;
        const qDone = Math.abs(p.dropSquash) < 0.004 && Math.abs(p.dropSquashVel) < 0.02;
        if (yDone) {
          p.dropY = targetDropY;
          p.dropYVel = 0;
        }
        if (sDone) {
          p.dropScale = targetDropScale;
          p.dropScaleVel = 0;
        }
        if (qDone) {
          p.dropSquash = 0;
          p.dropSquashVel = 0;
        }
        if (!yDone || !sDone || !qDone) anyMoving = true;
      }

      if (Math.abs(p.recoilY) > 0.05 || Math.abs(p.recoilVel) > 0.3) {
        p.recoilVel += (-p.recoilY * RECOIL_K - p.recoilVel * RECOIL_DAMP) * dt;
        p.recoilY += p.recoilVel * dt;
        if (Math.abs(p.recoilY) < 0.08 && Math.abs(p.recoilVel) < 0.5) {
          p.recoilY = 0;
          p.recoilVel = 0;
        } else {
          anyMoving = true;
        }
      }

      paintVisuals(now);
      if (anyMoving) rafId = requestAnimationFrame(tick);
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
  }, [completeRefresh, enterRefreshing, minRefreshMs, paintVisuals, triggerDetach]);

  const launchGuidedPull = useCallback(
    (manual = true) => {
      const p = phys.current;
      if (p.phase === "refreshing" || p.phase === "done" || p.dragging || p.guidedPull) return;
      announceManualRef.current = manual;
      if (isReducedMotion()) {
        enterRefreshing();
        wakeRef.current();
        return;
      }
      p.phase = "pulling";
      p.phaseTs = performance.now();
      p.guidedPull = true;
      p.guidedStartTs = performance.now();
      p.feedY = 0;
      p.feedVel = 0;
      p.dropScale = 0;
      setPhaseLabel("pulling");
      wakeRef.current();
    },
    [enterRefreshing]
  );

  useImperativeHandle(
    ref,
    () => ({
      refresh: (announce = false) => {
        launchGuidedPull(announce);
      },
      reset: () => {
        const p = phys.current;
        p.guidedPull = false;
        p.dragging = false;
        p.phase = "idle";
        p.feedY = p.feedVel = p.dropScale = p.recoilY = 0;
        announceManualRef.current = false;
        setPhaseLabel("idle");
        paintVisuals(performance.now());
      },
    }),
    [launchGuidedPull, paintVisuals]
  );

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = phys.current;
    if (!p.dragging) return;
    p.dragging = false;
    dragPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    if (p.movedPx < 6) {
      launchGuidedPull(true);
      return;
    }

    if (p.phase === "detached") {
      announceManualRef.current = true;
      enterRefreshing();
      wakeRef.current();
    } else if (p.phase === "pulling") {
      p.phase = "idle";
      p.phaseTs = performance.now();
      setPhaseLabel("idle");
      wakeRef.current();
    }
  };

  const rows = FEED_PRESETS[presetIdx];

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      data-testid="liquid-pull-refresh"
      data-phase={phaseLabel}
      aria-label="Pull down or press to refresh"
      aria-busy={phaseLabel === "refreshing"}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        const p = phys.current;
        if (p.phase === "refreshing" || p.phase === "done") return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        dragPointerIdRef.current = e.pointerId;
        p.guidedPull = false;
        p.dragging = true;
        p.startY = e.clientY;
        p.movedPx = 0;
        p.feedVel = 0;
        if (p.phase === "idle") {
          p.phase = "pulling";
          p.dropScale = 0;
          setPhaseLabel("pulling");
        }
      }}
      onPointerMove={(e) => {
        const p = phys.current;
        if (!p.dragging) return;
        const rawDy = Math.max(0, e.clientY - p.startY);
        p.movedPx = Math.max(p.movedPx, rawDy);
        const resisted = (rawDy * 108) / (rawDy + 92);
        p.feedY = resisted;
        if (p.phase === "pulling" && resisted >= SNAP_THRESHOLD) {
          triggerDetach();
          wakeRef.current();
        } else {
          paintVisuals(performance.now());
        }
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          launchGuidedPull(true);
        }
      }}
      className={`relative max-w-full overflow-hidden rounded-[20px] bg-[#F3F3F3] dark:bg-[#222222] select-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
        disabled ? "pointer-events-none" : "cursor-grab active:cursor-grabbing"
      } ${className}`}
      style={{ touchAction: "none" }}
    >
      <svg
        viewBox="0 0 240 96"
        preserveAspectRatio="xMidYMin meet"
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-10 w-full overflow-visible"
      >
        <path ref={attachedPathRef} className="fill-[#141414] dark:fill-[#FAFAFA]" />
        <path ref={stubPathRef} className="fill-[#141414] dark:fill-[#FAFAFA]" />
        <g ref={detachedGroupRef}>
          <circle
            ref={dropCircleRef}
            cx="0"
            cy="0"
            r={DROP_R}
            className="fill-[#141414] dark:fill-[#FAFAFA]"
          />
          <circle
            ref={spinnerArcRef}
            cx="0"
            cy="0"
            r="6.2"
            fill="none"
            strokeWidth="1.95"
            strokeLinecap="round"
            className="stroke-[#FFFFFF] dark:stroke-[#141414]"
          />
          <path
            ref={checkPathRef}
            d="M -4.2 0.2 L -1.2 3.2 L 4.5 -2.8"
            fill="none"
            strokeWidth="2.05"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={CHECK_LENGTH}
            className="stroke-[#FFFFFF] dark:stroke-[#141414]"
          />
        </g>
      </svg>

      <div
        ref={feedRef}
        className="relative z-20 flex h-full w-full flex-col gap-[9px] px-[14px] pt-[16px] pb-[14px]"
      >
        {children ??
          rows.map((row, idx) => (
            <div
              key={idx}
              className="flex items-center gap-[10px] rounded-[12px] bg-[#FFFFFF] dark:bg-[#2B2B2B] px-[12px] py-[11px]"
            >
              <span className="h-[22px] w-[22px] shrink-0 rounded-full bg-[#EAEAEA] dark:bg-[#383838]" />
              <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                <span
                  className="block h-[6px] rounded-full bg-[#D4D4D4] dark:bg-[#474747] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: `${row.w1}%` }}
                />
                <span
                  className="block h-[5px] rounded-full bg-[#E6E6E6] dark:bg-[#363636] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: `${row.w2}%` }}
                />
              </div>
            </div>
          ))}
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </span>
    </div>
  );
}
