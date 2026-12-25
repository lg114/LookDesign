"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { ThumbsUp } from "lucide-react";

const HOLD_INITIAL_DELAY_MS = 210;
const FLOAT_DURATION_MS = 780;

const cfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP_BTN = cfg(520, 0.58);
const SP_ICON = cfg(460, 0.5);
const DRIFT_LANES = [-20, 18, -6, 24, -14, 10, -24, 15, 2, -11, 21] as const;
const SHADES = ["var(--hl-s0)", "var(--hl-s1)", "var(--hl-s2)"] as const;

interface FloatingPlus {
  id: number;
  startTs: number;
  startX: number;
  driftX: number;
  swayAmp: number;
  swayPhase: number;
  risePx: number;
  tiltDeg: number;
  fontSize: number;
  color: string;
}

export interface HoldLikeHandle {
  startHold: () => void;
  stopHold: () => void;
  reset: () => void;
}

export interface HoldLikeProps {
  count?: number;
  defaultCount?: number;
  onClap?: (nextCount: number) => void;
  disabled?: boolean;
  ref?: React.Ref<HoldLikeHandle>;
  className?: string;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);

function formatCompactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 100_000) {
    const t = Math.floor(n / 100);
    return t % 10 === 0 ? `${t / 10}K` : `${(t / 10).toFixed(1)}K`;
  }
  return `${Math.floor(n / 1000)}K`;
}

function createFloatingPlus(id: number): FloatingPlus {
  const lane = DRIFT_LANES[id % DRIFT_LANES.length];
  return {
    id,
    startTs: performance.now(),
    startX: lane * 0.28,
    driftX: lane,
    swayAmp: (id % 2 === 0 ? 1 : -1) * (4.5 + (id % 3) * 1.5),
    swayPhase: (id * 1.1) % (Math.PI * 2),
    risePx: 66 + (id % 4) * 7,
    tiltDeg: Math.max(-8, Math.min(8, lane * 0.28)),
    fontSize: 13 + (id % 3),
    color: SHADES[id % SHADES.length],
  };
}

