"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface ConfettiButtonProps {
  children?: React.ReactNode;
  label?: string;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onCelebrate?: () => void;
  className?: string;
}

export interface ConfettiButtonHandle {
  celebrate: () => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }

interface SparkParticle {
  kind: "spark";
  x: number; y: number; vx: number; vy: number;
  age: number; life: number; size: number; color: string; flicker: number; glow: boolean;
}

interface ConfettiParticle {
  kind: "confetti";
  shape: "streamer" | "ribbon" | "diamond" | "dot";
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; z: number;
  rot: number; rotV: number;
  tilt: number; tiltV: number;
  wobble: number; wobbleV: number; wobbleAmp: number;
  age: number; life: number; color: string;
}

type BurstParticle = SparkParticle | ConfettiParticle;

interface CapsuleRing {
  cx: number; cy: number; w: number; h: number;
  age: number; life: number; maxPad: number; color: string;
}

interface StarFlash {
  x: number; y: number; age: number; life: number; maxR: number; color: string;
}

const CANVAS_PAD_X = 152;
const CANVAS_PAD_TOP = 144;
const CANVAS_PAD_BOTTOM = 110;
const MAX_PARTICLES = 260;

const LIGHT_CONFETTI = ["#F43F5E", "#F59E0B", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899"] as const;
const LIGHT_SPARKS = ["#EA580C", "#E11D48", "#D97706", "#2563EB", "#059669"] as const;
const DARK_CONFETTI = ["#FCD34D", "#FB7185", "#38BDF8", "#34D399", "#C084FC", "#F4F4F5"] as const;
const DARK_SPARKS = ["#FEF08A", "#FBBF24", "#FB7185", "#7DD3FC", "#FFFFFF"] as const;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  press: mkCfg(640, 0.76),
  pop: mkCfg(520, 0.56),
  cock: mkCfg(440, 0.78),
  kick: mkCfg(500, 0.52),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

/** Draws a stadium/pill rounded-rect path matching the button silhouette cleanly. */
function traceCapsule(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number) {
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  const r = Math.min(w, h) * 0.5;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, cy, r, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, cy, r, Math.PI * 0.5, Math.PI * 1.5);
  ctx.closePath();
}

