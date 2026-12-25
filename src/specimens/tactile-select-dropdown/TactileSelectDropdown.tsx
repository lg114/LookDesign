"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export type SelectIconKey = "auto" | "fast" | "thinking" | "pro";

export interface SelectOption {
  value: string;
  label: string;
  hint: string;
  icon: SelectIconKey;
}

export interface TactileSelectDropdownHandle {
  /** Programmatically open or close the menu without stealing focus. */
  previewOpen: (open: boolean) => void;
  /** Programmatically move the highlighted row index. */
  previewHighlight: (index: number) => void;
  /** Programmatically select an option by value. */
  previewSelect: (value: string) => void;
  /** Reset back to the initial default option and closed state. */
  reset: () => void;
}

export interface TactileSelectDropdownProps {
  options?: SelectOption[];
  /** Controlled selected value. */
  value?: string;
  /** Initial uncontrolled value (default `"auto"`). */
  defaultValue?: string;
  /** Called when the selected option changes. */
  onValueChange?: (value: string) => void;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_SELECT_OPTIONS: SelectOption[] = [
  { value: "auto", label: "Auto", hint: "Balanced", icon: "auto" },
  { value: "fast", label: "Fast", hint: "Instant", icon: "fast" },
  { value: "thinking", label: "Thinking", hint: "Deep", icon: "thinking" },
  { value: "pro", label: "Pro Max", hint: "Extended", icon: "pro" },
];

const ROW_H = 34;
const ROW_GAP = 2;
const ROW_STEP = ROW_H + ROW_GAP;

// 2nd-order spring tuning
const WIDTH_K = 420;
const WIDTH_DAMP = 2 * Math.sqrt(WIDTH_K) * 0.8;
const MENU_K = 500;
const MENU_DAMP = 2 * Math.sqrt(MENU_K) * 0.8;
const SCALE_K = 540;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.68;

function OptionGlyph({ icon, className = "" }: { icon: SelectIconKey; className?: string }) {
  if (icon === "fast") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.2 1.8 3.6 9.1h4.2l-.9 5.1 5.5-7.3H8.2l1-5.1Z" />
      </svg>
    );
  }
  if (icon === "thinking") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 5.2v2.8l1.9 1.2" />
      </svg>
    );
  }
  if (icon === "pro") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="m8 2.2 5.4 3.1L8 8.4 2.6 5.3 8 2.2Z" />
        <path d="m2.6 8.3 5.4 3.1 5.4-3.1" />
        <path d="m2.6 11.1 5.4 3.1 5.4-3.1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2.1 9.5 6.5 13.9 8 9.5 9.5 8 13.9 6.5 9.5 2.1 8 6.5 6.5 8 2.1Z" />
    </svg>
  );
}

export const TactileSelectDropdown = forwardRef<
  TactileSelectDropdownHandle,
  TactileSelectDropdownProps
