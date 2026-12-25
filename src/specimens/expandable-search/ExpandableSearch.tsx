"use client";

import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface ExpandableSearchHandle {
  previewOpen: () => void;
  setPreviewQuery: (text: string) => void;
  clearQuery: () => void;
  previewClose: () => void;
  reset: () => void;
}

export interface ExpandableSearchProps {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onSubmit?: (value: string) => void;
  expandedWidth?: number;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<ExpandableSearchHandle>;
}

const SIZE = 40;
type Axis = { p: number; v: number; t: number };
const cfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = { open: cfg(390, 0.78), scale: cfg(520, 0.64), clear: cfg(480, 0.72) } as const;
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

export function ExpandableSearch({
  value: controlledValue,
  defaultValue = "",
  onChange,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onExpandedChange,
  onSubmit,
  expandedWidth = 228,
  placeholder = "Search…",
  ariaLabel = "Search",
  disabled = false,
  className = "",
  ref,
}: ExpandableSearchProps) {
  const isValCtrl = controlledValue !== undefined;
  const isExpCtrl = controlledExpanded !== undefined;

  const [internalValue, setInternalValue] = useState(defaultValue);
  const query = isValCtrl ? controlledValue : internalValue;
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const expanded = isExpCtrl ? controlledExpanded : internalExpanded;

  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const isVisualExpanded = expanded || previewExpanded;

  const dom = useRef({
    host: null as HTMLDivElement | null,
    pill: null as HTMLDivElement | null,
    inputWrap: null as HTMLDivElement | null,
    input: null as HTMLInputElement | null,
    clearBtn: null as HTMLButtonElement | null,
    triggerBtn: null as HTMLButtonElement | null,
  });

  const rt = useRef({
    expandedW: expandedWidth,
    expanded,
    visualExpanded: isVisualExpanded,
    query,
    disabled,
    reduced: false,
    shouldFocus: false,
    isValCtrl,
    isExpCtrl,
    defaultExpanded,
    onChange,
    onExpandedChange,
    onSubmit,
    wake: () => {},
  });

  const sp = useRef({
    progress: { p: expanded ? 1 : 0, v: 0, t: expanded ? 1 : 0 } as Axis,
    scale: { p: 1, v: 0, t: 1 } as Axis,
    clearP: { p: query.length > 0 && expanded ? 1 : 0, v: 0, t: query.length > 0 && expanded ? 1 : 0 } as Axis,
  });

  const paintVisuals = () => {
    const st = sp.current;
    const d = dom.current;
    const w = Math.max(SIZE, SIZE + (rt.current.expandedW - SIZE) * clamp(st.progress.p, -0.06, 1.08));
    if (d.pill) {
      d.pill.style.width = `${w.toFixed(2)}px`;
      d.pill.style.transform = Math.abs(st.scale.p - 1) < 0.001 ? "none" : `scale(${st.scale.p.toFixed(4)})`;
    }
    if (d.inputWrap) {
      const reveal = clamp((clamp(st.progress.p, 0, 1) - 0.16) / 0.62, 0, 1);
      const slideX = (1 - reveal) * 6;
      d.inputWrap.style.opacity = reveal.toFixed(3);
      d.inputWrap.style.transform = slideX < 0.08 ? "none" : `translate(${slideX.toFixed(2)}px, 0px)`;
      d.inputWrap.style.pointerEvents = rt.current.visualExpanded && reveal > 0.5 ? "auto" : "none";
    }
    if (d.clearBtn) {
      const cp = clamp(st.clearP.p, 0, 1.15);
      const op = clamp(cp, 0, 1);
      const sc = 0.62 + cp * 0.38;
      d.clearBtn.style.opacity = op.toFixed(3);
      d.clearBtn.style.transform = Math.abs(sc - 1) < 0.002 ? "none" : `scale(${sc.toFixed(4)})`;
      d.clearBtn.style.pointerEvents = op > 0.5 ? "auto" : "none";
    }
  };

  useLayoutEffect(() => {
    const r = rt.current;
    r.expanded = expanded;
    r.visualExpanded = isVisualExpanded;
    r.query = query;
    r.disabled = disabled;
    r.isValCtrl = isValCtrl;
    r.isExpCtrl = isExpCtrl;
    r.defaultExpanded = defaultExpanded;
    r.onChange = onChange;
    r.onExpandedChange = onExpandedChange;
    r.onSubmit = onSubmit;
  });

  useEffect(() => {
    if (disabled) { setHovered(false); setFocused(false); setPreviewExpanded(false); }
  }, [disabled]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { rt.current.reduced = mq.matches; };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const st = sp.current;
      if (rt.current.reduced) {
        for (const a of [st.progress, st.scale, st.clearP]) { a.p = a.t; a.v = 0; }
        paintVisuals();
        lastTs = 0;
        return;
      }
      const d1 = stepAxis(st.progress, SP.open, dt, 0.002, 0.01);
      const d2 = stepAxis(st.scale, SP.scale, dt, 0.001, 0.01);
      const d3 = stepAxis(st.clearP, SP.clear, dt, 0.003, 0.015);
      paintVisuals();
      if (!(d1 && d2 && d3)) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
    };
    const r = rt.current;
    r.wake = () => {
      if (!rafId) { lastTs = performance.now(); rafId = window.requestAnimationFrame(tick); }
    };
    return () => { r.wake = () => {}; if (rafId) window.cancelAnimationFrame(rafId); };
  }, []);

  useLayoutEffect(() => {
    const host = dom.current.host;
    if (!host) return;
    const sync = () => {
      if (host.clientWidth > 0) rt.current.expandedW = clamp(Math.min(expandedWidth, host.clientWidth), SIZE + 80, expandedWidth);
      paintVisuals();
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    return () => ro.disconnect();
  }, [expandedWidth]);

  useEffect(() => {
    sp.current.progress.t = isVisualExpanded ? 1 : 0;
    sp.current.clearP.t = isVisualExpanded && query.length > 0 ? 1 : 0;
    rt.current.wake();
  }, [isVisualExpanded, query]);

  useEffect(() => {
    if (expanded && rt.current.shouldFocus) {
      rt.current.shouldFocus = false;
      dom.current.input?.focus({ preventScroll: true });
    }
  }, [expanded]);

  const setExpandedState = (next: boolean, focusInput = false) => {
    rt.current.shouldFocus = next && focusInput;
    if (!next) setPreviewExpanded(false);
    if (!rt.current.isExpCtrl) setInternalExpanded(next);
    if (rt.current.expanded !== next) rt.current.onExpandedChange?.(next);
    setLiveStatus(next ? "Search opened" : "Search closed");
  };

  const setQueryState = (next: string) => {
    if (!rt.current.isValCtrl) setInternalValue(next);
    rt.current.onChange?.(next);
  };

  const handleOpen = () => {
    if (rt.current.disabled) return;
    setPreviewExpanded(false);
    setExpandedState(true, true);
    if (rt.current.expanded) dom.current.input?.focus({ preventScroll: true });
    sp.current.scale.t = 1;
    sp.current.scale.v = 1.6;
    rt.current.wake();
  };

  useImperativeHandle(ref, () => ({
    previewOpen: () => setPreviewExpanded(true),
    setPreviewQuery: (text) => setQueryState(text),
    clearQuery: () => setQueryState(""),
    previewClose: () => setPreviewExpanded(false),
    reset: () => {
      setPreviewExpanded(false);
      setFocused(false);
      setQueryState("");
      if (!rt.current.isExpCtrl) setInternalExpanded(rt.current.defaultExpanded);
    },
  }), []);

  const surfaceCls = disabled
    ? "pointer-events-none bg-[#EFEFEF] dark:bg-[#222222]"
    : focused || previewExpanded
      ? "bg-[#EFEFEF] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.14)] dark:bg-[#242424] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
      : isVisualExpanded
        ? "bg-[#EFEFEF] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
        : hovered
          ? "cursor-pointer bg-[#E5E5E5] dark:bg-[#2B2B2B]"
          : "cursor-pointer bg-[#EFEFEF] dark:bg-[#222222]";

  return (
    <div ref={(el) => { dom.current.host = el; }} className={`flex w-full items-center justify-center ${className}`}>
      <div
        ref={(el) => { dom.current.pill = el; }}
        data-testid="expandable-search"
        data-expanded={isVisualExpanded ? "true" : "false"}
        data-has-value={query.length > 0 ? "true" : "false"}
        onPointerEnter={() => { if (!rt.current.disabled) setHovered(true); }}
        onPointerLeave={() => setHovered(false)}
        onPointerDown={() => {
          if (rt.current.disabled || isVisualExpanded) return;
          sp.current.scale.t = 0.93;
          rt.current.wake();
        }}
        onPointerUp={() => { sp.current.scale.t = 1; rt.current.wake(); }}
        onPointerCancel={() => { sp.current.scale.t = 1; rt.current.wake(); }}
        onClick={() => { if (!rt.current.disabled && (!expanded || previewExpanded)) handleOpen(); }}
        className={`relative flex h-[40px] w-[40px] items-center overflow-hidden rounded-full transition-[background-color,box-shadow] duration-150 ease-out motion-reduce:transition-none ${surfaceCls}`}
      >
        <button
          ref={(el) => { dom.current.triggerBtn = el; }}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={isVisualExpanded}
          onPointerDown={(e) => { if (rt.current.expanded) e.preventDefault(); }}
          onClick={(e) => {
            e.stopPropagation();
            if (!expanded) handleOpen();
            else dom.current.input?.focus({ preventScroll: true });
          }}
          className={`inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent outline-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-black/35 dark:focus-visible:outline-white/45 motion-reduce:transition-none ${isVisualExpanded || hovered ? "text-[#111111] dark:text-[#FAFAFA]" : "text-[#303030] dark:text-[#E6E6E6]"}`}
        >
          <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="6.25" stroke="currentColor" strokeWidth="1.9" />
            <path d="M15.8 15.8L20 20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </button>

        <div ref={(el) => { dom.current.inputWrap = el; }} className="flex min-w-0 flex-1 items-center pr-[9px] opacity-0">
          {previewExpanded && !expanded ? (
            <span aria-hidden="true" className={`min-w-0 flex-1 truncate text-[13.5px] leading-none tracking-[-0.01em] ${query.length > 0 ? "text-[#141414] dark:text-[#F2F2F2]" : "text-[#8A8A8A] dark:text-[#737373]"}`}>
              {query.length > 0 ? query : placeholder}
            </span>
          ) : (
            <input
              ref={(el) => { dom.current.input = el; }}
              type="text"
              tabIndex={expanded ? 0 : -1}
              disabled={disabled}
              aria-label={ariaLabel}
              value={query}
              placeholder={placeholder}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false);
                if (rt.current.query.trim().length === 0) setExpandedState(false, false);
              }}
              onChange={(e) => setQueryState(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  setQueryState("");
                  setExpandedState(false, false);
                  setFocused(false);
                  window.requestAnimationFrame(() => dom.current.triggerBtn?.focus({ preventScroll: true }));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  rt.current.onSubmit?.(rt.current.query.trim());
                }
              }}
              className="h-[40px] min-w-0 flex-1 bg-transparent text-[13.5px] leading-none font-normal tracking-[-0.01em] text-[#141414] outline-none placeholder:text-[#8A8A8A] dark:text-[#F2F2F2] dark:placeholder:text-[#737373]"
            />
          )}

          <button
            ref={(el) => { dom.current.clearBtn = el; }}
            type="button"
            tabIndex={expanded && query.length > 0 ? 0 : -1}
            aria-label="Clear search"
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onClick={(e) => {
              e.stopPropagation();
              setQueryState("");
              setLiveStatus("Search cleared");
              dom.current.input?.focus({ preventScroll: true });
            }}
            className="ml-[4px] inline-flex h-[22px] w-[22px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/[0.07] text-[#5E5E5E] opacity-0 outline-none transition-[background-color,color] duration-150 ease-out hover:bg-black/[0.14] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-black/35 dark:bg-white/[0.08] dark:text-[#BDBDBD] dark:hover:bg-white/[0.16] dark:hover:text-[#FAFAFA] dark:focus-visible:outline-white/45 motion-reduce:transition-none"
          >
            <svg viewBox="0 0 12 12" className="h-[9.5px] w-[9.5px]" fill="none" aria-hidden="true">
              <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{liveStatus}</span>
    </div>
  );
}
