"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type GooMenuItemId = "select" | "draw" | "frame" | "note";

export interface GooMorphMenuProps {
  defaultOpen?: boolean;
  defaultActiveId?: GooMenuItemId;
  activeId?: GooMenuItemId;
  onActiveChange?: (id: GooMenuItemId) => void;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export interface GooMorphMenuHandle {
  setOpen: (open: boolean) => void;
  selectItem: (id: GooMenuItemId) => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }

const ITEMS: readonly { id: GooMenuItemId; label: string }[] = [
  { id: "select", label: "Select" },
  { id: "draw", label: "Draw" },
  { id: "frame", label: "Frame" },
  { id: "note", label: "Comment" },
];

// Symmetric stage coordinates (viewBox -134 -44 268 88 -> 25px filter bleed margin on all sides)
const VB_W = 268;
const VB_H = 88;
const CX = VB_W / 2;
const CY = VB_H / 2;
const R_BTN = 21; // 42px circle trigger & liquid menu bar height
const R_SEL = 15.5; // 31px inner liquid active droplet
const TRIGGER_OPEN_X = -88;
const ITEM_OPEN_X = [-27, 11, 49, 87] as const; // 38px pitch -> 4px overlap fuses smoothly into 156×42 pill
const ITEM_COUNT = ITEMS.length;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  triggerX: mkCfg(260, 0.78),
  itemOpen: mkCfg(270, 0.76),
  itemClose: mkCfg(420, 0.74),
  snapPop: mkCfg(520, 0.46), // Underdamped crisp "啪" rebound on suction collapse
  stretch: mkCfg(380, 0.68),
  selLead: mkCfg(430, 0.76),
  selTrail: mkCfg(195, 0.74),
  selScale: mkCfg(400, 0.76),
  rot: mkCfg(340, 0.72),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

function ItemIcon({ id }: { id: GooMenuItemId }) {
  if (id === "select") {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M4 2.8L12.6 8.3L8.5 9.3L6.6 13.1L4 2.8Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "draw") {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M11.6 2.8L13.2 4.4L6.1 11.5L3.3 12.7L4.5 9.9L11.6 2.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "frame") {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5.2 2.5V13.5M10.8 2.5V13.5M2.5 5.2H13.5M2.5 10.8H13.5" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.2 8C3.2 5.2 5.3 3.2 8 3.2C10.7 3.2 12.8 5.2 12.8 8C12.8 10.8 10.7 12.8 8 12.8H3.4L4.4 10.6C3.6 9.8 3.2 9 3.2 8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export const GooMorphMenu = forwardRef<GooMorphMenuHandle, GooMorphMenuProps>(
  function GooMorphMenu(
    {
      defaultOpen = false,
      defaultActiveId = "select",
      activeId: controlledActiveId,
      onActiveChange,
      onOpenChange,
      disabled = false,
      className = "",
    },
    ref
  ) {
    const uid = useId().replace(/:/g, "");
    const [open, setOpenState] = useState(defaultOpen);
    const [uncontrolledActive, setUncontrolledActive] = useState<GooMenuItemId>(defaultActiveId);
    const activeId = controlledActiveId ?? uncontrolledActive;
    const activeIdx = Math.max(0, ITEMS.findIndex((it) => it.id === activeId));

    // SVG liquid goo silhouette refs
    const triggerBlobRef = useRef<SVGEllipseElement | null>(null);
    const neckBlobRef = useRef<SVGEllipseElement | null>(null);
    const itemBlobRefs = useRef<(SVGCircleElement | null)[]>([]);
    const selLeadRef = useRef<SVGCircleElement | null>(null);
    const selTrailRef = useRef<SVGCircleElement | null>(null);
    const selMidRef = useRef<SVGCircleElement | null>(null);

    // Crisp un-filtered foreground DOM refs
    const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
    const triggerPlusRef = useRef<SVGSVGElement | null>(null);
    const itemBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const initTrigX = defaultOpen ? TRIGGER_OPEN_X : 0;
    const initSelX = ITEM_OPEN_X[activeIdx];

    const sp = useRef({
      triggerX: { p: initTrigX, v: 0, t: initTrigX } as Spring1D,
      itemX: ITEMS.map((_, i): Spring1D => {
        const x = defaultOpen ? ITEM_OPEN_X[i] : 0;
        return { p: x, v: 0, t: x };
      }),
      itemR: ITEMS.map((): Spring1D => {
        const r = defaultOpen ? R_BTN : 15;
        return { p: r, v: 0, t: r };
      }),
      // Jelly tension stretch on pull & underdamped snap-pop on collapse
      jelly: { p: 0, v: 0, t: 0 } as Spring1D,
      snapPop: { p: 0, v: 0, t: 0 } as Spring1D,
      rot: { p: defaultOpen ? 45 : 0, v: 0, t: defaultOpen ? 45 : 0 } as Spring1D,
      // Dual-blob liquid active selection indicator
      selLead: { p: initSelX, v: 0, t: initSelX } as Spring1D,
      selTrail: { p: initSelX, v: 0, t: initSelX } as Spring1D,
      selVis: { p: defaultOpen ? 1 : 0, v: 0, t: defaultOpen ? 1 : 0 } as Spring1D,
    });

    const rt = useRef({
      open: defaultOpen,
      activeIdx,
      // Viscous sequence clock: drives slow-then-fast resistance on expand & reverse suction on collapse
      seqMode: "idle" as "idle" | "opening" | "closing",
      seqT: 0,
      snapFired: false,
      reduced: false,
      onActiveChange,
      onOpenChange,
      wake: () => {},
    });

    useLayoutEffect(() => {
      rt.current.activeIdx = activeIdx;
      rt.current.onActiveChange = onActiveChange;
      rt.current.onOpenChange = onOpenChange;
    }, [activeIdx, onActiveChange, onOpenChange]);

    const applyFrame = useCallback(() => {
      const s = sp.current;
      const trigX = s.triggerX.p;
      const pop = clamp(s.snapPop.p, -0.22, 0.24);
      const stretch = clamp(s.jelly.p, -0.22, 0.34);

      // 1) Main trigger jelly blob (elongates horizontally under pull resistance, snaps with rebound on close)
      const tBlob = triggerBlobRef.current;
      if (tBlob) {
        const rx = R_BTN * (1 + stretch * 0.58 + pop);
        const ry = R_BTN * (1 - stretch * 0.34 - pop * 0.65);
        tBlob.setAttribute("cx", trigX.toFixed(2));
        tBlob.setAttribute("rx", Math.max(10, rx).toFixed(2));
        tBlob.setAttribute("ry", Math.max(10, ry).toFixed(2));
      }

      // 2) Viscous bridging droplet drawn between Trigger and Item 0 while crossing the separation gap
      const neck = neckBlobRef.current;
      if (neck) {
        const gap = s.itemX[0].p - trigX;
        // Visible during the middle of stretching/suction (gap ~14..52px), pinches cleanly off at 61px rest gap
        const neckStrength =
          gap > 8 && gap < 56
            ? Math.sin(clamp((gap - 8) / 48, 0, 1) * Math.PI)
            : 0;
        const nx = trigX + gap * 0.46;
        const nrx = 13.5 * neckStrength;
        const nry = 11.0 * neckStrength;
        neck.setAttribute("cx", nx.toFixed(2));
        neck.setAttribute("rx", nrx.toFixed(2));
        neck.setAttribute("ry", nry.toFixed(2));
        neck.setAttribute("opacity", neckStrength > 0.02 ? "1" : "0");
      }

      // 3) 4 streaming menu item blobs + crisp foreground buttons tracking exact live positions
      for (let i = 0; i < ITEM_COUNT; i++) {
        const ix = s.itemX[i].p;
        const ir = Math.max(0, s.itemR[i].p);
        const blob = itemBlobRefs.current[i];
        if (blob) {
          blob.setAttribute("cx", ix.toFixed(2));
          blob.setAttribute("r", ir.toFixed(2));
        }

        const btn = itemBtnRefs.current[i];
        if (btn) {
          const travel = clamp((ix - trigX) / Math.max(1, ITEM_OPEN_X[i] - TRIGGER_OPEN_X), 0, 1);
          const vis = clamp((travel - 0.34) / 0.52, 0, 1);
          const sc = 0.72 + 0.28 * vis;
          btn.style.transform = `translate(${(CX + ix - 19).toFixed(2)}px, ${(CY - 21).toFixed(2)}px) scale(${sc.toFixed(3)})`;
          btn.style.opacity = vis.toFixed(3);
          btn.style.pointerEvents = rt.current.open && vis > 0.6 ? "auto" : "none";
        }
      }

      // 4) Foreground crisp trigger button & rotating +/× glyph
      const tBtn = triggerBtnRef.current;
      if (tBtn) {
        const btnSc = 1 + pop * 0.55;
        tBtn.style.transform = `translate(${(CX + trigX - R_BTN).toFixed(2)}px, ${(CY - R_BTN).toFixed(2)}px) scale(${btnSc.toFixed(4)})`;
      }
      const tPlus = triggerPlusRef.current;
      if (tPlus) {
        tPlus.style.transform = `rotate(${s.rot.p.toFixed(2)}deg)`;
      }

      // 5) Inner liquid active selection indicator (lead + trailing + stretching midpoint bridge)
      const selVis = clamp(s.selVis.p, 0, 1);
      const leadX = s.selLead.p;
      const trailX = s.selTrail.p;
      const selDist = Math.abs(leadX - trailX);
      const leadR = R_SEL * selVis;
      const trailR = R_SEL * selVis * clamp(1 - selDist * 0.0022, 0.78, 1);
      const midR = selDist > 3 ? clamp(R_SEL - selDist * 0.075, 8.5, 14.2) * selVis : 0;

      const sLead = selLeadRef.current;
      if (sLead) {
        sLead.setAttribute("cx", leadX.toFixed(2));
        sLead.setAttribute("r", Math.max(0, leadR).toFixed(2));
      }
      const sTrail = selTrailRef.current;
      if (sTrail) {
        sTrail.setAttribute("cx", trailX.toFixed(2));
        sTrail.setAttribute("r", Math.max(0, trailR).toFixed(2));
      }
      const sMid = selMidRef.current;
      if (sMid) {
        sMid.setAttribute("cx", ((leadX + trailX) * 0.5).toFixed(2));
        sMid.setAttribute("r", Math.max(0, midR).toFixed(2));
      }
    }, []);

    const snapAll = useCallback(
      (isOpen: boolean, idx: number) => {
        const s = sp.current;
        const tx = isOpen ? TRIGGER_OPEN_X : 0;
        s.triggerX.p = s.triggerX.t = tx; s.triggerX.v = 0;
        for (let i = 0; i < ITEM_COUNT; i++) {
          const ix = isOpen ? ITEM_OPEN_X[i] : 0;
          const ir = isOpen ? R_BTN : 15;
          s.itemX[i].p = s.itemX[i].t = ix; s.itemX[i].v = 0;
          s.itemR[i].p = s.itemR[i].t = ir; s.itemR[i].v = 0;
        }
        s.jelly.p = s.jelly.t = s.jelly.v = 0;
        s.snapPop.p = s.snapPop.t = s.snapPop.v = 0;
        s.rot.p = s.rot.t = isOpen ? 45 : 0; s.rot.v = 0;
        const sx = ITEM_OPEN_X[idx];
        s.selLead.p = s.selLead.t = sx; s.selLead.v = 0;
        s.selTrail.p = s.selTrail.t = sx; s.selTrail.v = 0;
        s.selVis.p = s.selVis.t = isOpen ? 1 : 0; s.selVis.v = 0;
        rt.current.seqMode = "idle";
        applyFrame();
      },
      [applyFrame]
    );

    const setOpen = useCallback(
      (nextOpen: boolean) => {
        const r = rt.current;
        const s = sp.current;
        if (r.open === nextOpen) return;
        r.open = nextOpen;
        setOpenState(nextOpen);
        r.onOpenChange?.(nextOpen);

        if (r.reduced) {
          snapAll(nextOpen, r.activeIdx);
          return;
        }

        r.seqMode = nextOpen ? "opening" : "closing";
        r.seqT = 0;
        r.snapFired = false;

        if (nextOpen) {
          // Stage 1 resistance: trigger starts stretching right like pulled jelly before breaking free
          s.jelly.t = 0.28;
          s.rot.t = 45;
          const sx = ITEM_OPEN_X[r.activeIdx];
          s.selLead.p = s.selLead.t = sx; s.selLead.v = 0;
          s.selTrail.p = s.selTrail.t = sx; s.selTrail.v = 0;
          s.selVis.t = 0;
        } else {
          // Suction collapse: hide active droplet smoothly & prepare reverse suction into trigger
          s.selVis.t = 0;
          s.rot.t = 0;
          s.jelly.t = 0.20;
        }
        r.wake();
      },
      [snapAll]
    );

    const selectItem = useCallback(
      (id: GooMenuItemId) => {
        const idx = ITEMS.findIndex((it) => it.id === id);
        if (idx === -1) return;
        if (controlledActiveId === undefined) setUncontrolledActive(id);
        rt.current.activeIdx = idx;
        rt.current.onActiveChange?.(id);

        const targetX = ITEM_OPEN_X[idx];
        const s = sp.current;
        s.selLead.t = targetX;
        s.selTrail.t = targetX;
        if (rt.current.reduced) {
          s.selLead.p = s.selTrail.p = targetX;
          s.selLead.v = s.selTrail.v = 0;
          applyFrame();
        } else {
          // Gentle directional velocity kick enhances liquid droplet flow
          const dir = Math.sign(targetX - s.selLead.p);
          s.selLead.v += dir * 95;
          rt.current.wake();
        }
      },
      [applyFrame, controlledActiveId]
    );

    const reset = useCallback(() => {
      const idx = Math.max(0, ITEMS.findIndex((it) => it.id === defaultActiveId));
      rt.current.open = defaultOpen;
      rt.current.activeIdx = idx;
      setOpenState(defaultOpen);
      if (controlledActiveId === undefined) setUncontrolledActive(defaultActiveId);
      snapAll(defaultOpen, idx);
    }, [controlledActiveId, defaultActiveId, defaultOpen, snapAll]);

    useImperativeHandle(ref, () => ({ setOpen, selectItem, reset }), [reset, selectItem, setOpen]);

    useLayoutEffect(() => {
      applyFrame();
    }, [applyFrame, activeId, open]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) snapAll(rt.current.open, rt.current.activeIdx);
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [snapAll]);

    // Single demand-driven rAF physics engine (0% idle CPU when settled)
    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;
      const s = sp.current;
      const r = rt.current;

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;

        if (r.reduced) {
          snapAll(r.open, r.activeIdx);
          lastTs = 0;
          return;
        }

        let seqActive = false;

        // Choreograph viscous resistance (slow-then-fast) on open, and reverse suction + "啪" rebound on close
        if (r.seqMode === "opening") {
          r.seqT += dt;
          seqActive = r.seqT < 0.38;

          // Slow initial tension build (0..115ms) -> break surface tension and surge rapidly outward
          if (r.seqT < 0.115) {
            const tension = Math.pow(r.seqT / 0.115, 2.2);
            s.jelly.t = 0.34 * tension;
            s.triggerX.t = -10 * tension;
            for (let i = 0; i < ITEM_COUNT; i++) {
              s.itemX[i].t = 12 * tension;
              s.itemR[i].t = 15.5 + 1.5 * tension;
            }
          } else {
            if (!r.snapFired) {
              r.snapFired = true;
              s.triggerX.v -= 115; // Crisp tension-break surge
            }
            s.triggerX.t = TRIGGER_OPEN_X;
            s.jelly.t = 0;
            // Staggered viscous streaming: droplets flow out sequentially from the main body
            for (let i = 0; i < ITEM_COUNT; i++) {
              const releaseAt = 0.105 + i * 0.046;
              if (r.seqT >= releaseAt) {
                s.itemX[i].t = ITEM_OPEN_X[i];
                s.itemR[i].t = R_BTN;
              } else {
                s.itemX[i].t = s.triggerX.p + 14;
                s.itemR[i].t = 17;
              }
            }
          }

          if (r.seqT >= 0.29) s.selVis.t = 1;
          if (!seqActive) r.seqMode = "idle";
        } else if (r.seqMode === "closing") {
          r.seqT += dt;
          seqActive = !r.snapFired && r.seqT < 0.45;

          // Reverse suction: farthest item snaps inward first, pulling the whole chain straight to origin (0)
          for (let i = ITEM_COUNT - 1; i >= 0; i--) {
            const suckAt = (ITEM_COUNT - 1 - i) * 0.028;
            if (r.seqT >= suckAt) {
              s.itemX[i].t = 0;
              s.itemR[i].t = 14.5;
            }
          }

          if (r.seqT >= 0.045) {
            s.triggerX.t = 0;
            s.jelly.t = 0;
          }

          // Crisp "啪" underdamped overshoot rebound at the exact instant the final trailing droplet arrives
          if (!r.snapFired && r.seqT >= 0.12 && Math.abs(s.itemX[ITEM_COUNT - 1].p - s.triggerX.p) < 16) {
            r.snapFired = true;
            s.snapPop.v += -6.4;
          }
          if (!seqActive) r.seqMode = "idle";
        }

        const itemCfg = r.open ? SP.itemOpen : SP.itemClose;
        let moving = seqActive;

        if (stepSpring(s.triggerX, SP.triggerX, dt, 0.06, 0.35)) moving = true;
        for (let i = 0; i < ITEM_COUNT; i++) {
          if (stepSpring(s.itemX[i], itemCfg, dt, 0.06, 0.35)) moving = true;
          if (stepSpring(s.itemR[i], itemCfg, dt, 0.04, 0.25)) moving = true;
        }
        if (stepSpring(s.jelly, SP.stretch, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.snapPop, SP.snapPop, dt, 0.001, 0.01)) moving = true;
        if (stepSpring(s.rot, SP.rot, dt, 0.08, 0.4)) moving = true;
        if (stepSpring(s.selLead, SP.selLead, dt, 0.06, 0.35)) moving = true;
        if (stepSpring(s.selTrail, SP.selTrail, dt, 0.06, 0.35)) moving = true;
        if (stepSpring(s.selVis, SP.selScale, dt, 0.002, 0.01)) moving = true;

        applyFrame();
        if (moving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      r.wake = () => {
        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };

      return () => {
        r.wake = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [applyFrame, snapAll]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
        triggerBtnRef.current?.focus();
      } else if (open && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        const nextIdx =
          e.key === "ArrowRight"
            ? (activeIdx + 1) % ITEM_COUNT
            : (activeIdx - 1 + ITEM_COUNT) % ITEM_COUNT;
        const next = ITEMS[nextIdx];
        selectItem(next.id);
        itemBtnRefs.current[nextIdx]?.focus();
      }
    };

    const activeLabel = ITEMS[activeIdx]?.label ?? "Select";

    return (
      <div
        data-testid="goo-morph-menu"
        data-goo-interactive=""
        onKeyDown={handleKeyDown}
        className={`relative h-[88px] w-[268px] max-w-full select-none ${className}`}
      >
        {/* Layer 1: Pure SVG Alpha-Threshold Liquid Goo Silhouettes (zero color distortion, zero blurry icons) */}
        <svg
          viewBox={`${-CX} ${-CY} ${VB_W} ${VB_H}`}
          width={VB_W}
          height={VB_H}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            {/* Outer viscous body metaball filter (alpha-only threshold preserves pure flat ink in Light & Dark) */}
            <filter id={`${uid}-goo-bg`} x="-25%" y="-45%" width="150%" height="190%" colorInterpolationFilters="sRGB">
              <feGaussianBlur in="SourceGraphic" stdDeviation="6.2" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9.5"
              />
            </filter>
            {/* Inner liquid active selection droplet metaball filter */}
            <filter id={`${uid}-goo-sel`} x="-25%" y="-45%" width="150%" height="190%" colorInterpolationFilters="sRGB">
              <feGaussianBlur in="SourceGraphic" stdDeviation="4.2" result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7.5"
              />
            </filter>
          </defs>

          {/* Outer liquid menu body & trigger jelly */}
          <g filter={`url(#${uid}-goo-bg)`} className="fill-[#171717] dark:fill-[#242424]">
            <ellipse ref={triggerBlobRef} cx={initTrigX} cy="0" rx={R_BTN} ry={R_BTN} />
            <ellipse ref={neckBlobRef} cx="0" cy="0" rx="0" ry="0" opacity="0" />
            {ITEMS.map((item, i) => (
              <circle
                key={item.id}
                ref={(el) => { itemBlobRefs.current[i] = el; }}
                cx={defaultOpen ? ITEM_OPEN_X[i] : 0}
                cy="0"
                r={defaultOpen ? R_BTN : 15}
              />
            ))}
          </g>

          {/* Inner liquid selection droplet flowing smoothly between items */}
          <g filter={`url(#${uid}-goo-sel)`} className="fill-[#FFFFFF] dark:fill-[#F0F0F0]">
            <circle ref={selTrailRef} cx={initSelX} cy="0" r={defaultOpen ? R_SEL : 0} />
            <circle ref={selMidRef} cx={initSelX} cy="0" r="0" />
            <circle ref={selLeadRef} cx={initSelX} cy="0" r={defaultOpen ? R_SEL : 0} />
          </g>
        </svg>

        {/* Layer 2: Razor-Sharp Interactive Foreground Controls (outside SVG filter) */}
        <button
          ref={triggerBtnRef}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(!open);
          }}
          className="absolute top-0 left-0 z-20 flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-full text-[#F5F5F5] outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/45 disabled:cursor-default dark:text-[#F0F0F0] dark:focus-visible:outline-white/50"
        >
          <svg
            ref={triggerPlusRef}
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path d="M8 3.2V12.8M3.2 8H12.8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>

        <div role="radiogroup" aria-label="Tools" className="pointer-events-none absolute inset-0 z-10">
          {ITEMS.map((item, i) => {
            const selected = item.id === activeId;
            return (
              <button
                key={item.id}
                ref={(el) => { itemBtnRefs.current[i] = el; }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={item.label}
                tabIndex={open && selected ? 0 : -1}
                disabled={disabled || !open}
                onClick={(e) => {
                  e.stopPropagation();
                  selectItem(item.id);
                }}
                className={`absolute top-0 left-0 flex h-[42px] w-[38px] cursor-pointer items-center justify-center rounded-full transition-colors duration-150 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/70 disabled:cursor-default ${
                  selected
                    ? "text-[#141414]"
                    : "text-[#A3A3A3] [@media(hover:hover)]:hover:text-[#F5F5F5] dark:text-[#8E8E8E] dark:[@media(hover:hover)]:hover:text-[#F2F2F2]"
                }`}
              >
                <ItemIcon id={item.id} />
              </button>
            );
          })}
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {open ? `Menu open, ${activeLabel} selected` : "Menu closed"}
        </span>
      </div>
    );
  }
);
