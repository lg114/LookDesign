"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type AgentThinkingPhase = "thinking" | "replying" | "done";

export interface AgentReplyPreset {
  thoughtLabel: string;
  reply: string;
}

export interface AgentThinkingReplyProps {
  presets?: readonly AgentReplyPreset[];
  /** Duration of the Newton momentum thinking phase before streaming reply (default 2250ms). */
  thinkDurationMs?: number;
  /** Automatically begin thinking and streaming reply on mount (default true). */
  autoRun?: boolean;
  disabled?: boolean;
  onReplyComplete?: (reply: string) => void;
  className?: string;
}

export interface AgentThinkingReplyHandle {
  startCycle: (advancePreset?: boolean) => void;
  finishThinkingNow: () => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
type SwingPhase = "left" | "pulse_lr" | "right" | "pulse_rl";

const DEFAULT_PRESETS: readonly AgentReplyPreset[] = [
  {
    thoughtLabel: "Thought for 2s",
    reply: "Motion carries physical weight, transferring focus cleanly without breaking reading rhythm.",
  },
  {
    thoughtLabel: "Thought for 2s",
    reply: "Keep surrounding surfaces quiet so every live transition reads at a single glance.",
  },
  {
    thoughtLabel: "Thought for 2s",
    reply: "Tighten spacing until each impact feels direct, grounded, and unmistakably deliberate.",
  },
];

// Clean 5-dot stringless Newton impulse geometry (viewBox -30 -13 60 26)
const N = 5;
const R = 3.0;
const PITCH = 7.4;
const BASE_Y = 2.4;
const X_REST = Array.from({ length: N }, (_, i) => (i - 2) * PITCH);
const KISS_OFFSET = PITCH - R * 2; // 1.4px — closes gap so outer dot physically kisses neighbor on strike
const L_ARC = 16.5;
const MAX_ANGLE = 0.72;
const SWING_DUR = 0.50;
const PULSE_DUR = 0.098; // ~98ms readable momentum wave across the 3 stationary middle dots
const REST_OPACITY = 0.28;

const WORD_STAGGER = 0.044;
const WORD_FADE = 0.21;

const ICON_W_THINK = 58;
const ICON_W_SPARK = 15;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  converge: mkCfg(340, 0.80),
  spark: mkCfg(420, 0.74),
  layout: mkCfg(310, 0.84),
  replyH: mkCfg(300, 0.86),
  squash: mkCfg(680, 0.62),
  kiss: mkCfg(520, 0.74),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

export const AgentThinkingReply = forwardRef<AgentThinkingReplyHandle, AgentThinkingReplyProps>(
  function AgentThinkingReply(
    {
      presets = DEFAULT_PRESETS,
      thinkDurationMs = 2250,
      autoRun = true,
      disabled = false,
      onReplyComplete,
      className = "",
    },
    ref
  ) {
    const safePresets = presets.length > 0 ? presets : DEFAULT_PRESETS;

    const [phase, setPhase] = useState<AgentThinkingPhase>("thinking");
    const [presetIdx, setPresetIdx] = useState(0);

    const activePreset = safePresets[presetIdx % safePresets.length];
    const words = activePreset.reply.split(" ");

    const headerRowRef = useRef<HTMLDivElement | null>(null);
    const iconSlotRef = useRef<HTMLSpanElement | null>(null);
    const dotRefs = useRef<(SVGCircleElement | null)[]>([]);
    const sparkRef = useRef<SVGPathElement | null>(null);
    const thoughtLabelRef = useRef<HTMLSpanElement | null>(null);
    const replyClipRef = useRef<HTMLDivElement | null>(null);
    const replyInnerRef = useRef<HTMLParagraphElement | null>(null);
    const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);

    const sp = useRef({
      converge: { p: 0, v: 0, t: 0 } as Spring1D,
      spark: { p: 0, v: 0, t: 0 } as Spring1D,
      docked: { p: 0, v: 0, t: 0 } as Spring1D, // 0 = centered Newton loader, 1 = left-docked spark + reply
      replyH: { p: 0, v: 0, t: 0 } as Spring1D,
      squash: Array.from({ length: N }, (): Spring1D => ({ p: 0, v: 0, t: 0 })),
      rebound: [
        { p: 0, v: 0, t: 0 } as Spring1D,
        { p: 0, v: 0, t: 0 } as Spring1D,
      ],
    });

    const rt = useRef({
      phase: "thinking" as AgentThinkingPhase,
      presetIdx: 0,
      engineActive: false,
      pendingAdvance: false,
      reduced: false,
      swingPhase: "left" as SwingPhase,
      swingTime: SWING_DUR * 0.56, // Calm resting pose: left dot poised mid-arc
      streamTime: 0,
      wordCount: words.length,
      headerRowW: 252,
      replyMeasuredH: 54,
      thinkTimer: null as number | null,
      thinkDurationMs,
      presets: safePresets,
      disabled,
      onReplyComplete,
      wake: () => {},
    });

    useLayoutEffect(() => {
      rt.current.thinkDurationMs = thinkDurationMs;
      rt.current.presets = safePresets;
      rt.current.disabled = disabled;
      rt.current.onReplyComplete = onReplyComplete;
      rt.current.wordCount = words.length;
    }, [thinkDurationMs, safePresets, disabled, onReplyComplete, words.length]);

    const clearThinkTimer = useCallback(() => {
      if (rt.current.thinkTimer !== null) {
        window.clearTimeout(rt.current.thinkTimer);
        rt.current.thinkTimer = null;
      }
    }, []);

    const measureGeometry = useCallback(() => {
      const row = headerRowRef.current;
      if (row && row.clientWidth > 0) {
        rt.current.headerRowW = row.clientWidth;
      }
      const inner = replyInnerRef.current;
      if (inner) {
        const h = Math.ceil(inner.offsetHeight) + 2;
        if (h > 10) {
          rt.current.replyMeasuredH = h;
          if (rt.current.phase !== "thinking") {
            sp.current.replyH.t = h;
            if (rt.current.reduced) {
              sp.current.replyH.p = h;
              sp.current.replyH.v = 0;
            }
          }
        }
      }
    }, []);

    const applyFrame = useCallback(() => {
      const s = sp.current;
      const r = rt.current;
      const conv = clamp(s.converge.p, 0, 1);
      const dock = clamp(s.docked.p, 0, 1);

      // 1) Pure 5-dot stringless Newton impulse kinematics (with physical contact kiss)
      const xs = [X_REST[0], X_REST[1], X_REST[2], X_REST[3], X_REST[4]];
      const ys = [BASE_Y, BASE_Y, BASE_Y, BASE_Y, BASE_Y];
      const glows = [0, 0, 0, 0, 0];
      const pulseScales = [0, 0, 0, 0, 0];

      if (r.swingPhase === "left") {
        const u = clamp(r.swingTime / SWING_DUR, 0, 1);
        const arc = Math.pow(Math.sin(u * Math.PI), 0.90);
        const theta = -MAX_ANGLE * arc;
        const kiss = u > 0.84 ? Math.pow((u - 0.84) / 0.16, 1.5) * KISS_OFFSET : 0;
        xs[0] = X_REST[0] + L_ARC * Math.sin(theta) + kiss;
        ys[0] = BASE_Y - L_ARC * (1 - Math.cos(theta));
        glows[0] = 1;
      } else if (r.swingPhase === "right") {
        const u = clamp(r.swingTime / SWING_DUR, 0, 1);
        const arc = Math.pow(Math.sin(u * Math.PI), 0.90);
        const theta = MAX_ANGLE * arc;
        const kiss = u > 0.84 ? Math.pow((u - 0.84) / 0.16, 1.5) * KISS_OFFSET : 0;
        xs[4] = X_REST[4] + L_ARC * Math.sin(theta) - kiss;
        ys[4] = BASE_Y - L_ARC * (1 - Math.cos(theta));
        glows[4] = 1;
      } else {
        const u = clamp(r.swingTime / PULSE_DUR, 0, 1);
        const dir = r.swingPhase === "pulse_lr" ? 1 : -1;
        const waveIdx = r.swingPhase === "pulse_lr" ? lerp(0, 4, u) : lerp(4, 0, u);
        for (let i = 0; i < N; i++) {
          const dist = Math.abs(i - waveIdx);
          const g = Math.exp(-dist * dist * 1.65);
          glows[i] = g;
          if (i >= 1 && i <= 3) {
            pulseScales[i] = g * 0.24;
            xs[i] += dir * g * 0.95;
          }
        }
      }

      xs[0] += s.rebound[0].p;
      xs[4] += s.rebound[1].p;

      const dotVis = clamp(1 - Math.max(0, conv - 0.50) / 0.34, 0, 1);
      for (let i = 0; i < N; i++) {
        const el = dotRefs.current[i];
        if (!el) continue;
        const x = lerp(xs[i], 0, conv);
        const y = lerp(ys[i], 0, conv);
        const sq = clamp(s.squash[i].p, -0.2, 0.2) * (1 - conv);
        const ps = pulseScales[i] * (1 - conv);
        const shrink = lerp(1, 0.62, conv);
        const sx = (1 - sq + ps) * shrink;
        const sy = (1 + sq * 0.85 + ps) * shrink;
        const baseOp = REST_OPACITY + glows[i] * (1 - REST_OPACITY);
        const op = lerp(baseOp, 1, conv * 0.6) * dotVis;

        el.setAttribute(
          "transform",
          `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`
        );
        el.setAttribute("opacity", op.toFixed(3));
      }

      // 2) Settled 4-point geometric AI spark emerging cleanly from the fused dots
      const spark = sparkRef.current;
      if (spark) {
        const sv = Math.max(0, s.spark.p);
        const sScale = 0.42 + 0.58 * sv;
        const sRot = -24 * (1 - clamp(sv, 0, 1));
        spark.setAttribute("transform", `rotate(${sRot.toFixed(2)}) scale(${sScale.toFixed(3)})`);
        spark.setAttribute("opacity", clamp(sv * 1.5, 0, 1).toFixed(3));
      }

      // 3) Seamless horizontal glide: centered 58px Newton loader -> left-docked 15px AI spark
      const slot = iconSlotRef.current;
      if (slot) {
        const w = lerp(ICON_W_THINK, ICON_W_SPARK, dock);
        const centerShift = Math.max(0, (r.headerRowW - ICON_W_THINK) / 2);
        const tx = centerShift * (1 - dock);
        slot.style.width = `${w.toFixed(2)}px`;
        slot.style.transform = `translate(${tx.toFixed(2)}px, 0px)`;
      }

      // 4) Quiet "Thought for 2s" label appears cleanly beside the left-docked spark (zero text during thinking)
      const thoughtEl = thoughtLabelRef.current;
      if (thoughtEl) {
        const labelProg = clamp((dock - 0.36) / 0.64, 0, 1);
        thoughtEl.style.opacity = labelProg.toFixed(3);
        thoughtEl.style.transform = `translate(${((1 - labelProg) * 7).toFixed(2)}px, 0px)`;
      }

      // 5) Reply container height spring + blur-to-sharp word streaming
      const clip = replyClipRef.current;
      if (clip) {
        const h = Math.max(0, s.replyH.p);
        clip.style.height = `${h.toFixed(2)}px`;
        clip.style.opacity = clamp(h / Math.max(24, r.replyMeasuredH * 0.65), 0, 1).toFixed(3);
      }

      const wRefs = wordRefs.current;
      const showingReply = r.phase !== "thinking";
      for (let i = 0; i < r.wordCount; i++) {
        const wEl = wRefs[i];
        if (!wEl) continue;
        if (!showingReply) {
          if (s.replyH.p < 1) {
            wEl.style.opacity = "0";
            wEl.style.transform = "translate(0px, 4px)";
            wEl.style.filter = "none";
          }
          continue;
        }
        if (r.reduced || r.phase === "done") {
          wEl.style.opacity = "1";
          wEl.style.transform = "translate(0px, 0px)";
          wEl.style.filter = "none";
          continue;
        }
        const wp = clamp((r.streamTime - i * WORD_STAGGER) / WORD_FADE, 0, 1);
        const eased = 1 - Math.pow(1 - wp, 3);
        wEl.style.opacity = eased.toFixed(3);
        wEl.style.transform = `translate(0px, ${((1 - eased) * 4.5).toFixed(2)}px)`;
        wEl.style.filter = wp > 0.01 && wp < 0.96 ? `blur(${((1 - eased) * 2.2).toFixed(2)}px)` : "none";
      }
    }, []);

    const enterReplying = useCallback(() => {
      clearThinkTimer();
      const r = rt.current;
      const s = sp.current;
      if (r.pendingAdvance) {
        r.pendingAdvance = false;
        r.presetIdx = (r.presetIdx + 1) % r.presets.length;
        setPresetIdx(r.presetIdx);
      }
      r.phase = "replying";
      r.streamTime = 0;
      setPhase("replying");
      measureGeometry();

      s.converge.t = 1;
      s.docked.t = 1;
      s.replyH.t = r.replyMeasuredH;

      if (r.reduced) {
        r.phase = "done";
        r.engineActive = false;
        setPhase("done");
        s.converge.p = s.converge.t = 1; s.converge.v = 0;
        s.spark.p = s.spark.t = 1; s.spark.v = 0;
        s.docked.p = s.docked.t = 1; s.docked.v = 0;
        s.replyH.p = s.replyH.t = r.replyMeasuredH; s.replyH.v = 0;
        applyFrame();
        r.onReplyComplete?.(r.presets[r.presetIdx % r.presets.length].reply);
      } else {
        r.wake();
      }
    }, [applyFrame, clearThinkTimer, measureGeometry]);

    const startCycle = useCallback(
      (advancePreset = false) => {
        clearThinkTimer();
        const r = rt.current;
        const s = sp.current;

        if (advancePreset) {
          r.pendingAdvance = true;
        }

        r.phase = "thinking";
        r.engineActive = true;
        r.streamTime = 0;
        r.swingPhase = "left";
        r.swingTime = SWING_DUR * 0.22;
        setPhase("thinking");

        s.converge.t = 0;
        s.spark.t = 0;
        s.docked.t = 0;
        s.replyH.t = 0;

        if (r.reduced) {
          s.converge.p = s.converge.v = 0;
          s.spark.p = s.spark.v = 0;
          s.docked.p = s.docked.v = 0;
          s.replyH.p = s.replyH.v = 0;
          applyFrame();
        } else {
          r.wake();
        }

        r.thinkTimer = window.setTimeout(() => {
          r.thinkTimer = null;
          if (!rt.current.engineActive || rt.current.phase !== "thinking") return;
          enterReplying();
        }, r.thinkDurationMs);
      },
      [applyFrame, clearThinkTimer, enterReplying]
    );

    const reset = useCallback(() => {
      clearThinkTimer();
      const r = rt.current;
      const s = sp.current;
      r.phase = "thinking";
      r.engineActive = false;
      r.pendingAdvance = false;
      r.streamTime = 0;
      r.swingPhase = "left";
      r.swingTime = SWING_DUR * 0.56;
      setPhase("thinking");

      s.converge.p = s.converge.t = s.converge.v = 0;
      s.spark.p = s.spark.t = s.spark.v = 0;
      s.docked.p = s.docked.t = s.docked.v = 0;
      s.replyH.p = s.replyH.t = s.replyH.v = 0;
      for (let i = 0; i < N; i++) { s.squash[i].p = s.squash[i].v = 0; }
      s.rebound[0].p = s.rebound[0].v = 0;
      s.rebound[1].p = s.rebound[1].v = 0;
      applyFrame();
    }, [applyFrame, clearThinkTimer]);

    useImperativeHandle(
      ref,
      () => ({
        startCycle,
        finishThinkingNow: enterReplying,
        reset,
      }),
      [enterReplying, reset, startCycle]
    );

    useLayoutEffect(() => {
      measureGeometry();
      applyFrame();
    }, [applyFrame, measureGeometry, presetIdx, phase]);

    useEffect(() => {
      const inner = replyInnerRef.current;
      const row = headerRowRef.current;
      const ro = new ResizeObserver(() => {
        measureGeometry();
        applyFrame();
      });
      if (inner) ro.observe(inner);
      if (row) ro.observe(row);
      let alive = true;
      document.fonts?.ready.then(() => {
        if (alive) {
          measureGeometry();
          applyFrame();
        }
      });
      return () => {
        alive = false;
        ro.disconnect();
      };
    }, [applyFrame, measureGeometry]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) {
          if (rt.current.phase === "replying") enterReplying();
          else applyFrame();
        }
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [applyFrame, enterReplying]);

