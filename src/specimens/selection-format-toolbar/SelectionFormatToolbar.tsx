"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";

export type FormatKey = "bold" | "italic" | "strike" | "highlight";

export interface WordFormat {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  highlight: boolean;
}

export interface SelectionRange {
  start: number;
  end: number;
}

export interface SelectionFormatToolbarHandle {
  previewSelect: (range: SelectionRange | null) => void;
  previewToggle: (key: FormatKey) => void;
  reset: () => void;
}

export interface SelectionFormatToolbarProps {
  text?: string;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_TEXT = "Good interfaces stay quiet until you reach for them, then respond with immediate clarity.";
const EMPTY_FORMAT: WordFormat = { bold: false, italic: false, strike: false, highlight: false };
const POS_K = 470;
const POS_DAMP = 2 * Math.sqrt(POS_K) * 0.8;
const VIS_K = 520;
const VIS_DAMP = 2 * Math.sqrt(VIS_K) * 0.78;

const TOOLBAR_ACTIONS: ReadonlyArray<{ key: FormatKey; label: string; shortcut: string; icon: React.ReactNode }> = [
  { key: "bold", label: "Bold", shortcut: "⌘B", icon: <span className="text-[12.5px] leading-none font-bold tracking-[-0.02em]" aria-hidden="true">B</span> },
  { key: "italic", label: "Italic", shortcut: "⌘I", icon: <span className="font-serif text-[13.5px] leading-none italic" aria-hidden="true">I</span> },
  { key: "strike", label: "Strikethrough", shortcut: "⌘⇧X", icon: <span className="text-[12px] leading-none font-medium line-through" aria-hidden="true">S</span> },
  {
    key: "highlight",
    label: "Highlight",
    shortcut: "⌘⇧H",
    icon: (
      <svg viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m9.5 3.2 3.3 3.3-5.9 5.9H3.6V9.1l5.9-5.9Z" />
        <path d="M2.5 14h11" />
      </svg>
    ),
  },
];

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function stepSpring(v: number, vel: number, target: number, k: number, c: number, dt: number): [number, number] {
  const nextVel = vel + ((target - v) * k - vel * c) * dt;
  return [v + nextVel * dt, nextVel];
}

export const SelectionFormatToolbar = forwardRef<SelectionFormatToolbarHandle, SelectionFormatToolbarProps>(
  function SelectionFormatToolbar({ text = DEFAULT_TEXT, disabled = false, className = "" }, ref) {
    const words = useMemo(() => text.trim().split(/\s+/), [text]);
    const [formats, setFormats] = useState<WordFormat[]>(() => words.map(() => ({ ...EMPTY_FORMAT })));
    const [selection, setSelection] = useState<SelectionRange | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [lastApplied, setLastApplied] = useState("");
    const [reducedMotion, setReducedMotion] = useState(false);

    const domRef = useRef({
      stage: null as HTMLDivElement | null,
      words: [] as Array<HTMLSpanElement | null>,
      toolbar: null as HTMLDivElement | null,
      caret: null as HTMLSpanElement | null,
    });

    const stateRef = useRef({
      dragAnchor: null as number | null,
      dragging: false,
      selection: null as SelectionRange | null,
      reduced: false,
      anchor: null as { x: number; y: number; caretX: number; placement: "above" | "below" } | null,
      wake: () => {},
    });

    const springsRef = useRef({ x: 0, vx: 0, y: 0, vy: 0, caretX: 0, vCaretX: 0, vis: 0, vVis: 0, snapped: false });

    useEffect(() => {
      setFormats(words.map(() => ({ ...EMPTY_FORMAT })));
      setSelection(null);
    }, [words]);

    const computeAnchorForRange = useCallback((range: SelectionRange | null) => {
      const { stage, toolbar, words: wordEls } = domRef.current;
      if (!stage || !toolbar || !range) return null;
      const stageRect = stage.getBoundingClientRect();
      if (stageRect.width <= 0 || stageRect.height <= 0) return null;

      const barRect = toolbar.getBoundingClientRect();
      const barW = barRect.width > 0 ? barRect.width : 176;
      const barH = barRect.height > 0 ? barRect.height : 34;
      const lo = Math.max(0, Math.min(range.start, range.end));
      const hi = Math.min(wordEls.length - 1, Math.max(range.start, range.end));

      let minTop = Infinity;
      const rects: DOMRect[] = [];
      for (let i = lo; i <= hi; i++) {
        const r = wordEls[i]?.getBoundingClientRect();
        if (!r || r.width <= 0) continue;
        rects.push(r);
        if (r.top < minTop) minTop = r.top;
      }
      if (rects.length === 0) return null;

      let firstLeft = Infinity, firstRight = -Infinity, maxBottom = -Infinity;
      for (const r of rects) {
        if (r.bottom > maxBottom) maxBottom = r.bottom;
        if (Math.abs(r.top - minTop) <= 8) {
          if (r.left < firstLeft) firstLeft = r.left;
          if (r.right > firstRight) firstRight = r.right;
        }
      }

      const rawCenterX = (firstLeft + firstRight) / 2 - stageRect.left;
      const clampedX = clamp(rawCenterX, barW / 2 + 4, stageRect.width - barW / 2 - 4);
      const caretX = clamp(rawCenterX, clampedX - barW / 2 + 13, clampedX + barW / 2 - 13);
      const spaceAbove = minTop - stageRect.top;
      const placement: "above" | "below" = spaceAbove >= barH + 10 ? "above" : "below";
      const y = placement === "above"
        ? Math.max(4, spaceAbove - barH - 10)
        : Math.min(stageRect.height - barH - 4, maxBottom - stageRect.top + 10);

      return { x: clampedX, y, caretX, placement };
    }, []);

    const applyFrame = useCallback(() => {
      const sp = springsRef.current;
      const { toolbar, caret } = domRef.current;
      const p = clamp(sp.vis, 0, 1.08);
      const op = clamp(p, 0, 1);
      const placement = stateRef.current.anchor?.placement ?? "above";
      const liftY = (1 - p) * (placement === "above" ? 7 : -7);

      if (toolbar) {
        toolbar.style.opacity = op.toFixed(3);
        toolbar.style.transform = `translate(${sp.x.toFixed(2)}px, ${(sp.y + liftY).toFixed(2)}px) translate(-50%, 0px) scale(${(0.9 + p * 0.1).toFixed(4)})`;
        toolbar.style.pointerEvents = op > 0.25 ? "auto" : "none";
      }
      if (caret) {
        const caretY = placement === "above" ? sp.y + 30 : sp.y - 3;
        caret.style.opacity = op.toFixed(3);
        caret.style.transform = `translate(${sp.caretX.toFixed(2)}px, ${(caretY + liftY).toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
      }
    }, []);

    const snapVisual = useCallback(() => {
      const sp = springsRef.current;
      const st = stateRef.current;
      if (st.selection !== null && !st.dragging && st.anchor) {
        sp.x = st.anchor.x; sp.vx = 0;
        sp.y = st.anchor.y; sp.vy = 0;
        sp.caretX = st.anchor.caretX; sp.vCaretX = 0;
        sp.vis = 1; sp.vVis = 0; sp.snapped = true;
      } else {
        sp.vis = 0; sp.vVis = 0; sp.snapped = false;
      }
      applyFrame();
    }, [applyFrame]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => {
        stateRef.current.reduced = mq.matches;
        setReducedMotion(mq.matches);
        if (mq.matches) snapVisual();
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapVisual]);

    useEffect(() => {
      const stage = domRef.current.stage;
      if (!stage || typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(() => {
        const r = stage.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || !stateRef.current.selection) return;
        const next = computeAnchorForRange(stateRef.current.selection);
        if (next) { stateRef.current.anchor = next; stateRef.current.wake(); }
      });
      ro.observe(stage);
      return () => ro.disconnect();
    }, [computeAnchorForRange]);

    useLayoutEffect(() => {
      stateRef.current.selection = selection;
      if (selection && !isDragging) {
        const next = computeAnchorForRange(selection);
        if (next) stateRef.current.anchor = next;
      }
      if (stateRef.current.reduced) snapVisual();
      else stateRef.current.wake();
    }, [selection, isDragging, formats, computeAnchorForRange, snapVisual]);

    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = stateRef.current;
        const sp = springsRef.current;

        if (st.reduced) { snapVisual(); lastTs = 0; return; }

        const anchor = st.anchor;
        const visTarget = st.selection !== null && !st.dragging && anchor ? 1 : 0;
        [sp.vis, sp.vVis] = stepSpring(sp.vis, sp.vVis, visTarget, VIS_K, VIS_DAMP, dt);

        const tx = anchor ? anchor.x : sp.x;
        const ty = anchor ? anchor.y : sp.y;
        const tc = anchor ? anchor.caretX : sp.caretX;

        if (visTarget === 1 && !sp.snapped) {
          sp.x = tx; sp.vx = 0; sp.y = ty; sp.vy = 0; sp.caretX = tc; sp.vCaretX = 0; sp.snapped = true;
        } else if (anchor) {
          [sp.x, sp.vx] = stepSpring(sp.x, sp.vx, tx, POS_K, POS_DAMP, dt);
          [sp.y, sp.vy] = stepSpring(sp.y, sp.vy, ty, POS_K, POS_DAMP, dt);
          [sp.caretX, sp.vCaretX] = stepSpring(sp.caretX, sp.vCaretX, tc, POS_K, POS_DAMP, dt);
        }

        if (visTarget === 0 && !st.dragging && sp.vis <= 0.015 && Math.abs(sp.vVis) < 0.04) {
          sp.vis = 0; sp.vVis = 0; sp.snapped = false;
        }

        const settled =
          Math.abs(visTarget - sp.vis) < 0.002 && Math.abs(sp.vVis) < 0.005 &&
          Math.abs(tx - sp.x) < 0.05 && Math.abs(sp.vx) < 0.15 &&
          Math.abs(ty - sp.y) < 0.05 && Math.abs(sp.vy) < 0.15 &&
          Math.abs(tc - sp.caretX) < 0.05 && Math.abs(sp.vCaretX) < 0.15;

        if (settled) {
          sp.vis = visTarget; sp.vVis = 0;
          if (visTarget === 1 && anchor) { sp.x = tx; sp.vx = 0; sp.y = ty; sp.vy = 0; sp.caretX = tc; sp.vCaretX = 0; }
          else sp.snapped = false;
        }

        applyFrame();
        if (!settled) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      const st = stateRef.current;
      st.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { st.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapVisual]);

    const findNearestWordIndex = useCallback((clientX: number, clientY: number): number | null => {
      let bestIdx: number | null = null;
      let bestScore = Infinity;
      const wordEls = domRef.current.words;
      for (let i = 0; i < wordEls.length; i++) {
        const r = wordEls[i]?.getBoundingClientRect();
        if (!r || r.width <= 0) continue;
        const dx = clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0;
        const dy = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
        const score = dx + dy * 4.5;
        if (score < bestScore) { bestScore = score; bestIdx = i; }
      }
      return bestIdx;
    }, []);

    const activeFormats = useMemo<WordFormat>(() => {
      if (!selection) return EMPTY_FORMAT;
      const lo = Math.min(selection.start, selection.end);
      const hi = Math.max(selection.start, selection.end);
      const res: WordFormat = { bold: true, italic: true, strike: true, highlight: true };
      for (let i = lo; i <= hi; i++) {
        const f = formats[i];
        if (!f) continue;
        if (!f.bold) res.bold = false;
        if (!f.italic) res.italic = false;
        if (!f.strike) res.strike = false;
        if (!f.highlight) res.highlight = false;
      }
      return res;
    }, [selection, formats]);

    const applyFormatToggle = useCallback((key: FormatKey) => {
      const curSel = stateRef.current.selection;
      if (!curSel) return;
      const lo = Math.min(curSel.start, curSel.end);
      const hi = Math.max(curSel.start, curSel.end);
      setFormats((prev) => {
        let allOn = true;
        for (let i = lo; i <= hi; i++) { if (!prev[i]?.[key]) { allOn = false; break; } }
        const nextVal = !allOn;
        setLastApplied(`${nextVal ? "Applied" : "Removed"} ${key}`);
        return prev.map((f, idx) => (idx >= lo && idx <= hi ? { ...f, [key]: nextVal } : f));
      });
    }, []);

    useEffect(() => {
      if (!selection) return;
      const onDocPointerDown = (e: PointerEvent) => {
        if (domRef.current.stage && !domRef.current.stage.contains(e.target as Node)) setSelection(null);
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (disabled || !stateRef.current.selection) return;
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
        if (e.key === "Escape") { setSelection(null); return; }
        if (!e.metaKey && !e.ctrlKey) return;
        const k = e.key.toLowerCase();
        const keyMap: FormatKey | null =
          k === "b" ? "bold" : k === "i" ? "italic" : e.shiftKey && k === "x" ? "strike" : e.shiftKey && k === "h" ? "highlight" : null;
        if (keyMap) { e.preventDefault(); applyFormatToggle(keyMap); }
      };
      document.addEventListener("pointerdown", onDocPointerDown);
      window.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onDocPointerDown);
        window.removeEventListener("keydown", onKeyDown);
      };
    }, [selection, disabled, applyFormatToggle]);

    const handleParagraphPointerDown = useCallback((e: React.PointerEvent<HTMLParagraphElement>) => {
      if (disabled || e.button !== 0) return;
      const idx = findNearestWordIndex(e.clientX, e.clientY);
      if (idx === null) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      stateRef.current.dragAnchor = idx;
      stateRef.current.dragging = true;
      setIsDragging(true);
      setSelection({ start: idx, end: idx });
    }, [disabled, findNearestWordIndex]);

    const handleParagraphPointerMove = useCallback((e: React.PointerEvent<HTMLParagraphElement>) => {
      const anchor = stateRef.current.dragAnchor;
      if (!stateRef.current.dragging || anchor === null) return;
      const idx = findNearestWordIndex(e.clientX, e.clientY);
      if (idx === null) return;
      const lo = Math.min(anchor, idx);
      const hi = Math.max(anchor, idx);
      setSelection((prev) => (prev && prev.start === lo && prev.end === hi ? prev : { start: lo, end: hi }));
    }, [findNearestWordIndex]);

    const finishDrag = useCallback(() => {
      if (!stateRef.current.dragging) return;
      stateRef.current.dragging = false;
      stateRef.current.dragAnchor = null;
      setIsDragging(false);
    }, []);

    useImperativeHandle(ref, () => ({
      previewSelect: (range) => { stateRef.current.dragging = false; setIsDragging(false); setSelection(range); },
      previewToggle: (key) => applyFormatToggle(key),
      reset: () => {
        stateRef.current.dragging = false;
        setIsDragging(false);
        setSelection(null);
        setFormats(words.map(() => ({ ...EMPTY_FORMAT })));
      },
    }), [applyFormatToggle, words]);

    const selLo = selection ? Math.min(selection.start, selection.end) : -1;
    const selHi = selection ? Math.max(selection.start, selection.end) : -1;

    return (
      <div
        ref={(el) => { domRef.current.stage = el; }}
        className={`relative flex h-full w-full max-w-[300px] items-center justify-center select-none ${className}`}
      >
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{lastApplied}</span>

        <span
          ref={(el) => { domRef.current.caret = el; }}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-20 h-[7px] w-[7px] rounded-[1.5px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0"
          style={{ opacity: 0 }}
        />

        <div
          ref={(el) => { domRef.current.toolbar = el; }}
          role="toolbar"
          aria-label="Text formatting"
          aria-hidden={!selection || isDragging}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-0 left-0 z-20 flex h-[34px] items-center gap-[2px] rounded-[11px] bg-[#FFFFFF] px-1 ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:ring-0 dark:shadow-none"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          {TOOLBAR_ACTIONS.map((btn) => {
            const active = activeFormats[btn.key];
            return (
              <button
                key={btn.key}
                type="button"
                tabIndex={selection && !isDragging ? 0 : -1}
                aria-label={`${btn.label} (${btn.shortcut})`}
                aria-pressed={active}
                title={`${btn.label} (${btn.shortcut})`}
                onClick={() => applyFormatToggle(btn.key)}
                className={`inline-flex h-[26px] w-[28px] cursor-pointer items-center justify-center rounded-[7px] transition-[background-color,color,transform] duration-150 active:scale-[0.92] ${
                  active
                    ? "bg-[#141414] text-[#FFFFFF] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]"
                    : "text-[#575757] [@media(hover:hover)]:hover:bg-black/[0.06] [@media(hover:hover)]:hover:text-[#141414] dark:text-[#B5B5B5] dark:[@media(hover:hover)]:hover:bg-white/[0.09] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                }`}
              >
                {btn.icon}
              </button>
            );
          })}
        </div>

        <p
          onPointerDown={handleParagraphPointerDown}
          onPointerMove={handleParagraphPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="w-full cursor-text touch-none text-left text-[15.5px] leading-[1.7] font-normal tracking-[-0.015em] text-[#2B2B2B] dark:text-[#D4D4D4]"
        >
          {words.map((word, idx) => {
            const f = formats[idx] ?? EMPTY_FORMAT;
            const isSelected = idx >= selLo && idx <= selHi;
            const isPrevSelected = isSelected && idx - 1 >= selLo;
            const isNextSelected = isSelected && idx + 1 <= selHi;
            const capClass = !isSelected
              ? "rounded-[4px]"
              : isPrevSelected && isNextSelected
                ? "rounded-none"
                : isPrevSelected
                  ? "rounded-r-[4px]"
                  : isNextSelected
                    ? "rounded-l-[4px]"
                    : "rounded-[4px]";

            return (
              <React.Fragment key={`${word}-${idx}`}>
                <span
                  ref={(el) => { domRef.current.words[idx] = el; }}
                  data-word-idx={idx}
                  className={`relative inline px-[2px] py-[2px] transition-[color,background-color] duration-150 ${capClass} ${
                    isSelected ? "bg-black/[0.1] dark:bg-white/[0.16]" : ""
                  } ${f.bold ? "font-semibold text-[#111111] dark:text-[#FFFFFF]" : ""} ${f.italic ? "italic" : ""} ${
                    f.highlight ? "text-[#141414] dark:text-[#FEF9C3]" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-[-1px] inset-y-0 z-0 origin-left rounded-[4px] bg-[#FDE047]/65 dark:bg-[#FACC15]/[0.22] ${
                      reducedMotion ? "" : "transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    }`}
                    style={{ transform: f.highlight ? "scaleX(1)" : "scaleX(0)" }}
                  />
                  <span className="relative z-10">{word}</span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute right-[1px] left-[1px] top-[53%] z-10 h-[1.5px] origin-left rounded-full bg-current opacity-75 ${
                      reducedMotion ? "" : "transition-transform duration-[210ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    }`}
                    style={{ transform: f.strike ? "scaleX(1)" : "scaleX(0)" }}
                  />
                </span>
                {idx < words.length - 1 ? (
                  <span className={isSelected && isNextSelected ? "bg-black/[0.1] py-[2px] dark:bg-white/[0.16]" : ""}>{" "}</span>
                ) : null}
              </React.Fragment>
            );
          })}
        </p>
      </div>
    );
  }
);
