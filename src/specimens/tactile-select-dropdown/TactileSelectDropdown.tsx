"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type SelectIconKey = "auto" | "fast" | "thinking" | "pro";

export interface SelectOption {
  value: string;
  label: string;
  hint: string;
  icon: SelectIconKey;
}

export interface TactileSelectDropdownHandle {
  previewOpen: (open: boolean) => void;
  previewHighlight: (index: number) => void;
  previewSelect: (value: string) => void;
  reset: () => void;
}

export interface TactileSelectDropdownProps {
  options?: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_SELECT_OPTIONS: SelectOption[] = [
  { value: "auto", label: "Auto", hint: "Balanced", icon: "auto" },
  { value: "fast", label: "Fast", hint: "Instant", icon: "fast" },
  { value: "thinking", label: "Thinking", hint: "Deep", icon: "thinking" },
  { value: "pro", label: "Pro Max", hint: "Extended", icon: "pro" },
];

const ROW_STEP = 36;
const WIDTH_K = 420;
const WIDTH_C = 2 * Math.sqrt(WIDTH_K) * 0.8;
const MENU_K = 500;
const MENU_C = 2 * Math.sqrt(MENU_K) * 0.8;
const SCALE_K = 540;
const SCALE_C = 2 * Math.sqrt(SCALE_K) * 0.68;

const GLYPH_PATHS: Record<SelectIconKey, { sw: string; paths: string[]; circle?: boolean }> = {
  auto: { sw: "1.6", paths: ["M8 2.1 9.5 6.5 13.9 8 9.5 9.5 8 13.9 6.5 9.5 2.1 8 6.5 6.5 8 2.1Z"] },
  fast: { sw: "1.65", paths: ["M9.2 1.8 3.6 9.1h4.2l-.9 5.1 5.5-7.3H8.2l1-5.1Z"] },
  thinking: { sw: "1.6", circle: true, paths: ["M8 5.2v2.8l1.9 1.2"] },
  pro: { sw: "1.6", paths: ["m8 2.2 5.4 3.1L8 8.4 2.6 5.3 8 2.2Z", "m2.6 8.3 5.4 3.1 5.4-3.1", "m2.6 11.1 5.4 3.1 5.4-3.1"] },
};

function OptionGlyph({ icon, className = "" }: { icon: SelectIconKey; className?: string }) {
  const g = GLYPH_PATHS[icon] ?? GLYPH_PATHS.auto;
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth={g.sw} strokeLinecap="round" strokeLinejoin="round">
      {g.circle && <circle cx="8" cy="8" r="5.5" />}
      {g.paths.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

export const TactileSelectDropdown = forwardRef<TactileSelectDropdownHandle, TactileSelectDropdownProps>(
  function TactileSelectDropdown(
    { options = DEFAULT_SELECT_OPTIONS, value: controlledValue, defaultValue = "auto", onValueChange, disabled = false, className = "" },
    ref
  ) {
    const listboxId = useId();
    const isControlled = controlledValue !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
    const selectedValue = isControlled ? controlledValue : uncontrolledValue;
    const selectedIdx = Math.max(0, options.findIndex((o) => o.value === selectedValue));
    const selectedOption = options[selectedIdx] ?? options[0];

    const [open, setOpen] = useState(false);
    const [highlightIdx, setHighlightIdx] = useState(selectedIdx);
    const [labelDir, setLabelDir] = useState<1 | -1>(1);
    const [reducedMotion, setReducedMotion] = useState(false);
    const [statusMsg, setStatusMsg] = useState("");

    const dom = useRef({
      root: null as HTMLDivElement | null,
      anchor: null as HTMLDivElement | null,
      trigger: null as HTMLButtonElement | null,
      menu: null as HTMLDivElement | null,
      probes: [] as Array<HTMLSpanElement | null>,
    });

    const rt = useRef({
      open,
      reduced: false,
      prevIdx: selectedIdx,
      widths: options.map(() => 104),
      targetW: 104,
      widthInit: false,
      wake: () => {},
      w: 104, vw: 0,
      menuP: 0, vMenuP: 0,
      scale: 1, vScale: 0,
    });

    const measureOptionWidths = useCallback(() => {
      const r = rt.current;
      let changed = false;
      for (let i = 0; i < options.length; i++) {
        const w = dom.current.probes[i]?.getBoundingClientRect().width ?? 0;
        if (w > 0) {
          const next = Math.ceil(w);
          if (r.widths[i] !== next) { r.widths[i] = next; changed = true; }
        }
      }
      const curW = r.widths[selectedIdx];
      if (curW > 0) {
        r.targetW = curW;
        if (!r.widthInit) { r.widthInit = true; r.w = curW; r.vw = 0; }
      }
      return changed;
    }, [options.length, selectedIdx]);

    const applyFrame = useCallback(() => {
      const r = rt.current;
      const p = Math.max(0, Math.min(1.08, r.menuP));
      const { anchor, trigger, menu } = dom.current;
      if (anchor) {
        const liftY = -58 * p;
        anchor.style.transform = Math.abs(liftY) < 0.03 ? "none" : `translate(0px, ${liftY.toFixed(2)}px)`;
      }
      if (trigger) {
        trigger.style.width = `${Math.max(76, r.w).toFixed(2)}px`;
        trigger.style.transform = Math.abs(r.scale - 1) < 0.0006 ? "none" : `scale(${r.scale.toFixed(4)})`;
      }
      if (menu) {
        const op = Math.max(0, Math.min(1, p));
        menu.style.opacity = op.toFixed(3);
        menu.style.transform = `translate(-50%, ${((1 - p) * -7).toFixed(2)}px) scale(${(0.94 + p * 0.06).toFixed(4)})`;
        menu.style.pointerEvents = op > 0.25 ? "auto" : "none";
      }
    }, []);

    const snapAll = useCallback(() => {
      measureOptionWidths();
      const r = rt.current;
      r.w = r.targetW; r.vw = 0;
      r.menuP = r.open ? 1 : 0; r.vMenuP = 0;
      r.scale = 1; r.vScale = 0;
      applyFrame();
    }, [measureOptionWidths, applyFrame]);

    useEffect(() => {
      if (typeof window === "undefined") return;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => {
        rt.current.reduced = mq.matches;
        setReducedMotion(mq.matches);
        if (mq.matches) snapAll();
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapAll]);

    useEffect(() => {
      const node = dom.current.root;
      let active = true;
      document.fonts?.ready.then(() => { if (active) { measureOptionWidths(); applyFrame(); } });
      if (!node || typeof ResizeObserver === "undefined") return () => { active = false; };
      const ro = new ResizeObserver(() => {
        if (node.getBoundingClientRect().width > 0 && measureOptionWidths()) applyFrame();
      });
      ro.observe(node);
      return () => { active = false; ro.disconnect(); };
    }, [measureOptionWidths, applyFrame]);

    useLayoutEffect(() => {
      const r = rt.current;
      r.open = open;
      if (r.prevIdx !== selectedIdx) {
        setLabelDir(selectedIdx > r.prevIdx ? 1 : -1);
        r.prevIdx = selectedIdx;
      }
      measureOptionWidths();
      if (r.reduced) snapAll();
      else r.wake();
    }, [open, selectedIdx, measureOptionWidths, snapAll]);

    useLayoutEffect(() => { snapAll(); }, [snapAll]);

    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const r = rt.current;
        if (r.reduced) { snapAll(); lastTs = 0; return; }

        const targetMenu = r.open ? 1 : 0;
        r.vw += ((r.targetW - r.w) * WIDTH_K - r.vw * WIDTH_C) * dt;
        r.w += r.vw * dt;
        r.vMenuP += ((targetMenu - r.menuP) * MENU_K - r.vMenuP * MENU_C) * dt;
        r.menuP += r.vMenuP * dt;
        r.vScale += ((1 - r.scale) * SCALE_K - r.vScale * SCALE_C) * dt;
        r.scale += r.vScale * dt;

        if (targetMenu === 0 && r.menuP <= 0.015 && Math.abs(r.vMenuP) < 0.04) { r.menuP = 0; r.vMenuP = 0; }

        const settled =
          Math.abs(r.targetW - r.w) < 0.06 && Math.abs(r.vw) < 0.18 &&
          Math.abs(targetMenu - r.menuP) < 0.002 && Math.abs(r.vMenuP) < 0.005 &&
          Math.abs(1 - r.scale) < 0.0008 && Math.abs(r.vScale) < 0.005;

        if (settled) {
          r.w = r.targetW; r.vw = 0;
          r.menuP = targetMenu; r.vMenuP = 0;
          r.scale = 1; r.vScale = 0;
        }
        applyFrame();
        if (!settled) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      rt.current.wake = () => {
        if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); }
      };
      const r = rt.current;
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll]);

    useEffect(() => {
      if (!open) return;
      const onDown = (e: PointerEvent) => {
        if (dom.current.root && !dom.current.root.contains(e.target as Node)) setOpen(false);
      };
      document.addEventListener("pointerdown", onDown);
      return () => document.removeEventListener("pointerdown", onDown);
    }, [open]);

    const pulseTrigger = useCallback(() => {
      if (rt.current.reduced) return;
      rt.current.scale = 0.96;
      rt.current.vScale = -1.1;
      rt.current.wake();
    }, []);

    const selectOption = useCallback(
      (opt: SelectOption, closeAfter = true) => {
        if (!isControlled) setUncontrolledValue(opt.value);
        onValueChange?.(opt.value);
        setStatusMsg(`Selected ${opt.label}`);
        pulseTrigger();
        if (closeAfter) setOpen(false);
      },
      [isControlled, onValueChange, pulseTrigger]
    );

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;
        if (!open) {
          if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setHighlightIdx(selectedIdx);
            setOpen(true);
          }
          return;
        }
        if (e.key === "ArrowDown") { e.preventDefault(); setHighlightIdx((i) => (i + 1) % options.length); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setHighlightIdx((i) => (i - 1 + options.length) % options.length); }
        else if (e.key === "Home") { e.preventDefault(); setHighlightIdx(0); }
        else if (e.key === "End") { e.preventDefault(); setHighlightIdx(options.length - 1); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (options[highlightIdx]) selectOption(options[highlightIdx], true); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); }
        else if (e.key === "Tab") setOpen(false);
        else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
          const match = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
          if (match !== -1) setHighlightIdx(match);
        }
      },
      [disabled, open, selectedIdx, options, highlightIdx, selectOption]
    );

    useImperativeHandle(
      ref,
      () => ({
        previewOpen: (next) => { if (next) setHighlightIdx(selectedIdx); setOpen(next); },
        previewHighlight: (idx) => setHighlightIdx(Math.max(0, Math.min(options.length - 1, idx))),
        previewSelect: (val) => { const found = options.find((o) => o.value === val); if (found) selectOption(found, true); },
        reset: () => {
          setOpen(false);
          if (!isControlled) setUncontrolledValue(defaultValue);
          setHighlightIdx(Math.max(0, options.findIndex((o) => o.value === defaultValue)));
        },
      }),
      [selectedIdx, options, selectOption, isControlled, defaultValue]
    );

    const safeHighlight = Math.max(0, Math.min(options.length - 1, highlightIdx));

    return (
      <div ref={(el) => { dom.current.root = el; }} className={`relative flex h-full w-full items-center justify-center select-none ${className}`}>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{statusMsg}</span>

        <div aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 flex">
          {options.map((opt, idx) => (
            <span
              key={`probe-${opt.value}`}
              ref={(el) => { dom.current.probes[idx] = el; }}
              className="inline-flex h-[38px] items-center gap-2 px-3.5 text-[13px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap"
            >
              <span className="h-[14px] w-[14px] shrink-0" />
              <span>{opt.label}</span>
              <span className="ml-0.5 h-[13px] w-[13px] shrink-0" />
            </span>
          ))}
        </div>

        <div ref={(el) => { dom.current.anchor = el; }} className="relative inline-flex flex-col items-center">
          <button
            ref={(el) => { dom.current.trigger = el; }}
            type="button"
            role="combobox"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-label={`Model: ${selectedOption.label}`}
            onClick={() => {
              if (disabled) return;
              pulseTrigger();
              setOpen((prev) => { if (!prev) setHighlightIdx(selectedIdx); return !prev; });
            }}
            onKeyDown={handleKeyDown}
            className={`relative inline-flex h-[38px] cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-[12px] px-3.5 text-[13px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
              open
                ? "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.14] shadow-[0_2px_6px_rgba(0,0,0,0.06)] dark:bg-[#2A2A2A] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none"
                : "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)] [@media(hover:hover)]:hover:bg-[#FAFAFA] [@media(hover:hover)]:hover:ring-black/[0.14] dark:bg-[#222222] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none dark:[@media(hover:hover)]:hover:bg-[#292929]"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <OptionGlyph icon={selectedOption.icon} className="h-[14px] w-[14px] shrink-0 text-[#575757] dark:text-[#A3A3A3]" />
              <span
                key={selectedOption.value}
                className="inline-block truncate"
                style={reducedMotion ? undefined : { animation: `ld-sel-lbl-${labelDir > 0 ? "up" : "dn"} 170ms cubic-bezier(0.22, 1, 0.36, 1) both` }}
              >
                {selectedOption.label}
              </span>
            </span>
            <svg viewBox="0 0 14 14" aria-hidden="true" className={`ml-0.5 h-[13px] w-[13px] shrink-0 text-[#737373] transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8A8A8A] ${open ? "rotate-180" : "rotate-0"}`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 5.25 7 8.75l3.5-3.5" />
            </svg>
          </button>

          <div
            ref={(el) => { dom.current.menu = el; }}
            id={listboxId}
            role="listbox"
            aria-label="Select model"
            aria-hidden={!open}
            onPointerDown={(e) => e.preventDefault()}
            style={{ top: "44px", left: "50%", opacity: 0, pointerEvents: "none", transformOrigin: "top center" }}
            className="absolute z-30 w-[216px] overflow-hidden rounded-[14px] bg-[#FFFFFF] p-1.5 ring-1 ring-black/[0.06] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.1)] dark:bg-[#202020] dark:ring-0 dark:shadow-none"
          >
            <div className="relative flex flex-col gap-[2px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[34px] rounded-[9px] bg-black/[0.055] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-white/[0.085]"
                style={{ transform: `translate(0px, ${safeHighlight * ROW_STEP}px)` }}
              />
              {options.map((opt, idx) => {
                const isSelected = opt.value === selectedOption.value;
                const isActive = isSelected || idx === safeHighlight;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={isSelected}
                    onPointerEnter={() => setHighlightIdx(idx)}
                    onClick={() => selectOption(opt, true)}
                    className="relative z-10 flex h-[34px] w-full cursor-pointer items-center justify-between gap-2 rounded-[9px] px-2.5 text-left transition-transform duration-150 active:scale-[0.985]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <OptionGlyph icon={opt.icon} className={`h-[13.5px] w-[13.5px] shrink-0 transition-colors duration-150 ${isActive ? "text-[#141414] dark:text-[#FAFAFA]" : "text-[#767676] dark:text-[#848484]"}`} />
                      <span className={`truncate text-[12.5px] leading-none tracking-[-0.01em] transition-colors duration-150 ${isActive ? "font-medium text-[#141414] dark:text-[#FAFAFA]" : "font-normal text-[#383838] dark:text-[#D4D4D4]"}`}>
                        {opt.label}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[11px] leading-none text-[#767676] dark:text-[#7E7E7E]">{opt.hint}</span>
                      <span className="inline-flex h-[13px] w-[13px] items-center justify-center">
                        <svg viewBox="0 0 14 14" aria-hidden="true" className={`h-[12px] w-[12px] text-[#141414] transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#FAFAFA] ${isSelected ? "scale-100 opacity-100" : "scale-50 opacity-0"}`} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m3 7.3 2.7 2.7 5.3-5.6" />
                        </svg>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <style>{`@keyframes ld-sel-lbl-up{from{opacity:0;transform:translate(0px,5px)}to{opacity:1;transform:translate(0px,0px)}}@keyframes ld-sel-lbl-dn{from{opacity:0;transform:translate(0px,-5px)}to{opacity:1;transform:translate(0px,0px)}}`}</style>
      </div>
    );
  }
);
