"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface RadialActionItem {
  id: string;
  label: string;
  confirmedLabel: string;
  kind: "pin" | "share" | "archive" | "copy";
}

export interface RadialBloomMenuProps {
  items?: readonly [RadialActionItem, RadialActionItem, RadialActionItem, RadialActionItem];
  disabled?: boolean;
  confirmDurationMs?: number;
  onSelect?: (item: RadialActionItem) => void;
  className?: string;
}

export interface RadialBloomMenuHandle {
  previewBloom: (state: { open: boolean; activeIndex?: number | null; vector?: { dx: number; dy: number } }) => void;
  previewCommit: (index: number) => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }

const DEFAULT_ITEMS: readonly [RadialActionItem, RadialActionItem, RadialActionItem, RadialActionItem] = [
  { id: "pin", label: "Pin", confirmedLabel: "Pinned", kind: "pin" },
  { id: "share", label: "Share", confirmedLabel: "Shared", kind: "share" },
  { id: "archive", label: "Archive", confirmedLabel: "Archived", kind: "archive" },
  { id: "copy", label: "Copy", confirmedLabel: "Copied", kind: "copy" },
];

// Cardinal centers: 0=Top (-90), 1=Right (0), 2=Bottom (90), 3=Left (180)
const SECTOR_ANGLES = [-90, 0, 90, 180] as const;
const SVG_SIZE = 184;
const HALF = SVG_SIZE / 2;
const R_IN = 30;
const R_OUT = 74;
const R_MID = (R_IN + R_OUT) / 2;
const R_ARC = R_OUT + 6;
const DEAD_R = 18;
const ORB_SIZE = 44;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  bloom: mkCfg(420, 0.72),
  wedge: mkCfg(460, 0.7),
  arc: mkCfg(380, 0.78),
  arcVis: mkCfg(440, 0.82),
  tether: mkCfg(520, 0.8),
  orbW: mkCfg(420, 0.78),
  orbS: mkCfg(540, 0.62),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const deg2rad = (d: number) => (d * Math.PI) / 180;

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

/** Smooth annular sector path with tangent-filleted rounded corners. */
function annularSectorPath(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number, rCornerOut = 7, rCornerIn = 5): string {
  const a0 = deg2rad(startDeg), a1 = deg2rad(endDeg);
  const dOut = rCornerOut / rOut, dIn = rCornerIn / rIn;
  const pt = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return [
    `M ${pt(rOut, a0 + dOut)}`,
    `A ${rOut} ${rOut} 0 0 1 ${pt(rOut, a1 - dOut)}`,
    `Q ${pt(rOut, a1)} ${pt(rOut - rCornerOut, a1)}`,
    `L ${pt(rIn + rCornerIn, a1)}`,
    `Q ${pt(rIn, a1)} ${pt(rIn, a1 - dIn)}`,
    `A ${rIn} ${rIn} 0 0 0 ${pt(rIn, a0 + dIn)}`,
    `Q ${pt(rIn, a0)} ${pt(rIn + rCornerIn, a0)}`,
    `L ${pt(rOut - rCornerOut, a0)}`,
    `Q ${pt(rOut, a0)} ${pt(rOut, a0 + dOut)} Z`,
  ].join(" ");
}

