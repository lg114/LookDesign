"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type StagedPillState = "loading" | "success" | "error";

export interface StagedStatusPillProps {
  /** Ordered loading stage labels (defaults to Connecting -> Analyzing -> Generating). */
  stages?: readonly string[];
  successLabel?: string;
  errorLabel?: string;
  retryLabel?: string;
  /** Milliseconds per loading stage during auto progression (default 1050). */
  stageDurationMs?: number;
  /** Automatically advance through loading stages on mount (default true). */
  autoRun?: boolean;
  disabled?: boolean;
  onComplete?: () => void;
  className?: string;
}

export interface StagedStatusPillHandle {
  startRun: (options?: { failAtStage?: number }) => void;
  triggerError: () => void;
  triggerSuccess: () => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
interface LabelSnapshot { text: string; state: StagedPillState; key: number; }

const DEFAULT_STAGES: readonly string[] = ["Connecting", "Analyzing", "Generating"];
const RING_R = 5.6;
const RING_CIRC = 2 * Math.PI * RING_R;
const CHECK_LEN = 13;
const ERR_LEN = 14;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  width: mkCfg(340, 0.78),
  roll: mkCfg(360, 0.84),
  icon: mkCfg(420, 0.76),
  draw: mkCfg(460, 0.80),
  prog: mkCfg(280, 0.86),
  press: mkCfg(540, 0.72),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

const SURFACE_CLS: Record<StagedPillState, string> = {
  loading:
    "bg-[#FFFFFF] text-[#141414] ring-1 ring-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:bg-[#1E1E1E] dark:text-[#F2F2F2] dark:ring-0 dark:shadow-none",
  success:
    "bg-[#EAF7EE] text-[#14532D] ring-1 ring-[#16A34A]/[0.18] shadow-[0_1px_2px_rgba(22,163,74,0.06)] dark:bg-[#14271D] dark:text-[#86EFAC] dark:ring-0 dark:shadow-none",
  error:
    "bg-[#FDECEC] text-[#881337] ring-1 ring-[#DC2626]/[0.18] shadow-[0_1px_2px_rgba(220,38,38,0.06)] dark:bg-[#2B1519] dark:text-[#FCA5A5] dark:ring-0 dark:shadow-none",
};

export const StagedStatusPill = forwardRef<StagedStatusPillHandle, StagedStatusPillProps>(
  function StagedStatusPill(
    {
      stages = DEFAULT_STAGES,
      successLabel = "Ready",
      errorLabel = "Failed",
      retryLabel = "Retry",
      stageDurationMs = 1050,
      autoRun = true,
      disabled = false,
      onComplete,
      className = "",
    },
    ref
  ) {
    const safeStages = stages.length > 0 ? stages : DEFAULT_STAGES;

    const [pillState, setPillState] = useState<StagedPillState>("loading");
    const [stageIdx, setStageIdx] = useState(0);
    const [engineActive, setEngineActive] = useState(false);
    const [labelState, setLabelState] = useState<{ cur: LabelSnapshot; prev: LabelSnapshot | null }>({
      cur: { text: safeStages[0], state: "loading", key: 0 },
      prev: null,
    });

    const pillRef = useRef<HTMLButtonElement | null>(null);
    const sizerRef = useRef<HTMLDivElement | null>(null);
    const curLabelRef = useRef<HTMLSpanElement | null>(null);
    const prevLabelRef = useRef<HTMLSpanElement | null>(null);
    const retryRef = useRef<HTMLSpanElement | null>(null);
    const spinGroupRef = useRef<SVGGElement | null>(null);
    const spinProgRef = useRef<SVGCircleElement | null>(null);
    const spinHeadRef = useRef<SVGCircleElement | null>(null);
    const checkGroupRef = useRef<SVGGElement | null>(null);
    const checkPathRef = useRef<SVGPathElement | null>(null);
    const errGroupRef = useRef<SVGGElement | null>(null);
    const errPathRef = useRef<SVGPathElement | null>(null);

    const sp = useRef({
      width: { p: 0, v: 0, t: 0 } as Spring1D,
      widthReady: false,
      roll: { p: 1, v: 0, t: 1 } as Spring1D,
      press: { p: 1, v: 0, t: 1 } as Spring1D,
      prog: { p: 0.28, v: 0, t: 0.28 } as Spring1D,
      spinVis: { p: 1, v: 0, t: 1 } as Spring1D,
      checkVis: { p: 0, v: 0, t: 0 } as Spring1D,
      checkDraw: { p: 0, v: 0, t: 0 } as Spring1D,
      errVis: { p: 0, v: 0, t: 0 } as Spring1D,
      errDraw: { p: 0, v: 0, t: 0 } as Spring1D,
      retryVis: { p: 0, v: 0, t: 0 } as Spring1D,
    });

    const rt = useRef({
      state: "loading" as StagedPillState,
      stageIdx: 0,
      engineActive: false,
      spinDeg: 0,
      shakeT: -1, // >= 0 while damped error shake is active
      seq: 0,
      timer: null as number | null,
      failAtStage: -1,
      reduced: false,
      stages: safeStages,
      successLabel,
      errorLabel,
      stageDurationMs,
      disabled,
      onComplete,
      wake: () => {},
    });

    useLayoutEffect(() => {
      rt.current.stages = safeStages;
      rt.current.successLabel = successLabel;
      rt.current.errorLabel = errorLabel;
      rt.current.stageDurationMs = stageDurationMs;
      rt.current.disabled = disabled;
      rt.current.onComplete = onComplete;
    }, [safeStages, successLabel, errorLabel, stageDurationMs, disabled, onComplete]);

    const clearTimer = useCallback(() => {
      if (rt.current.timer !== null) {
        window.clearTimeout(rt.current.timer);
        rt.current.timer = null;
      }
    }, []);

    const applyFrame = useCallback(() => {
      const s = sp.current;
      const r = rt.current;

      // Pill width + tactile press scale + damped error shake
      const pill = pillRef.current;
      if (pill) {
        if (s.widthReady && s.width.p > 0) {
          pill.style.width = `${s.width.p.toFixed(2)}px`;
        }
        const shakeX =
          r.shakeT >= 0 && !r.reduced
            ? 6.2 * Math.exp(-r.shakeT * 10.5) * Math.sin(r.shakeT * 48)
            : 0;
        const sc = clamp(s.press.p, 0.9, 1.04);
        pill.style.transform = `translate(${shakeX.toFixed(2)}px, 0px) scale(${sc.toFixed(4)})`;
      }

      // Feathered vertical text roller
      const roll = clamp(s.roll.p, 0, 1);
      const curEl = curLabelRef.current;
      if (curEl) {
        const yIn = 12 * (1 - roll);
        const opIn = clamp((roll - 0.1) / 0.9, 0, 1);
        curEl.style.transform = `translate(0px, ${yIn.toFixed(2)}px)`;
        curEl.style.opacity = opIn.toFixed(3);
        curEl.style.filter = roll < 0.98 && !r.reduced ? `blur(${((1 - roll) * 1.6).toFixed(2)}px)` : "none";
      }
      const prevEl = prevLabelRef.current;
      if (prevEl) {
        const yOut = -12 * roll;
        const opOut = clamp(1 - roll * 1.45, 0, 1);
        prevEl.style.transform = `translate(0px, ${yOut.toFixed(2)}px)`;
        prevEl.style.opacity = opOut.toFixed(3);
        prevEl.style.filter = roll > 0.02 && opOut > 0.01 && !r.reduced ? `blur(${(roll * 1.6).toFixed(2)}px)` : "none";
      }

      // Error inline "Retry" chip reveal
      const retryEl = retryRef.current;
      if (retryEl) {
        const rv = clamp(s.retryVis.p, 0, 1);
        retryEl.style.opacity = rv.toFixed(3);
        retryEl.style.transform = `scale(${(0.86 + 0.14 * rv).toFixed(3)})`;
      }

      // Morphing 16×16 status icon layers (permanently mounted, zero DOM reuse bugs)
      const spinG = spinGroupRef.current;
      if (spinG) {
        const sv = clamp(s.spinVis.p, 0, 1);
        spinG.setAttribute("opacity", sv.toFixed(3));
        spinG.setAttribute("transform", `translate(8 8) scale(${(0.68 + 0.32 * sv).toFixed(3)}) translate(-8 -8)`);
      }
      const spinProg = spinProgRef.current;
      if (spinProg) {
        const p = clamp(s.prog.p, 0, 1);
        spinProg.setAttribute("stroke-dashoffset", (RING_CIRC * (1 - p)).toFixed(2));
      }
      const spinHead = spinHeadRef.current;
      if (spinHead) {
        const headOp = r.engineActive && r.state === "loading" ? 0.95 : 0;
        spinHead.setAttribute("opacity", headOp.toFixed(2));
        spinHead.setAttribute("transform", `rotate(${r.spinDeg.toFixed(1)} 8 8)`);
      }

      const checkG = checkGroupRef.current;
      if (checkG) {
        const cv = Math.max(0, s.checkVis.p);
        checkG.setAttribute("opacity", clamp(cv * 1.5, 0, 1).toFixed(3));
        checkG.setAttribute("transform", `translate(8 8) scale(${(0.68 + 0.32 * cv).toFixed(3)}) translate(-8 -8)`);
      }
      const checkP = checkPathRef.current;
      if (checkP) {
        const cd = clamp(s.checkDraw.p, 0, 1);
        checkP.setAttribute("stroke-dashoffset", (CHECK_LEN * (1 - cd)).toFixed(2));
      }

      const errG = errGroupRef.current;
      if (errG) {
        const ev = Math.max(0, s.errVis.p);
        errG.setAttribute("opacity", clamp(ev * 1.5, 0, 1).toFixed(3));
        errG.setAttribute("transform", `translate(8 8) scale(${(0.68 + 0.32 * ev).toFixed(3)}) translate(-8 -8)`);
      }
      const errP = errPathRef.current;
      if (errP) {
        const ed = clamp(s.errDraw.p, 0, 1);
        errP.setAttribute("stroke-dashoffset", (ERR_LEN * (1 - ed)).toFixed(2));
      }
    }, []);

    const measureWidth = useCallback(
      (snap: boolean) => {
        const sizer = sizerRef.current;
        if (!sizer) return;
        const w = Math.ceil(sizer.getBoundingClientRect().width) + 1;
        if (w <= 0) return; // Guard against 0-width while hidden
        const s = sp.current;
        s.width.t = w;
        if (snap || !s.widthReady || rt.current.reduced) {
          s.width.p = w;
          s.width.v = 0;
          s.widthReady = true;
          applyFrame();
        } else {
          rt.current.wake();
        }
      },
      [applyFrame]
    );

    const transitionView = useCallback(
      (nextState: StagedPillState, nextIdx: number, opts?: { snap?: boolean; shake?: boolean }) => {
        const r = rt.current;
        const s = sp.current;
        const text =
          nextState === "success"
            ? r.successLabel
            : nextState === "error"
              ? r.errorLabel
              : r.stages[clamp(nextIdx, 0, r.stages.length - 1)];

        r.state = nextState;
        r.stageIdx = nextIdx;
        setPillState(nextState);
        setStageIdx(nextIdx);

        setLabelState((prev) => {
          if (prev.cur.text === text && prev.cur.state === nextState) {
            return opts?.snap && prev.prev !== null ? { cur: prev.cur, prev: null } : prev;
          }
          r.seq += 1;
          return {
            prev: opts?.snap ? null : prev.cur,
            cur: { text, state: nextState, key: r.seq },
          };
        });

        // Update spring targets
        const total = Math.max(1, r.stages.length);
        s.prog.t = nextState === "loading" ? (nextIdx + 0.85) / (total + 0.25) : 1;
        s.spinVis.t = nextState === "loading" ? 1 : 0;
        s.checkVis.t = nextState === "success" ? 1 : 0;
        s.checkDraw.t = nextState === "success" ? 1 : 0;
        s.errVis.t = nextState === "error" ? 1 : 0;
        s.errDraw.t = nextState === "error" ? 1 : 0;
        s.retryVis.t = nextState === "error" ? 1 : 0;

        if (opts?.snap || r.reduced) {
          s.roll.p = s.roll.t = 1;
          s.roll.v = 0;
          s.prog.p = s.prog.t; s.prog.v = 0;
          s.spinVis.p = s.spinVis.t; s.spinVis.v = 0;
          s.checkVis.p = s.checkVis.t; s.checkVis.v = 0;
          s.checkDraw.p = s.checkDraw.t; s.checkDraw.v = 0;
          s.errVis.p = s.errVis.t; s.errVis.v = 0;
          s.errDraw.p = s.errDraw.t; s.errDraw.v = 0;
          s.retryVis.p = s.retryVis.t; s.retryVis.v = 0;
          r.shakeT = -1;
          applyFrame();
        } else {
          s.roll.p = 0;
          s.roll.v = 0;
          s.roll.t = 1;
          if (nextState === "success") { s.checkDraw.p = 0; s.checkDraw.v = 0; }
          if (nextState === "error") { s.errDraw.p = 0; s.errDraw.v = 0; }
          if (opts?.shake) r.shakeT = 0;
          else r.shakeT = -1;
          r.wake();
        }
      },
      [applyFrame]
    );

    const scheduleStep = useCallback(
      function tickStep(delayMs?: number) {
        const r = rt.current;
        if (!r.engineActive) return;
        clearTimer();
        r.timer = window.setTimeout(() => {
          r.timer = null;
          if (!rt.current.engineActive) return;
          if (document.hidden) {
            tickStep(700);
            return;
          }
          const nextIdx = rt.current.stageIdx + 1;
          if (rt.current.failAtStage >= 0 && nextIdx >= rt.current.failAtStage) {
            rt.current.engineActive = false;
            setEngineActive(false);
            transitionView("error", rt.current.stageIdx, { shake: true });
            return;
          }
          if (nextIdx < rt.current.stages.length) {
            transitionView("loading", nextIdx);
            tickStep(rt.current.stageDurationMs);
          } else {
            rt.current.engineActive = false;
            setEngineActive(false);
            transitionView("success", rt.current.stages.length - 1);
            rt.current.onComplete?.();
          }
        }, delayMs ?? r.stageDurationMs);
      },
      [clearTimer, transitionView]
    );

    const startRun = useCallback(
      (options?: { failAtStage?: number }) => {
        clearTimer();
        const r = rt.current;
        r.failAtStage = options?.failAtStage ?? -1;
        r.engineActive = true;
        setEngineActive(true);
        transitionView("loading", 0);
        scheduleStep(r.stageDurationMs);
        r.wake();
      },
      [clearTimer, scheduleStep, transitionView]
    );

    const triggerError = useCallback(() => {
      clearTimer();
      rt.current.engineActive = false;
      setEngineActive(false);
      transitionView("error", rt.current.stageIdx, { shake: true });
    }, [clearTimer, transitionView]);

    const triggerSuccess = useCallback(() => {
      clearTimer();
      rt.current.engineActive = false;
      setEngineActive(false);
      transitionView("success", rt.current.stages.length - 1);
      rt.current.onComplete?.();
    }, [clearTimer, transitionView]);

    const reset = useCallback(() => {
      clearTimer();
      rt.current.engineActive = false;
      rt.current.failAtStage = -1;
      setEngineActive(false);
      transitionView("loading", 0, { snap: true });
    }, [clearTimer, transitionView]);

    useImperativeHandle(
      ref,
      () => ({ startRun, triggerError, triggerSuccess, reset }),
      [reset, startRun, triggerError, triggerSuccess]
    );

    // Measure pill target width whenever visible label or state changes
    useLayoutEffect(() => {
      measureWidth(!sp.current.widthReady);
      applyFrame();
    }, [applyFrame, measureWidth, pillState, stageIdx, labelState.cur.text]);

    useEffect(() => {
      const sizer = sizerRef.current;
      if (!sizer) return;
      const ro = new ResizeObserver(() => measureWidth(!sp.current.widthReady));
      ro.observe(sizer);
      let alive = true;
      document.fonts?.ready.then(() => {
        if (alive) measureWidth(true);
      });
      return () => {
        alive = false;
        ro.disconnect();
      };
    }, [measureWidth]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) {
          transitionView(rt.current.state, rt.current.stageIdx, { snap: true });
          measureWidth(true);
        }
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [measureWidth, transitionView]);

    useEffect(() => {
      if (!autoRun || disabled) return;
      const id = window.setTimeout(() => startRun(), 420);
      return () => window.clearTimeout(id);
    }, [autoRun, disabled, startRun]);

    useEffect(() => clearTimer, [clearTimer]);

    // Single demand-driven rAF engine (0% idle CPU when settled or hidden)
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
          r.shakeT = -1;
          applyFrame();
          lastTs = 0;
          return;
        }

