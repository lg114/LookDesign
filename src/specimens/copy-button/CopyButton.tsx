"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface CopyButtonHandle {
  /** Trigger the copied confirmation state without writing to the clipboard (great for demos). */
  trigger: () => void;
  /** Reset immediately back to the idle state. */
  reset: () => void;
}

export interface CopyButtonProps {
  /** Text copied to the clipboard on user click. Omit for purely visual/controlled use. */
  text?: string;
  /** Idle label (default `"Copy"`). */
  label?: string;
  /** Confirmation label (default `"Copied"`). */
  copiedLabel?: string;
  /** Render only the icon square without label text. */
  iconOnly?: boolean;
  /** Duration in ms before resetting back to idle (default `1700`). */
  copiedDurationMs?: number;
  /** Called after a copy attempt completes (`true` when clipboard write succeeded or no `text` was passed). */
  onCopy?: (ok: boolean) => void;
  /** Controlled copied state (optional). */
  copied?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<CopyButtonHandle>;
}

const WIDTH_K = 620;
const WIDTH_DAMP = 2 * Math.sqrt(WIDTH_K) * 0.86;
const SCALE_K = 520;
const SCALE_DAMP = 2 * Math.sqrt(SCALE_K) * 0.62;
const MORPH_K = 390;
const MORPH_DAMP = 2 * Math.sqrt(MORPH_K) * 0.86;
const PEEK_K = 420;
const PEEK_DAMP = 2 * Math.sqrt(PEEK_K) * 0.72;