function arcSegmentPath(cx: number, cy: number, r: number, centerDeg: number, halfSpanDeg: number): string {
  const a0 = deg2rad(centerDeg - halfSpanDeg), a1 = deg2rad(centerDeg + halfSpanDeg);
  const pt = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M ${pt(a0)} A ${r} ${r} 0 0 1 ${pt(a1)}`;
}

const WEDGE_PATHS = SECTOR_ANGLES.map((deg) => annularSectorPath(HALF, HALF, R_IN, R_OUT, deg - 42.5, deg + 42.5));
const WEDGE_CENTERS = SECTOR_ANGLES.map((deg) => {
  const rad = deg2rad(deg);
  return { x: HALF + R_MID * Math.cos(rad), y: HALF + R_MID * Math.sin(rad), ux: Math.cos(rad), uy: Math.sin(rad) };
});

function sectorFromVector(dx: number, dy: number): number | null {
  if (Math.hypot(dx, dy) < DEAD_R) return null;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg >= -135 && deg < -45) return 0; // Top
  if (deg >= -45 && deg < 45) return 1;   // Right
  if (deg >= 45 && deg < 135) return 2;   // Bottom
  return 3;                                // Left
}

function ActionGlyph({ kind }: { kind: RadialActionItem["kind"] }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (kind === "pin") {
    return (
      <g {...common}>
        <path d="M-3.5 -5.5 H3.5 L2.5 -0.8 L4.8 1.5 H-4.8 L-2.5 -0.8 Z" />
        <path d="M0 1.5 V6.2" />
      </g>
    );
  }
  if (kind === "share") {
    return (
      <g {...common}>
        <path d="M-4.5 1.5 V4.8 A1.2 1.2 0 0 0 -3.3 6 H3.3 A1.2 1.2 0 0 0 4.5 4.8 V1.5" />
        <path d="M0 2 V-5.8 M-3.2 -2.6 L0 -5.8 L3.2 -2.6" />
      </g>
    );
  }
  if (kind === "archive") {
    return (
      <g {...common}>
        <rect x="-5.8" y="-5.4" width="11.6" height="3.1" rx="1" />
        <path d="M-4.6 -2.3 V4.2 A1.2 1.2 0 0 0 -3.4 5.4 H3.4 A1.2 1.2 0 0 0 4.6 4.2 V-2.3" />
        <path d="M-1.8 1 H1.8" />
      </g>
    );
  }
  return (
    <g {...common}>
      <rect x="-1.6" y="-5.2" width="7" height="8.2" rx="1.5" />
      <path d="M-4.6 3.2 A1.5 1.5 0 0 1 -5.4 1.9 V-2.2 A1.5 1.5 0 0 1 -3.9 -3.7 H-1.6" />
      <path d="M-4.6 3.2 A1.5 1.5 0 0 0 -3.3 4.2 H1.4 A1.5 1.5 0 0 0 2.9 3" />
    </g>
  );
}

export const RadialBloomMenu = forwardRef<RadialBloomMenuHandle, RadialBloomMenuProps>(
  function RadialBloomMenu(
    { items = DEFAULT_ITEMS, disabled = false, confirmDurationMs = 1250, onSelect, className = "" },
    ref
  ) {
    const [isOpen, setIsOpen] = useState(false);
    const [activeIdx, setActiveIdx] = useState<number | null>(null);
    const [displayedLabel, setDisplayedLabel] = useState("");
    const [confirmedItem, setConfirmedItem] = useState<RadialActionItem | null>(null);
    const [liveStatus, setLiveStatus] = useState("");

    const dom = useRef({
      stage: null as HTMLDivElement | null,
      ringWrap: null as HTMLDivElement | null,
      wedges: [null, null, null, null] as Array<SVGGElement | null>,
      arcPath: null as SVGPathElement | null,
      tetherDot: null as SVGCircleElement | null,
      tetherLine: null as SVGLineElement | null,
      hubLabel: null as HTMLSpanElement | null,
      hubDot: null as HTMLSpanElement | null,
      orb: null as HTMLButtonElement | null,
      pillProbe: null as HTMLSpanElement | null,
    });

    const sp = useRef({
      bloom: { p: 0, v: 0, t: 0 },
      wedges: [{ p: 0, v: 0, t: 0 }, { p: 0, v: 0, t: 0 }, { p: 0, v: 0, t: 0 }, { p: 0, v: 0, t: 0 }] as [Spring1D, Spring1D, Spring1D, Spring1D],
      arcAngle: { p: -90, v: 0, t: -90 },
      arcVis: { p: 0, v: 0, t: 0 },
      tx: { p: 0, v: 0, t: 0 },
      ty: { p: 0, v: 0, t: 0 },
      orbW: { p: ORB_SIZE, v: 0, t: ORB_SIZE },
      orbS: { p: 1, v: 0, t: 1 },
      arcSeeded: false,
    });

    const rt = useRef({
      items,
      confirmDurationMs,
      onSelect,
      reduced: false,
      open: false,
      sticky: false,
      holding: false,
      pointerId: -1,
      downTs: 0,
      downX: 0,
      downY: 0,
      downOnOrb: false,
      moved: false,
      originX: 0,
      originY: 0,
      activeIdx: null as number | null,
      confirmTimer: null as number | null,
      wake: () => {},
    });

    const clearConfirmTimer = useCallback(() => {
      if (rt.current.confirmTimer !== null) {
        window.clearTimeout(rt.current.confirmTimer);
        rt.current.confirmTimer = null;
      }
    }, []);

    const applyFrame = useCallback(() => {
      const d = dom.current, s = sp.current, r = rt.current;
      const bp = clamp(s.bloom.p, 0, 1.15);
      const bVis = clamp(bp, 0, 1);

      if (d.ringWrap) {
        const sc = 0.42 + 0.58 * bp;
        const twist = (1 - bVis) * -10;
        d.ringWrap.style.opacity = bVis.toFixed(3);
        d.ringWrap.style.transform = `translate(${r.originX.toFixed(1)}px, ${r.originY.toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(4)}) rotate(${twist.toFixed(2)}deg)`;
        d.ringWrap.style.pointerEvents = r.open && r.sticky ? "auto" : "none";
      }

      for (let i = 0; i < 4; i++) {
        const el = d.wedges[i];
        if (!el) continue;
        const w = clamp(s.wedges[i].p, -0.1, 1.25);
        const c = WEDGE_CENTERS[i];
        const dx = c.ux * w * 7;
        const dy = c.uy * w * 7;
        const sc = 1 + w * 0.03;
        el.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) translate(${HALF} ${HALF}) scale(${sc.toFixed(4)}) translate(${-HALF} ${-HALF})`);
      }

      if (d.arcPath) {
        const av = clamp(s.arcVis.p, 0, 1);
        d.arcPath.setAttribute("d", arcSegmentPath(HALF, HALF, R_ARC, s.arcAngle.p, 24));
        d.arcPath.style.opacity = (av * bVis).toFixed(3);
      }

      if (d.tetherDot && d.tetherLine) {
        const hasLabel = r.activeIdx !== null;
        const lineOp = hasLabel ? 0 : bVis * 0.28;
        const dotOp = hasLabel ? 0 : bVis * 0.65;
        d.tetherLine.setAttribute("x2", (HALF + s.tx.p).toFixed(2));
        d.tetherLine.setAttribute("y2", (HALF + s.ty.p).toFixed(2));
        d.tetherLine.style.opacity = lineOp.toFixed(3);
        d.tetherDot.setAttribute("cx", (HALF + s.tx.p).toFixed(2));
        d.tetherDot.setAttribute("cy", (HALF + s.ty.p).toFixed(2));
        d.tetherDot.style.opacity = dotOp.toFixed(3);
      }

      if (d.hubLabel && d.hubDot) {
        const av = clamp(s.arcVis.p, 0, 1);
        d.hubLabel.style.opacity = (av * bVis).toFixed(3);
        d.hubLabel.style.transform = av > 0.99 ? "none" : `scale(${(0.88 + 0.12 * av).toFixed(3)})`;
        d.hubDot.style.opacity = ((1 - av) * bVis).toFixed(3);
      }

      if (d.orb) {
        const orbVis = clamp(1 - bVis * 1.35, 0, 1);
        const orbS = s.orbS.p * (0.85 + 0.15 * orbVis);
        d.orb.style.width = `${Math.max(ORB_SIZE, s.orbW.p).toFixed(2)}px`;
        d.orb.style.opacity = orbVis.toFixed(3);
        d.orb.style.transform = Math.abs(orbS - 1) < 0.001 && orbVis > 0.995 ? "none" : `scale(${orbS.toFixed(4)})`;
      }
    }, []);

    const snapAll = useCallback(() => {
      const s = sp.current;
      for (const a of [s.bloom, s.arcAngle, s.arcVis, s.tx, s.ty, s.orbW, s.orbS, ...s.wedges]) {
        a.p = a.t;
        a.v = 0;
      }
      applyFrame();
    }, [applyFrame]);

    const setSector = useCallback((idx: number | null) => {
      const r = rt.current, s = sp.current;
      if (r.activeIdx !== idx) {
        r.activeIdx = idx;
        setActiveIdx(idx);
        if (idx !== null && r.items[idx]) setDisplayedLabel(r.items[idx].label);
      }
      for (let i = 0; i < 4; i++) s.wedges[i].t = idx === i ? 1 : 0;
      s.arcVis.t = idx !== null ? 1 : 0;
      if (idx !== null) {
        const targetDeg = SECTOR_ANGLES[idx];
        if (!s.arcSeeded) {
          s.arcAngle.p = s.arcAngle.t = targetDeg;
          s.arcAngle.v = 0;
          s.arcSeeded = true;
        } else {
          // Shortest angular path around ±180° seam
          const diff = ((((targetDeg - s.arcAngle.p) % 360) + 540) % 360) - 180;
          s.arcAngle.t = s.arcAngle.p + diff;
        }
      }
    }, []);

    const closeMenu = useCallback(() => {
      const r = rt.current, s = sp.current;
      r.open = false;
      r.sticky = false;
      r.holding = false;
      s.bloom.t = 0;
      s.tx.t = 0;
      s.ty.t = 0;
      s.arcSeeded = false;
      setSector(null);
      setIsOpen(false);
      if (r.reduced) snapAll();
      else r.wake();
    }, [setSector, snapAll]);

    const commitAction = useCallback((idx: number, notify = true) => {
      const r = rt.current, s = sp.current;
      const item = r.items[idx];
      if (!item) return;
      clearConfirmTimer();
      closeMenu();
      setConfirmedItem(item);
      if (notify) {
        r.onSelect?.(item);
        setLiveStatus(item.confirmedLabel);
      }

      if (!r.reduced) {
        s.orbS.p = 0.92;
        s.orbS.v = 3.2;
        s.orbS.t = 1;
      }

      const dur = r.confirmDurationMs;
      if (dur > 0) {
        r.confirmTimer = window.setTimeout(() => {
          r.confirmTimer = null;
          setConfirmedItem(null);
          sp.current.orbW.t = ORB_SIZE;
          if (rt.current.reduced) snapAll();
          else rt.current.wake();
        }, dur);
      }
    }, [clearConfirmTimer, closeMenu, snapAll]);

    const openAt = useCallback((x: number, y: number, sticky = false) => {
      const r = rt.current, s = sp.current;
      const st = dom.current.stage;
      const rect = st?.getBoundingClientRect();
      const w = rect?.width || 280;
      const h = rect?.height || 220;
      const margin = 84;
      r.originX = w > margin * 2 ? clamp(x, margin, w - margin) : w / 2;
      r.originY = h > margin * 2 ? clamp(y, margin, h - margin) : h / 2;
      r.open = true;
      r.sticky = sticky;
      s.bloom.t = 1;
      s.tx.p = s.tx.t = 0;
      s.ty.p = s.ty.t = 0;
      s.arcSeeded = false;
      setSector(null);
      setIsOpen(true);
      if (r.reduced) snapAll();
      else r.wake();
    }, [setSector, snapAll]);

    useLayoutEffect(() => {
      const r = rt.current;
      r.items = items;
      r.confirmDurationMs = confirmDurationMs;
      r.onSelect = onSelect;
    }, [items, confirmDurationMs, onSelect]);

    useLayoutEffect(() => {
      if (confirmedItem && dom.current.pillProbe) {
        const w = Math.ceil(dom.current.pillProbe.getBoundingClientRect().width) + 2;
        if (w > ORB_SIZE) sp.current.orbW.t = w;
      } else {
        sp.current.orbW.t = ORB_SIZE;
      }
      if (rt.current.reduced) snapAll();
      else rt.current.wake();
    }, [confirmedItem, snapAll]);

    useLayoutEffect(() => {
      const st = dom.current.stage;
      if (st) {
        const rect = st.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          rt.current.originX = rect.width / 2;
          rt.current.originY = rect.height / 2;
        }
      }
      applyFrame();
    }, [applyFrame]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) snapAll();
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [snapAll]);

    useEffect(() => {
      if (!disabled) return;
      clearConfirmTimer();
      setConfirmedItem(null);
      closeMenu();
    }, [disabled, clearConfirmTimer, closeMenu]);

    useEffect(() => {
      const onDocDown = (e: PointerEvent) => {
        if (rt.current.sticky && dom.current.stage && !dom.current.stage.contains(e.target as Node)) {
          closeMenu();
        }
      };
      document.addEventListener("pointerdown", onDocDown);
      return () => document.removeEventListener("pointerdown", onDocDown);
    }, [closeMenu]);

    useEffect(() => clearConfirmTimer, [clearConfirmTimer]);

    // Single demand-driven rAF engine (0% idle CPU when settled)
    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        if (r.reduced) { snapAll(); lastTs = 0; return; }
        const s = sp.current;
        const moving = [
          stepSpring(s.bloom, SP.bloom, dt, 0.0015, 0.008),
          stepSpring(s.wedges[0], SP.wedge, dt, 0.002, 0.01),
          stepSpring(s.wedges[1], SP.wedge, dt, 0.002, 0.01),
          stepSpring(s.wedges[2], SP.wedge, dt, 0.002, 0.01),
          stepSpring(s.wedges[3], SP.wedge, dt, 0.002, 0.01),
          stepSpring(s.arcAngle, SP.arc, dt, 0.12, 0.6),
          stepSpring(s.arcVis, SP.arcVis, dt, 0.002, 0.01),
          stepSpring(s.tx, SP.tether, dt, 0.05, 0.3),
          stepSpring(s.ty, SP.tether, dt, 0.05, 0.3),
          stepSpring(s.orbW, SP.orbW, dt, 0.08, 0.3),
          stepSpring(s.orbS, SP.orbS, dt, 0.001, 0.008),
        ].some(Boolean);
        applyFrame();
        if (moving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll]);

    useImperativeHandle(ref, () => ({
      previewBloom: ({ open, activeIndex, vector }) => {
        if (!open) { closeMenu(); return; }
        clearConfirmTimer();
        setConfirmedItem(null);
        const rect = dom.current.stage?.getBoundingClientRect();
        const cx = (rect?.width || 280) / 2;
        const cy = (rect?.height || 220) / 2;
        if (!rt.current.open) openAt(cx, cy, false);
        if (vector) {
          const dist = Math.hypot(vector.dx, vector.dy);
          const cap = Math.min(16, dist * 0.35);
          const ang = Math.atan2(vector.dy, vector.dx);
          sp.current.tx.t = Math.cos(ang) * cap;
          sp.current.ty.t = Math.sin(ang) * cap;
        } else {
          sp.current.tx.t = 0;
          sp.current.ty.t = 0;
        }
        setSector(activeIndex ?? null);
        if (rt.current.reduced) snapAll();
        else rt.current.wake();
      },
      previewCommit: (index) => commitAction(index, false),
      reset: () => {
        clearConfirmTimer();
        setConfirmedItem(null);
        sp.current.orbW.t = ORB_SIZE;
        closeMenu();
      },
    }), [clearConfirmTimer, closeMenu, commitAction, openAt, setSector, snapAll]);

    const updateVector = (clientX: number, clientY: number) => {
      const rect = dom.current.stage?.getBoundingClientRect();
      if (!rect) return;
      const dx = clientX - rect.left - rt.current.originX;
      const dy = clientY - rect.top - rt.current.originY;
      const dist = Math.hypot(dx, dy);
      const cap = Math.min(17, dist * 0.38);
      const ang = Math.atan2(dy, dx);
      sp.current.tx.t = dist > 0.5 ? Math.cos(ang) * cap : 0;
      sp.current.ty.t = dist > 0.5 ? Math.sin(ang) * cap : 0;
      setSector(sectorFromVector(dx, dy));
      if (rt.current.reduced) snapAll();
      else rt.current.wake();
    };

    const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const r = rt.current;
      if (!r.holding || e.pointerId !== r.pointerId) return;
      try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
      r.holding = false;
      r.pointerId = -1;

      if (cancelled) { closeMenu(); return; }
      const elapsed = performance.now() - r.downTs;
      if (r.activeIdx !== null) {
        commitAction(r.activeIdx, true);
      } else if (r.downOnOrb && !r.moved && elapsed < 260) {
        // Quick tap on center orb latches ring open for click-to-pick
        r.sticky = true;
        applyFrame();
      } else {
        closeMenu();
      }
    };

    return (
      <div
        ref={(el) => { dom.current.stage = el; }}
        data-testid="radial-bloom-menu"
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          const target = e.target as HTMLElement | null;
          if (rt.current.sticky && target?.closest("[data-radial-wedge]")) return;
          e.stopPropagation();
          clearConfirmTimer();
          setConfirmedItem(null);
          const rect = e.currentTarget.getBoundingClientRect();
          const lx = e.clientX - rect.left;
          const ly = e.clientY - rect.top;
          const onOrb = Boolean(target?.closest("[data-radial-trigger]"));
          if (rt.current.sticky) { closeMenu(); return; }
          const r = rt.current;
          r.holding = true;
          r.pointerId = e.pointerId;
          r.downTs = performance.now();
          r.downX = e.clientX;
          r.downY = e.clientY;
          r.downOnOrb = onOrb;
          r.moved = false;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          openAt(onOrb ? rect.width / 2 : lx, onOrb ? rect.height / 2 : ly, false);
        }}
        onPointerMove={(e) => {
          if (disabled) return;
          const r = rt.current;
          if (r.holding && e.pointerId === r.pointerId) {
            if (!r.moved && Math.hypot(e.clientX - r.downX, e.clientY - r.downY) > 7) r.moved = true;
            updateVector(e.clientX, e.clientY);
          } else if (r.sticky && r.open && e.pointerType !== "touch") {
            updateVector(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        className={`relative flex h-full w-full touch-none items-center justify-center select-none ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
      >
        {/* Hidden width probe for smooth orb -> confirmation pill width morph */}
        <span
          ref={(el) => { dom.current.pillProbe = el; }}
          aria-hidden="true"
          className="pointer-events-none invisible absolute inline-flex h-[44px] items-center gap-[6px] px-[15px] text-[13px] font-medium whitespace-nowrap"
        >
          <span className="h-[14px] w-[14px]" />
          <span>{confirmedItem?.confirmedLabel ?? "Archived"}</span>
        </span>

        {/* Resting center orb / confirmation pill */}
        <button
          ref={(el) => { dom.current.orb = el; }}
          data-radial-trigger=""
          type="button"
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-label={confirmedItem ? confirmedItem.confirmedLabel : "Hold or press Enter to open radial action menu"}
          onKeyDown={(e) => {
            if (disabled) return;
            const r = rt.current;
            if (e.key === "Escape" && r.open) { e.preventDefault(); closeMenu(); return; }
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (!r.open) {
                const rect = dom.current.stage?.getBoundingClientRect();
                openAt((rect?.width || 280) / 2, (rect?.height || 220) / 2, true);
                setSector(0);
              } else if (r.activeIdx !== null) {
                commitAction(r.activeIdx, true);
              } else {
                closeMenu();
              }
              return;
            }
            if (!r.open) return;
            const dirMap: Record<string, number> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
            if (e.key in dirMap) {
              e.preventDefault();
              setSector(dirMap[e.key]);
              if (r.reduced) snapAll();
              else r.wake();
            }
          }}
          className={`relative z-10 inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center overflow-hidden rounded-full outline-none transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
            confirmedItem
              ? "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_4px_14px_-4px_rgba(0,0,0,0.09)] dark:bg-[#242424] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none"
              : "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_3px_12px_-3px_rgba(0,0,0,0.09)] [@media(hover:hover)]:hover:bg-[#F7F7F7] dark:bg-[#222222] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none dark:[@media(hover:hover)]:hover:bg-[#2A2A2A]"
          }`}
        >
          {confirmedItem ? (
            <span className="inline-flex items-center gap-[6px] px-[15px] text-[13px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap">
              <svg viewBox="0 0 14 14" className="h-[14px] w-[14px] shrink-0 text-[#16A34A] dark:text-[#4ADE80]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2.5 7.4 5.5 10.4 11.5 3.8" />
              </svg>
              <span>{confirmedItem.confirmedLabel}</span>
            </span>
          ) : (
            <svg viewBox="0 0 16 16" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true">
              <path d="M8 2.8V13.2M2.8 8H13.2" />
            </svg>
          )}
        </button>

        {/* Blooming 4-wedge radial dial */}
        <div
          ref={(el) => { dom.current.ringWrap = el; }}
          role="menu"
          aria-hidden={!isOpen}
          style={{ opacity: 0, width: `${SVG_SIZE}px`, height: `${SVG_SIZE}px` }}
          className="absolute top-0 left-0 z-20 flex items-center justify-center"
        >
          <svg
            width={SVG_SIZE}
            height={SVG_SIZE}
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            className="h-full w-full overflow-visible drop-shadow-[0_10px_26px_rgba(0,0,0,0.10)] dark:drop-shadow-none"
          >
            {/* Outer orbiting indicator arc */}
            <path
              ref={(el) => { dom.current.arcPath = el; }}
              d={arcSegmentPath(HALF, HALF, R_ARC, -90, 24)}
              fill="none"
              strokeWidth="2.2"
              strokeLinecap="round"
              style={{ opacity: 0 }}
              className="stroke-[#141414] dark:stroke-[#FAFAFA]"
            />

            {/* 4 Magnetic rounded annular wedges */}
            {items.map((item, i) => {
              const isAct = activeIdx === i;
              const dimmed = activeIdx !== null && !isAct;
              const c = WEDGE_CENTERS[i];
              return (
                <g
                  key={item.id}
                  ref={(el) => { dom.current.wedges[i] = el; }}
                  data-radial-wedge=""
                  role="menuitem"
                  onClick={(e) => {
                    if (disabled || !rt.current.sticky) return;
                    e.stopPropagation();
                    commitAction(i, true);
                  }}
                  className="cursor-pointer"
                >
                  <path
                    d={WEDGE_PATHS[i]}
                    className={`transition-colors duration-150 ${
                      isAct
                        ? "fill-[#141414] stroke-[#141414] dark:fill-[#FAFAFA] dark:stroke-none"
                        : dimmed
                          ? "fill-[#F4F4F4] stroke-black/[0.05] dark:fill-[#1D1D1D] dark:stroke-none"
                          : "fill-[#FFFFFF] stroke-black/[0.07] dark:fill-[#242424] dark:stroke-none"
                    }`}
                    strokeWidth="1"
                  />
                  <g
                    transform={`translate(${c.x.toFixed(2)} ${c.y.toFixed(2)})`}
                    className={`transition-colors duration-150 ${
                      isAct
                        ? "text-[#FFFFFF] dark:text-[#141414]"
                        : dimmed
                          ? "text-[#8A8A8A] dark:text-[#5E5E5E]"
                          : "text-[#383838] dark:text-[#BDBDBD]"
                    }`}
                  >
                    <ActionGlyph kind={item.kind} />
                  </g>
                </g>
              );
            })}

            {/* Center joystick tether vector */}
            <line
              ref={(el) => { dom.current.tetherLine = el; }}
              x1={HALF}
              y1={HALF}
              x2={HALF}
              y2={HALF}
              strokeWidth="1.25"
              strokeLinecap="round"
              style={{ opacity: 0 }}
              className="stroke-[#141414] dark:stroke-[#FAFAFA]"
            />
            <circle
              ref={(el) => { dom.current.tetherDot = el; }}
              cx={HALF}
              cy={HALF}
              r="2.6"
              style={{ opacity: 0 }}
              className="fill-[#141414] dark:fill-[#FAFAFA]"
            />
          </svg>

          {/* Center hub readout: quiet cancel dot inside dead-zone, crisp active label when aimed */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span
              ref={(el) => { dom.current.hubDot = el; }}
              style={{ opacity: 0 }}
              className="h-[5px] w-[5px] rounded-full bg-black/20 dark:bg-white/25"
            />
            <span
              ref={(el) => { dom.current.hubLabel = el; }}
              style={{ opacity: 0 }}
              className="absolute text-[11px] leading-none font-semibold tracking-[-0.015em] text-[#141414] dark:text-[#FAFAFA]"
            >
              {displayedLabel}
            </span>
          </div>
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </span>
      </div>
    );
  }
);
