"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface ElasticPillSwitchHandle {
  pressAnticipation: () => void;
  impulse: (vel: number) => void;
  snap: (nextChecked: boolean) => void;
}

export interface ElasticPillSwitchProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ElasticPillSwitchHandle>;
}

const TRACK_W = 62;
const PAD = 3;
const THUMB_BASE_W = 28;
const THUMB_PRESS_W = 37;
const THUMB_DRAG_W = 33;
const BASE_TRAVEL = TRACK_W - PAD * 2 - THUMB_BASE_W; // 28

type Axis = { p: number; v: number; t: number };
const cfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = { pos: cfg(360, 0.76), width: cfg(460, 0.78), scale: cfg(420, 0.8) } as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function stepAxis(a: Axis, c: { k: number; d: number }, dt: number, ep: number, ev: number): boolean {
  a.v += ((a.t - a.p) * c.k - a.v * c.d) * dt;
  a.p += a.v * dt;
  if (Math.abs(a.t - a.p) < ep && Math.abs(a.v) < ev) {
    a.p = a.t;
    a.v = 0;
    return true;
  }
  return false;
}

const releasePointer = (el: Element | null, id: number) => {
  try { if (el?.hasPointerCapture(id)) el.releasePointerCapture(id); } catch {}
};

export function ElasticPillSwitch({
  checked: controlledChecked,
  defaultChecked = false,
  onCheckedChange,
  ariaLabel = "Toggle setting",
  ariaLabelledBy,
  ariaDescribedBy,
  disabled = false,
  className = "",
  ref,
}: ElasticPillSwitchProps) {
  const [internalChecked, setInternalChecked] = useState(defaultChecked);
  const checked = controlledChecked !== undefined ? controlledChecked : internalChecked;

  const dom = useRef({ track: null as HTMLButtonElement | null, thumb: null as HTMLSpanElement | null });
  const rt = useRef({ checked, reduced: false, suppressClick: false, onCheckedChange, controlled: controlledChecked !== undefined, wake: () => {} });
  const drag = useRef({ tracking: false, dragging: false, pointerId: -1, startX: 0, startT: checked ? 1 : 0, lastX: 0, lastTs: 0, velT: 0 });
  const phys = useRef<{ t: Axis; w: Axis; scale: Axis }>({
    t: { p: checked ? 1 : 0, v: 0, t: checked ? 1 : 0 },
    w: { p: THUMB_BASE_W, v: 0, t: THUMB_BASE_W },
    scale: { p: 1, v: 0, t: 1 },
  });

  const paintSwitch = useCallback(() => {
    const p = phys.current;
    const width = clamp(p.w.p, THUMB_BASE_W - 2, THUMB_PRESS_W + 3);
    const travel = Math.max(0, TRACK_W - PAD * 2 - width);
    const x = clamp(PAD + p.t.p * travel, PAD - 1, TRACK_W - PAD - width + 1);
    const pct = (clamp(p.t.p, 0, 1) * 100).toFixed(1);
    if (dom.current.track) {
      dom.current.track.style.backgroundColor = `color-mix(in srgb, var(--track-on) ${pct}%, var(--track-off))`;
      dom.current.track.style.transform = `scale(${p.scale.p.toFixed(4)})`;
    }
    if (dom.current.thumb) {
      dom.current.thumb.style.width = `${width.toFixed(2)}px`;
      dom.current.thumb.style.transform = `translate(${x.toFixed(2)}px, 0)`;
    }
  }, []);

  const snapToRest = useCallback((nextChecked: boolean) => {
    const tv = nextChecked ? 1 : 0;
    phys.current.t = { p: tv, v: 0, t: tv };
    phys.current.w = { p: THUMB_BASE_W, v: 0, t: THUMB_BASE_W };
    phys.current.scale = { p: 1, v: 0, t: 1 };
    paintSwitch();
  }, [paintSwitch]);

  useLayoutEffect(() => {
    rt.current.onCheckedChange = onCheckedChange;
    rt.current.controlled = controlledChecked !== undefined;
  });
  useLayoutEffect(() => { paintSwitch(); }, [paintSwitch]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      rt.current.reduced = mq.matches;
      if (mq.matches) {
        drag.current.tracking = drag.current.dragging = false;
        snapToRest(rt.current.checked);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [snapToRest]);

  useEffect(() => {
    rt.current.checked = checked;
    phys.current.t.t = checked ? 1 : 0;
    phys.current.w.t = THUMB_BASE_W;
    phys.current.scale.t = 1;
    if (rt.current.reduced) snapToRest(checked);
    else rt.current.wake();
  }, [checked, snapToRest]);

  useEffect(() => {
    if (!disabled) return;
    const d = drag.current;
    if (d.dragging) releasePointer(dom.current.track, d.pointerId);
    d.tracking = d.dragging = false;
    d.pointerId = -1;
    rt.current.suppressClick = false;
    phys.current.t.t = rt.current.checked ? 1 : 0;
    phys.current.w.t = THUMB_BASE_W;
    phys.current.scale.t = 1;
    if (rt.current.reduced) snapToRest(rt.current.checked);
    else rt.current.wake();
  }, [disabled, snapToRest]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      if (rt.current.reduced) { snapToRest(rt.current.checked); lastTs = 0; return; }
      const p = phys.current;
      const tDone = drag.current.dragging ? false : stepAxis(p.t, SP.pos, dt, 0.0015, 0.01);
      const wDone = stepAxis(p.w, SP.width, dt, 0.04, 0.2);
      const sDone = stepAxis(p.scale, SP.scale, dt, 0.0008, 0.008);
      paintSwitch();
      if (!(tDone && wDone && sDone)) rafId = requestAnimationFrame(tick);
      else lastTs = 0;
    };
    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
  }, [paintSwitch, snapToRest]);

  useImperativeHandle(ref, () => ({
    pressAnticipation: () => {
      if (rt.current.reduced) return;
      phys.current.w.t = THUMB_PRESS_W;
      phys.current.scale.t = 0.975;
      rt.current.wake();
    },
    impulse: (vel: number) => {
      if (rt.current.reduced) return;
      phys.current.t.v = clamp(phys.current.t.v + vel, -14, 14);
      rt.current.wake();
    },
    snap: (nextChecked: boolean) => {
      if (!rt.current.controlled) setInternalChecked(nextChecked);
      rt.current.checked = nextChecked;
      snapToRest(nextChecked);
    },
  }), [snapToRest]);

  const commitChecked = (next: boolean, kickVel = 0) => {
    if (!rt.current.controlled) setInternalChecked(next);
    rt.current.checked = next;
    rt.current.onCheckedChange?.(next);
    phys.current.t.t = next ? 1 : 0;
    phys.current.w.t = THUMB_BASE_W;
    phys.current.scale.t = 1;
    if (rt.current.reduced) return snapToRest(next);
    if (kickVel !== 0) phys.current.t.v = clamp(phys.current.t.v + kickVel, -14, 14);
    rt.current.wake();
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const d = drag.current;
    if (!d.tracking || d.pointerId !== e.pointerId) return;
    const wasDragging = d.dragging;
    d.tracking = d.dragging = false;
    d.pointerId = -1;
    releasePointer(e.currentTarget, e.pointerId);
    phys.current.w.t = THUMB_BASE_W;
    phys.current.scale.t = 1;
    if (cancelled) {
      phys.current.t.t = rt.current.checked ? 1 : 0;
      rt.current.wake();
      return;
    }
    rt.current.suppressClick = true;
    requestAnimationFrame(() => { rt.current.suppressClick = false; });
    if (wasDragging) {
      const next = phys.current.t.p + d.velT * 0.08 >= 0.5;
      phys.current.t.v = clamp(d.velT * 0.45, -10, 10);
      return commitChecked(next);
    }
    const r = e.currentTarget.getBoundingClientRect();
    const inside = e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12;
    if (inside) {
      const next = !rt.current.checked;
      commitChecked(next, next ? 3.4 : -3.4);
    } else {
      phys.current.t.t = rt.current.checked ? 1 : 0;
      rt.current.wake();
    }
  };

  return (
    <button
      ref={(el) => { dom.current.track = el; }}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabelledBy ? undefined : ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      data-testid="elastic-pill-switch"
      data-checked={checked ? "true" : "false"}
      disabled={disabled}
      onPointerDown={(e) => {
        if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        drag.current = { tracking: true, dragging: false, pointerId: e.pointerId, startX: e.clientX, startT: phys.current.t.p, lastX: e.clientX, lastTs: performance.now(), velT: 0 };
        if (!rt.current.reduced) {
          phys.current.w.t = THUMB_PRESS_W;
          phys.current.scale.t = 0.975;
          rt.current.wake();
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d.tracking || d.pointerId !== e.pointerId) return;
        const dx = e.clientX - d.startX;
        if (!d.dragging && Math.abs(dx) > 4) {
          d.dragging = true;
          if (!rt.current.reduced) { phys.current.w.t = THUMB_DRAG_W; rt.current.wake(); }
        }
        if (!d.dragging) return;
        const now = performance.now();
        const rawT = d.startT + dx / BASE_TRAVEL;
        phys.current.t.p = rawT < 0 ? rawT * 0.18 : rawT > 1 ? 1 + (rawT - 1) * 0.18 : rawT;
        phys.current.t.v = 0;
        d.velT = d.velT * 0.5 + (((e.clientX - d.lastX) / BASE_TRAVEL) / Math.max(0.001, (now - d.lastTs) / 1000)) * 0.5;
        d.lastX = e.clientX;
        d.lastTs = now;
        paintSwitch();
      }}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      onClick={() => {
        if (disabled || rt.current.suppressClick) return;
        const next = !rt.current.checked;
        commitChecked(next, next ? 3.4 : -3.4);
      }}
      className={`relative h-[34px] w-[62px] shrink-0 rounded-full bg-[#D8D8D8] select-none [--track-off:#D8D8D8] [--track-on:#16A34A] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:bg-[#262626] dark:[--track-off:#262626] dark:[--track-on:#22C55E] dark:focus-visible:outline-white/50 ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
      style={{ touchAction: "none" }}
    >
      <span
        ref={(el) => { dom.current.thumb = el; }}
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] left-0 h-[28px] w-[28px] rounded-full bg-white ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#FAFAFA] dark:ring-0 dark:shadow-none"
      />
    </button>
  );
}