export function HoldLike({
  count: controlledCount,
  defaultCount = 24,
  onClap,
  disabled = false,
  ref,
  className = "",
}: HoldLikeProps) {
  const [internalCount, setInternalCount] = useState(defaultCount);
  const count = controlledCount !== undefined ? controlledCount : internalCount;

  const [engaged, setEngaged] = useState(false);
  const [isHoldingVisual, setIsHoldingVisual] = useState(false);
  const [floats, setFloats] = useState<FloatingPlus[]>([]);
  const [announcedCount, setAnnouncedCount] = useState(count);
  const [liveMessage, setLiveMessage] = useState("");

  const dom = useRef({
    button: null as HTMLButtonElement | null,
    iconWrap: null as HTMLSpanElement | null,
    floatEls: new Map<number, HTMLSpanElement>(),
  });

  const rt = useRef({
    count,
    controlled: controlledCount !== undefined,
    defaultCount,
    onClap,
    reduced: false,
    nextId: 1,
    floats: [] as FloatingPlus[],
    holdByUser: false,
    previewHold: false,
    holding: false,
    holdTimer: null as number | null,
    wake: () => {},
  });

  const phys = useRef({ btnScale: 1, btnVel: 0, iconScale: 1, iconVel: 0, iconRot: 0, iconRotVel: 0 });

  const clearHoldTimer = useCallback(() => {
    if (rt.current.holdTimer !== null) {
      window.clearTimeout(rt.current.holdTimer);
      rt.current.holdTimer = null;
    }
  }, []);

  const stopHolding = useCallback(() => {
    const r = rt.current;
    if (!r.holding) return;
    r.holding = false;
    setIsHoldingVisual(false);
    clearHoldTimer();
    r.wake();
    if (r.holdByUser) {
      r.holdByUser = false;
      setAnnouncedCount(r.count);
      setLiveMessage(`${r.count.toLocaleString("en-US")} likes`);
    }
  }, [clearHoldTimer]);

  const fireClap = useCallback(() => {
    const r = rt.current;
    const id = r.nextId++;
    const nextCount = r.count + 1;
    r.count = nextCount;
    setEngaged(true);
    if (!r.controlled) setInternalCount(nextCount);
    r.onClap?.(nextCount);
    if (r.reduced) return;

    const p = phys.current;
    p.btnScale = 0.92;
    p.btnVel = 3.8;
    p.iconScale = 0.87;
    p.iconVel = 10.2;
    p.iconRot = id % 2 === 0 ? -12 : -16;
    p.iconRotVel = -58;

    r.floats = [...r.floats.slice(-11), createFloatingPlus(id)];
    setFloats(r.floats);
    r.wake();
  }, []);

  const beginHold = useCallback((byUser: boolean) => {
    const r = rt.current;
    if (byUser && r.previewHold) {
      r.previewHold = r.holding = false;
      clearHoldTimer();
    }
    if (r.holding) return;
    r.holding = true;
    r.holdByUser = byUser;
    r.previewHold = !byUser;
    setIsHoldingVisual(true);
    fireClap();

    clearHoldTimer();
    let stepCount = 0;
    const repeat = () => {
      if (!r.holding) return;
      stepCount += 1;
      r.holdTimer = window.setTimeout(() => {
        if (!r.holding) return;
        fireClap();
        repeat();
      }, Math.max(95, 162 - stepCount * 10));
    };
    r.holdTimer = window.setTimeout(repeat, HOLD_INITIAL_DELAY_MS);
  }, [clearHoldTimer, fireClap]);

  useLayoutEffect(() => {
    rt.current.controlled = controlledCount !== undefined;
    rt.current.defaultCount = defaultCount;
    rt.current.onClap = onClap;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) {
        const p = phys.current;
        p.btnScale = p.iconScale = 1;
        p.btnVel = p.iconVel = p.iconRot = p.iconRotVel = 0;
        if (dom.current.button) dom.current.button.style.transform = "scale(1)";
        if (dom.current.iconWrap) dom.current.iconWrap.style.transform = "scale(1) rotate(0deg)";
        if (rt.current.floats.length > 0) { rt.current.floats = []; setFloats([]); }
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    rt.current.count = count;
    if (controlledCount !== undefined && !rt.current.holding) setAnnouncedCount(controlledCount);
  }, [count, controlledCount]);

  useEffect(() => {
    rt.current.floats = floats;
    if (floats.length > 0) rt.current.wake();
  }, [floats]);

  useEffect(() => {
    if (disabled && (rt.current.holding || rt.current.holdTimer !== null)) {
      rt.current.previewHold = false;
      stopHolding();
      clearHoldTimer();
    }
  }, [disabled, stopHolding, clearHoldTimer]);

  useEffect(() => {
    const onVis = () => { if (document.hidden) stopHolding(); };
    window.addEventListener("blur", stopHolding);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", stopHolding);
      document.removeEventListener("visibilitychange", onVis);
      clearHoldTimer();
    };
  }, [stopHolding, clearHoldTimer]);

  // Unified demand-driven rAF loop for springs + floating "+1" fountain (0% CPU at rest)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = phys.current;
      const r = rt.current;

      if (r.reduced) {
        p.btnScale = p.iconScale = 1;
        p.btnVel = p.iconVel = p.iconRot = p.iconRotVel = 0;
        if (dom.current.button) dom.current.button.style.transform = "scale(1)";
        if (dom.current.iconWrap) dom.current.iconWrap.style.transform = "scale(1) rotate(0deg)";
        if (r.floats.length > 0) { r.floats = []; setFloats([]); }
        lastTs = 0;
        return;
      }

      const targetBtn = r.holding ? 0.94 : 1;
      p.btnVel += ((targetBtn - p.btnScale) * SP_BTN.k - p.btnVel * SP_BTN.d) * dt;
      p.btnScale += p.btnVel * dt;
      p.iconVel += ((1 - p.iconScale) * SP_ICON.k - p.iconVel * SP_ICON.d) * dt;
      p.iconScale += p.iconVel * dt;
      p.iconRotVel += (-p.iconRot * SP_ICON.k - p.iconRotVel * SP_ICON.d) * dt;
      p.iconRot += p.iconRotVel * dt;

      const bDone = Math.abs(targetBtn - p.btnScale) < 0.001 && Math.abs(p.btnVel) < 0.01;
      const iDone = Math.abs(1 - p.iconScale) < 0.001 && Math.abs(p.iconVel) < 0.01;
      const rDone = Math.abs(p.iconRot) < 0.05 && Math.abs(p.iconRotVel) < 0.2;
      if (bDone) { p.btnScale = targetBtn; p.btnVel = 0; }
      if (iDone) { p.iconScale = 1; p.iconVel = 0; }
      if (rDone) { p.iconRot = 0; p.iconRotVel = 0; }

      if (dom.current.button) dom.current.button.style.transform = `scale(${p.btnScale.toFixed(4)})`;
      if (dom.current.iconWrap) dom.current.iconWrap.style.transform = `scale(${p.iconScale.toFixed(4)}) rotate(${p.iconRot.toFixed(2)}deg)`;

      let hasExpired = false;
      for (const f of r.floats) {
        const elapsed = now - f.startTs;
        if (elapsed >= FLOAT_DURATION_MS) { hasExpired = true; continue; }
        const el = dom.current.floatEls.get(f.id);
        if (!el) continue;

        const t = Math.max(0, Math.min(1, elapsed / FLOAT_DURATION_MS));
        const y = -26 - f.risePx * easeOutCubic(t);
        const x = f.startX + f.driftX * easeOutQuad(t) + Math.sin(t * Math.PI * 1.5 + f.swayPhase) * f.swayAmp * t;
        const rot = f.tiltDeg * Math.sin(t * Math.PI);

        let scale = 1, opacity = 1, blur = 0;
        if (t < 0.14) {
          const u = t / 0.14;
          scale = 0.55 + 0.53 * easeOutCubic(u);
          opacity = u;
          blur = 2 * (1 - u);
        } else if (t < 0.58) {
          scale = 1.08 - 0.08 * easeOutQuad((t - 0.14) / 0.44);
        } else {
          const u = (t - 0.58) / 0.42;
          scale = 1 - 0.12 * easeOutQuad(u);
          opacity = 1 - easeOutQuad(u);
          blur = 1.5 * u;
        }

        el.style.transform = `translate(calc(-50% + ${x.toFixed(2)}px), calc(-50% + ${y.toFixed(2)}px)) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
        el.style.opacity = Math.max(0, opacity).toFixed(3);
        el.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "none";
      }

      if (hasExpired) {
        r.floats = r.floats.filter((f) => f.startTs > now - FLOAT_DURATION_MS);
        setFloats(r.floats);
      }

      if (!bDone || !iDone || !rDone || r.floats.length > 0) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, []);

  useImperativeHandle(ref, () => ({
    startHold: () => beginHold(false),
    stopHold: () => { if (rt.current.previewHold) { rt.current.previewHold = false; stopHolding(); } },
    reset: () => {
      const r = rt.current;
      r.previewHold = r.holdByUser = r.holding = false;
      clearHoldTimer();
      setIsHoldingVisual(false);
      if (!r.controlled) { r.count = r.defaultCount; setInternalCount(r.defaultCount); }
      setAnnouncedCount(r.defaultCount);
      setLiveMessage("");
      setEngaged(false);
      r.floats = [];
      setFloats([]);
    },
  }), [beginHold, stopHolding, clearHoldTimer]);

  const endPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    stopHolding();
  };

  const active = engaged || isHoldingVisual;

  return (
    <div className={`inline-flex flex-col items-center select-none [--hl-s0:#141414] [--hl-s1:#404040] [--hl-s2:#666666] dark:[--hl-s0:#FAFAFA] dark:[--hl-s1:#E4E4E4] dark:[--hl-s2:#CCCCCC] ${className}`}>
      <div className="relative flex items-center justify-center">
        {floats.map((f) => (
          <span
            key={f.id}
            ref={(el) => { if (el) dom.current.floatEls.set(f.id, el); else dom.current.floatEls.delete(f.id); }}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 z-20 leading-none font-semibold tracking-[-0.02em] tabular-nums opacity-0"
            style={{ fontSize: `${f.fontSize}px`, color: f.color }}
          >
            +1
          </span>
        ))}

        <button
          ref={(el) => { dom.current.button = el; }}
          type="button"
          disabled={disabled}
          aria-label={`Hold to continuously like, ${announcedCount.toLocaleString("en-US")} likes`}
          onPointerDown={(e) => {
            if (disabled || e.button !== 0) return;
            e.stopPropagation();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            beginHold(true);
          }}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onBlur={stopHolding}
          onKeyDown={(e) => { if (!disabled && (e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); beginHold(true); } }}
          onKeyUp={(e) => { if (!disabled && (e.key === " " || e.key === "Enter")) { e.preventDefault(); stopHolding(); } }}
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 inline-flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full bg-[#EFEFEF] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:bg-[#222222] dark:focus-visible:outline-white/40 ${active ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#666666] dark:text-[#A3A3A3]"} ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#E4E4E4] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#2B2B2B] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"}`}
          style={{ touchAction: "none" }}
        >
          <span ref={(el) => { dom.current.iconWrap = el; }} className="inline-flex items-center justify-center">
            <ThumbsUp className="h-[20px] w-[20px]" strokeWidth={1.75} fill={active ? "currentColor" : "none"} aria-hidden="true" />
          </span>
        </button>
      </div>

      <span aria-hidden="true" className={`mt-3.5 text-[12.5px] leading-none font-medium tracking-[-0.01em] tabular-nums transition-colors duration-200 ${active ? "text-[#333333] dark:text-[#D4D4D4]" : "text-[#737373] dark:text-[#8A8A8A]"}`}>
        {formatCompactCount(count)}
      </span>
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveMessage}</span>
    </div>
  );
}
