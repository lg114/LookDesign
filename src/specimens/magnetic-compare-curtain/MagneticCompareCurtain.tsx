"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface MagneticCompareCurtainHandle {
  setPosition: (next: number, options?: { snap?: boolean; notify?: boolean }) => void;
  reset: () => void;
}

export interface MagneticCompareCurtainProps {
  before?: React.ReactNode;
  after?: React.ReactNode;
  position?: number;
  defaultPosition?: number;
  onPositionChange?: (position: number) => void;
  beforeLabel?: string;
  afterLabel?: string;
  showLabels?: boolean;
  detents?: readonly number[];
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MagneticCompareCurtainHandle>;
}

const DEFAULT_DETENTS: readonly number[] = [0, 0.5, 1];
const POS_K = 340, POS_DAMP = 2 * Math.sqrt(POS_K) * 0.82;
const DRAG_K = 680, DRAG_DAMP = 2 * Math.sqrt(DRAG_K) * 0.9;
const HANDLE_K = 480, HANDLE_DAMP = 2 * Math.sqrt(HANDLE_K) * 0.68;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function stepSpring(v: number, dv: number, t: number, k: number, c: number, dt: number): [number, number] {
  dv += ((t - v) * k - dv * c) * dt;
  return [v + dv * dt, dv];
}

function applyMagneticDrag(raw: number, detents: readonly number[]): number {
  const c = clamp(raw, 0, 1);
  for (const d of detents) {
    const dist = Math.abs(c - d);
    const r = d === 0 || d === 1 ? 0.028 : 0.042;
    if (dist < r) return c + (d - c) * (1 - dist / r) * 0.55;
  }
  return c;
}

function snapDetentOnRelease(pos: number, vel: number, detents: readonly number[]): number {
  const proj = clamp(pos + vel * 0.085, 0, 1);
  let best = clamp(pos, 0, 1), bestDist = Infinity;
  for (const d of detents) {
    const dist = Math.abs(proj - d);
    if (dist < 0.11 && dist < bestDist) { bestDist = dist; best = d; }
  }
  return best;
}

const DefaultLayer = ({ bg, box }: { bg: string; box: string }) => (
  <div className={`flex h-full w-full items-center justify-center ${bg}`}>
    <div className={`h-[72px] w-[132px] rounded-[12px] ${box}`} />
  </div>
);

