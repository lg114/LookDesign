"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface FootnoteItem {
  id: string;
  number: string;
  title: string;
  body: string;
  source: string;
  maxWidth: number;
}

export interface InlineFootnotePeekHandle {
  previewIndex: (index: number | null) => void;
  reset: () => void;
}

export interface InlineFootnotePeekProps {
  footnotes?: [FootnoteItem, FootnoteItem];
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_FOOTNOTES: [FootnoteItem, FootnoteItem] = [
  { id: "mass", number: "01", title: "Spring Dynamics", body: "Second-order velocity preserves natural momentum across rapid reversals.", source: "Fluid Interfaces · 2018", maxWidth: 234 },
  { id: "interruptible", number: "02", title: "Interruptible State", body: "Re-targeting mid-flight avoids abrupt snaps and keeps gestures alive.", source: "Motion Spec · § 3.2", maxWidth: 214 },
];

const FLIGHT_K = 440, FLIGHT_DAMP = 2 * Math.sqrt(FLIGHT_K) * 0.8;
const VIS_K = 500, VIS_DAMP = 2 * Math.sqrt(VIS_K) * 0.78;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

interface CardTarget { x: number; y: number; w: number; h: number; caretX: number; placement: "above" | "below"; }

export const InlineFootnotePeek = forwardRef<InlineFootnotePeekHandle, InlineFootnotePeekProps>(
  function InlineFootnotePeek({ footnotes = DEFAULT_FOOTNOTES, disabled = false, className = "" }, ref) {
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
    const [displayedIdx, setDisplayedIdx] = useState(0);
    const [slideDir, setSlideDir] = useState<1 | -1>(1);
    const [reducedMotion, setReducedMotion] = useState(false);

    const activeIdx = hoveredIdx ?? pinnedIdx;

    const domRef = useRef({
      stage: null as HTMLDivElement | null,
      triggers: [null, null] as Array<HTMLButtonElement | null>,
      card: null as HTMLDivElement | null,
      caret: null as HTMLSpanElement | null,
      probes: [null, null] as Array<HTMLDivElement | null>,
    });

    const stateRef = useRef({
      activeIdx: activeIdx as number | null,
      prevIdx: null as number | null,
      closeTimer: null as number | null,
      reduced: false,
      target: null as CardTarget | null,
      wake: () => {},
    });

    const spRef = useRef({
      x: 0, vx: 0, y: 0, vy: 0, w: 224, vw: 0, h: 88, vh: 0,
      caretX: 0, vCaretX: 0, vis: 0, vVis: 0, snapped: false,
    });

    const clearCloseTimer = useCallback(() => {
      if (stateRef.current.closeTimer !== null) {
        window.clearTimeout(stateRef.current.closeTimer);
        stateRef.current.closeTimer = null;
      }
    }, []);
    useEffect(() => clearCloseTimer, [clearCloseTimer]);

    const computeTarget = useCallback((idx: number | null): CardTarget | null => {
      const d = domRef.current;
      if (!d.stage || idx === null) return null;
      const trigger = d.triggers[idx], probe = d.probes[idx];
      if (!trigger || !probe) return null;
      const sr = d.stage.getBoundingClientRect();
      const tr = trigger.getBoundingClientRect();
      const pr = probe.getBoundingClientRect();
      if (sr.width <= 0 || tr.width <= 0 || pr.width <= 0 || pr.height <= 0) return null;

      const w = Math.min(Math.ceil(pr.width), Math.max(160, sr.width - 8));
      const h = Math.ceil(pr.height);
      const rawCenterX = tr.left + tr.width / 2 - sr.left;
      const x = clamp(rawCenterX, w / 2 + 4, sr.width - w / 2 - 4);
      const caretX = clamp(rawCenterX, x - w / 2 + 16, x + w / 2 - 16);
      const spaceAbove = tr.top - sr.top;
      const placement: "above" | "below" = spaceAbove >= h + 12 ? "above" : "below";
      const y = placement === "above" ? Math.max(4, spaceAbove - h - 10) : Math.min(sr.height - h - 4, tr.bottom - sr.top + 10);
      return { x, y, w, h, caretX, placement };
    }, []);

    const applyFrame = useCallback(() => {
      const st = spRef.current;
      const { card, caret } = domRef.current;
      const p = clamp(st.vis, 0, 1.08);
      const op = clamp(p, 0, 1);
      const placement = stateRef.current.target?.placement ?? "above";
      const liftY = (1 - p) * (placement === "above" ? 7 : -7);

      if (card) {
        card.style.opacity = op.toFixed(3);
        card.style.width = `${Math.max(120, st.w).toFixed(2)}px`;
        card.style.height = `${Math.max(48, st.h).toFixed(2)}px`;
        card.style.transform = `translate(${st.x.toFixed(2)}px, ${(st.y + liftY).toFixed(2)}px) translate(-50%, 0px) scale(${(0.92 + p * 0.08).toFixed(4)})`;
        card.style.pointerEvents = op > 0.25 ? "auto" : "none";
      }
      if (caret) {
        const caretY = placement === "above" ? st.y + st.h - 4 : st.y - 3;
        caret.style.opacity = op.toFixed(3);
        caret.style.transform = `translate(${st.caretX.toFixed(2)}px, ${(caretY + liftY).toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
      }
    }, []);

    const snapVisual = useCallback(() => {
      const st = spRef.current;
      const idx = stateRef.current.activeIdx;
      const t = computeTarget(idx);
      if (idx !== null && t) {
        stateRef.current.target = t;
        Object.assign(st, { x: t.x, vx: 0, y: t.y, vy: 0, w: t.w, vw: 0, h: t.h, vh: 0, caretX: t.caretX, vCaretX: 0, vis: 1, vVis: 0, snapped: true });
      } else {
        st.vis = 0; st.vVis = 0; st.snapped = false;
      }
      applyFrame();
    }, [computeTarget, applyFrame]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => { stateRef.current.reduced = mq.matches; setReducedMotion(mq.matches); if (mq.matches) snapVisual(); };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [snapVisual]);

    useEffect(() => {
      const stage = domRef.current.stage;
      if (!stage || typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(() => {
        if (stage.getBoundingClientRect().width <= 0 || stateRef.current.activeIdx === null) return;
        const next = computeTarget(stateRef.current.activeIdx);
        if (next) { stateRef.current.target = next; stateRef.current.wake(); }
      });
      ro.observe(stage);
      return () => ro.disconnect();
    }, [computeTarget]);

    useLayoutEffect(() => {
      const s = stateRef.current;
      s.activeIdx = activeIdx;
      if (activeIdx !== null) {
        if (s.prevIdx !== null && s.prevIdx !== activeIdx) setSlideDir(activeIdx > s.prevIdx ? 1 : -1);
        s.prevIdx = activeIdx;
        setDisplayedIdx(activeIdx);
        const next = computeTarget(activeIdx);
        if (next) s.target = next;
      } else s.prevIdx = null;
      if (s.reduced) snapVisual();
      else s.wake();
    }, [activeIdx, computeTarget, snapVisual]);

    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = spRef.current;
        const s = stateRef.current;
        if (s.reduced) { snapVisual(); lastTs = 0; return; }

        const t = s.target;
        const visTarget = s.activeIdx !== null && t ? 1 : 0;
        st.vVis += ((visTarget - st.vis) * VIS_K - st.vVis * VIS_DAMP) * dt;
        st.vis += st.vVis * dt;

        const tx = t ? t.x : st.x, ty = t ? t.y : st.y, tw = t ? t.w : st.w, th = t ? t.h : st.h, tc = t ? t.caretX : st.caretX;

        if (visTarget === 1 && !st.snapped) {
          Object.assign(st, { x: tx, vx: 0, y: ty, vy: 0, w: tw, vw: 0, h: th, vh: 0, caretX: tc, vCaretX: 0, snapped: true });
        } else if (t) {
          st.vx += ((tx - st.x) * FLIGHT_K - st.vx * FLIGHT_DAMP) * dt; st.x += st.vx * dt;
          st.vy += ((ty - st.y) * FLIGHT_K - st.vy * FLIGHT_DAMP) * dt; st.y += st.vy * dt;
          st.vw += ((tw - st.w) * FLIGHT_K - st.vw * FLIGHT_DAMP) * dt; st.w += st.vw * dt;
          st.vh += ((th - st.h) * FLIGHT_K - st.vh * FLIGHT_DAMP) * dt; st.h += st.vh * dt;
          st.vCaretX += ((tc - st.caretX) * FLIGHT_K - st.vCaretX * FLIGHT_DAMP) * dt; st.caretX += st.vCaretX * dt;
        }

        if (visTarget === 0 && st.vis <= 0.015 && Math.abs(st.vVis) < 0.04) {
          st.vis = 0; st.vVis = 0; st.snapped = false;
        }

        const settled =
          Math.abs(visTarget - st.vis) < 0.002 && Math.abs(st.vVis) < 0.005 &&
          Math.abs(tx - st.x) < 0.05 && Math.abs(st.vx) < 0.15 &&
          Math.abs(ty - st.y) < 0.05 && Math.abs(st.vy) < 0.15 &&
          Math.abs(tw - st.w) < 0.08 && Math.abs(st.vw) < 0.2 &&
          Math.abs(th - st.h) < 0.08 && Math.abs(st.vh) < 0.2 &&
          Math.abs(tc - st.caretX) < 0.05 && Math.abs(st.vCaretX) < 0.15;

        if (settled) {
          st.vis = visTarget; st.vVis = 0;
          if (visTarget === 1 && t) Object.assign(st, { x: tx, vx: 0, y: ty, vy: 0, w: tw, vw: 0, h: th, vh: 0, caretX: tc, vCaretX: 0 });
          else st.snapped = false;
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
    }, [applyFrame, snapVisual]);

    useEffect(() => {
      if (pinnedIdx === null) return;
      const onDocDown = (e: PointerEvent) => {
        if (domRef.current.stage && !domRef.current.stage.contains(e.target as Node)) { setPinnedIdx(null); setHoveredIdx(null); }
      };
      const onKey = (e: KeyboardEvent) => {
        const el = e.target as HTMLElement | null;
        if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
        if (e.key === "Escape") { setPinnedIdx(null); setHoveredIdx(null); }
      };
      document.addEventListener("pointerdown", onDocDown);
      window.addEventListener("keydown", onKey);
      return () => { document.removeEventListener("pointerdown", onDocDown); window.removeEventListener("keydown", onKey); };
    }, [pinnedIdx]);

    const scheduleClose = useCallback(() => {
      clearCloseTimer();
      stateRef.current.closeTimer = window.setTimeout(() => { stateRef.current.closeTimer = null; setHoveredIdx(null); }, 140);
    }, [clearCloseTimer]);

    const openHover = useCallback((idx: number) => {
      if (disabled) return;
      clearCloseTimer();
      setHoveredIdx(idx);
    }, [disabled, clearCloseTimer]);

    useImperativeHandle(
      ref,
      () => ({
        previewIndex: (index) => { clearCloseTimer(); setPinnedIdx(null); setHoveredIdx(index === null ? null : clamp(index, 0, footnotes.length - 1)); },
        reset: () => { clearCloseTimer(); setPinnedIdx(null); setHoveredIdx(null); },
      }),
      [clearCloseTimer, footnotes.length]
    );

    const renderCard = (note: FootnoteItem) => (
      <div className="flex flex-col gap-1 px-3 py-2.5 text-left">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] leading-none font-medium text-[#737373] tabular-nums dark:text-[#8A8A8A]">{note.number}</span>
          <span className="text-[11.5px] leading-none font-semibold tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]">{note.title}</span>
        </div>
        <p className="text-[11.5px] leading-[1.45] font-normal text-[#4A4A4A] dark:text-[#BDBDBD]">{note.body}</p>
        <div className="pt-0.5 text-[10px] leading-none font-medium text-[#767676] dark:text-[#787878]">{note.source}</div>
      </div>
    );

    const renderCitation = (idx: 0 | 1, label: string) => {
      const note = footnotes[idx];
      const isActive = activeIdx === idx;
      return (
        <>
          <span
            onPointerEnter={(e) => { if (e.pointerType !== "touch") openHover(idx); }}
            onPointerLeave={scheduleClose}
            className={`relative inline transition-colors duration-150 ${isActive ? "text-[#111111] dark:text-[#FFFFFF]" : ""}`}
          >
            {label}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute right-0 -bottom-[1px] left-0 h-[1px] origin-left bg-[#141414]/45 dark:bg-[#FAFAFA]/45 ${reducedMotion ? "" : "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"}`}
              style={{ transform: isActive ? "scaleX(1)" : "scaleX(0)" }}
            />
          </span>
          <button
            ref={(el) => { domRef.current.triggers[idx] = el; }}
            type="button"
            disabled={disabled}
            aria-label={`Footnote ${idx + 1}: ${note.title}`}
            aria-expanded={isActive}
            aria-pressed={pinnedIdx === idx}
            onPointerEnter={(e) => { if (e.pointerType !== "touch") openHover(idx); }}
            onPointerLeave={scheduleClose}
            onFocus={() => openHover(idx)}
            onBlur={(e) => { if (!domRef.current.stage?.contains(e.relatedTarget as Node | null)) setHoveredIdx(null); }}
            onClick={() => { if (!disabled) { clearCloseTimer(); setPinnedIdx((p) => (p === idx ? null : idx)); setHoveredIdx(null); } }}
            className={`relative -top-[5px] mr-[1px] ml-[3px] inline-flex h-[16px] w-[16px] cursor-pointer items-center justify-center rounded-full align-baseline text-[9.5px] leading-none font-semibold tabular-nums transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.88] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
              isActive
                ? "scale-[1.12] bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
                : "bg-black/[0.075] text-[#575757] [@media(hover:hover)]:hover:bg-black/[0.13] [@media(hover:hover)]:hover:text-[#141414] dark:bg-white/[0.11] dark:text-[#BDBDBD] dark:[@media(hover:hover)]:hover:bg-white/[0.18] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
            }`}
          >
            {idx + 1}
          </button>
        </>
      );
    };

    const activeNote = footnotes[displayedIdx] ?? footnotes[0];

    return (
      <div ref={(el) => { domRef.current.stage = el; }} className={`relative flex h-full w-full max-w-[306px] items-center justify-center select-none ${className}`}>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {activeIdx !== null ? `${footnotes[activeIdx].title}: ${footnotes[activeIdx].body}` : ""}
        </span>

        {footnotes.map((note, idx) => (
          <div key={`probe-${note.id}`} ref={(el) => { domRef.current.probes[idx] = el; }} aria-hidden="true" style={{ width: `${note.maxWidth}px` }} className="pointer-events-none invisible absolute top-0 left-0">
            {renderCard(note)}
          </div>
        ))}

        <span ref={(el) => { domRef.current.caret = el; }} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-20 h-[7px] w-[7px] rounded-[1.5px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#222222] dark:ring-0" style={{ opacity: 0 }} />

        <div
          ref={(el) => { domRef.current.card = el; }}
          role="tooltip"
          aria-hidden={activeIdx === null}
          onPointerEnter={clearCloseTimer}
          onPointerLeave={scheduleClose}
          className="absolute top-0 left-0 z-20 overflow-hidden rounded-[13px] bg-[#FFFFFF] ring-1 ring-black/[0.06] shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09)] dark:bg-[#222222] dark:ring-0 dark:shadow-none"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <div
            key={activeNote.id}
            style={
              reducedMotion
                ? { width: `${activeNote.maxWidth}px` }
                : { width: `${activeNote.maxWidth}px`, animation: `ld-fn-slide-${slideDir > 0 ? "r" : "l"} 175ms cubic-bezier(0.22, 1, 0.36, 1) both` }
            }
          >
            {renderCard(activeNote)}
          </div>
        </div>

        <p className="w-full text-left text-[15px] leading-[1.72] font-normal tracking-[-0.015em] text-[#2C2C2C] dark:text-[#D4D4D4]">
          Good motion obeys {renderCitation(0, "physical mass")} rather than fixed curves, letting every interaction {renderCitation(1, "stay interruptible")} from the first frame.
        </p>

        <style>{`@keyframes ld-fn-slide-r{from{opacity:0;transform:translate(6px,0)}to{opacity:1;transform:translate(0,0)}}@keyframes ld-fn-slide-l{from{opacity:0;transform:translate(-6px,0)}to{opacity:1;transform:translate(0,0)}}`}</style>
      </div>
    );
  }
);
