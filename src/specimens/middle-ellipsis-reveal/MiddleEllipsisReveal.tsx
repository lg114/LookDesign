"use client";

import React, {
  forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState,
} from "react";

export interface MiddleEllipsisRevealHandle {
  previewExpanded: (expanded: boolean) => void;
  previewCopied: () => void;
  reset: () => void;
}

export interface MiddleEllipsisRevealProps {
  value?: string;
  headChars?: number;
  tailChars?: number;
  onCopy?: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_VALUE = "lookdesign-motion-spec-v4.fig";
const ZIP_K = 340, ZIP_DAMP = 2 * Math.sqrt(ZIP_K) * 0.78;
const SCALE_K = 520, SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.66;

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.readOnly = true;
    ta.style.cssText = "position:fixed;inset:0;opacity:0;pointer-events:none";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

export const MiddleEllipsisReveal = forwardRef<MiddleEllipsisRevealHandle, MiddleEllipsisRevealProps>(
  function MiddleEllipsisReveal({ value = DEFAULT_VALUE, headChars = 10, tailChars = 6, onCopy, disabled = false, className = "" }, ref) {
    const parts = useMemo(() => {
      if (value.length <= headChars + tailChars + 2) {
        return { head: value, middle: "", tailStem: "", tailExt: "", canTruncate: false };
      }
      const tail = value.slice(value.length - tailChars);
      const dotIdx = tail.lastIndexOf(".");
      return {
        head: value.slice(0, headChars),
        middle: value.slice(headChars, value.length - tailChars),
        tailStem: dotIdx > 0 ? tail.slice(0, dotIdx) : tail,
        tailExt: dotIdx > 0 ? tail.slice(dotIdx) : "",
        canTruncate: true,
      };
    }, [value, headChars, tailChars]);

    const [hovered, setHovered] = useState(false);
    const [pinned, setPinned] = useState(false);
    const [copied, setCopied] = useState(false);
    const [statusMsg, setStatusMsg] = useState("");
    const isExpanded = parts.canTruncate && (hovered || pinned || copied);

    const dom = useRef<{
      root: HTMLDivElement | null;
      button: HTMLButtonElement | null;
      ellipsisSlot: HTMLSpanElement | null;
      middleSlot: HTMLSpanElement | null;
      middleInner: HTMLSpanElement | null;
      ellipsisProbe: HTMLSpanElement | null;
      middleProbe: HTMLSpanElement | null;
    }>({ root: null, button: null, ellipsisSlot: null, middleSlot: null, middleInner: null, ellipsisProbe: null, middleProbe: null });

    const rt = useRef({
      expanded: isExpanded,
      reduced: false,
      ellipsisW: 24,
      middleW: 98,
      copyTimer: null as number | null,
      p: 0, vp: 0, s: 1, vs: 0,
      wake: () => {},
    });

    const clearCopyTimer = useCallback(() => {
      if (rt.current.copyTimer !== null) { window.clearTimeout(rt.current.copyTimer); rt.current.copyTimer = null; }
    }, []);
    useEffect(() => clearCopyTimer, [clearCopyTimer]);

    const measureProbes = useCallback(() => {
      const ew = dom.current.ellipsisProbe?.getBoundingClientRect().width ?? 0;
      if (ew > 0) rt.current.ellipsisW = Math.ceil(ew);
      const mw = dom.current.middleProbe?.getBoundingClientRect().width ?? 0;
      if (mw > 0) rt.current.middleW = Math.ceil(mw + 0.5);
    }, []);

    const applyFrame = useCallback(() => {
      const st = rt.current;
      const el = dom.current;
      const p = Math.max(0, Math.min(1.06, st.p));
      const c = Math.max(0, Math.min(1, p));

      if (el.ellipsisSlot) {
        const ep = Math.max(0, 1 - c * 1.35);
        el.ellipsisSlot.style.width = `${Math.max(0, st.ellipsisW * (1 - c)).toFixed(2)}px`;
        el.ellipsisSlot.style.opacity = ep.toFixed(3);
        el.ellipsisSlot.style.transform = ep > 0.995 ? "none" : `scale(${(0.72 + ep * 0.28).toFixed(4)})`;
      }
      if (el.middleSlot) el.middleSlot.style.width = `${Math.max(0, st.middleW * p).toFixed(2)}px`;
      if (el.middleInner) {
        const mp = Math.max(0, Math.min(1, (c - 0.14) / 0.72));
        el.middleInner.style.opacity = mp.toFixed(3);
        el.middleInner.style.transform = mp > 0.995 ? "none" : `scale(${(0.92 + mp * 0.08).toFixed(4)})`;
      }
      if (el.button) {
        el.button.style.transform = Math.abs(st.s - 1) < 0.0006 ? "none" : `scale(${st.s.toFixed(4)})`;
      }
    }, []);

    const snapAll = useCallback(() => {
      measureProbes();
      rt.current.p = rt.current.expanded ? 1 : 0;
      rt.current.vp = 0; rt.current.s = 1; rt.current.vs = 0;
      applyFrame();
    }, [measureProbes, applyFrame]);

    useEffect(() => {
      if (typeof window === "undefined") return;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => { rt.current.reduced = mq.matches; if (mq.matches) snapAll(); };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapAll]);

    useEffect(() => {
      const node = dom.current.root;
      let active = true;
      document.fonts?.ready.then(() => { if (active) { measureProbes(); applyFrame(); } });
      if (!node || typeof ResizeObserver === "undefined") return () => { active = false; };
      const ro = new ResizeObserver(() => {
        if (node.getBoundingClientRect().width <= 0) return;
        measureProbes(); applyFrame();
      });
      ro.observe(node);
      return () => { active = false; ro.disconnect(); };
    }, [measureProbes, applyFrame]);

    useLayoutEffect(() => {
      rt.current.expanded = isExpanded;
      measureProbes();
      if (rt.current.reduced) snapAll();
      else rt.current.wake();
    }, [isExpanded, value, measureProbes, snapAll]);

    useLayoutEffect(() => { snapAll(); }, [snapAll]);

    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = rt.current;
        if (st.reduced) { snapAll(); lastTs = 0; return; }

        const targetP = st.expanded ? 1 : 0;
        st.vp += ((targetP - st.p) * ZIP_K - st.vp * ZIP_DAMP) * dt;
        st.p += st.vp * dt;
        st.vs += ((1 - st.s) * SCALE_K - st.vs * SCALE_DAMP) * dt;
        st.s += st.vs * dt;

        const settled = Math.abs(targetP - st.p) < 0.0018 && Math.abs(st.vp) < 0.005 && Math.abs(1 - st.s) < 0.0008 && Math.abs(st.vs) < 0.005;
        if (settled) { st.p = targetP; st.vp = 0; st.s = 1; st.vs = 0; }
        applyFrame();
        if (!settled) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      const r = rt.current;
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll]);

