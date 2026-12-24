"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface BreadcrumbSegment {
  id: string;
  label: string;
}

export interface ExpandableBreadcrumbPathHandle {
  /** Programmatically expand or collapse the hidden middle segments. */
  previewExpanded: (expanded: boolean) => void;
  /** Programmatically hover a specific key ("ellipsis" or segment id) without stealing focus. */
  previewHover: (key: string | null) => void;
  /** Programmatically navigate to a segment index (0..segments.length-1). */
  previewDepth: (depth: number) => void;
  /** Reset back to resting collapsed full path. */
  reset: () => void;
}

export interface ExpandableBreadcrumbPathProps {
  /** Ordered path segments (at least 3 segments to show a collapsed middle). */
  segments?: BreadcrumbSegment[];
  /** Called when the user navigates to a specific segment depth. */
  onNavigate?: (segment: BreadcrumbSegment, index: number) => void;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_SEGMENTS: BreadcrumbSegment[] = [
  { id: "studio", label: "Studio" },
  { id: "design", label: "Design" },
  { id: "motion", label: "Motion" },
  { id: "specs", label: "Specs" },
];

// 2nd-order spring tuning
const UNFOLD_K = 340;
const UNFOLD_DAMP = 2 * Math.sqrt(UNFOLD_K) * 0.78;
const PILL_K = 480;
const PILL_DAMP = 2 * Math.sqrt(PILL_K) * 0.82;
const PILL_VIS_K = 520;
const PILL_VIS_DAMP = 2 * Math.sqrt(PILL_VIS_K) * 0.8;

function ChevronSep() {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="mx-[1px] h-[11px] w-[11px] shrink-0 text-[#B8B8B8] dark:text-[#4D4D4D]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.5 2.75 7.75 6 4.5 9.25" />
    </svg>
  );
}

export const ExpandableBreadcrumbPath = forwardRef<
  ExpandableBreadcrumbPathHandle,
  ExpandableBreadcrumbPathProps