export const ConfettiButton = forwardRef<ConfettiButtonHandle, ConfettiButtonProps>(
  function ConfettiButton(
    {
      children,
      label = "Celebrate",
      disabled = false,
      onClick,
      onCelebrate,
      className = "",
    },
    ref
  ) {
    const [liveStatus, setLiveStatus] = useState("");

    const dom = useRef({
      btn: null as HTMLButtonElement | null,
      icon: null as SVGSVGElement | null,
      canvas: null as HTMLCanvasElement | null,
    });

    const sp = useRef({
      press: { p: 0, v: 0, t: 0 } as Spring1D,
      pop: { p: 0, v: 0, t: 0 } as Spring1D,
      cock: { p: 0, v: 0, t: 0 } as Spring1D,
      kick: { p: 0, v: 0, t: 0 } as Spring1D,
    });

    const rt = useRef({
      btnW: 120,
      btnH: 40,
      canvasW: 120 + CANVAS_PAD_X * 2,
      canvasH: 40 + CANVAS_PAD_TOP + CANVAS_PAD_BOTTOM,
      dpr: 1,
      hovered: false,
      lastFireMs: 0,
      combo: 0,
      particles: [] as BurstParticle[],
      rings: [] as CapsuleRing[],
      flashes: [] as StarFlash[],
      crackleTimers: [] as number[],
      reduced: false,
      disabled,
      onCelebrate,
      wake: () => {},
    });

    useLayoutEffect(() => {
      Object.assign(rt.current, { disabled, onCelebrate });
    }, [disabled, onCelebrate]);

    const clearCrackles = useCallback(() => {
      for (const id of rt.current.crackleTimers) window.clearTimeout(id);
      rt.current.crackleTimers = [];
    }, []);

    const syncCanvasSize = useCallback(() => {
      const btn = dom.current.btn;
      const canvas = dom.current.canvas;
      if (!btn || !canvas) return;
      const bw = Math.round(btn.offsetWidth);
      const bh = Math.round(btn.offsetHeight);
      if (bw <= 0 || bh <= 0) return;

      const r = rt.current;
      const cw = bw + CANVAS_PAD_X * 2;
      const ch = bh + CANVAS_PAD_TOP + CANVAS_PAD_BOTTOM;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (r.btnW === bw && r.btnH === bh && r.canvasW === cw && r.canvasH === ch && r.dpr === dpr && canvas.width === Math.round(cw * dpr)) {
        return;
      }
      r.btnW = bw;
      r.btnH = bh;
      r.canvasW = cw;
      r.canvasH = ch;
      r.dpr = dpr;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }, []);

    const applyFrame = useCallback(() => {
      const d = dom.current, s = sp.current;
      if (d.btn) {
        const sc = 1 - s.press.p * 0.055 + s.pop.p * 0.045;
        const ty = s.press.p * 1.2 - s.pop.p * 1.8;
        d.btn.style.transform =
          Math.abs(sc - 1) > 0.0005 || Math.abs(ty) > 0.02
            ? `translate(0px, ${ty.toFixed(2)}px) scale(${sc.toFixed(4)})`
            : "translate(0px, 0px) scale(1)";
      }
      if (d.icon) {
        // Cock pulls back (-14deg max) on hover/press; kick snaps forward (+12deg) on burst
        const rot = -s.cock.p * 14 + s.kick.p * 14;
        const sc = 1 + s.cock.p * 0.07 + Math.abs(s.kick.p) * 0.14;
        d.icon.style.transform =
          Math.abs(rot) > 0.05 || Math.abs(sc - 1) > 0.002
            ? `rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`
            : "rotate(0deg) scale(1)";
      }
    }, []);

    const drawCanvas = useCallback((dt: number) => {
      const canvas = dom.current.canvas;
      const r = rt.current;
      if (!canvas) return false;
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;

      ctx.clearRect(0, 0, r.canvasW, r.canvasH);
      if (r.particles.length === 0 && r.rings.length === 0 && r.flashes.length === 0) return false;

      // 1) Capsule-shaped shockwave peeling cleanly off the pill outline
      for (let i = r.rings.length - 1; i >= 0; i--) {
        const ring = r.rings[i];
        ring.age += dt;
        if (ring.age >= ring.life) { r.rings.splice(i, 1); continue; }
        const t = ring.age / ring.life;
        const ease = 1 - Math.pow(1 - t, 3);
        const pad = ring.maxPad * ease;
        ctx.save();
        traceCapsule(ctx, ring.cx, ring.cy, ring.w + pad * 2, ring.h + pad * 2);
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = (1 - t) * (1 - t) * 0.42;
        ctx.lineWidth = Math.max(0.55, 2.1 * (1 - t));
        ctx.stroke();
        ctx.restore();
      }

      // 2) Crisp 4-point star glint flashes for mid-air apex firework crackles
      for (let i = r.flashes.length - 1; i >= 0; i--) {
        const fl = r.flashes[i];
        fl.age += dt;
        if (fl.age >= fl.life) { r.flashes.splice(i, 1); continue; }
        const t = fl.age / fl.life;
        const rad = fl.maxR * Math.sin(t * Math.PI);
        const alpha = (1 - t) * 0.85;
        ctx.save();
        ctx.translate(fl.x, fl.y);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = fl.color;
        ctx.lineWidth = 1.25;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-rad, 0); ctx.lineTo(rad, 0);
        ctx.moveTo(0, -rad); ctx.lineTo(0, rad);
        ctx.stroke();
        ctx.restore();
      }

      // 3) Step & draw 50/50 firework sparks + 3D depth confetti & curved streamers
      const sparkDrag = Math.pow(0.055, dt);
      const confettiDrag = Math.pow(0.082, dt);

      for (let i = r.particles.length - 1; i >= 0; i--) {
        const p = r.particles[i];
        p.age += dt;
        if (p.age >= p.life || p.y > r.canvasH + 16) {
          r.particles.splice(i, 1);
          continue;
        }
        const t = p.age / p.life;

        if (p.kind === "spark") {
          p.vx *= sparkDrag;
          p.vy = p.vy * sparkDrag + 130 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          const trailSec = clamp(0.048 * (1 - t * 0.5), 0.014, 0.048);
          const tx = p.x - p.vx * trailSec;
          const ty = p.y - p.vy * trailSec;
          const twinkle = t > 0.52 ? 0.48 + 0.52 * Math.sin(p.age * 52 + p.flicker) : 1;
          const alpha = clamp((1 - t * t) * twinkle, 0, 1);
          const lw = p.size * (1 - t * 0.4);

          ctx.save();
          ctx.lineCap = "round";
          // Soft luminous outer halo on dark sky
          if (p.glow) {
            ctx.globalAlpha = alpha * 0.24;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = lw * 2.9;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();

          ctx.fillStyle = p.glow ? "#FFFFFF" : p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, lw * 0.52, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          p.vx *= confettiDrag;
          p.vy = p.vy * confettiDrag + 190 * dt;
          const termVy = 72 + p.z * 10;
          if (p.vy > termVy) p.vy += (termVy - p.vy) * Math.min(1, dt * 4.5);
          p.wobble += p.wobbleV * dt;
          p.x += (p.vx + Math.cos(p.wobble) * p.wobbleAmp * p.z) * dt;
          p.y += p.vy * dt;
          p.rot += p.rotV * dt;
          p.tilt += p.tiltV * dt;

          const fade = t > 0.72 ? clamp((1 - t) / 0.28, 0, 1) : 1;
          const depthAlpha = 0.76 + 0.24 * clamp((p.z - 0.75) / 0.43, 0, 1);
          const tiltCos = Math.cos(p.tilt);

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(p.z, p.z);
          ctx.globalAlpha = fade * depthAlpha;

          if (p.shape === "streamer") {
            // Sinuous curved serpentine paper ribbon rippling with live tilt phase
            const sy = Math.abs(tiltCos) < 0.24 ? (tiltCos < 0 ? -0.24 : 0.24) : tiltCos;
            ctx.scale(1, sy);
            const hw = p.w * 0.5;
            const amp = p.h * (0.7 + 0.3 * Math.sin(p.wobble * 1.4));
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2.3;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(-hw, 0);
            ctx.quadraticCurveTo(-hw * 0.5, -amp, 0, 0);
            ctx.quadraticCurveTo(hw * 0.5, amp, hw, 0);
            ctx.stroke();
          } else if (p.shape === "ribbon") {
            const sy = Math.abs(tiltCos) < 0.14 ? (tiltCos < 0 ? -0.14 : 0.14) : tiltCos;
            ctx.scale(1, sy);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
            if (tiltCos < 0) {
              ctx.fillStyle = "rgba(0,0,0,0.22)";
              ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
            }
          } else if (p.shape === "diamond") {
            ctx.scale(1, Math.max(0.22, Math.abs(tiltCos)));
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(0, -p.w * 0.55);
            ctx.lineTo(p.w * 0.48, 0);
            ctx.lineTo(0, p.w * 0.55);
            ctx.lineTo(-p.w * 0.48, 0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      return r.particles.length > 0 || r.rings.length > 0 || r.flashes.length > 0;
    }, []);

    /** Spawns a crisp 2nd-beat firework crackle bloom in mid-air near the arc apex. */
    const spawnApexCrackle = useCallback((x: number, y: number, isDark: boolean) => {
      const r = rt.current;
      const sparkPalette = isDark ? DARK_SPARKS : LIGHT_SPARKS;
      const mainColor = pick(sparkPalette);

      r.flashes.push({ x, y, age: 0, life: 0.16, maxR: 7.5, color: isDark ? "#FFFFFF" : mainColor });

      const rays = 7;
      const baseRot = rand(0, Math.PI * 2);
      for (let i = 0; i < rays; i++) {
        const angle = baseRot + (i / rays) * Math.PI * 2 + rand(-0.18, 0.18);
        const speed = rand(65, 138);
        r.particles.push({
          kind: "spark",
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          life: rand(0.24, 0.4),
          size: rand(1.35, 1.95),
          color: i % 2 === 0 ? mainColor : pick(sparkPalette),
          flicker: rand(0, Math.PI * 2),
          glow: isDark,
        });
      }
      if (r.particles.length > MAX_PARTICLES) {
        r.particles.splice(0, r.particles.length - MAX_PARTICLES);
      }
      r.wake();
    }, []);

    const fireBurst = useCallback((notify = true) => {
      syncCanvasSize();
      const r = rt.current, s = sp.current;
      const now = performance.now();
      r.combo = now - r.lastFireMs < 900 ? Math.min(2, r.combo + 1) : 0;
      r.lastFireMs = now;
      const energy = 1 + r.combo * 0.13; // 1.0x -> 1.13x -> 1.26x on rapid clicks

      const cx = CANVAS_PAD_X + r.btnW * 0.5;
      const cy = CANVAS_PAD_TOP + r.btnH * 0.5;
      const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
      const confettiPalette = isDark ? DARK_CONFETTI : LIGHT_CONFETTI;
      const sparkPalette = isDark ? DARK_SPARKS : LIGHT_SPARKS;

      if (r.reduced) {
        r.rings.push({
          cx, cy, w: r.btnW, h: r.btnH, age: 0, life: 0.34, maxPad: 18,
          color: isDark ? "#FCD34D" : "#141414",
        });
      } else {
        s.pop.v = 19 * energy;
        s.kick.v = 22 * energy;
        s.cock.t = r.hovered ? 0.5 : 0;

        // Pill-hugging capsule shockwave peeling cleanly off the button silhouette
        r.rings.push({
          cx, cy, w: r.btnW, h: r.btnH, age: 0, life: 0.3, maxPad: 24 * energy,
          color: isDark ? "#FDE68A" : "#141414",
        });

        // Layer 1 (50%): Focused upper-arc & shoulder firework sparks (clean, zero messy bottom scatter)
        const sparkCount = Math.round(22 * energy);
        const halfW = r.btnW * 0.44;
        for (let i = 0; i < sparkCount; i++) {
          const u = (i / Math.max(1, sparkCount - 1)) * 2 - 1;
          const angle = -Math.PI * 0.5 + u * 1.18 + rand(-0.1, 0.1);
          const speed = rand(180, 340) * (0.94 + 0.08 * energy);
          r.particles.push({
            kind: "spark",
            x: cx + u * halfW + rand(-3, 3),
            y: CANVAS_PAD_TOP + 2 + Math.abs(u) * 8,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            age: 0,
            life: rand(0.32, 0.54),
            size: rand(1.6, 2.35),
            color: pick(sparkPalette),
            flicker: rand(0, Math.PI * 2),
            glow: isDark,
          });
        }

        // Layer 2 (50%): 3D depth confetti ribbons, sinuous curved streamers, diamonds & dots
        const confettiCount = Math.round(28 * energy);
        for (let i = 0; i < confettiCount; i++) {
          const sideBias = (i / Math.max(1, confettiCount - 1)) * 2 - 1;
          const angle = -Math.PI * 0.5 + sideBias * 1.04 + rand(-0.13, 0.13);
          const z = rand(0.76, 1.18);
          const speed = rand(175, 345) * (0.88 + z * 0.12);
          const roll = Math.random();
          const shape: ConfettiParticle["shape"] =
            roll < 0.32 ? "streamer" : roll < 0.72 ? "ribbon" : roll < 0.88 ? "diamond" : "dot";
          r.particles.push({
            kind: "confetti",
            shape,
            x: cx + sideBias * (r.btnW * 0.38) + rand(-3, 3),
            y: CANVAS_PAD_TOP + 2 + rand(-2, 2),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            w: shape === "streamer" ? rand(10.5, 14.5) : shape === "ribbon" ? rand(6.4, 8.8) : shape === "diamond" ? rand(4.4, 5.5) : rand(2.3, 3.1),
            h: shape === "streamer" ? rand(2.4, 3.6) : shape === "ribbon" ? rand(2.8, 3.8) : rand(4.4, 5.5),
            z,
            rot: rand(0, Math.PI * 2),
            rotV: rand(-8.5, 8.5),
            tilt: rand(0, Math.PI * 2),
            tiltV: rand(7.5, 15.5) * (Math.random() < 0.5 ? 1 : -1),
            wobble: rand(0, Math.PI * 2),
            wobbleV: rand(5, 9),
            wobbleAmp: rand(14, 30),
            age: 0,
            life: rand(1.15, 1.9),
            color: pick(confettiPalette),
          });
        }

        // 2nd-beat mid-air apex firework crackles ("bang -> sparkle-pop" cadence)
        const crackleOffsets = r.combo >= 1
          ? [[-72, -58, 135], [-18, -86, 185], [34, -76, 225], [76, -52, 270]]
          : [[-64, -58, 145], [0, -84, 195], [64, -56, 245]];
        for (const [ox, oy, delay] of crackleOffsets) {
          const timerId = window.setTimeout(() => {
            rt.current.crackleTimers = rt.current.crackleTimers.filter((id) => id !== timerId);
            spawnApexCrackle(cx + ox + rand(-10, 10), CANVAS_PAD_TOP + oy + rand(-8, 8), isDark);
          }, delay);
          r.crackleTimers.push(timerId);
        }

        if (r.particles.length > MAX_PARTICLES) {
          r.particles.splice(0, r.particles.length - MAX_PARTICLES);
        }
      }

      if (notify) {
        r.onCelebrate?.();
        setLiveStatus("Celebration triggered");
      }
      r.wake();
    }, [spawnApexCrackle, syncCanvasSize]);

    useLayoutEffect(() => {
      syncCanvasSize();
      applyFrame();
    }, [applyFrame, syncCanvasSize]);

    useEffect(() => {
      const el = dom.current.btn;
      if (!el || typeof ResizeObserver === "undefined") return;
      syncCanvasSize();
      const ro = new ResizeObserver(syncCanvasSize);
      ro.observe(el);
      return () => ro.disconnect();
    }, [syncCanvasSize]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => { rt.current.reduced = mq.matches; };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, []);

    useEffect(() => clearCrackles, [clearCrackles]);

    // Single demand-driven rAF engine (steps button springs + 50/50 canvas; 0% idle CPU)
    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const s = sp.current;
        let moving = false;
        if (!r.reduced) {
          if (stepSpring(s.press, SP.press, dt, 0.002, 0.01)) moving = true;
          if (stepSpring(s.pop, SP.pop, dt, 0.002, 0.01)) moving = true;
          if (stepSpring(s.cock, SP.cock, dt, 0.002, 0.01)) moving = true;
          if (stepSpring(s.kick, SP.kick, dt, 0.002, 0.01)) moving = true;
          applyFrame();
        }
        if (drawCanvas(dt)) moving = true;
        if (moving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, drawCanvas]);

    useImperativeHandle(ref, () => ({
      celebrate: () => fireBurst(false),
      reset: () => {
        clearCrackles();
        const r = rt.current, s = sp.current;
        r.particles = [];
        r.rings = [];
        r.flashes = [];
        r.combo = 0;
        r.hovered = false;
        for (const a of [s.press, s.pop, s.cock, s.kick]) { a.p = a.t = a.v = 0; }
        applyFrame();
        const canvas = dom.current.canvas;
        const ctx = canvas?.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, r.canvasW, r.canvasH);
      },
    }), [applyFrame, clearCrackles, fireBurst]);

    return (
      <div
        data-testid="confetti-button"
        data-confetti-interactive=""
        className={`relative isolate inline-flex items-center justify-center select-none ${className}`}
      >
        {/* Overflowing Retina celebration canvas layered behind button (erupts cleanly from pill rim) */}
        <canvas
          ref={(el) => { dom.current.canvas = el; }}
          aria-hidden="true"
          className="pointer-events-none absolute z-0"
          style={{
            left: -CANVAS_PAD_X,
            right: -CANVAS_PAD_X,
            top: -CANVAS_PAD_TOP,
            bottom: -CANVAS_PAD_BOTTOM,
            width: `calc(100% + ${CANVAS_PAD_X * 2}px)`,
            height: `calc(100% + ${CANVAS_PAD_TOP + CANVAS_PAD_BOTTOM}px)`,
          }}
        />

        <button
          ref={(el) => { dom.current.btn = el; }}
          type="button"
          disabled={disabled}
          onPointerEnter={(e) => {
            if (disabled || e.pointerType === "touch" || rt.current.reduced) return;
            rt.current.hovered = true;
            sp.current.cock.t = 0.5;
            rt.current.wake();
          }}
          onPointerDown={() => {
            if (disabled || rt.current.reduced) return;
            sp.current.press.t = 1;
            sp.current.cock.t = 1;
            rt.current.wake();
          }}
          onPointerUp={() => {
            sp.current.press.t = 0;
            sp.current.cock.t = rt.current.hovered ? 0.5 : 0;
            if (!rt.current.reduced) rt.current.wake();
          }}
          onPointerLeave={() => {
            rt.current.hovered = false;
            sp.current.press.t = 0;
            sp.current.cock.t = 0;
            if (!rt.current.reduced) rt.current.wake();
          }}
          onPointerCancel={() => {
            sp.current.press.t = 0;
            sp.current.cock.t = rt.current.hovered ? 0.5 : 0;
            if (!rt.current.reduced) rt.current.wake();
          }}
          onClick={(e) => {
            if (disabled) return;
            sp.current.press.t = 0;
            fireBurst(true);
            onClick?.(e);
          }}
          className="relative z-10 inline-flex h-[40px] cursor-pointer items-center justify-center gap-[8px] rounded-full bg-[#141414] px-[18px] text-[13.5px] leading-none font-medium tracking-[-0.01em] text-[#FFFFFF] shadow-[0_2px_8px_-2px_rgba(0,0,0,0.24)] transition-colors duration-150 outline-none [@media(hover:hover)]:hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black/40 disabled:pointer-events-none dark:bg-[#F2F2F2] dark:text-[#141414] dark:shadow-none dark:[@media(hover:hover)]:hover:bg-[#FFFFFF] dark:focus-visible:outline-white/50"
        >
          {/* Minimalist geometric party-popper cone + micro sparks */}
          <svg
            ref={(el) => { dom.current.icon = el; }}
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M2.6 13.4L5.6 5.2L10.8 10.4L2.6 13.4Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M9.6 3.2L10.2 4.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M12.9 5.9L11.3 6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M12.3 2.7L10.8 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span>{children ?? label}</span>
        </button>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </span>
      </div>
    );
  }
);