    useEffect(() => {
      if (!autoRun || disabled) return;
      const id = window.setTimeout(() => startCycle(false), 380);
      return () => window.clearTimeout(id);
    }, [autoRun, disabled, startCycle]);

    useEffect(() => clearThinkTimer, [clearThinkTimer]);

    // Single demand-driven rAF engine (0% idle CPU when inactive, hidden, or settled in done)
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
          applyFrame();
          lastTs = 0;
          return;
        }

        const liveThinking = r.phase === "thinking" && r.engineActive && !document.hidden;
        if (liveThinking) {
          r.swingTime += dt;
          if (r.swingPhase === "left" && r.swingTime >= SWING_DUR) {
            r.swingTime -= SWING_DUR;
            r.swingPhase = "pulse_lr";
            s.rebound[0].p = KISS_OFFSET;
            s.rebound[0].v = -17;
            s.squash[0].v += 5.4;
            s.squash[1].v += 3.9;
          } else if (r.swingPhase === "pulse_lr" && r.swingTime >= PULSE_DUR) {
            r.swingTime -= PULSE_DUR;
            r.swingPhase = "right";
            s.squash[4].v += 4.9;
          } else if (r.swingPhase === "right" && r.swingTime >= SWING_DUR) {
            r.swingTime -= SWING_DUR;
            r.swingPhase = "pulse_rl";
            s.rebound[1].p = -KISS_OFFSET;
            s.rebound[1].v = 17;
            s.squash[4].v += 5.4;
            s.squash[3].v += 3.9;
          } else if (r.swingPhase === "pulse_rl" && r.swingTime >= PULSE_DUR) {
            r.swingTime -= PULSE_DUR;
            r.swingPhase = "left";
            s.squash[0].v += 4.9;
          }
        }

        let streaming = false;
        if (r.phase === "replying" && !document.hidden) {
          r.streamTime += dt;
          const totalStreamDur = Math.max(0, r.wordCount - 1) * WORD_STAGGER + WORD_FADE;
          if (r.streamTime >= totalStreamDur) {
            r.phase = "done";
            r.engineActive = false;
            setPhase("done");
            r.onReplyComplete?.(r.presets[r.presetIdx % r.presets.length].reply);
          } else {
            streaming = true;
          }
        }

        s.spark.t = r.phase !== "thinking" && s.converge.p > 0.52 ? 1 : 0;

        let moving = liveThinking || streaming;
        if (stepSpring(s.converge, SP.converge, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.spark, SP.spark, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.docked, SP.layout, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.replyH, SP.replyH, dt, 0.1, 0.5)) moving = true;
        for (let i = 0; i < N; i++) {
          if (stepSpring(s.squash[i], SP.squash, dt, 0.001, 0.01)) moving = true;
        }
        if (stepSpring(s.rebound[0], SP.kiss, dt, 0.005, 0.04)) moving = true;
        if (stepSpring(s.rebound[1], SP.kiss, dt, 0.005, 0.04)) moving = true;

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
        if (!document.hidden && (r.engineActive || r.phase === "replying") && !r.reduced) r.wake();
      };
      document.addEventListener("visibilitychange", onVis);
      return () => {
        document.removeEventListener("visibilitychange", onVis);
        r.wake = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [applyFrame]);

    const handleTriggerClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      e.stopPropagation();
      const r = rt.current;
      if (r.phase === "thinking") {
        if (!r.engineActive) startCycle(false);
        else enterReplying();
      } else {
        startCycle(true);
      }
    };

    const isFinished = phase === "done";

    return (
      <div
        data-testid="agent-thinking-reply"
        className={`relative w-[264px] max-w-full select-none ${className}`}
      >
        <button
          type="button"
          data-agent-interactive=""
          disabled={disabled}
          aria-label={
            phase === "thinking"
              ? "Agent is thinking. Click to reveal reply"
              : `${activePreset.thoughtLabel}. ${activePreset.reply} Click to replay`
          }
          onClick={handleTriggerClick}
          className="group/agent block w-full cursor-pointer rounded-[12px] px-[6px] py-[4px] text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45"
        >
          {/* Header row: centered 5-dot Newton loader (silent) -> left-docked AI spark + "Thought for 2s" */}
          <div ref={headerRowRef} className="flex h-[26px] items-center gap-[8px]">
            <span
              ref={iconSlotRef}
              aria-hidden="true"
              className="relative flex h-[26px] shrink-0 items-center justify-center overflow-visible"
            >
              <svg
                viewBox="-30 -13 60 26"
                width="60"
                height="26"
                className="shrink-0 overflow-visible"
              >
                {X_REST.map((_, i) => (
                  <circle
                    key={i}
                    ref={(el) => { dotRefs.current[i] = el; }}
                    r={R}
                    className="fill-[#141414] dark:fill-[#F2F2F2]"
                  />
                ))}
                <path
                  ref={sparkRef}
                  d="M0 -6.4 C0.65 -2.2 2.2 -0.65 6.4 0 C2.2 0.65 0.65 2.2 0 6.4 C-0.65 2.2 -2.2 0.65 -6.4 0 C-2.2 -0.65 -0.65 -2.2 0 -6.4 Z"
                  opacity="0"
                  className="fill-[#141414] dark:fill-[#F2F2F2]"
                />
              </svg>
            </span>

            <span
              ref={thoughtLabelRef}
              className="min-w-0 flex-1 truncate text-[12px] leading-none font-medium tracking-[-0.01em] text-[#787878] opacity-0 dark:text-[#7A7A7A]"
            >
              {activePreset.thoughtLabel}
            </span>

            <span
              aria-hidden="true"
              className={`shrink-0 text-[#8A8A8A] transition-opacity duration-150 dark:text-[#737373] ${
                isFinished
                  ? "opacity-0 [@media(hover:hover)]:group-hover/agent:opacity-100 group-focus-visible/agent:opacity-100"
                  : "opacity-0"
              }`}
            >
              <svg width="11.5" height="11.5" viewBox="0 0 14 14" fill="none">
                <path d="M3 7A4 4 0 1 1 4.4 10" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
                <path d="M2.6 4.2V7.2H5.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>

          {/* Spring-expanding streamed Agent reply */}
          <div ref={replyClipRef} className="overflow-hidden">
            <p
              ref={replyInnerRef}
              className="pt-[8px] text-[13.5px] leading-[1.52] font-normal tracking-[-0.012em] text-[#1D1D1D] dark:text-[#E6E6E6]"
            >
              {words.map((word, i) => (
                <span
                  key={`${presetIdx}-${i}`}
                  ref={(el) => { wordRefs.current[i] = el; }}
                  className="inline-block opacity-0"
                >
                  {word}
                  {i < words.length - 1 ? "\u00A0" : ""}
                </span>
              ))}
            </p>
          </div>
        </button>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {phase === "thinking" ? "Thinking" : activePreset.reply}
        </span>
      </div>
    );
  }
);