>(function ExpandableBreadcrumbPath(
  { segments = DEFAULT_SEGMENTS, onNavigate, disabled = false, className = "" },
  ref
) {
  const maxDepth = Math.max(0, segments.length - 1);
  const [expanded, setExpanded] = useState(false);
  const [activeDepth, setActiveDepth] = useState(maxDepth);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const rootRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const ellipsisSlotRef = useRef<HTMLSpanElement | null>(null);
  const ellipsisProbeRef = useRef<HTMLSpanElement | null>(null);
  const segSlotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const segProbeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const restoreSlotRef = useRef<HTMLSpanElement | null>(null);
  const itemBtnRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  const reducedRef = useRef(false);
  const hoveredKeyRef = useRef<string | null>(null);
  const expandedRef = useRef(expanded);
  const activeDepthRef = useRef(activeDepth);

  // Intrinsic measured widths (cached; ignores <= 0 under display:none)
  const ellipsisWRef = useRef(40);
  const segWRefs = useRef<number[]>(segments.map(() => 64));
  const restoreWRef = useRef(28);

  const springsRef = useRef<{
    ellipsisP: number;
    vEllipsisP: number;
    segP: Array<{ p: number; v: number }>;
    restoreP: number;
    vRestoreP: number;
    pillX: number;
    vPillX: number;
    pillW: number;
    vPillW: number;
    pillVis: number;
    vPillVis: number;
    pillSnapped: boolean;
  }>({
    ellipsisP: maxDepth >= 2 ? 1 : 0,
    vEllipsisP: 0,
    segP: segments.map((_, i) => ({
      p: i === 0 || i === maxDepth ? 1 : 0,
      v: 0,
    })),
    restoreP: 0,
    vRestoreP: 0,
    pillX: 0,
    vPillX: 0,
    pillW: 52,
    vPillW: 0,
    pillVis: 0,
    vPillVis: 0,
    pillSnapped: false,
  });

  if (springsRef.current.segP.length !== segments.length) {
    springsRef.current.segP = segments.map((_, i) => {
      return springsRef.current.segP[i] ?? { p: i === 0 || i === maxDepth ? 1 : 0, v: 0 };
    });
  }
  if (segWRefs.current.length !== segments.length) {
    segWRefs.current = segments.map((_, i) => segWRefs.current[i] ?? 64);
  }

  const wakeRef = useRef<() => void>(() => {});

  const shouldShowEllipsis = useCallback(
    (isExp: boolean, depth: number) => !isExp && depth >= 2,
    []
  );

  const shouldShowSegment = useCallback(
    (idx: number, isExp: boolean, depth: number) => {
      if (idx > depth) return false;
      if (idx === 0 || idx === depth) return true;
      return isExp;
    },
    []
  );

  const measureProbes = useCallback(() => {
    const eProbe = ellipsisProbeRef.current;
    if (eProbe) {
      const w = eProbe.getBoundingClientRect().width;
      if (w > 0) ellipsisWRef.current = Math.ceil(w);
    }
    for (let i = 0; i < segments.length; i++) {
      const probe = segProbeRefs.current[i];
      if (!probe) continue;
      const w = probe.getBoundingClientRect().width;
      if (w > 0) segWRefs.current[i] = Math.ceil(w);
    }
  }, [segments.length]);

  const applyFrame = useCallback(() => {
    const st = springsRef.current;

    // Ellipsis slot
    const eSlot = ellipsisSlotRef.current;
    if (eSlot) {
      const p = Math.max(0, Math.min(1.06, st.ellipsisP));
      const clampedOp = Math.max(0, Math.min(1, p * 1.15 - 0.1));
      const w = Math.max(0, ellipsisWRef.current * p);
      eSlot.style.width = `${w.toFixed(2)}px`;
      eSlot.style.opacity = clampedOp.toFixed(3);
      eSlot.style.transform =
        Math.abs(p - 1) < 0.002 ? "none" : `scale(${(0.86 + clampedOp * 0.14).toFixed(4)})`;
      eSlot.style.pointerEvents = p > 0.45 ? "auto" : "none";
    }

    // Segment slots (index 1..N-1 animate width; root index 0 is always visible)
    for (let i = 1; i < segments.length; i++) {
      const slot = segSlotRefs.current[i];
      const sp = st.segP[i];
      if (!slot || !sp) continue;
      const p = Math.max(0, Math.min(1.06, sp.p));
      const op = Math.max(0, Math.min(1, p * 1.2 - 0.12));
      const w = Math.max(0, (segWRefs.current[i] ?? 64) * p);
      const shiftX = (1 - Math.min(1, p)) * -6;
      slot.style.width = `${w.toFixed(2)}px`;
      slot.style.opacity = op.toFixed(3);
      slot.style.transform =
        Math.abs(shiftX) < 0.03 ? "none" : `translate(${shiftX.toFixed(2)}px, 0px)`;
      slot.style.pointerEvents = p > 0.45 ? "auto" : "none";
    }

    // Restore icon slot (appears quietly when path is trimmed)
    const rSlot = restoreSlotRef.current;
    if (rSlot) {
      const p = Math.max(0, Math.min(1.06, st.restoreP));
      const op = Math.max(0, Math.min(1, p));
      rSlot.style.width = `${Math.max(0, restoreWRef.current * p).toFixed(2)}px`;
      rSlot.style.opacity = op.toFixed(3);
      rSlot.style.transform =
        Math.abs(p - 1) < 0.002 ? "none" : `scale(${(0.78 + op * 0.22).toFixed(4)})`;
      rSlot.style.pointerEvents = p > 0.45 ? "auto" : "none";
    }

    // Shared gliding hover pill
    const pillEl = pillRef.current;
    if (pillEl) {
      const op = Math.max(0, Math.min(1, st.pillVis));
      const s = 0.94 + op * 0.06;
      pillEl.style.opacity = op.toFixed(3);
      pillEl.style.width = `${Math.max(20, st.pillW).toFixed(2)}px`;
      pillEl.style.transform = `translate(${st.pillX.toFixed(2)}px, 0px) scale(${s.toFixed(4)})`;
    }
  }, [segments.length]);

  const snapAll = useCallback(() => {
    measureProbes();
    const st = springsRef.current;
    const isExp = expandedRef.current;
    const depth = activeDepthRef.current;

    st.ellipsisP = shouldShowEllipsis(isExp, depth) ? 1 : 0;
    st.vEllipsisP = 0;
    for (let i = 0; i < segments.length; i++) {
      if (st.segP[i]) {
        st.segP[i].p = shouldShowSegment(i, isExp, depth) ? 1 : 0;
        st.segP[i].v = 0;
      }
    }
    st.restoreP = depth < maxDepth ? 1 : 0;
    st.vRestoreP = 0;

    const hKey = hoveredKeyRef.current;
    const navEl = navRef.current;
    const btnEl = hKey ? itemBtnRefs.current.get(hKey) : null;
    if (navEl && btnEl) {
      const nr = navEl.getBoundingClientRect();
      const br = btnEl.getBoundingClientRect();
      if (br.width > 0) {
        st.pillX = br.left - nr.left;
        st.vPillX = 0;
        st.pillW = br.width;
        st.vPillW = 0;
        st.pillVis = 1;
        st.vPillVis = 0;
        st.pillSnapped = true;
      }
    } else {
      st.pillVis = 0;
      st.vPillVis = 0;
      st.pillSnapped = false;
    }

    applyFrame();
  }, [measureProbes, shouldShowEllipsis, shouldShowSegment, segments.length, maxDepth, applyFrame]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = mq.matches;
      if (mq.matches) snapAll();
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [snapAll]);

  // Re-measure probes whenever container becomes visible or resizes
  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (node.getBoundingClientRect().width <= 0) return;
      measureProbes();
      applyFrame();
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [measureProbes, applyFrame]);

  useLayoutEffect(() => {
    expandedRef.current = expanded;
    activeDepthRef.current = activeDepth;
    hoveredKeyRef.current = hoveredKey;
    measureProbes();
    if (reducedRef.current) {
      snapAll();
    } else {
      wakeRef.current();
    }
  }, [expanded, activeDepth, hoveredKey, measureProbes, snapAll]);

  useLayoutEffect(() => {
    snapAll();
  }, [snapAll]);

  // Single demand-driven 2nd-order spring rAF engine (0% CPU when settled)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const st = springsRef.current;
      const isExp = expandedRef.current;
      const depth = activeDepthRef.current;

      if (reducedRef.current) {
        snapAll();
        lastTs = 0;
        return;
      }

      const eTarget = shouldShowEllipsis(isExp, depth) ? 1 : 0;
      st.vEllipsisP += ((eTarget - st.ellipsisP) * UNFOLD_K - st.vEllipsisP * UNFOLD_DAMP) * dt;
      st.ellipsisP += st.vEllipsisP * dt;

      let settled =
        Math.abs(eTarget - st.ellipsisP) < 0.002 && Math.abs(st.vEllipsisP) < 0.006;

      for (let i = 1; i < segments.length; i++) {
        const sp = st.segP[i];
        if (!sp) continue;
        const target = shouldShowSegment(i, isExp, depth) ? 1 : 0;
        sp.v += ((target - sp.p) * UNFOLD_K - sp.v * UNFOLD_DAMP) * dt;
        sp.p += sp.v * dt;
        if (Math.abs(target - sp.p) > 0.002 || Math.abs(sp.v) > 0.006) {
          settled = false;
        }
      }

      const rTarget = depth < maxDepth ? 1 : 0;
      st.vRestoreP += ((rTarget - st.restoreP) * UNFOLD_K - st.vRestoreP * UNFOLD_DAMP) * dt;
      st.restoreP += st.vRestoreP * dt;
      if (Math.abs(rTarget - st.restoreP) > 0.002 || Math.abs(st.vRestoreP) > 0.006) {
        settled = false;
      }

      // Apply width changes first so hover pill reads live button rects on the same frame
      applyFrame();

      const hKey = hoveredKeyRef.current;
      const navEl = navRef.current;
      const btnEl = hKey ? itemBtnRefs.current.get(hKey) : null;
      let pillTargetVis = 0;
      let pillTargetX = st.pillX;
      let pillTargetW = st.pillW;

      if (navEl && btnEl) {
        const nr = navEl.getBoundingClientRect();
        const br = btnEl.getBoundingClientRect();
        if (br.width > 4) {
          pillTargetVis = 1;
          pillTargetX = br.left - nr.left;
          pillTargetW = br.width;
        }
      }

      st.vPillVis += ((pillTargetVis - st.pillVis) * PILL_VIS_K - st.vPillVis * PILL_VIS_DAMP) * dt;
      st.pillVis += st.vPillVis * dt;

      if (pillTargetVis === 1 && !st.pillSnapped) {
        st.pillX = pillTargetX;
        st.vPillX = 0;
        st.pillW = pillTargetW;
        st.vPillW = 0;
        st.pillSnapped = true;
      } else {
        st.vPillX += ((pillTargetX - st.pillX) * PILL_K - st.vPillX * PILL_DAMP) * dt;
        st.pillX += st.vPillX * dt;
        st.vPillW += ((pillTargetW - st.pillW) * PILL_K - st.vPillW * PILL_DAMP) * dt;
        st.pillW += st.vPillW * dt;
      }

      if (pillTargetVis === 0 && st.pillVis <= 0.015 && Math.abs(st.vPillVis) < 0.04) {
        st.pillVis = 0;
        st.vPillVis = 0;
        st.pillSnapped = false;
      }

      if (
        Math.abs(pillTargetVis - st.pillVis) > 0.002 ||
        Math.abs(st.vPillVis) > 0.005 ||
        Math.abs(pillTargetX - st.pillX) > 0.06 ||
        Math.abs(st.vPillX) > 0.15 ||
        Math.abs(pillTargetW - st.pillW) > 0.06 ||
        Math.abs(st.vPillW) > 0.15
      ) {
        settled = false;
      }

      if (settled) {
        st.ellipsisP = eTarget;
        st.vEllipsisP = 0;
        for (let i = 1; i < segments.length; i++) {
          const sp = st.segP[i];
          if (sp) {
            sp.p = shouldShowSegment(i, isExp, depth) ? 1 : 0;
            sp.v = 0;
          }
        }
        st.restoreP = rTarget;
        st.vRestoreP = 0;
        st.pillVis = pillTargetVis;
        st.vPillVis = 0;
        if (pillTargetVis === 1) {
          st.pillX = pillTargetX;
          st.vPillX = 0;
          st.pillW = pillTargetW;
          st.vPillW = 0;
        } else {
          st.pillSnapped = false;
        }
      }

      applyFrame();
      if (!settled) rafId = requestAnimationFrame(tick);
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
  }, [segments.length, maxDepth, shouldShowEllipsis, shouldShowSegment, applyFrame, snapAll]);

  // Clicking outside folds an expanded full path cleanly back into the compact ellipsis
  useEffect(() => {
    if (!expanded || activeDepth < maxDepth) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
        setHoveredKey(null);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [expanded, activeDepth, maxDepth]);

  const handleExpandEllipsis = useCallback(() => {
    if (disabled) return;
    setExpanded(true);
    setHoveredKey(segments[1]?.id ?? null);
    setStatusMsg("Expanded full path");
  }, [disabled, segments]);

  const handleSelectSegment = useCallback(
    (idx: number) => {
      if (disabled) return;
      if (idx === activeDepth) {
        // Clicking the active leaf while full path is expanded re-folds cleanly into ellipsis
        if (activeDepth === maxDepth && expanded) {
          setExpanded(false);
          setHoveredKey(segments[idx].id);
          setStatusMsg("Collapsed path");
        }
        return;
      }
      setActiveDepth(idx);
      if (idx < 2) setExpanded(false);
      setHoveredKey(segments[idx].id);
      setStatusMsg(`Navigated to ${segments[idx].label}`);
      onNavigate?.(segments[idx], idx);
    },
    [disabled, activeDepth, maxDepth, expanded, segments, onNavigate]
  );

  const handleRestoreFull = useCallback(() => {
    if (disabled) return;
    setActiveDepth(maxDepth);
    setExpanded(false);
    setHoveredKey(null);
    setStatusMsg("Restored full path");
    onNavigate?.(segments[maxDepth], maxDepth);
  }, [disabled, maxDepth, segments, onNavigate]);

  useImperativeHandle(
    ref,
    () => ({
      previewExpanded: (next) => {
        setExpanded(next);
        if (!next) setHoveredKey(null);
      },
      previewHover: (key) => {
        setHoveredKey(key);
      },
      previewDepth: (depth) => {
        const clamped = Math.max(0, Math.min(maxDepth, depth));
        setActiveDepth(clamped);
        if (clamped < 2) setExpanded(false);
      },
      reset: () => {
        setActiveDepth(maxDepth);
        setExpanded(false);
        setHoveredKey(null);
      },
    }),
    [maxDepth]
  );

  const registerBtn = useCallback((key: string, el: HTMLButtonElement | null) => {
    if (el) itemBtnRefs.current.set(key, el);
    else itemBtnRefs.current.delete(key);
  }, []);

  const isEllipsisVisible = shouldShowEllipsis(expanded, activeDepth);

  return (
    <div
      ref={rootRef}
      className={`relative flex w-full items-center justify-center select-none ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {statusMsg}
      </span>

      {/* Invisible intrinsic-width probes for smooth 0 -> fullWidth springs */}
      <div
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 flex items-center whitespace-nowrap"
      >
        <span ref={ellipsisProbeRef} className="inline-flex items-center">
          <ChevronSep />
          <span className="inline-flex h-[26px] items-center px-2 text-[13px] font-medium">
            ···
          </span>
        </span>
        {segments.map((seg, idx) => (
          <span
            key={`probe-${seg.id}`}
            ref={(el) => {
              segProbeRefs.current[idx] = el;
            }}
            className="inline-flex items-center"
          >
            {idx > 0 ? <ChevronSep /> : null}
            <span className="inline-flex h-[26px] items-center px-2 text-[13px] font-medium tracking-[-0.01em]">
              {seg.label}
            </span>
          </span>
        ))}
      </div>

      <nav
        ref={navRef}
        aria-label="Breadcrumb"
        onPointerLeave={() => {
          if (!disabled) setHoveredKey(null);
        }}
        className="relative inline-flex max-w-full items-center whitespace-nowrap"
      >
        {/* Single shared gliding hover pill behind all items */}
        <span
          ref={pillRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-0 h-[26px] rounded-[7px] bg-black/[0.055] dark:bg-white/[0.08]"
          style={{ opacity: 0 }}
        />

        {/* Root segment (always anchored) */}
        <button
          ref={(el) => registerBtn(segments[0].id, el)}
          type="button"
          disabled={disabled}
          aria-current={activeDepth === 0 ? "page" : undefined}
          onPointerEnter={(e) => {
            if (!disabled && e.pointerType !== "touch") setHoveredKey(segments[0].id);
          }}
          onFocus={() => {
            if (!disabled) setHoveredKey(segments[0].id);
          }}
          onBlur={() => setHoveredKey(null)}
          onClick={() => handleSelectSegment(0)}
          className={`relative z-10 inline-flex h-[26px] cursor-pointer items-center gap-1.5 rounded-[7px] px-2 text-[13px] leading-none tracking-[-0.01em] transition-[color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
            activeDepth === 0
              ? "font-medium text-[#141414] dark:text-[#FAFAFA]"
              : "font-normal text-[#666666] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#969696] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
          }`}
        >
          <svg
            viewBox="0 0 14 14"
            aria-hidden="true"
            className="h-[12.5px] w-[12.5px] shrink-0 opacity-75"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M1.75 4.25A1.25 1.25 0 0 1 3 3h2.1c.36 0 .7.16.93.44l.57.69c.23.28.57.44.93.44H11A1.25 1.25 0 0 1 12.25 5.8v4.7A1.25 1.25 0 0 1 11 11.75H3A1.25 1.25 0 0 1 1.75 10.5V4.25Z" />
          </svg>
          <span>{segments[0].label}</span>
        </button>

        {/* Collapsible ellipsis trigger (`···`) */}
        <span
          ref={ellipsisSlotRef}
          aria-hidden={!isEllipsisVisible}
          className="relative z-10 inline-flex items-center overflow-hidden"
          style={{ width: 0, opacity: 0 }}
        >
          <ChevronSep />
          <button
            ref={(el) => registerBtn("ellipsis", el)}
            type="button"
            tabIndex={isEllipsisVisible && !disabled ? 0 : -1}
            disabled={disabled}
            aria-label="Expand hidden breadcrumb levels"
            aria-expanded={expanded}
            onPointerEnter={(e) => {
              if (!disabled && e.pointerType !== "touch") setHoveredKey("ellipsis");
            }}
            onFocus={() => {
              if (!disabled) setHoveredKey("ellipsis");
            }}
            onBlur={() => setHoveredKey(null)}
            onClick={handleExpandEllipsis}
            className="inline-flex h-[26px] cursor-pointer items-center justify-center rounded-[7px] px-2 text-[13px] leading-none font-medium tracking-[0.04em] text-[#6E6E6E] transition-[color,transform] duration-150 active:scale-[0.93] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default [@media(hover:hover)]:hover:text-[#141414] dark:text-[#8E8E8E] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
          >
            ···
          </button>
        </span>

        {/* Remaining segments (1..N-1) with individual spring width unfold/collapse */}
        {segments.slice(1).map((seg, offsetIdx) => {
          const idx = offsetIdx + 1;
          const visible = shouldShowSegment(idx, expanded, activeDepth);
          const isCurrent = idx === activeDepth;

          return (
            <span
              key={seg.id}
              ref={(el) => {
                segSlotRefs.current[idx] = el;
              }}
              aria-hidden={!visible}
              className="relative z-10 inline-flex items-center overflow-hidden"
              style={{ width: 0, opacity: 0 }}
            >
              <ChevronSep />
              <button
                ref={(el) => registerBtn(seg.id, el)}
                type="button"
                tabIndex={visible && !disabled ? 0 : -1}
                disabled={disabled}
                aria-current={isCurrent ? "page" : undefined}
                onPointerEnter={(e) => {
                  if (!disabled && e.pointerType !== "touch") setHoveredKey(seg.id);
                }}
                onFocus={() => {
                  if (!disabled) setHoveredKey(seg.id);
                }}
                onBlur={() => setHoveredKey(null)}
                onClick={() => handleSelectSegment(idx)}
                className={`inline-flex h-[26px] cursor-pointer items-center rounded-[7px] px-2 text-[13px] leading-none tracking-[-0.01em] transition-[color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
                  isCurrent
                    ? "font-medium text-[#141414] dark:text-[#FAFAFA]"
                    : "font-normal text-[#666666] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#969696] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                }`}
              >
                {seg.label}
              </button>
            </span>
          );
        })}

        {/* Quiet restore trigger when path has been trimmed to an ancestor */}
        <span
          ref={restoreSlotRef}
          aria-hidden={activeDepth >= maxDepth}
          className="relative z-10 inline-flex items-center justify-end overflow-hidden"
          style={{ width: 0, opacity: 0 }}
        >
          <button
            type="button"
            tabIndex={activeDepth < maxDepth && !disabled ? 0 : -1}
            disabled={disabled}
            aria-label="Restore full path"
            title="Restore full path"
            onPointerEnter={() => setHoveredKey(null)}
            onClick={handleRestoreFull}
            className="ml-1 inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.05] text-[#666666] transition-[background-color,color,transform] duration-150 active:scale-[0.9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 [@media(hover:hover)]:hover:bg-black/[0.09] [@media(hover:hover)]:hover:text-[#141414] dark:bg-white/[0.07] dark:text-[#9A9A9A] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:hover:bg-white/[0.13] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
          >
            <svg
              viewBox="0 0 14 14"
              aria-hidden="true"
              className="h-[11px] w-[11px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3.2 5.2H9a2.8 2.8 0 1 1 0 5.6H6.2" />
              <path d="M5.2 3.2 3 5.2l2.2 2" />
            </svg>
          </button>
        </span>
      </nav>
    </div>
  );
});
