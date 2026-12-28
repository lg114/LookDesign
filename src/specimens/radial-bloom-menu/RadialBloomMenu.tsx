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
const SVG_SIZE = 192;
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
  wedge: mkCfg(460, 0.68),
  arc: mkCfg(400, 0.78),
  arcVis: mkCfg(440, 0.82),
  tether: mkCfg(520, 0.8),
  orbW: mkCfg(420, 0.78),
  orbPos: mkCfg(460, 0.68),
  orbS: mkCfg(540, 0.62),
  hubPop: mkCfg(560, 0.68),
  pulse: mkCfg(260, 0.82),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const deg2rad = (d: number) => (d * Math.PI) / 180;
const wrapDelta = (target: number, current: number) => ((((target - current) % 360) + 540) % 360) - 180;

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
        <path d="M-3.4 -5.6 H3.4 L2.4 -1 L4.7 1.3 H-4.7 L-2.4 -1 Z" />
        <path d="M0 1.3 V5.8" />
      </g>
    );
  }
  if (kind === "share") {
    return (
      <g {...common}>
        <path d="M-4.6 1.2 V4.4 A1.2 1.2 0 0 0 -3.4 5.6 H3.4 A1.2 1.2 0 0 0 4.6 4.4 V1.2" />
        <path d="M0 1.8 V-5.6 M-3.1 -2.5 L0 -5.6 L3.1 -2.5" />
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
      <rect x="-1.4" y="-1.4" width="7" height="7" rx="1.6" />
      <path d="M-4 1.6 H-4.2 A1.6 1.6 0 0 1 -5.8 0 V-4.2 A1.6 1.6 0 0 1 -4.2 -5.8 H0 A1.6 1.6 0 0 1 1.6 -4.2 V-4" />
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
    const [lastConfirmedLabel, setLastConfirmedLabel] = useState("Copied");
    const [liveStatus, setLiveStatus] = useState("");

    const dom = useRef({
      stage: null as HTMLDivElement | null,
      ringWrap: null as HTMLDivElement | null,
      wedges: [null, null, null, null] as Array<SVGGElement | null>,
      arcPath: null as SVGPathElement | null,
      pulseRing: null as SVGCircleElement | null,
      deadRing: null as SVGCircleElement | null,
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
      orbX: { p: 0, v: 0, t: 0 },
      orbY: { p: 0, v: 0, t: 0 },
      orbS: { p: 1, v: 0, t: 1 },
      hubPop: { p: 1, v: 0, t: 1 },
      pulse: { p: 1, v: 0, t: 1 },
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
      pulseX: 0,
      pulseY: 0,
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
        const sc = 0.44 + 0.56 * bp;
        const twist = (1 - bVis) * -10;
        d.ringWrap.style.opacity = bVis.toFixed(3);
        d.ringWrap.style.transform = `translate(${r.originX.toFixed(1)}px, ${r.originY.toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(4)}) rotate(${twist.toFixed(2)}deg)`;
        d.ringWrap.style.pointerEvents = r.open && r.sticky ? "auto" : "none";
      }

      for (let i = 0; i < 4; i++) {
        const el = d.wedges[i];
        if (!el) continue;
        const w = clamp(s.wedges[i].p, -0.1, 1.28);
        const c = WEDGE_CENTERS[i];
        const dx = c.ux * w * 7;
        const dy = c.uy * w * 7;
        const sc = 1 + w * 0.032;
        el.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) translate(${HALF} ${HALF}) scale(${sc.toFixed(4)}) translate(${-HALF} ${-HALF})`);
      }

      const av = clamp(s.arcVis.p, 0, 1);
      if (d.arcPath) {
        d.arcPath.setAttribute("d", arcSegmentPath(HALF, HALF, R_ARC, s.arcAngle.p, 24));
        d.arcPath.style.opacity = (av * bVis).toFixed(3);
      }

      if (d.deadRing) {
        d.deadRing.style.opacity = ((1 - av) * bVis * 0.16).toFixed(3);
      }

      if (d.tetherDot && d.tetherLine) {
        const hasLabel = r.activeIdx !== null;
        d.tetherLine.setAttribute("x2", (HALF + s.tx.p).toFixed(2));
        d.tetherLine.setAttribute("y2", (HALF + s.ty.p).toFixed(2));
        d.tetherLine.style.opacity = (hasLabel ? 0 : bVis * 0.3).toFixed(3);
        d.tetherDot.setAttribute("cx", (HALF + s.tx.p).toFixed(2));
        d.tetherDot.setAttribute("cy", (HALF + s.ty.p).toFixed(2));
        d.tetherDot.style.opacity = (hasLabel ? 0 : bVis * 0.65).toFixed(3);
      }

      if (d.hubLabel && d.hubDot) {
        const hs = (0.88 + 0.12 * av) * s.hubPop.p;
        d.hubLabel.style.opacity = (av * bVis).toFixed(3);
        d.hubLabel.style.transform = av > 0.99 && Math.abs(s.hubPop.p - 1) < 0.002 ? "none" : `scale(${hs.toFixed(4)})`;
        d.hubDot.style.opacity = ((1 - av) * bVis).toFixed(3);
      }

      if (d.pulseRing) {
        const pp = clamp(s.pulse.p, 0, 1);
        const active = pp < 0.99;
        d.pulseRing.setAttribute("cx", r.pulseX.toFixed(1));
        d.pulseRing.setAttribute("cy", r.pulseY.toFixed(1));
        d.pulseRing.setAttribute("r", (R_OUT - 4 + pp * 18).toFixed(2));
        d.pulseRing.style.opacity = active ? ((1 - pp) * 0.28).toFixed(3) : "0";
      }

      if (d.orb) {
        const orbVis = clamp(1 - bVis * 1.35, 0, 1);
        const orbS = s.orbS.p * (0.86 + 0.14 * orbVis);
        d.orb.style.width = `${Math.max(ORB_SIZE, s.orbW.p).toFixed(2)}px`;
        d.orb.style.opacity = orbVis.toFixed(3);
        const identity = Math.abs(s.orbX.p) < 0.04 && Math.abs(s.orbY.p) < 0.04 && Math.abs(orbS - 1) < 0.001 && orbVis > 0.995;
        d.orb.style.transform = identity
          ? "none"
          : `translate(${s.orbX.p.toFixed(2)}px, ${s.orbY.p.toFixed(2)}px) scale(${orbS.toFixed(4)})`;
      }
    }, []);

    const snapAll = useCallback(() => {
      const s = sp.current;
      for (const a of [s.bloom, s.arcAngle, s.arcVis, s.tx, s.ty, s.orbW, s.orbX, s.orbY, s.orbS, s.hubPop, s.pulse, ...s.wedges]) {
        a.p = a.t;
        a.v = 0;
      }
      applyFrame();
    }, [applyFrame]);

    const setSector = useCallback((idx: number | null, rawDeg?: number) => {
      const r = rt.current, s = sp.current;
      const changed = r.activeIdx !== idx;
      if (changed) {
        r.activeIdx = idx;
        setActiveIdx(idx);
        if (idx !== null && r.items[idx]) {
          setDisplayedLabel(r.items[idx].label);
          if (!r.reduced) {
            // Crisp tactile detent impulse when snapping into a sector
            s.wedges[idx].v += 3.2;
            s.hubPop.p = 0.88;
            s.hubPop.v = 2.4;
            s.hubPop.t = 1;
          }
        }
      }
      for (let i = 0; i < 4; i++) s.wedges[i].t = idx === i ? 1 : 0;
      s.arcVis.t = idx !== null ? 1 : 0;
      if (idx !== null) {
        const baseDeg = SECTOR_ANGLES[idx];
        // Blend 82% snapped sector center + 18% raw pointer angle for magnetic detent lean
        const lean = rawDeg !== undefined ? wrapDelta(rawDeg, baseDeg) * 0.18 : 0;
        const targetDeg = baseDeg + lean;
        if (!s.arcSeeded) {
          s.arcAngle.p = s.arcAngle.t = targetDeg;
          s.arcAngle.v = 0;
          s.arcSeeded = true;
        } else {
          s.arcAngle.t = s.arcAngle.p + wrapDelta(targetDeg, s.arcAngle.p);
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

      const c = WEDGE_CENTERS[idx];
      r.pulseX = r.originX;
      r.pulseY = r.originY;
      closeMenu();
      setConfirmedItem(item);
      setLastConfirmedLabel(item.confirmedLabel);
      if (notify) {
        r.onSelect?.(item);
        setLiveStatus(item.confirmedLabel);
      }

      if (!r.reduced) {
        // Directional momentum impulse + concentric commit pulse
        s.orbX.p = c.ux * 5;
        s.orbY.p = c.uy * 5;
        s.orbX.v = c.ux * 48;
        s.orbY.v = c.uy * 48;
        s.orbS.p = 0.91;
        s.orbS.v = 3.4;
        s.orbS.t = 1;
        s.pulse.p = 0;
        s.pulse.v = 1.6;
        s.pulse.t = 1;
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
      const rect = dom.current.stage?.getBoundingClientRect();
      const w = rect?.width || 280, h = rect?.height || 220;
      const margin = 86;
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

    useEffect(() => {
      const st = dom.current.stage;
      if (!st || typeof ResizeObserver === "undefined") return;
      const sync = () => {
        const rect = st.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const margin = 86;
        if (!rt.current.open) {
          rt.current.originX = rect.width / 2;
          rt.current.originY = rect.height / 2;
        } else {
          rt.current.originX = rect.width > margin * 2 ? clamp(rt.current.originX, margin, rect.width - margin) : rect.width / 2;
          rt.current.originY = rect.height > margin * 2 ? clamp(rt.current.originY, margin, rect.height - margin) : rect.height / 2;
        }
        applyFrame();
      };
      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(st);
      return () => ro.disconnect();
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
          stepSpring(s.arcAngle, SP.arc, dt, 0.1, 0.5),
          stepSpring(s.arcVis, SP.arcVis, dt, 0.002, 0.01),
          stepSpring(s.tx, SP.tether, dt, 0.05, 0.3),
          stepSpring(s.ty, SP.tether, dt, 0.05, 0.3),
          stepSpring(s.orbW, SP.orbW, dt, 0.08, 0.3),
          stepSpring(s.orbX, SP.orbPos, dt, 0.05, 0.3),
          stepSpring(s.orbY, SP.orbPos, dt, 0.05, 0.3),
          stepSpring(s.orbS, SP.orbS, dt, 0.001, 0.008),
          stepSpring(s.hubPop, SP.hubPop, dt, 0.001, 0.008),
          stepSpring(s.pulse, SP.pulse, dt, 0.004, 0.02),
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
        const cx = (rect?.width || 280) / 2, cy = (rect?.height || 220) / 2;
        if (!rt.current.open) openAt(cx, cy, false);
        let rawDeg: number | undefined;
        if (vector) {
          const dist = Math.hypot(vector.dx, vector.dy);
          const cap = Math.min(16, dist * 0.35);
          const ang = Math.atan2(vector.dy, vector.dx);
          sp.current.tx.t = Math.cos(ang) * cap;
          sp.current.ty.t = Math.sin(ang) * cap;
          rawDeg = (ang * 180) / Math.PI;
        } else {
          sp.current.tx.t = 0;
          sp.current.ty.t = 0;
        }
        setSector(activeIndex ?? null, rawDeg);
        if (rt.current.reduced) snapAll();
        else rt.current.wake();
      },
      previewCommit: (index) => commitAction(index, false),
      reset: () => {
        clearConfirmTimer();
        setConfirmedItem(null);
        sp.current.orbW.t = ORB_SIZE;
        sp.current.pulse.p = sp.current.pulse.t = 1;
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
      setSector(sectorFromVector(dx, dy), (ang * 180) / Math.PI);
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
        r.sticky = true;
        applyFrame();
      } else {
        closeMenu();
      }
    };

    const isConfirmed = confirmedItem !== null;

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
        {/* Stage-wide concentric commit pulse ring anchored to exact bloom origin */}
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible">
          <circle
            ref={(el) => { dom.current.pulseRing = el; }}
            cx="0"
            cy="0"
            r={R_OUT}
            fill="none"
            strokeWidth="1.5"
            style={{ opacity: 0 }}
            className="stroke-[#141414] dark:stroke-[#FAFAFA]"
          />
        </svg>

        {/* Hidden width probe for smooth orb -> confirmation pill width morph */}
        <span
          ref={(el) => { dom.current.pillProbe = el; }}
          aria-hidden="true"
          className="pointer-events-none invisible absolute inline-flex h-[44px] items-center gap-[6px] px-[15px] text-[13px] font-medium whitespace-nowrap"
        >
          <span className="h-[14px] w-[14px]" />
          <span>{confirmedItem?.confirmedLabel ?? lastConfirmedLabel}</span>
        </span>

        {/* Resting center orb / morphing confirmation pill */}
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
          className={`group/orb relative z-10 inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center overflow-hidden rounded-full outline-none transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
            isConfirmed
              ? "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_4px_14px_-4px_rgba(0,0,0,0.09)] dark:bg-[#242424] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none"
              : "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_3px_12px_-3px_rgba(0,0,0,0.09)] [@media(hover:hover)]:hover:bg-[#F7F7F7] dark:bg-[#222222] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none dark:[@media(hover:hover)]:hover:bg-[#2A2A2A]"
          }`}
        >
          {/* Cross-fading idle '+' reticle with subtle hover anticipation */}
          <span
            aria-hidden={isConfirmed}
            className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isConfirmed ? "scale-[0.65] opacity-0" : "scale-100 opacity-100 [@media(hover:hover)]:group-hover/orb:scale-[1.08] [@media(hover:hover)]:group-hover/orb:rotate-90"
            }`}
          >
            <svg viewBox="0 0 16 16" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true">
              <path d="M8 2.8V13.2M2.8 8H13.2" />
            </svg>
          </span>

          {/* Cross-fading emerald check confirmation pill */}
          <span
            aria-hidden={!isConfirmed}
            className={`pointer-events-none absolute inset-0 flex items-center justify-center gap-[6px] px-[15px] text-[13px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isConfirmed ? "scale-100 opacity-100" : "scale-[0.82] opacity-0"
            }`}
          >
            <svg viewBox="0 0 14 14" className="h-[14px] w-[14px] shrink-0 text-[#16A34A] dark:text-[#4ADE80]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path
                d="M2.5 7.4 5.5 10.4 11.5 3.8"
                strokeDasharray="16"
                strokeDashoffset={isConfirmed ? 0 : 16}
                className="transition-[stroke-dashoffset] duration-[240ms] delay-[40ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              />
            </svg>
            <span>{confirmedItem?.confirmedLabel ?? lastConfirmedLabel}</span>
          </span>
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

            {/* Subtle dead-zone cancel ring (fades away once aimed at a wedge) */}
            <circle
              ref={(el) => { dom.current.deadRing = el; }}
              cx={HALF}
              cy={HALF}
              r={DEAD_R}
              fill="none"
              strokeWidth="1"
              strokeDasharray="2 2.5"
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

          {/* Center hub readout: quiet cancel dot inside dead-zone, tactile popping label when aimed */}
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
