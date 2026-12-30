"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export type AgentThinkingPhase = "thinking" | "replying" | "done";

export interface AgentThinkingReplyProps {
  /** Concise single-line Agent replies rotated across cycles. */
  replies?: readonly string[];
  /** Duration of the silent Newton momentum thinking phase before replying (default 2200ms). */
  thinkDurationMs?: number;
  /** Automatically start thinking and reveal reply on mount (default true). */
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

const DEFAULT_REPLIES: readonly string[] = [
  "Done. 3 tokens updated.",
  "Build passed. Zero warnings.",
  "Synced layout and focus ring.",
];

// Pure 5-circle stringless Newton impulse geometry (viewBox -30 -13 60 26)
const N = 5;
const R = 3.0; // 6px diameter — preserved cleanly when 5 circles merge into 1 settled bullet dot
const PITCH = 7.4;
const BASE_Y = 2.4;
const X_REST = Array.from({ length: N }, (_, i) => (i - 2) * PITCH);
const KISS_OFFSET = PITCH - R * 2; // 1.4px — closes gap so outer dot physically kisses neighbor on strike
const L_ARC = 16.5;
const MAX_ANGLE = 0.72;
const SWING_DUR = 0.50;
const PULSE_DUR = 0.098; // ~98ms readable momentum wave across the 3 stationary middle dots
const REST_OPACITY = 0.28;

const WORD_STAGGER = 0.052;
const WORD_FADE = 0.22;

const ICON_W_THINK = 58;
const ICON_W_DOT = 8;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  converge: mkCfg(340, 0.80),
  fuse: mkCfg(460, 0.64),
  slotW: mkCfg(310, 0.84),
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
      replies = DEFAULT_REPLIES,
      thinkDurationMs = 2200,
      autoRun = true,
      disabled = false,
      onReplyComplete,
      className = "",
    },
    ref
  ) {
    const safeReplies = replies.length > 0 ? replies : DEFAULT_REPLIES;

    const [phase, setPhase] = useState<AgentThinkingPhase>("thinking");
    const [replyIdx, setReplyIdx] = useState(0);

    const activeReply = safeReplies[replyIdx % safeReplies.length];
    const words = activeReply.split(" ");

    const iconSlotRef = useRef<HTMLSpanElement | null>(null);
    const dotRefs = useRef<(SVGCircleElement | null)[]>([]);
    const replyClipRef = useRef<HTMLSpanElement | null>(null);
    const replyInnerRef = useRef<HTMLSpanElement | null>(null);
    const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);

    const sp = useRef({
      converge: { p: 0, v: 0, t: 0 } as Spring1D,
      fuse: { p: 0, v: 0, t: 0 } as Spring1D, // Subtle scale pulse on center dot when absorbing the 4 outer dots
      iconW: { p: ICON_W_THINK, v: 0, t: ICON_W_THINK } as Spring1D,
      replyW: { p: 0, v: 0, t: 0 } as Spring1D,
      squash: Array.from({ length: N }, (): Spring1D => ({ p: 0, v: 0, t: 0 })),
      rebound: [
        { p: 0, v: 0, t: 0 } as Spring1D,
        { p: 0, v: 0, t: 0 } as Spring1D,
      ],
    });

    const rt = useRef({
      phase: "thinking" as AgentThinkingPhase,
      replyIdx: 0,
      engineActive: false,
      pendingAdvance: false,
      fusedPopped: false,
      reduced: false,
      swingPhase: "left" as SwingPhase,
      swingTime: SWING_DUR * 0.56, // Calm resting pose: left dot poised mid-arc
      streamTime: 0,
      wordCount: words.length,
      replyMeasuredW: 168,
      thinkTimer: null as number | null,
      thinkDurationMs,
      replies: safeReplies,
      disabled,
      onReplyComplete,
      wake: () => {},
    });

    useLayoutEffect(() => {
      rt.current.thinkDurationMs = thinkDurationMs;
      rt.current.replies = safeReplies;
      rt.current.disabled = disabled;
      rt.current.onReplyComplete = onReplyComplete;
      rt.current.wordCount = words.length;
    }, [thinkDurationMs, safeReplies, disabled, onReplyComplete, words.length]);

    const clearThinkTimer = useCallback(() => {
      if (rt.current.thinkTimer !== null) {
        window.clearTimeout(rt.current.thinkTimer);
        rt.current.thinkTimer = null;
      }
    }, []);

    const measureReplyWidth = useCallback(() => {
      const inner = replyInnerRef.current;
      if (!inner) return;
      const w = Math.ceil(inner.offsetWidth) + 2;
      if (w > 12) {
        rt.current.replyMeasuredW = w;
        if (rt.current.phase !== "thinking") {
          sp.current.replyW.t = w;
          if (rt.current.reduced) {
            sp.current.replyW.p = w;
            sp.current.replyW.v = 0;
          }
        }
      }
    }, []);

    const applyFrame = useCallback(() => {
      const s = sp.current;
      const r = rt.current;
      const conv = clamp(s.converge.p, 0, 1);

      // 1) Pure 5-circle stringless Newton impulse kinematics (with physical edge-kiss on strike)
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

      // 5 -> 1 object permanence: outer 4 circles collapse into center dot (i=2) and vanish on arrival;
      // center dot absorbs their mass with a crisp micro-pulse and settles cleanly as a 6px Swiss bullet.
      const outerVis = clamp(1 - Math.max(0, conv - 0.62) / 0.30, 0, 1);
      const fuseBoost = clamp(s.fuse.p, -0.15, 0.28);

      for (let i = 0; i < N; i++) {
        const el = dotRefs.current[i];
        if (!el) continue;
        const isCenter = i === 2;
        const x = lerp(xs[i], 0, conv);
        const y = lerp(ys[i], 0, conv);
        const sq = clamp(s.squash[i].p, -0.2, 0.2) * (1 - conv);
        const ps = pulseScales[i] * (1 - conv);
        const shrink = isCenter ? 1 + fuseBoost : lerp(1, 0.72, conv);
        const sx = (1 - sq + ps) * shrink;
        const sy = (1 + sq * 0.85 + ps) * shrink;
        const baseOp = REST_OPACITY + glows[i] * (1 - REST_OPACITY);
        const op = isCenter ? lerp(baseOp, 1, conv) : lerp(baseOp, 0.9, conv * 0.5) * outerVis;

        el.setAttribute(
          "transform",
          `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`
        );
        el.setAttribute("opacity", op.toFixed(3));
      }

      // 2) Single-axis symmetrical expansion: 58px loader -> 8px bullet dot as single-line reply unfolds
      const slot = iconSlotRef.current;
      if (slot) {
        slot.style.width = `${Math.max(ICON_W_DOT, s.iconW.p).toFixed(2)}px`;
      }

      const clip = replyClipRef.current;
      if (clip) {
        const w = Math.max(0, s.replyW.p);
        clip.style.width = `${w.toFixed(2)}px`;
        clip.style.opacity = clamp(w / Math.max(36, r.replyMeasuredW * 0.52), 0, 1).toFixed(3);
      }

      // 3) Blur-to-sharp single-line word streaming directly out of the settled 6px dot
      const wRefs = wordRefs.current;
      const showingReply = r.phase !== "thinking";
      for (let i = 0; i < r.wordCount; i++) {
        const wEl = wRefs[i];
        if (!wEl) continue;
        if (!showingReply) {
          if (s.replyW.p < 1.5) {
            wEl.style.opacity = "0";
            wEl.style.transform = "translate(5px, 0px)";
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
        wEl.style.transform = `translate(${((1 - eased) * 5).toFixed(2)}px, 0px)`;
        wEl.style.filter = wp > 0.01 && wp < 0.96 ? `blur(${((1 - eased) * 2.1).toFixed(2)}px)` : "none";
      }
    }, []);

    const enterReplying = useCallback(() => {
      clearThinkTimer();
      const r = rt.current;
      const s = sp.current;
      if (r.pendingAdvance) {
        r.pendingAdvance = false;
        r.replyIdx = (r.replyIdx + 1) % r.replies.length;
        setReplyIdx(r.replyIdx);
      }
      r.phase = "replying";
      r.fusedPopped = false;
      r.streamTime = 0;
      setPhase("replying");
      measureReplyWidth();

      s.converge.t = 1;
      s.iconW.t = ICON_W_DOT;
      s.replyW.t = r.replyMeasuredW;

      if (r.reduced) {
        r.phase = "done";
        r.engineActive = false;
        r.fusedPopped = true;
        setPhase("done");
        s.converge.p = s.converge.t = 1; s.converge.v = 0;
        s.fuse.p = s.fuse.t = 0; s.fuse.v = 0;
        s.iconW.p = s.iconW.t = ICON_W_DOT; s.iconW.v = 0;
        s.replyW.p = s.replyW.t = r.replyMeasuredW; s.replyW.v = 0;
        applyFrame();
        r.onReplyComplete?.(r.replies[r.replyIdx % r.replies.length]);
      } else {
        r.wake();
      }
    }, [applyFrame, clearThinkTimer, measureReplyWidth]);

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
        r.fusedPopped = false;
        r.streamTime = 0;
        r.swingPhase = "left";
        r.swingTime = SWING_DUR * 0.22;
        setPhase("thinking");

        s.converge.t = 0;
        s.iconW.t = ICON_W_THINK;
        s.replyW.t = 0;

        if (r.reduced) {
          s.converge.p = s.converge.v = 0;
          s.fuse.p = s.fuse.v = 0;
          s.iconW.p = ICON_W_THINK; s.iconW.v = 0;
          s.replyW.p = s.replyW.v = 0;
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
      r.fusedPopped = false;
      r.streamTime = 0;
      r.swingPhase = "left";
      r.swingTime = SWING_DUR * 0.56;
      setPhase("thinking");

      s.converge.p = s.converge.t = s.converge.v = 0;
      s.fuse.p = s.fuse.t = s.fuse.v = 0;
      s.iconW.p = s.iconW.t = ICON_W_THINK; s.iconW.v = 0;
      s.replyW.p = s.replyW.t = s.replyW.v = 0;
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
      measureReplyWidth();
      applyFrame();
    }, [applyFrame, measureReplyWidth, replyIdx, phase]);

    useEffect(() => {
      const inner = replyInnerRef.current;
      if (!inner) return;
      const ro = new ResizeObserver(() => {
        measureReplyWidth();
        applyFrame();
      });
      ro.observe(inner);
      let alive = true;
      document.fonts?.ready.then(() => {
        if (alive) {
          measureReplyWidth();
          applyFrame();
        }
      });
      return () => {
        alive = false;
        ro.disconnect();
      };
    }, [applyFrame, measureReplyWidth]);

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

        // Single physical absorption pulse when the 4 outer circles arrive at the center dot
        if (r.phase !== "thinking" && !r.fusedPopped && s.converge.p > 0.64) {
          r.fusedPopped = true;
          s.fuse.v += 5.8;
        }

        let streaming = false;
        if (r.phase === "replying" && !document.hidden) {
          r.streamTime += dt;
          const totalStreamDur = Math.max(0, r.wordCount - 1) * WORD_STAGGER + WORD_FADE;
          if (r.streamTime >= totalStreamDur) {
            r.phase = "done";
            r.engineActive = false;
            setPhase("done");
            r.onReplyComplete?.(r.replies[r.replyIdx % r.replies.length]);
          } else {
            streaming = true;
          }
        }

        let moving = liveThinking || streaming;
        if (stepSpring(s.converge, SP.converge, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.fuse, SP.fuse, dt, 0.001, 0.01)) moving = true;
        if (stepSpring(s.iconW, SP.slotW, dt, 0.08, 0.4)) moving = true;
        if (stepSpring(s.replyW, SP.slotW, dt, 0.1, 0.5)) moving = true;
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

    return (
      <div
        data-testid="agent-thinking-reply"
        className={`relative inline-flex max-w-full items-center justify-center select-none ${className}`}
      >
        <button
          type="button"
          data-agent-interactive=""
          disabled={disabled}
          aria-label={
            phase === "thinking"
              ? "Agent is thinking. Click to reveal reply"
              : `${activeReply} Click to replay`
          }
          onClick={handleTriggerClick}
          className="inline-flex h-[32px] max-w-full cursor-pointer items-center justify-center rounded-[10px] px-[6px] outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/35 disabled:cursor-default dark:focus-visible:outline-white/45"
        >
          {/* 5 circles physically merging into 1 calm 6px Swiss bullet dot */}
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
            </svg>
          </span>

          {/* Single-line crisp Agent reply expanding horizontally right out of the merged dot */}
          <span ref={replyClipRef} className="inline-flex h-[26px] items-center overflow-hidden">
            <span
              ref={replyInnerRef}
              className="inline-flex w-max items-center pl-[10px] text-[13.5px] leading-none font-normal tracking-[-0.014em] whitespace-nowrap text-[#191919] dark:text-[#EBEBEB]"
            >
              {words.map((word, i) => (
                <span
                  key={`${replyIdx}-${i}`}
                  ref={(el) => { wordRefs.current[i] = el; }}
                  className="inline-block opacity-0"
                >
                  {word}
                  {i < words.length - 1 ? "\u00A0" : ""}
                </span>
              ))}
            </span>
          </span>
        </button>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {phase === "thinking" ? "Thinking" : activeReply}
        </span>
      </div>
    );
  }
);