>(function TactileSelectDropdown(
  {
    options = DEFAULT_SELECT_OPTIONS,
    value: controlledValue,
    defaultValue = "auto",
    onValueChange,
    disabled = false,
    className = "",
  },
  ref
) {
  const listboxId = useId();
  const isControlled = controlledValue !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const selectedValue = isControlled ? controlledValue : uncontrolledValue;

  const selectedIdx = Math.max(
    0,
    options.findIndex((o) => o.value === selectedValue)
  );
  const selectedOption = options[selectedIdx] ?? options[0];

  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(selectedIdx);
  const [labelDir, setLabelDir] = useState<1 | -1>(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const rootRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const probeRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const openRef = useRef(open);
  const reducedRef = useRef(false);
  const prevIdxRef = useRef(selectedIdx);
  const optionWidthsRef = useRef<number[]>(options.map(() => 104));
  const targetWidthRef = useRef(104);
  const widthInitRef = useRef(false);

  const physRef = useRef({
    w: 104,
    vw: 0,
    menuP: 0,
    vMenuP: 0,
    scale: 1,
    vScale: 0,
  });

  const wakeRef = useRef<() => void>(() => {});

  const measureOptionWidths = useCallback(() => {
    let changed = false;
    for (let i = 0; i < options.length; i++) {
      const el = probeRefs.current[i];
      if (!el) continue;
      const w = el.getBoundingClientRect().width;
      if (w > 0) {
        const next = Math.ceil(w);
        if (optionWidthsRef.current[i] !== next) {
          optionWidthsRef.current[i] = next;
          changed = true;
        }
      }
    }
    const curW = optionWidthsRef.current[selectedIdx];
    if (curW && curW > 0) {
      targetWidthRef.current = curW;
      if (!widthInitRef.current) {
        widthInitRef.current = true;
        physRef.current.w = curW;
        physRef.current.vw = 0;
      }
    }
    return changed;
  }, [options.length, selectedIdx]);

  const applyFrame = useCallback(() => {
    const st = physRef.current;
    const p = Math.max(0, Math.min(1.08, st.menuP));

    const anchor = anchorRef.current;
    if (anchor) {
      const liftY = -58 * p;
      anchor.style.transform =
        Math.abs(liftY) < 0.03 ? "none" : `translate(0px, ${liftY.toFixed(2)}px)`;
    }

    const trigger = triggerRef.current;
    if (trigger) {
      trigger.style.width = `${Math.max(76, st.w).toFixed(2)}px`;
      trigger.style.transform =
        Math.abs(st.scale - 1) < 0.0006 ? "none" : `scale(${st.scale.toFixed(4)})`;
    }

    const menu = menuRef.current;
    if (menu) {
      const op = Math.max(0, Math.min(1, p));
      const dropY = (1 - p) * -7;
      const sc = 0.94 + p * 0.06;
      menu.style.opacity = op.toFixed(3);
      menu.style.transform = `translate(-50%, ${dropY.toFixed(2)}px) scale(${sc.toFixed(4)})`;
      menu.style.pointerEvents = op > 0.25 ? "auto" : "none";
    }
  }, []);

  const snapAll = useCallback(() => {
    measureOptionWidths();
    const st = physRef.current;
    st.w = targetWidthRef.current;
    st.vw = 0;
    st.menuP = openRef.current ? 1 : 0;
    st.vMenuP = 0;
    st.scale = 1;
    st.vScale = 0;
    applyFrame();
  }, [measureOptionWidths, applyFrame]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) snapAll();
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [snapAll]);

  // Re-measure widths when fonts settle or container becomes visible (ignoring <= 0 under display:none)
  useEffect(() => {
    const node = rootRef.current;
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) {
        measureOptionWidths();
        applyFrame();
      }
    });
    if (!node || typeof ResizeObserver === "undefined") {
      return () => {
        active = false;
      };
    }
    const ro = new ResizeObserver(() => {
      if (node.getBoundingClientRect().width <= 0) return;
      if (measureOptionWidths()) applyFrame();
    });
    ro.observe(node);
    return () => {
      active = false;
      ro.disconnect();
    };
  }, [measureOptionWidths, applyFrame]);

  useLayoutEffect(() => {
    openRef.current = open;
    if (prevIdxRef.current !== selectedIdx) {
      setLabelDir(selectedIdx > prevIdxRef.current ? 1 : -1);
      prevIdxRef.current = selectedIdx;
    }
    measureOptionWidths();
    if (reducedRef.current) snapAll();
    else wakeRef.current();
  }, [open, selectedIdx, measureOptionWidths, snapAll]);

  useLayoutEffect(() => {
    snapAll();
  }, [snapAll]);

  // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const st = physRef.current;
      const targetW = targetWidthRef.current;
      const targetMenu = openRef.current ? 1 : 0;

      if (reducedRef.current) {
        snapAll();
        lastTs = 0;
        return;
      }

      st.vw += ((targetW - st.w) * WIDTH_K - st.vw * WIDTH_DAMP) * dt;
      st.w += st.vw * dt;

      st.vMenuP += ((targetMenu - st.menuP) * MENU_K - st.vMenuP * MENU_DAMP) * dt;
      st.menuP += st.vMenuP * dt;

      st.vScale += ((1 - st.scale) * SCALE_K - st.vScale * SCALE_DAMP) * dt;
      st.scale += st.vScale * dt;

      if (targetMenu === 0 && st.menuP <= 0.015 && Math.abs(st.vMenuP) < 0.04) {
        st.menuP = 0;
        st.vMenuP = 0;
      }

      const settled =
        Math.abs(targetW - st.w) < 0.06 &&
        Math.abs(st.vw) < 0.18 &&
        Math.abs(targetMenu - st.menuP) < 0.002 &&
        Math.abs(st.vMenuP) < 0.005 &&
        Math.abs(1 - st.scale) < 0.0008 &&
        Math.abs(st.vScale) < 0.005;

      if (settled) {
        st.w = targetW;
        st.vw = 0;
        st.menuP = targetMenu;
        st.vMenuP = 0;
        st.scale = 1;
        st.vScale = 0;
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
  }, [applyFrame, snapAll]);

  // Dismiss popover when clicking outside
  useEffect(() => {
    if (!open) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [open]);

  const pulseTrigger = useCallback(() => {
    if (reducedRef.current) return;
    physRef.current.scale = 0.96;
    physRef.current.vScale = -1.1;
    wakeRef.current();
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

  const toggleMenu = useCallback(() => {
    if (disabled) return;
    pulseTrigger();
    setOpen((prev) => {
      const next = !prev;
      if (next) setHighlightIdx(selectedIdx);
      return next;
    });
  }, [disabled, pulseTrigger, selectedIdx]);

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

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightIdx((i) => (i + 1) % options.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightIdx((i) => (i - 1 + options.length) % options.length);
      } else if (e.key === "Home") {
        e.preventDefault();
        setHighlightIdx(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setHighlightIdx(options.length - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const opt = options[highlightIdx];
        if (opt) selectOption(opt, true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "Tab") {
        setOpen(false);
      } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const ch = e.key.toLowerCase();
        const match = options.findIndex((o) => o.label.toLowerCase().startsWith(ch));
        if (match !== -1) setHighlightIdx(match);
      }
    },
    [disabled, open, selectedIdx, options, highlightIdx, selectOption]
  );

  useImperativeHandle(
    ref,
    () => ({
      previewOpen: (next) => {
        if (next) setHighlightIdx(selectedIdx);
        setOpen(next);
      },
      previewHighlight: (index) => {
        setHighlightIdx(Math.max(0, Math.min(options.length - 1, index)));
      },
      previewSelect: (val) => {
        const found = options.find((o) => o.value === val);
        if (found) selectOption(found, true);
      },
      reset: () => {
        setOpen(false);
        if (!isControlled) setUncontrolledValue(defaultValue);
        const defIdx = Math.max(
          0,
          options.findIndex((o) => o.value === defaultValue)
        );
        setHighlightIdx(defIdx);
      },
    }),
    [selectedIdx, options, selectOption, isControlled, defaultValue]
  );

  const safeHighlight = Math.max(0, Math.min(options.length - 1, highlightIdx));

  return (
    <div
      ref={rootRef}
      className={`relative flex h-full w-full items-center justify-center select-none ${className}`}
    >
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {statusMsg}
      </span>

      {/* Invisible trigger-width probes for smooth adaptive width spring */}
      <div aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 flex">
        {options.map((opt, idx) => (
          <span
            key={`probe-${opt.value}`}
            ref={(el) => {
              probeRefs.current[idx] = el;
            }}
            className="inline-flex h-[38px] items-center gap-2 px-3.5 text-[13px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap"
          >
            <span className="h-[14px] w-[14px] shrink-0" />
            <span>{opt.label}</span>
            <span className="ml-0.5 h-[13px] w-[13px] shrink-0" />
          </span>
        ))}
      </div>

      {/* Trigger + menu anchor: dead-center when closed, glides smoothly upward as menu unfolds */}
      <div ref={anchorRef} className="relative inline-flex flex-col items-center">
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-label={`Model: ${selectedOption.label}`}
          onClick={toggleMenu}
          onKeyDown={handleKeyDown}
          className={`relative inline-flex h-[38px] cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-[12px] px-3.5 text-[13px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${
            open
              ? "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.14] shadow-[0_2px_6px_rgba(0,0,0,0.06)] dark:bg-[#2A2A2A] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none"
              : "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)] [@media(hover:hover)]:hover:bg-[#FAFAFA] [@media(hover:hover)]:hover:ring-black/[0.14] dark:bg-[#222222] dark:text-[#FAFAFA] dark:ring-0 dark:shadow-none dark:[@media(hover:hover)]:hover:bg-[#292929]"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <OptionGlyph
              icon={selectedOption.icon}
              className="h-[14px] w-[14px] shrink-0 text-[#575757] dark:text-[#A3A3A3]"
            />
            <span
              key={selectedOption.value}
              className="inline-block truncate"
              style={
                reducedMotion
                  ? undefined
                  : {
                      animation: `ld-sel-lbl-${labelDir > 0 ? "up" : "dn"} 170ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                    }
              }
            >
              {selectedOption.label}
            </span>
          </span>

          <svg
            viewBox="0 0 14 14"
            aria-hidden="true"
            className={`ml-0.5 h-[13px] w-[13px] shrink-0 text-[#737373] transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#8A8A8A] ${
              open ? "rotate-180" : "rotate-0"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3.5 5.25 7 8.75l3.5-3.5" />
          </svg>
        </button>

        {/* Anchored floating option menu with single continuous sliding highlight row */}
        <div
          ref={menuRef}
          id={listboxId}
          role="listbox"
          aria-label="Select model"
          aria-hidden={!open}
          onPointerDown={(e) => e.preventDefault()}
          style={{
            top: "44px",
            left: "50%",
            opacity: 0,
            pointerEvents: "none",
            transformOrigin: "top center",
          }}
          className="absolute z-30 w-[216px] overflow-hidden rounded-[14px] bg-[#FFFFFF] p-1.5 ring-1 ring-black/[0.06] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.1)] dark:bg-[#202020] dark:ring-0 dark:shadow-none"
        >
          <div className="relative flex flex-col gap-[2px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[34px] rounded-[9px] bg-black/[0.055] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:bg-white/[0.085]"
              style={{
                transform: `translate(0px, ${safeHighlight * ROW_STEP}px)`,
              }}
            />

            {options.map((opt, idx) => {
              const isSelected = opt.value === selectedOption.value;
              const isHighlighted = idx === safeHighlight;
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
                    <OptionGlyph
                      icon={opt.icon}
                      className={`h-[13.5px] w-[13.5px] shrink-0 transition-colors duration-150 ${
                        isSelected || isHighlighted
                          ? "text-[#141414] dark:text-[#FAFAFA]"
                          : "text-[#767676] dark:text-[#848484]"
                      }`}
                    />
                    <span
                      className={`truncate text-[12.5px] leading-none tracking-[-0.01em] transition-colors duration-150 ${
                        isSelected || isHighlighted
                          ? "font-medium text-[#141414] dark:text-[#FAFAFA]"
                          : "font-normal text-[#383838] dark:text-[#D4D4D4]"
                      }`}
                    >
                      {opt.label}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[11px] leading-none text-[#767676] dark:text-[#7E7E7E]">
                      {opt.hint}
                    </span>
                    <span className="inline-flex h-[13px] w-[13px] items-center justify-center">
                      <svg
                        viewBox="0 0 14 14"
                        aria-hidden="true"
                        className={`h-[12px] w-[12px] text-[#141414] transition-[opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:text-[#FAFAFA] ${
                          isSelected ? "scale-100 opacity-100" : "scale-50 opacity-0"
                        }`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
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

      <style>{`
        @keyframes ld-sel-lbl-up {
          from { opacity: 0; transform: translate(0px, 5px); }
          to { opacity: 1; transform: translate(0px, 0px); }
        }
        @keyframes ld-sel-lbl-dn {
          from { opacity: 0; transform: translate(0px, -5px); }
          to { opacity: 1; transform: translate(0px, 0px); }
        }
      `}</style>
    </div>
  );
});