const ICON_GAP = 6;
const PAD_X_IDLE = 14;
const ICON_SIZE = 16;
const ICON_ONLY_SIZE = 40;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(
  val: number,
  vel: number,
  target: number,
  k: number,
  damp: number,
  dt: number
): [number, number] {
  const nextVel = vel + ((target - val) * k - vel * damp) * dt;
  return [val + nextVel * dt, nextVel];
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

async function writeClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted contexts
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-9999px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  iconOnly = false,
  copiedDurationMs = 1700,
  onCopy,
  copied: controlledCopied,
  ariaLabel,
  disabled = false,
  className = "",
  ref,
}: CopyButtonProps) {
  const [internalCopied, setInternalCopied] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveMsg, setLiveMsg] = useState("");
  const isCopied = controlledCopied !== undefined ? controlledCopied : internalCopied;

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const copyIconRef = useRef<SVGGElement | null>(null);
  const backSheetRef = useRef<SVGPathElement | null>(null);
  const checkIconRef = useRef<SVGPathElement | null>(null);
  const labelSlotRef = useRef<HTMLSpanElement | null>(null);
  const idleLabelRef = useRef<HTMLSpanElement | null>(null);
  const copiedLabelRef = useRef<HTMLSpanElement | null>(null);
  const measureIdleRef = useRef<HTMLSpanElement | null>(null);
  const measureCopiedRef = useRef<HTMLSpanElement | null>(null);

  const resetTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(false);
  const hoveredRef = useRef(false);
  const pressedRef = useRef(false);
  const copiedRef = useRef(isCopied);
  const disabledRef = useRef(disabled);
  const iconOnlyRef = useRef(iconOnly);
  const wakeRef = useRef<() => void>(() => {});

  const metricsRef = useRef({
    idleLabelW: 32,
    copiedLabelW: 44,
    idleBtnW: 82,
    copiedBtnW: 94,
  });

  const physRef = useRef({
    morph: isCopied ? 1 : 0,
    morphVel: 0,
    morphTarget: isCopied ? 1 : 0,
    draw: isCopied ? 1 : 0,
    drawStartTs: 0,
    drawActive: false,
    width: iconOnly ? ICON_ONLY_SIZE : 82,
    widthVel: 0,
    widthTarget: iconOnly ? ICON_ONLY_SIZE : 82,
    scale: 1,
    scaleVel: 0,
    scaleTarget: 1,
    peek: 0,
    peekVel: 0,
    peekTarget: 0,
  });

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const paint = useCallback(() => {
    const p = physRef.current;
    const m = clamp(p.morph, -0.08, 1.08);
    const m01 = clamp(m, 0, 1);

    if (btnRef.current) {
      if (!iconOnlyRef.current) {
        btnRef.current.style.width = `${p.width.toFixed(2)}px`;
      } else {
        btnRef.current.style.width = `${ICON_ONLY_SIZE}px`;
      }
      btnRef.current.style.transform = `scale(${p.scale.toFixed(4)})`;
    }

    // Back sheet subtly separates on hover for tactile affordance
    if (backSheetRef.current) {
      const shift = clamp(p.peek, 0, 1.25) * 1.15;
      backSheetRef.current.style.transform = `translate(${(-shift).toFixed(2)}px, ${(-shift).toFixed(2)}px)`;
    }

    // Outgoing Copy icon scales down and softens out
    if (copyIconRef.current) {
      const copyAlpha = clamp(1 - m01 * 1.45, 0, 1);
      const copyScale = 1 - m01 * 0.34;
      copyIconRef.current.style.opacity = copyAlpha.toFixed(3);
      copyIconRef.current.style.transform = `scale(${copyScale.toFixed(4)})`;
    }

    // Incoming Check icon draws cleanly in one crisp stroke
    if (checkIconRef.current) {
      const checkAlpha = clamp((m01 - 0.14) / 0.56, 0, 1);
      const checkScale = 0.78 + easeOutCubic(clamp((m01 - 0.05) / 0.75, 0, 1)) * 0.22;
      const drawT = clamp(p.draw, 0, 1);
      checkIconRef.current.style.opacity = checkAlpha.toFixed(3);
      checkIconRef.current.style.transform = `scale(${checkScale.toFixed(4)})`;
      checkIconRef.current.style.strokeDashoffset = (1 - drawT).toFixed(4);
    }

    // Dual-layer label roll inside vertically clipped slot
    if (!iconOnlyRef.current) {
      if (labelSlotRef.current) {
        const slotW = p.width - PAD_X_IDLE * 2 - ICON_SIZE - ICON_GAP;
        labelSlotRef.current.style.width = `${Math.max(0, slotW).toFixed(2)}px`;
      }
      if (idleLabelRef.current) {
        const alpha = clamp(1 - m01 * 1.65, 0, 1);
        idleLabelRef.current.style.opacity = alpha.toFixed(3);
        idleLabelRef.current.style.transform = `translate(0, ${(-m * 62).toFixed(2)}%)`;
      }
      if (copiedLabelRef.current) {
        const alpha = clamp((m01 - 0.32) / 0.58, 0, 1);
        copiedLabelRef.current.style.opacity = alpha.toFixed(3);
        copiedLabelRef.current.style.transform = `translate(0, ${((1 - m) * 62).toFixed(2)}%)`;
      }
    }
  }, []);

  const syncMetrics = useCallback(() => {
    const idleW = measureIdleRef.current?.getBoundingClientRect().width ?? 0;
    const copiedW = measureCopiedRef.current?.getBoundingClientRect().width ?? 0;
    if (!iconOnlyRef.current && (idleW <= 0 || copiedW <= 0)) return;
    metricsRef.current = {
      idleLabelW: idleW || 32,
      copiedLabelW: copiedW || 44,
      idleBtnW: Math.ceil(PAD_X_IDLE * 2 + ICON_SIZE + ICON_GAP + (idleW || 32)),
      copiedBtnW: Math.ceil(PAD_X_IDLE * 2 + ICON_SIZE + ICON_GAP + (copiedW || 44)),
    };
    const p = physRef.current;
    p.widthTarget = iconOnlyRef.current
      ? ICON_ONLY_SIZE
      : copiedRef.current
        ? metricsRef.current.copiedBtnW
        : metricsRef.current.idleBtnW;
    if (!wakeRef.current) return;
    if (reducedRef.current) {
      p.width = p.widthTarget;
      p.widthVel = 0;
    }
    paint();
  }, [paint]);

  useLayoutEffect(() => {
    const idleEl = measureIdleRef.current;
    const copiedEl = measureCopiedRef.current;
    const p = physRef.current;
    iconOnlyRef.current = iconOnly;
    syncMetrics();
    p.width = p.widthTarget;
    paint();

    if (typeof ResizeObserver === "undefined" || iconOnly) return;
    const ro = new ResizeObserver(syncMetrics);
    if (idleEl) ro.observe(idleEl);
    if (copiedEl) ro.observe(copiedEl);
    return () => ro.disconnect();
  }, [iconOnly, label, copiedLabel, syncMetrics, paint]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      hoveredRef.current = false;
      pressedRef.current = false;
      physRef.current.peekTarget = 0;
      physRef.current.scaleTarget = 1;
      wakeRef.current();
    }
  }, [disabled]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = physRef.current;

      if (reducedRef.current) {
        p.morph = p.morphTarget;
        p.morphVel = 0;
        p.draw = p.morphTarget;
        p.drawActive = false;
        p.width = p.widthTarget;
        p.widthVel = 0;
        p.scale = pressedRef.current ? 0.96 : 1;
        p.scaleVel = 0;
        p.peek = 0;
        p.peekVel = 0;
        paint();
        lastTs = 0;
        return;
      }

      let moving = false;

      [p.morph, p.morphVel] = stepSpring(p.morph, p.morphVel, p.morphTarget, MORPH_K, MORPH_DAMP, dt);
      if (Math.abs(p.morphTarget - p.morph) < 0.002 && Math.abs(p.morphVel) < 0.015) {
        p.morph = p.morphTarget;
        p.morphVel = 0;
      } else {
        moving = true;
      }

      if (p.drawActive) {
        const elapsed = (now - p.drawStartTs - 35) / 230;
        if (elapsed >= 1) {
          p.draw = 1;
          p.drawActive = false;
        } else {
          p.draw = elapsed <= 0 ? 0 : easeOutCubic(elapsed);
          moving = true;
        }
      }

      [p.width, p.widthVel] = stepSpring(p.width, p.widthVel, p.widthTarget, WIDTH_K, WIDTH_DAMP, dt);
      if (Math.abs(p.widthTarget - p.width) < 0.12 && Math.abs(p.widthVel) < 0.8) {
        p.width = p.widthTarget;
        p.widthVel = 0;
      } else {
        moving = true;
      }

      [p.scale, p.scaleVel] = stepSpring(p.scale, p.scaleVel, p.scaleTarget, SCALE_K, SCALE_DAMP, dt);
      if (Math.abs(p.scaleTarget - p.scale) < 0.001 && Math.abs(p.scaleVel) < 0.01) {
        p.scale = p.scaleTarget;
        p.scaleVel = 0;
      } else {
        moving = true;
      }

      [p.peek, p.peekVel] = stepSpring(p.peek, p.peekVel, p.peekTarget, PEEK_K, PEEK_DAMP, dt);
      if (Math.abs(p.peekTarget - p.peek) < 0.004 && Math.abs(p.peekVel) < 0.02) {
        p.peek = p.peekTarget;
        p.peekVel = 0;
      } else {
        moving = true;
      }

      paint();

      if (moving) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        lastTs = 0;
      }
    };

    wakeRef.current = () => {
      if (!rafId) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    return () => {
      wakeRef.current = () => {};
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [paint]);

  useEffect(() => clearResetTimer, [clearResetTimer]);

  const applyCopiedState = useCallback(
    (next: boolean, retrigger = false) => {
      const p = physRef.current;
      copiedRef.current = next;
      p.morphTarget = next ? 1 : 0;
      p.widthTarget = iconOnlyRef.current
        ? ICON_ONLY_SIZE
        : next
          ? metricsRef.current.copiedBtnW
          : metricsRef.current.idleBtnW;

      if (next) {
        p.peekTarget = 0;
        if (reducedRef.current) {
          p.draw = 1;
          p.drawActive = false;
        } else {
          // Always draw freshly even on rapid re-click for instant confirmation
          p.draw = 0;
          p.drawStartTs = performance.now();
          p.drawActive = true;
          p.scaleVel = retrigger ? 1.8 : 2.15;
          p.scaleTarget = 1;
        }
      } else {
        p.drawActive = false;
        p.draw = 0;
        if (hoveredRef.current && !disabledRef.current) {
          p.peekTarget = 1;
        }
      }
      wakeRef.current();
    },
    []
  );

  // Sync controlled `copied` prop
  useEffect(() => {
    if (controlledCopied === undefined) return;
    if (controlledCopied !== copiedRef.current) {
      applyCopiedState(controlledCopied, false);
    }
  }, [controlledCopied, applyCopiedState]);

  const triggerCopiedVisual = useCallback(
    (announce: boolean) => {
      const wasCopied = copiedRef.current;
      if (controlledCopied === undefined) {
        setInternalCopied(true);
      }
      applyCopiedState(true, wasCopied);
      if (announce) setLiveMsg(copiedLabel);

      clearResetTimer();
      if (controlledCopied === undefined) {
        resetTimerRef.current = window.setTimeout(() => {
          resetTimerRef.current = null;
          setInternalCopied(false);
          applyCopiedState(false, false);
          setLiveMsg("");
        }, copiedDurationMs);
      }
    },
    [applyCopiedState, clearResetTimer, controlledCopied, copiedDurationMs, copiedLabel]
  );

  useImperativeHandle(
    ref,
    () => ({
      trigger() {
        triggerCopiedVisual(false);
      },
      reset() {
        clearResetTimer();
        if (controlledCopied === undefined) {
          setInternalCopied(false);
        }
        applyCopiedState(false, false);
        setLiveMsg("");
      },
    }),
    [applyCopiedState, clearResetTimer, controlledCopied, triggerCopiedVisual]
  );

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.stopPropagation();
    let ok = true;
    if (typeof text === "string") {
      ok = await writeClipboard(text);
    }
    onCopy?.(ok);
    if (ok) {
      triggerCopiedVisual(true);
    }
  };

  const resolvedAria = ariaLabel ?? (isCopied ? copiedLabel : label);

  return (
    <span className="inline-flex items-center justify-center select-none">
      {/* Off-flow intrinsic label measurers so spring width stays font-exact */}
      {!iconOnly ? (
        <span
          aria-hidden="true"
          className="pointer-events-none invisible fixed top-0 left-0 inline-flex flex-col text-[13px] leading-none font-medium tracking-[-0.015em] whitespace-nowrap"
        >
          <span ref={measureIdleRef} className="inline-block w-fit">
            {label}
          </span>
          <span ref={measureCopiedRef} className="inline-block w-fit">
            {copiedLabel}
          </span>
        </span>
      ) : null}

      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        data-testid="copy-button"
        data-copied={isCopied ? "true" : "false"}
        aria-label={resolvedAria}
        onPointerEnter={(e) => {
          if (disabled || e.pointerType === "touch") return;
          hoveredRef.current = true;
          if (!copiedRef.current) {
            physRef.current.peekTarget = 1;
            wakeRef.current();
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          hoveredRef.current = false;
          pressedRef.current = false;
          physRef.current.peekTarget = 0;
          physRef.current.scaleTarget = 1;
          wakeRef.current();
        }}
        onPointerDown={(e) => {
          if (disabled || (e.pointerType === "mouse" && e.button !== 0)) return;
          pressedRef.current = true;
          physRef.current.scaleTarget = 0.94;
          wakeRef.current();
        }}
        onPointerUp={() => {
          pressedRef.current = false;
          physRef.current.scaleTarget = 1;
          wakeRef.current();
        }}
        onPointerCancel={() => {
          pressedRef.current = false;
          physRef.current.scaleTarget = 1;
          wakeRef.current();
        }}
        onBlur={() => {
          pressedRef.current = false;
          physRef.current.scaleTarget = 1;
          wakeRef.current();
        }}
        onClick={(e) => void handleClick(e)}
        className={`relative inline-flex h-[40px] shrink-0 items-center justify-center rounded-[12px] text-[13px] leading-none font-medium tracking-[-0.015em] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
          iconOnly ? "w-[40px]" : "gap-[6px]"
        } ${
          isCopied
            ? "bg-[#16A34A]/12 text-[#16A34A] dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]"
            : "bg-[#EFEFEF] text-[#171717] [@media(hover:hover)]:hover:bg-[#E5E5E5] [@media(hover:hover)]:hover:text-[#0A0A0A] dark:bg-[#222222] dark:text-[#E6E6E6] dark:[@media(hover:hover)]:hover:bg-[#2B2B2B] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
        } ${disabled ? "pointer-events-none" : "cursor-pointer"} ${className}`}
        style={{
          transition: reducedMotion
            ? "none"
            : "background-color 180ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <span className="relative inline-flex h-[16px] w-[16px] shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            className="h-[16px] w-[16px] overflow-visible"
            fill="none"
            aria-hidden="true"
          >
            <g
              ref={copyIconRef}
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transformOrigin: "12px 12px" }}
            >
              <path
                ref={backSheetRef}
                d="M15.5 8.5V6.6A2.6 2.6 0 0 0 12.9 4H6.6A2.6 2.6 0 0 0 4 6.6v6.3A2.6 2.6 0 0 0 6.6 15.5h1.9"
              />
              <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6" />
            </g>

            <path
              ref={checkIconRef}
              d="M5.4 12.6L9.9 17.1L18.6 7.4"
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1}
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transformOrigin: "12px 12px", opacity: 0 }}
            />
          </svg>
        </span>

        {!iconOnly ? (
          <span
            ref={labelSlotRef}
            className="relative inline-grid h-[1.3em] overflow-hidden text-left whitespace-nowrap"
          >
            <span
              ref={idleLabelRef}
              className="col-start-1 row-start-1 inline-flex items-center"
            >
              {label}
            </span>
            <span
              ref={copiedLabelRef}
              className="col-start-1 row-start-1 inline-flex items-center"
              style={{ opacity: 0 }}
            >
              {copiedLabel}
            </span>
          </span>
        ) : null}
      </button>

      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMsg}
      </span>
    </span>
  );
}