    useEffect(() => {
      if (!pinned) return;
      const onDocPointerDown = (e: PointerEvent) => {
        if (dom.current.root && !dom.current.root.contains(e.target as Node)) { setPinned(false); setHovered(false); }
      };
      document.addEventListener("pointerdown", onDocPointerDown);
      return () => document.removeEventListener("pointerdown", onDocPointerDown);
    }, [pinned]);

    const flashCopied = useCallback(() => {
      setCopied(true);
      setStatusMsg(`Copied ${value}`);
      clearCopyTimer();
      rt.current.copyTimer = window.setTimeout(() => { rt.current.copyTimer = null; setCopied(false); }, 1350);
    }, [value, clearCopyTimer]);

    const handleClick = useCallback(async (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if ((e.nativeEvent as PointerEvent).pointerType === "touch" && !pinned) { setPinned(true); return; }
      if (!rt.current.reduced) { rt.current.s = 0.96; rt.current.vs = -1.2; rt.current.wake(); }
      await copyToClipboard(value);
      onCopy?.(value);
      flashCopied();
    }, [disabled, pinned, value, onCopy, flashCopied]);

    useImperativeHandle(ref, () => ({
      previewExpanded: (next) => { setPinned(false); setHovered(next); },
      previewCopied: () => {
        if (!rt.current.reduced) { rt.current.s = 0.965; rt.current.vs = -0.9; rt.current.wake(); }
        flashCopied();
      },
      reset: () => { clearCopyTimer(); setCopied(false); setPinned(false); setHovered(false); },
    }), [clearCopyTimer, flashCopied]);