export function MagneticCompareCurtain({
  before,
  after,
  position: controlledPosition,
  defaultPosition = 0.5,
  onPositionChange,
  beforeLabel = "Before",
  afterLabel = "After",
  showLabels = true,
  detents = DEFAULT_DETENTS,
  ariaLabel = "Compare before and after",
  disabled = false,
  className = "h-[164px] w-[256px] max-w-full",
  ref,
}: MagneticCompareCurtainProps) {
  const [internalPos, setInternalPos] = useState(() => clamp(defaultPosition, 0, 1));
  const position = clamp(controlledPosition !== undefined ? controlledPosition : internalPos, 0, 1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const dom = useRef<{
    stage: HTMLDivElement | null;
    afterClip: HTMLDivElement | null;
    beforeClip: HTMLDivElement | null;
    divider: HTMLDivElement | null;
    lineWrap: HTMLDivElement | null;
    line: HTMLSpanElement | null;
    knob: HTMLDivElement | null;
    beforeLabel: HTMLSpanElement | null;
    afterLabel: HTMLSpanElement | null;
  }>({
    stage: null, afterClip: null, beforeClip: null, divider: null,
    lineWrap: null, line: null, knob: null, beforeLabel: null, afterLabel: null,
  });

  const rt = useRef({
    stageW: 256,
    posVal: position,
    detents,
    reduced: false,
    disabled,
    onPositionChange,
    wake: () => {},
    drag: { active: false, pointerId: -1, lastX: 0, lastTs: 0, velPos: 0 },
    pos: position, posVel: 0, posTarget: position,
    press: 0, pressVel: 0, pressTarget: 0,
  });

  useEffect(() => {
    rt.current.detents = detents;
    rt.current.disabled = disabled;
    rt.current.onPositionChange = onPositionChange;
  }, [detents, disabled, onPositionChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintAll = useCallback(() => {
    const p = rt.current;
    const el = dom.current;
    const c = clamp(p.pos, 0, 1);
    const pct = c * 100;
    const xPx = c * p.stageW;

    if (el.beforeClip) {
      el.beforeClip.style.visibility = c <= 0.001 ? "hidden" : "visible";
      el.beforeClip.style.clipPath = c <= 0.001 ? "inset(0 100% 0 0)" : c >= 0.999 ? "none" : `inset(0 calc(${(100 - pct).toFixed(3)}% - 0.5px) 0 0)`;
    }
    if (el.afterClip) {
      el.afterClip.style.visibility = c >= 0.999 ? "hidden" : "visible";
      el.afterClip.style.clipPath = c >= 0.999 ? "inset(0 0 0 100%)" : c <= 0.001 ? "none" : `inset(0 0 0 calc(${pct.toFixed(3)}% - 0.5px))`;
    }
    const tx = `translate(${xPx.toFixed(2)}px, 0)`;
    if (el.divider) el.divider.style.transform = tx;
    if (el.lineWrap) el.lineWrap.style.transform = tx;

    const pr = clamp(p.press, 0, 1.25);
    if (el.line) {
      el.line.style.transform = `translateX(-50%) scaleX(${(1 + pr * 0.45).toFixed(3)})`;
      el.line.style.opacity = clamp(Math.min(c, 1 - c) / 0.035, 0, 1).toFixed(3);
    }
    if (el.knob) {
      el.knob.style.transform = `translate(-50%, -50%) scale(${(1 + pr * 0.2).toFixed(4)}, ${(1 - pr * 0.14).toFixed(4)})`;
    }
    if (el.beforeLabel) el.beforeLabel.style.opacity = clamp((c - 0.16) / 0.14, 0, 1).toFixed(3);
    if (el.afterLabel) el.afterLabel.style.opacity = clamp((0.84 - c) / 0.14, 0, 1).toFixed(3);
  }, []);

  const snapAll = useCallback((nextPos: number) => {
    const p = rt.current;
    p.pos = p.posTarget = clamp(nextPos, 0, 1);
    p.posVel = p.press = p.pressVel = p.pressTarget = 0;
    paintAll();
  }, [paintAll]);

  useLayoutEffect(() => {
    if (dom.current.stage && dom.current.stage.clientWidth > 0) rt.current.stageW = dom.current.stage.clientWidth;
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = dom.current.stage;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) { rt.current.stageW = w; paintAll(); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [paintAll]);

  useEffect(() => {
    rt.current.reduced = reducedMotion;
    if (reducedMotion) snapAll(rt.current.posVal);
  }, [reducedMotion, snapAll]);

  useEffect(() => {
    rt.current.posVal = position;
    rt.current.posTarget = position;
    if (rt.current.reduced) snapAll(position);
    else rt.current.wake();
  }, [position, snapAll]);

  useEffect(() => {
    if (!disabled) return;
    const d = rt.current.drag;
    if (d.active) {
      try { if (dom.current.stage?.hasPointerCapture(d.pointerId)) dom.current.stage.releasePointerCapture(d.pointerId); } catch {}
      d.active = false; d.pointerId = -1;
    }
    rt.current.pressTarget = 0;
    if (rt.current.reduced) snapAll(rt.current.posVal);
    else rt.current.wake();
  }, [disabled, snapAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const p = rt.current;
      if (p.reduced) { snapAll(p.posVal); lastTs = 0; return; }

      const pk = p.drag.active ? DRAG_K : POS_K;
      const pd = p.drag.active ? DRAG_DAMP : POS_DAMP;
      let moving = false;

      [p.pos, p.posVel] = stepSpring(p.pos, p.posVel, p.posTarget, pk, pd, dt);
      if (Math.abs(p.posTarget - p.pos) < 0.0008 && Math.abs(p.posVel) < 0.006) { p.pos = p.posTarget; p.posVel = 0; }
      else moving = true;

      [p.press, p.pressVel] = stepSpring(p.press, p.pressVel, p.pressTarget, HANDLE_K, HANDLE_DAMP, dt);
      if (Math.abs(p.pressTarget - p.press) < 0.002 && Math.abs(p.pressVel) < 0.02) { p.press = p.pressTarget; p.pressVel = 0; }
      else moving = true;

      paintAll();
      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };

    const r = rt.current;
    r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); } };
    return () => { r.wake = () => {}; if (rafId) window.cancelAnimationFrame(rafId); };
  }, [paintAll, snapAll]);

  const commitPosition = useCallback((next: number, opts?: { notify?: boolean; vel?: number; snap?: boolean }) => {
    const c = clamp(next, 0, 1);
    rt.current.posVal = c;
    if (controlledPosition === undefined) setInternalPos(c);
    if (opts?.notify !== false) rt.current.onPositionChange?.(c);
    rt.current.posTarget = c;
    if (typeof opts?.vel === "number") rt.current.posVel = clamp(opts.vel, -4.5, 4.5);
    if (opts?.snap || rt.current.reduced) snapAll(c);
    else rt.current.wake();
  }, [controlledPosition, snapAll]);

  useImperativeHandle(ref, () => ({
    setPosition: (next, opts) => commitPosition(next, { notify: opts?.notify ?? false, snap: opts?.snap ?? false }),
    reset: () => commitPosition(defaultPosition, { notify: false, snap: true }),
  }), [commitPosition, defaultPosition]);

  const ratioFromClientX = (clientX: number) => {
    const rect = dom.current.stage?.getBoundingClientRect();
    return rect && rect.width > 0 ? clamp((clientX - rect.left) / rect.width, 0, 1) : rt.current.posVal;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = rt.current.drag;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    d.active = false; d.pointerId = -1;
    rt.current.pressTarget = 0;
    if (cancelled) { rt.current.wake(); return; }
    const idleMs = Math.max(0, performance.now() - d.lastTs);
    const releaseVel = d.velPos * (idleMs >= 75 ? 0 : 1 - idleMs / 75);
    commitPosition(snapDetentOnRelease(rt.current.pos, releaseVel, rt.current.detents), { notify: true, vel: releaseVel * 0.55 });
  };

  const pctRounded = Math.round(position * 100);

  return (
    <div
      ref={(el) => { dom.current.stage = el; }}
      data-testid="magnetic-compare-curtain"
      data-position={pctRounded}
      onPointerDown={(e) => {
        if (rt.current.disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        rt.current.drag = { active: true, pointerId: e.pointerId, lastX: e.clientX, lastTs: performance.now(), velPos: 0 };
        rt.current.pressTarget = 1;
        commitPosition(applyMagneticDrag(ratioFromClientX(e.clientX), rt.current.detents), { notify: true });
      }}
      onPointerMove={(e) => {
        const d = rt.current.drag;
        if (!d.active || d.pointerId !== e.pointerId) return;
        const now = performance.now();
        const instantVel = clamp((e.clientX - d.lastX) / Math.max(1, rt.current.stageW) / Math.max(0.012, (now - d.lastTs) / 1000), -3.5, 3.5);
        d.velPos = d.velPos * 0.45 + instantVel * 0.55;
        d.lastX = e.clientX; d.lastTs = now;
        commitPosition(applyMagneticDrag(ratioFromClientX(e.clientX), rt.current.detents), { notify: true });
      }}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      onDoubleClick={(e) => { if (!rt.current.disabled) { e.stopPropagation(); commitPosition(0.5, { notify: true }); } }}
      className={`relative select-none ${disabled ? "pointer-events-none" : "cursor-ew-resize active:cursor-grabbing"} ${className}`}
      style={{ touchAction: "none" }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[18px] bg-[#F3F3F3] dark:bg-[#181818]">
        <div ref={(el) => { dom.current.afterClip = el; }} className="pointer-events-none absolute inset-0">
          {after ?? <DefaultLayer bg="bg-[#E5E5E5] dark:bg-[#1F1F1F]" box="bg-[#CCCCCC] dark:bg-[#343434]" />}
        </div>
        <div ref={(el) => { dom.current.beforeClip = el; }} className="pointer-events-none absolute inset-0">
          {before ?? <DefaultLayer bg="bg-[#EFEFEF] dark:bg-[#181818]" box="bg-[#DEDEDE] dark:bg-[#242424]" />}
        </div>

        {showLabels && beforeLabel ? (
          <span ref={(el) => { dom.current.beforeLabel = el; }} aria-hidden="true" className="pointer-events-none absolute top-[10px] left-[10px] rounded-full bg-black/55 px-[7px] py-[3px] text-[9.5px] leading-none font-medium tracking-[0.01em] text-[#DFDFDF]">
            {beforeLabel}
          </span>
        ) : null}
        {showLabels && afterLabel ? (
          <span ref={(el) => { dom.current.afterLabel = el; }} aria-hidden="true" className="pointer-events-none absolute top-[10px] right-[10px] rounded-full bg-black/55 px-[7px] py-[3px] text-[9.5px] leading-none font-medium tracking-[0.01em] text-[#DFDFDF]">
            {afterLabel}
          </span>
        ) : null}

        <div ref={(el) => { dom.current.lineWrap = el; }} aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-0">
          <span ref={(el) => { dom.current.line = el; }} className="absolute inset-y-0 left-0 block w-[1.75px] origin-center bg-[#FFFFFF] shadow-[0_0_3px_rgba(0,0,0,0.2)] dark:bg-[#FAFAFA] dark:shadow-none" />
        </div>
      </div>

      <div ref={(el) => { dom.current.divider = el; }} aria-hidden={false} className="pointer-events-none absolute inset-y-0 left-0 w-0">
        <div
          ref={(el) => { dom.current.knob = el; }}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pctRounded}
          aria-valuetext={`${pctRounded}% split`}
          data-testid="magnetic-compare-handle"
          onKeyDown={(e) => {
            if (rt.current.disabled) return;
            const step = e.shiftKey ? 0.01 : 0.05;
            const map: Record<string, number> = { ArrowLeft: rt.current.posVal - step, ArrowRight: rt.current.posVal + step, Home: 0, End: 1, Enter: 0.5, " ": 0.5 };
            if (!(e.key in map)) return;
            e.preventDefault(); e.stopPropagation();
            commitPosition(map[e.key], { notify: true });
          }}
          className={`pointer-events-auto absolute top-1/2 left-0 flex h-[24px] w-[24px] origin-center items-center justify-center rounded-full bg-[#FFFFFF] text-[#141414] shadow-[0_2px_8px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/45 dark:bg-[#FAFAFA] dark:shadow-none dark:ring-0 dark:focus-visible:outline-white/75 ${disabled ? "pointer-events-none" : "cursor-ew-resize"}`}
        >
          <svg viewBox="0 0 16 16" className="h-[11px] w-[11px]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5.6 4.8 2.4 8l3.2 3.2M10.4 4.8 13.6 8l-3.2 3.2" />
          </svg>
        </div>
      </div>
    </div>
  );
}
