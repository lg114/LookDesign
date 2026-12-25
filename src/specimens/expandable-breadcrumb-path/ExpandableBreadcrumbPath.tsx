"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface BreadcrumbSegment { id: string; label: string; }

export interface ExpandableBreadcrumbPathHandle {
  previewExpanded: (expanded: boolean) => void;
  previewHover: (key: string | null) => void;
  previewDepth: (depth: number) => void;
  reset: () => void;
}

export interface ExpandableBreadcrumbPathProps {
  segments?: BreadcrumbSegment[];
  onNavigate?: (segment: BreadcrumbSegment, index: number) => void;
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_SEGMENTS: BreadcrumbSegment[] = [
  { id: "studio", label: "Studio" },
  { id: "design", label: "Design" },
  { id: "motion", label: "Motion" },
  { id: "specs", label: "Specs" },
];

const UNFOLD_K = 340, UNFOLD_DAMP = 2 * Math.sqrt(UNFOLD_K) * 0.78;
const PILL_K = 480, PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.82;
const PILL_VIS_K = 520, PILL_VIS_DAMP = 2 * Math.sqrt(PILL_VIS_K) * 0.8;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const showEllipsis = (exp: boolean, depth: number) => !exp && depth >= 2;
const showSegment = (idx: number, exp: boolean, depth: number) => (idx > depth ? false : idx === 0 || idx === depth ? true : exp);

const SEG_BTN = "inline-flex h-[26px] cursor-pointer items-center rounded-[7px] px-2 text-[13px] leading-none tracking-[-0.01em] transition-[color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45";
const segTone = (current: boolean) =>
  current
    ? "font-medium text-[#141414] dark:text-[#FAFAFA]"
    : "font-normal text-[#666666] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#969696] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]";

function ChevronSep() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="mx-[1px] h-[11px] w-[11px] shrink-0 text-[#B8B8B8] dark:text-[#4D4D4D]" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 2.75 7.75 6 4.5 9.25" />
    </svg>
  );
}