    return (
      <div ref={(el) => { dom.current.root = el; }} className={`relative flex w-full items-center justify-center select-none ${className}`}>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{statusMsg}</span>

        <div aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center font-mono text-[12.5px] leading-none tracking-[-0.015em] whitespace-nowrap">
          <span ref={(el) => { dom.current.ellipsisProbe = el; }} className="inline-flex items-center px-[3px]">
            <span className="inline-flex h-[18px] items-center rounded-[5px] px-[5px] text-[11px] font-medium">···</span>
          </span>
          <span ref={(el) => { dom.current.middleProbe = el; }} className="inline-block">{parts.middle}</span>
        </div>

        <button
          ref={(el) => { dom.current.button = el; }}
          type="button"
          disabled={disabled}
          aria-expanded={isExpanded}
          aria-label={copied ? `Copied ${value}` : `${value} — click to copy`}
          onPointerEnter={(e) => { if (!disabled && e.pointerType !== "touch") setHovered(true); }}
          onPointerLeave={() => { if (!disabled) setHovered(false); }}
          onFocus={() => { if (!disabled) setHovered(true); }}
          onBlur={() => setHovered(false)}
          onKeyDown={(e) => { if (e.key === "Escape") { setPinned(false); setHovered(false); e.currentTarget.blur(); } }}
          onClick={(e) => void handleClick(e)}
          className={`group/file relative inline-flex h-[38px] max-w-full cursor-pointer items-center gap-2 overflow-hidden rounded-[12px] px-3.5 font-mono text-[12.5px] leading-none tracking-[-0.015em] whitespace-nowrap transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
            isExpanded
              ? "bg-[#FFFFFF] ring-1 ring-black/[0.08] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.07)] dark:bg-[#262626] dark:ring-0 dark:shadow-none"
              : "bg-[#F3F3F3] ring-1 ring-inset ring-black/[0.06] dark:bg-[#1F1F1F] dark:ring-0"
          }`}
        >
          <span className="relative inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center">
            <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`absolute h-[14px] w-[14px] text-[#737373] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8A8A8A] ${copied ? "scale-50 opacity-0" : "scale-100 opacity-100"}`}>
              <path d="M9.2 2H4.6A1.3 1.3 0 0 0 3.3 3.3v9.4A1.3 1.3 0 0 0 4.6 14h6.8a1.3 1.3 0 0 0 1.3-1.3V5.5L9.2 2ZM9 2.2V5.7h3.5" />
            </svg>
            <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`absolute h-[14px] w-[14px] text-[#16A34A] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#4ADE80] ${copied ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}>
              <path d="m3.5 8.4 3 3 6-6.2" />
            </svg>
          </span>

          <span className="inline-flex min-w-0 items-center">
            <span className="font-medium text-[#141414] dark:text-[#FAFAFA]">{parts.head}</span>
            {parts.canTruncate ? (
              <>
                <span ref={(el) => { dom.current.ellipsisSlot = el; }} aria-hidden="true" className="inline-flex items-center justify-center overflow-hidden" style={{ width: `${rt.current.ellipsisW}px` }}>
                  <span className="mx-[3px] inline-flex h-[18px] items-center rounded-[5px] bg-black/[0.06] px-[5px] text-[11px] leading-none font-medium text-[#6E6E6E] dark:bg-white/[0.08] dark:text-[#8E8E8E]">···</span>
                </span>
                <span ref={(el) => { dom.current.middleSlot = el; }} className="inline-flex items-center justify-center overflow-hidden" style={{ width: "0px" }}>
                  <span ref={(el) => { dom.current.middleInner = el; }} className="inline-block text-[#525252] dark:text-[#B5B5B5]" style={{ opacity: 0 }}>{parts.middle}</span>
                </span>
              </>
            ) : null}
            <span className="font-medium text-[#141414] dark:text-[#FAFAFA]">{parts.tailStem}</span>
            {parts.tailExt ? <span className="text-[#6E6E6E] dark:text-[#8A8A8A]">{parts.tailExt}</span> : null}
          </span>
        </button>
      </div>
    );
  }
);