        const spinning = r.engineActive && r.state === "loading" && !document.hidden;
        if (spinning) r.spinDeg = (r.spinDeg + dt * 330) % 360;

        let shaking = false;
        if (r.shakeT >= 0) {
          r.shakeT += dt;
          if (r.shakeT >= 0.42) r.shakeT = -1;
          else shaking = true;
        }

        let moving = spinning || shaking;
        if (s.widthReady && stepSpring(s.width, SP.width, dt, 0.08, 0.4)) moving = true;
        if (stepSpring(s.roll, SP.roll, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.press, SP.press, dt, 0.001, 0.01)) moving = true;
        if (stepSpring(s.prog, SP.prog, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.spinVis, SP.icon, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.checkVis, SP.icon, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.checkDraw, SP.draw, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.errVis, SP.icon, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.errDraw, SP.draw, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.retryVis, SP.icon, dt, 0.002, 0.01)) moving = true;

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

      const onVis = () => {
        if (!document.hidden && r.engineActive && r.state === "loading" && !r.reduced) r.wake();
      };
      document.addEventListener("visibilitychange", onVis);
      return () => {
        document.removeEventListener("visibilitychange", onVis);
        r.wake = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [applyFrame]);

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      e.stopPropagation();
      const r = rt.current;
      if (r.state === "loading") {
        // Clicking during resting snapshot starts progression; clicking mid-run triggers failure shake
        if (!r.engineActive) startRun();
        else triggerError();
      } else {
        // Clicking Ready replays cleanly; clicking Failed retries immediately
        startRun();
      }
    };

    const setPressed = (down: boolean) => {
      if (disabled) return;
      sp.current.press.t = down ? 0.965 : 1;
      if (rt.current.reduced) {
        sp.current.press.p = sp.current.press.t;
        applyFrame();
      } else {
        rt.current.wake();
      }
    };

    const isShimmering = pillState === "loading" && engineActive;
    const curText = labelState.cur.text;
    const prevText = labelState.prev?.text ?? null;

    const ariaLabel =
      pillState === "error"
        ? `${errorLabel}. Click to ${retryLabel.toLowerCase()}`
        : pillState === "success"
          ? `${successLabel}. Click to replay`
          : `${curText}. Click to simulate error`;

    return (
      <div
        data-testid="staged-status-pill"
        className={`relative inline-flex items-center justify-center select-none ${className}`}
      >
        <style>{`@keyframes ld-status-shimmer{0%{background-position:130% 0}100%{background-position:-130% 0}}.ld-status-shimmer{background:linear-gradient(90deg,var(--sp-base) 0%,var(--sp-base) 36%,var(--sp-hi) 50%,var(--sp-base) 64%,var(--sp-base) 100%);background-size:240% 100%;background-clip:text;-webkit-background-clip:text;color:transparent;animation:ld-status-shimmer 1.75s linear infinite}@media(prefers-reduced-motion:reduce){.ld-status-shimmer{background:none;color:var(--sp-base);animation:none}}`}</style>

        {/* Off-flow width mirror keeping the spring pill hugged to exact typography width */}
        <div
          ref={sizerRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 inline-flex h-[38px] items-center gap-[8px] px-[14px] whitespace-nowrap"
        >
          <span className="h-[16px] w-[16px] shrink-0" />
          <span className="text-[13px] leading-none font-medium tracking-[-0.012em]">{curText}</span>
          {pillState === "error" ? (
            <span className="ml-[2px] rounded-full px-[7px] py-[2.5px] text-[10.5px] leading-none font-medium">
              {retryLabel}
            </span>
          ) : null}
        </div>

        <button
          ref={pillRef}
          type="button"
          data-status-interactive=""
          disabled={disabled}
          aria-label={ariaLabel}
          onClick={handleClick}
          onPointerDown={() => setPressed(true)}
          onPointerUp={() => setPressed(false)}
          onPointerLeave={() => setPressed(false)}
          onPointerCancel={() => setPressed(false)}
          className={`relative inline-flex h-[38px] cursor-pointer items-center overflow-hidden rounded-full px-[14px] transition-colors duration-250 outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45 ${SURFACE_CLS[pillState]}`}
        >
          <span className="flex w-full items-center gap-[8px] whitespace-nowrap">
            {/* Morphing 16×16 status indicator: progress spinner -> emerald check / crimson cross */}
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
              {/* Loading spinner + subtle integrated stage progress ring */}
              <g ref={spinGroupRef}>
                <circle
                  cx="8"
                  cy="8"
                  r={RING_R}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="opacity-[0.14]"
                />
                <circle
                  ref={spinProgRef}
                  cx="8"
                  cy="8"
                  r={RING_R}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRC.toFixed(2)}
                  transform="rotate(-90 8 8)"
                  className="opacity-[0.34]"
                />
                <circle
                  ref={spinHeadRef}
                  cx="8"
                  cy="8"
                  r={RING_R}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.65"
                  strokeLinecap="round"
                  strokeDasharray={`9 ${(RING_CIRC - 9).toFixed(2)}`}
                  opacity="0"
                />
              </g>

              {/* Emerald completion ring + drawn checkmark */}
              <g ref={checkGroupRef} opacity="0" className="text-[#16A34A] dark:text-[#4ADE80]">
                <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.28" />
                <path
                  ref={checkPathRef}
                  d="M5.1 8.2L7.1 10.2L11 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={CHECK_LEN}
                  strokeDashoffset={CHECK_LEN}
                />
              </g>

              {/* Crimson failure ring + drawn cross */}
              <g ref={errGroupRef} opacity="0" className="text-[#DC2626] dark:text-[#F87171]">
                <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.28" />
                <path
                  ref={errPathRef}
                  d="M5.8 5.8L10.2 10.2M10.2 5.8L5.8 10.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeDasharray={ERR_LEN}
                  strokeDashoffset={ERR_LEN}
                />
              </g>
            </svg>

            {/* Feathered vertical rolling stage label */}
            <span
              className="relative flex h-[22px] min-w-0 flex-1 items-center overflow-hidden"
              style={{
                maskImage: "linear-gradient(to bottom, transparent 0%, #000 18%, #000 82%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, #000 18%, #000 82%, transparent 100%)",
              }}
            >
              {prevText !== null ? (
                <span
                  key={`prev-${labelState.cur.key}`}
                  ref={prevLabelRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center text-[13px] leading-none font-medium tracking-[-0.012em] whitespace-nowrap"
                >
                  {prevText}
                </span>
              ) : null}
              <span
                key={`cur-${labelState.cur.key}`}
                ref={curLabelRef}
                className={`flex items-center text-[13px] leading-none font-medium tracking-[-0.012em] whitespace-nowrap [--sp-base:#141414] [--sp-hi:#8C8C8C] dark:[--sp-base:#F2F2F2] dark:[--sp-hi:#6E6E6E] ${
                  isShimmering ? "ld-status-shimmer" : ""
                }`}
              >
                {curText}
              </span>
            </span>

            {/* Crisp inline Retry chip revealed only in error state */}
            {pillState === "error" ? (
              <span
                ref={retryRef}
                className="ml-[2px] shrink-0 rounded-full bg-[#DC2626]/[0.11] px-[7px] py-[2.5px] text-[10.5px] leading-none font-medium text-[#9F1239] dark:bg-[#FCA5A5]/[0.14] dark:text-[#FECACA]"
              >
                {retryLabel}
              </span>
            ) : null}
          </span>
        </button>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {pillState === "error" ? `${errorLabel}. ${retryLabel} available` : curText}
        </span>
      </div>
    );
  }
);