export const ExpandableBreadcrumbPath = forwardRef<ExpandableBreadcrumbPathHandle, ExpandableBreadcrumbPathProps>(
  function ExpandableBreadcrumbPath({ segments = DEFAULT_SEGMENTS, onNavigate, disabled = false, className = "" }, ref) {
    const maxDepth = Math.max(0, segments.length - 1);
    const [expanded, setExpanded] = useState(false);
    const [activeDepth, setActiveDepth] = useState(maxDepth);
    const [hoveredKey, setHoveredKey] = useState<string | null>(null);
    const [statusMsg, setStatusMsg] = useState("");

    const domRef = useRef({
      root: null as HTMLDivElement | null,
      nav: null as HTMLElement | null,
      pill: null as HTMLSpanElement | null,
      ellipsisSlot: null as HTMLSpanElement | null,
      ellipsisProbe: null as HTMLSpanElement | null,
      segSlots: [] as Array<HTMLSpanElement | null>,
      segProbes: [] as Array<HTMLSpanElement | null>,
      restoreSlot: null as HTMLSpanElement | null,
      btns: new Map<string, HTMLButtonElement | null>(),
    });

    const stateRef = useRef({ reduced: false, hoveredKey: null as string | null, expanded, activeDepth, wake: () => {} });
    const widthsRef = useRef({ ellipsis: 40, segs: segments.map(() => 64), restore: 28 });

    const spRef = useRef({
      ellipsisP: maxDepth >= 2 ? 1 : 0, vEllipsisP: 0,
      segP: segments.map((_, i) => ({ p: i === 0 || i === maxDepth ? 1 : 0, v: 0 })),
      restoreP: 0, vRestoreP: 0,
      pillX: 0, vPillX: 0, pillW: 52, vPillW: 0, pillVis: 0, vPillVis: 0, pillSnapped: false,
    });

    if (spRef.current.segP.length !== segments.length) {
      spRef.current.segP = segments.map((_, i) => spRef.current.segP[i] ?? { p: i === 0 || i === maxDepth ? 1 : 0, v: 0 });
    }
    if (widthsRef.current.segs.length !== segments.length) {
      widthsRef.current.segs = segments.map((_, i) => widthsRef.current.segs[i] ?? 64);
    }

    const measureProbes = useCallback(() => {
      const d = domRef.current;
      const w = widthsRef.current;
      const ew = d.ellipsisProbe?.getBoundingClientRect().width ?? 0;
      if (ew > 0) w.ellipsis = Math.ceil(ew);
      for (let i = 0; i < segments.length; i++) {
        const sw = d.segProbes[i]?.getBoundingClientRect().width ?? 0;
        if (sw > 0) w.segs[i] = Math.ceil(sw);
      }
    }, [segments.length]);

    const applyFrame = useCallback(() => {
      const st = spRef.current;
      const d = domRef.current;
      const w = widthsRef.current;

      if (d.ellipsisSlot) {
        const p = clamp(st.ellipsisP, 0, 1.06);
        const op = clamp(p * 1.15 - 0.1, 0, 1);
        d.ellipsisSlot.style.width = `${Math.max(0, w.ellipsis * p).toFixed(2)}px`;
        d.ellipsisSlot.style.opacity = op.toFixed(3);
        d.ellipsisSlot.style.transform = Math.abs(p - 1) < 0.002 ? "none" : `scale(${(0.86 + op * 0.14).toFixed(4)})`;
        d.ellipsisSlot.style.pointerEvents = p > 0.45 ? "auto" : "none";
      }

      for (let i = 1; i < segments.length; i++) {
        const slot = d.segSlots[i];
        const sp = st.segP[i];
        if (!slot || !sp) continue;
        const p = clamp(sp.p, 0, 1.06);
        const op = clamp(p * 1.2 - 0.12, 0, 1);
        const shiftX = (1 - Math.min(1, p)) * -6;
        slot.style.width = `${Math.max(0, (w.segs[i] ?? 64) * p).toFixed(2)}px`;
        slot.style.opacity = op.toFixed(3);
        slot.style.transform = Math.abs(shiftX) < 0.03 ? "none" : `translate(${shiftX.toFixed(2)}px, 0px)`;
        slot.style.pointerEvents = p > 0.45 ? "auto" : "none";
      }

      if (d.restoreSlot) {
        const p = clamp(st.restoreP, 0, 1.06);
        const op = clamp(p, 0, 1);
        d.restoreSlot.style.width = `${Math.max(0, w.restore * p).toFixed(2)}px`;
        d.restoreSlot.style.opacity = op.toFixed(3);
        d.restoreSlot.style.transform = Math.abs(p - 1) < 0.002 ? "none" : `scale(${(0.78 + op * 0.22).toFixed(4)})`;
        d.restoreSlot.style.pointerEvents = p > 0.45 ? "auto" : "none";
      }

      if (d.pill) {
        const op = clamp(st.pillVis, 0, 1);
        d.pill.style.opacity = op.toFixed(3);
        d.pill.style.width = `${Math.max(20, st.pillW).toFixed(2)}px`;
        d.pill.style.transform = `translate(${st.pillX.toFixed(2)}px, 0px) scale(${(0.94 + op * 0.06).toFixed(4)})`;
      }
    }, [segments.length]);

    const snapAll = useCallback(() => {
      measureProbes();
      const st = spRef.current;
      const s = stateRef.current;
      st.ellipsisP = showEllipsis(s.expanded, s.activeDepth) ? 1 : 0; st.vEllipsisP = 0;
      for (let i = 0; i < segments.length; i++) {
        if (st.segP[i]) { st.segP[i].p = showSegment(i, s.expanded, s.activeDepth) ? 1 : 0; st.segP[i].v = 0; }
      }
      st.restoreP = s.activeDepth < maxDepth ? 1 : 0; st.vRestoreP = 0;

      const navEl = domRef.current.nav;
      const btnEl = s.hoveredKey ? domRef.current.btns.get(s.hoveredKey) : null;
      if (navEl && btnEl) {
        const br = btnEl.getBoundingClientRect();
        if (br.width > 0) {
          st.pillX = br.left - navEl.getBoundingClientRect().left; st.vPillX = 0;
          st.pillW = br.width; st.vPillW = 0; st.pillVis = 1; st.vPillVis = 0; st.pillSnapped = true;
        }
      } else { st.pillVis = 0; st.vPillVis = 0; st.pillSnapped = false; }
      applyFrame();
    }, [measureProbes, segments.length, maxDepth, applyFrame]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => { stateRef.current.reduced = mq.matches; if (mq.matches) snapAll(); };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapAll]);

    useEffect(() => {
      const node = domRef.current.root;
      if (!node || typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(() => {
        if (node.getBoundingClientRect().width <= 0) return;
        measureProbes(); applyFrame();
      });
      ro.observe(node);
      return () => ro.disconnect();
    }, [measureProbes, applyFrame]);

    useLayoutEffect(() => {
      Object.assign(stateRef.current, { expanded, activeDepth, hoveredKey });
      measureProbes();
      if (stateRef.current.reduced) snapAll();
      else stateRef.current.wake();
    }, [expanded, activeDepth, hoveredKey, measureProbes, snapAll]);

    useLayoutEffect(() => { snapAll(); }, [snapAll]);

    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = spRef.current;
        const s = stateRef.current;
        if (s.reduced) { snapAll(); lastTs = 0; return; }

        const eTarget = showEllipsis(s.expanded, s.activeDepth) ? 1 : 0;
        st.vEllipsisP += ((eTarget - st.ellipsisP) * UNFOLD_K - st.vEllipsisP * UNFOLD_DAMP) * dt;
        st.ellipsisP += st.vEllipsisP * dt;
        let settled = Math.abs(eTarget - st.ellipsisP) < 0.002 && Math.abs(st.vEllipsisP) < 0.006;

        for (let i = 1; i < segments.length; i++) {
          const sp = st.segP[i];
          if (!sp) continue;
          const t = showSegment(i, s.expanded, s.activeDepth) ? 1 : 0;
          sp.v += ((t - sp.p) * UNFOLD_K - sp.v * UNFOLD_DAMP) * dt;
          sp.p += sp.v * dt;
          if (Math.abs(t - sp.p) > 0.002 || Math.abs(sp.v) > 0.006) settled = false;
        }

        const rTarget = s.activeDepth < maxDepth ? 1 : 0;
        st.vRestoreP += ((rTarget - st.restoreP) * UNFOLD_K - st.vRestoreP * UNFOLD_DAMP) * dt;
        st.restoreP += st.vRestoreP * dt;
        if (Math.abs(rTarget - st.restoreP) > 0.002 || Math.abs(st.vRestoreP) > 0.006) settled = false;

        applyFrame();

        const navEl = domRef.current.nav;
        const btnEl = s.hoveredKey ? domRef.current.btns.get(s.hoveredKey) : null;
        let pillTargetVis = 0, pillTargetX = st.pillX, pillTargetW = st.pillW;
        if (navEl && btnEl) {
          const br = btnEl.getBoundingClientRect();
          if (br.width > 4) { pillTargetVis = 1; pillTargetX = br.left - navEl.getBoundingClientRect().left; pillTargetW = br.width; }
        }

        st.vPillVis += ((pillTargetVis - st.pillVis) * PILL_VIS_K - st.vPillVis * PILL_VIS_DAMP) * dt;
        st.pillVis += st.vPillVis * dt;

        if (pillTargetVis === 1 && !st.pillSnapped) {
          st.pillX = pillTargetX; st.vPillX = 0; st.pillW = pillTargetW; st.vPillW = 0; st.pillSnapped = true;
        } else {
          st.vPillX += ((pillTargetX - st.pillX) * PILL_K - st.vPillX * PILL_DAMP) * dt; st.pillX += st.vPillX * dt;
          st.vPillW += ((pillTargetW - st.pillW) * PILL_K - st.vPillW * PILL_DAMP) * dt; st.pillW += st.vPillW * dt;
        }

        if (pillTargetVis === 0 && st.pillVis <= 0.015 && Math.abs(st.vPillVis) < 0.04) {
          st.pillVis = 0; st.vPillVis = 0; st.pillSnapped = false;
        }
        if (
          Math.abs(pillTargetVis - st.pillVis) > 0.002 || Math.abs(st.vPillVis) > 0.005 ||
          Math.abs(pillTargetX - st.pillX) > 0.06 || Math.abs(st.vPillX) > 0.15 ||
          Math.abs(pillTargetW - st.pillW) > 0.06 || Math.abs(st.vPillW) > 0.15
        ) settled = false;

        if (settled) {
          st.ellipsisP = eTarget; st.vEllipsisP = 0;
          for (let i = 1; i < segments.length; i++) {
            const sp = st.segP[i];
            if (sp) { sp.p = showSegment(i, s.expanded, s.activeDepth) ? 1 : 0; sp.v = 0; }
          }
          st.restoreP = rTarget; st.vRestoreP = 0; st.pillVis = pillTargetVis; st.vPillVis = 0;
          if (pillTargetVis === 1) { st.pillX = pillTargetX; st.vPillX = 0; st.pillW = pillTargetW; st.vPillW = 0; }
          else st.pillSnapped = false;
        }

        applyFrame();
        if (!settled) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      const sr = stateRef.current;
      sr.wake = () => {
        if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
      };
      return () => { sr.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [segments.length, maxDepth, applyFrame, snapAll]);

    useEffect(() => {
      if (!expanded || activeDepth < maxDepth) return;
      const onDocDown = (e: PointerEvent) => {
        if (domRef.current.root && !domRef.current.root.contains(e.target as Node)) {
          setExpanded(false); setHoveredKey(null);
        }
      };
      document.addEventListener("pointerdown", onDocDown);
      return () => document.removeEventListener("pointerdown", onDocDown);
    }, [expanded, activeDepth, maxDepth]);

    const selectSeg = useCallback((idx: number) => {
      if (disabled) return;
      if (idx === activeDepth) {
        if (activeDepth === maxDepth && expanded) { setExpanded(false); setHoveredKey(segments[idx].id); setStatusMsg("Collapsed path"); }
        return;
      }
      setActiveDepth(idx);
      if (idx < 2) setExpanded(false);
      setHoveredKey(segments[idx].id);
      setStatusMsg(`Navigated to ${segments[idx].label}`);
      onNavigate?.(segments[idx], idx);
    }, [disabled, activeDepth, maxDepth, expanded, segments, onNavigate]);

    useImperativeHandle(
      ref,
      () => ({
        previewExpanded: (next) => { setExpanded(next); if (!next) setHoveredKey(null); },
        previewHover: (key) => setHoveredKey(key),
        previewDepth: (depth) => { const c = clamp(depth, 0, maxDepth); setActiveDepth(c); if (c < 2) setExpanded(false); },
        reset: () => { setActiveDepth(maxDepth); setExpanded(false); setHoveredKey(null); },
      }),
      [maxDepth]
    );

    const regBtn = (key: string) => (el: HTMLButtonElement | null) => {
      if (el) domRef.current.btns.set(key, el);
      else domRef.current.btns.delete(key);
    };
    const hoverProps = (key: string) => ({
      onPointerEnter: (e: React.PointerEvent) => { if (!disabled && e.pointerType !== "touch") setHoveredKey(key); },
      onFocus: () => { if (!disabled) setHoveredKey(key); },
      onBlur: () => setHoveredKey(null),
    });

    const isEllipsisVisible = showEllipsis(expanded, activeDepth);

    return (
      <div ref={(el) => { domRef.current.root = el; }} className={`relative flex w-full items-center justify-center select-none ${className}`}>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{statusMsg}</span>

        <div aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 flex items-center whitespace-nowrap">
          <span ref={(el) => { domRef.current.ellipsisProbe = el; }} className="inline-flex items-center">
            <ChevronSep />
            <span className="inline-flex h-[26px] items-center px-2 text-[13px] font-medium">···</span>
          </span>
          {segments.map((seg, idx) => (
            <span key={`probe-${seg.id}`} ref={(el) => { domRef.current.segProbes[idx] = el; }} className="inline-flex items-center">
              {idx > 0 && <ChevronSep />}
              <span className="inline-flex h-[26px] items-center px-2 text-[13px] font-medium tracking-[-0.01em]">{seg.label}</span>
            </span>
          ))}
        </div>

        <nav ref={(el) => { domRef.current.nav = el; }} aria-label="Breadcrumb" onPointerLeave={() => { if (!disabled) setHoveredKey(null); }} className="relative inline-flex max-w-full items-center whitespace-nowrap">
          <span ref={(el) => { domRef.current.pill = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-0 h-[26px] rounded-[7px] bg-black/[0.055] dark:bg-white/[0.08]" style={{ opacity: 0 }} />

          <button ref={regBtn(segments[0].id)} type="button" disabled={disabled} aria-current={activeDepth === 0 ? "page" : undefined} {...hoverProps(segments[0].id)} onClick={() => selectSeg(0)} className={`relative z-10 gap-1.5 ${SEG_BTN} ${segTone(activeDepth === 0)}`}>
            <svg viewBox="0 0 14 14" aria-hidden="true" className="h-[12.5px] w-[12.5px] shrink-0 opacity-75" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1.75 4.25A1.25 1.25 0 0 1 3 3h2.1c.36 0 .7.16.93.44l.57.69c.23.28.57.44.93.44H11A1.25 1.25 0 0 1 12.25 5.8v4.7A1.25 1.25 0 0 1 11 11.75H3A1.25 1.25 0 0 1 1.75 10.5V4.25Z" />
            </svg>
            <span>{segments[0].label}</span>
          </button>

          <span ref={(el) => { domRef.current.ellipsisSlot = el; }} aria-hidden={!isEllipsisVisible} className="relative z-10 inline-flex items-center overflow-hidden" style={{ width: 0, opacity: 0 }}>
            <ChevronSep />
            <button
              ref={regBtn("ellipsis")}
              type="button"
              tabIndex={isEllipsisVisible && !disabled ? 0 : -1}
              disabled={disabled}
              aria-label="Expand hidden breadcrumb levels"
              aria-expanded={expanded}
              {...hoverProps("ellipsis")}
              onClick={() => { if (disabled) return; setExpanded(true); setHoveredKey(segments[1]?.id ?? null); setStatusMsg("Expanded full path"); }}
              className="inline-flex h-[26px] cursor-pointer items-center justify-center rounded-[7px] px-2 text-[13px] leading-none font-medium tracking-[0.04em] text-[#6E6E6E] transition-[color,transform] duration-150 active:scale-[0.93] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default [@media(hover:hover)]:hover:text-[#141414] dark:text-[#8E8E8E] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            >
              ···
            </button>
          </span>

          {segments.slice(1).map((seg, offsetIdx) => {
            const idx = offsetIdx + 1;
            const visible = showSegment(idx, expanded, activeDepth);
            return (
              <span key={seg.id} ref={(el) => { domRef.current.segSlots[idx] = el; }} aria-hidden={!visible} className="relative z-10 inline-flex items-center overflow-hidden" style={{ width: 0, opacity: 0 }}>
                <ChevronSep />
                <button ref={regBtn(seg.id)} type="button" tabIndex={visible && !disabled ? 0 : -1} disabled={disabled} aria-current={idx === activeDepth ? "page" : undefined} {...hoverProps(seg.id)} onClick={() => selectSeg(idx)} className={`${SEG_BTN} ${segTone(idx === activeDepth)}`}>
                  {seg.label}
                </button>
              </span>
            );
          })}

          <span ref={(el) => { domRef.current.restoreSlot = el; }} aria-hidden={activeDepth >= maxDepth} className="relative z-10 inline-flex items-center justify-end overflow-hidden" style={{ width: 0, opacity: 0 }}>
            <button
              type="button"
              tabIndex={activeDepth < maxDepth && !disabled ? 0 : -1}
              disabled={disabled}
              aria-label="Restore full path"
              title="Restore full path"
              onPointerEnter={() => setHoveredKey(null)}
              onClick={() => {
                if (disabled) return;
                setActiveDepth(maxDepth); setExpanded(false); setHoveredKey(null);
                setStatusMsg("Restored full path");
                onNavigate?.(segments[maxDepth], maxDepth);
              }}
              className="ml-1 inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.05] text-[#666666] transition-[background-color,color,transform] duration-150 active:scale-[0.9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-black/[0.09] [@media(hover:hover)]:hover:text-[#141414] dark:bg-white/[0.07] dark:text-[#9A9A9A] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:bg-white/[0.13] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            >
              <svg viewBox="0 0 14 14" aria-hidden="true" className="h-[11px] w-[11px]" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.2 5.2H9a2.8 2.8 0 1 1 0 5.6H6.2" />
                <path d="M5.2 3.2 3 5.2l2.2 2" />
              </svg>
            </button>
          </span>
        </nav>
      </div>
    );
  }
);
