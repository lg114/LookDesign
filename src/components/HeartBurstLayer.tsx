"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import { clamp, easeOutCubic, easeOutExpo, easeOutQuad } from "@/lib/motion";

export interface BurstInstance {
  id: number;
  startTs: number;
  rotationOffset: number;
}

export interface HeartBurstConfig {
  size: number;
  ringDur: number;
  burstDur: number;
  ringStart: number;
  ringSpan: number;
  ringStroke: number;
  rayStart: number;
  rayEndEven: number;
  rayEndOdd: number;
  rayStrokeEven: number;
  rayStrokeOdd: number;
  dotStart: number;
  dotSpanEven: number;
  dotSpanOdd: number;
  dotRadEven: number;
  dotRadOdd: number;
  subStart: number;
  subSpanEven: number;
  subSpanOdd: number;
  subRad: number;
  primaryStroke: string;
}

interface BurstDomRefs {
  ring: SVGCircleElement | null;
  rays: (SVGLineElement | null)[];
  mainDots: (SVGCircleElement | null)[];
  subDots: (SVGCircleElement | null)[];
}

const RAY_INDICES = [0, 1, 2, 3, 4, 5] as const;
const DEG_TO_RAD = Math.PI / 180;

export function HeartBurstLayer({
  bursts,
  config,
  onPrune,
}: {
  bursts: readonly BurstInstance[];
  config: HeartBurstConfig;
  onPrune: (cutoffTs: number) => void;
}) {
  const burstsRef = useRef(bursts);
  const configRef = useRef(config);
  const onPruneRef = useRef(onPrune);
  const domMapRef = useRef(new Map<number, BurstDomRefs>());
  const rafIdRef = useRef(0);

  useLayoutEffect(() => {
    burstsRef.current = bursts;
    configRef.current = config;
    onPruneRef.current = onPrune;
  }, [bursts, config, onPrune]);

  // Clean up orphaned map entries whenever burst IDs are pruned
  useEffect(() => {
    if (domMapRef.current.size === 0) return;
    if (bursts.length === 0) {
      domMapRef.current.clear();
      return;
    }
    const alive = new Set(bursts.map((b) => b.id));
    for (const id of domMapRef.current.keys()) {
      if (!alive.has(id)) domMapRef.current.delete(id);
    }
  }, [bursts]);

  // Single uninterrupted demand-driven rAF loop: never drops overlapping rapid-click bursts on prune
  useEffect(() => {
    if (bursts.length === 0) return;
    if (rafIdRef.current !== 0) return;

    const tick = (now: number) => {
      rafIdRef.current = 0;
      const cfg = configRef.current;
      const center = cfg.size * 0.5;
      const current = burstsRef.current;
      if (current.length === 0) return;

      let hasAlive = false;
      let hasExpired = false;

      for (const burst of current) {
        const elapsed = now - burst.startTs;
        if (elapsed >= cfg.burstDur) {
          hasExpired = true;
          continue;
        }
        hasAlive = true;
        const dom = domMapRef.current.get(burst.id);
        if (!dom) continue;

        if (dom.ring) {
          const rt = clamp(elapsed / cfg.ringDur, 0, 1);
          if (rt >= 1) {
            dom.ring.setAttribute("opacity", "0");
            dom.ring.setAttribute("stroke-width", "0");
          } else {
            const r = cfg.ringStart + cfg.ringSpan * easeOutCubic(rt);
            const sw = cfg.ringStroke * (1 - easeOutQuad(rt));
            const op = rt < 0.4 ? 0.78 : 0.78 * (1 - (rt - 0.4) / 0.6);
            dom.ring.setAttribute("r", r.toFixed(2));
            dom.ring.setAttribute("stroke-width", Math.max(0, sw).toFixed(2));
            dom.ring.setAttribute("opacity", Math.max(0, op).toFixed(3));
          }
        }

        const bt = clamp(elapsed / cfg.burstDur, 0, 1);
        for (let i = 0; i < 6; i++) {
          const even = i % 2 === 0;
          const baseDeg = i * 60 + burst.rotationOffset;
          const rad = baseDeg * DEG_TO_RAD;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);

          const ray = dom.rays[i];
          if (ray) {
            const delay = even ? 0.02 : 0.05;
            const lt = clamp((bt - delay) / (0.72 - delay), 0, 1);
            if (lt <= 0 || lt >= 1) {
              ray.setAttribute("opacity", "0");
            } else {
              const span = (even ? cfg.rayEndEven : cfg.rayEndOdd) - cfg.rayStart;
              const rHead = cfg.rayStart + span * easeOutExpo(lt);
              const rTail = cfg.rayStart + span * easeOutCubic(Math.max(0, (lt - 0.18) / 0.82));
              const sw = (even ? cfg.rayStrokeEven : cfg.rayStrokeOdd) * (1 - lt * 0.72);
              const op = lt < 0.68 ? 0.92 : 0.92 * (1 - (lt - 0.68) / 0.32);
              ray.setAttribute("x1", (center + cos * rTail).toFixed(2));
              ray.setAttribute("y1", (center + sin * rTail).toFixed(2));
              ray.setAttribute("x2", (center + cos * rHead).toFixed(2));
              ray.setAttribute("y2", (center + sin * rHead).toFixed(2));
              ray.setAttribute("stroke-width", Math.max(0.2, sw).toFixed(2));
              ray.setAttribute("opacity", Math.max(0, op).toFixed(3));
            }
          }

          const dotDeg = baseDeg + 30 + (even ? 3 : -3) * bt;
          const dotRad = dotDeg * DEG_TO_RAD;

          const mainDot = dom.mainDots[i];
          if (mainDot) {
            const delay = even ? 0.05 : 0.08;
            const dtDot = clamp((bt - delay) / (0.92 - delay), 0, 1);
            if (dtDot <= 0 || dtDot >= 1) {
              mainDot.setAttribute("opacity", "0");
              mainDot.setAttribute("r", "0");
            } else {
              const dist = cfg.dotStart + (even ? cfg.dotSpanEven : cfg.dotSpanOdd) * easeOutCubic(dtDot);
              const radPx = (even ? cfg.dotRadEven : cfg.dotRadOdd) * (1 - easeOutQuad(dtDot));
              const op = dtDot < 0.55 ? 0.92 : 0.92 * (1 - (dtDot - 0.55) / 0.45);
              mainDot.setAttribute("cx", (center + Math.cos(dotRad) * dist).toFixed(2));
              mainDot.setAttribute("cy", (center + Math.sin(dotRad) * dist).toFixed(2));
              mainDot.setAttribute("r", Math.max(0, radPx).toFixed(2));
              mainDot.setAttribute("opacity", Math.max(0, op).toFixed(3));
            }
          }

          const subDot = dom.subDots[i];
          if (subDot) {
            const delay = even ? 0.1 : 0.13;
            const dtSub = clamp((bt - delay) / (1 - delay), 0, 1);
            if (dtSub <= 0 || dtSub >= 1) {
              subDot.setAttribute("opacity", "0");
              subDot.setAttribute("r", "0");
            } else {
              const subRad = (dotDeg + (even ? -8 : 8)) * DEG_TO_RAD;
              const dist = cfg.subStart + (even ? cfg.subSpanEven : cfg.subSpanOdd) * easeOutCubic(dtSub);
              const radPx = cfg.subRad * (1 - easeOutQuad(dtSub));
              const op = dtSub < 0.5 ? 0.72 : 0.72 * (1 - (dtSub - 0.5) / 0.5);
              subDot.setAttribute("cx", (center + Math.cos(subRad) * dist).toFixed(2));
              subDot.setAttribute("cy", (center + Math.sin(subRad) * dist).toFixed(2));
              subDot.setAttribute("r", Math.max(0, radPx).toFixed(2));
              subDot.setAttribute("opacity", Math.max(0, op).toFixed(3));
            }
          }
        }
      }

      if (hasExpired) onPruneRef.current(now - cfg.burstDur);
      if (hasAlive) rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [bursts.length]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== 0) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  if (bursts.length === 0) return null;

  const setDomRef = (id: number, assign: (entry: BurstDomRefs) => void, mounting: boolean) => {
    let entry = domMapRef.current.get(id);
    if (!entry) {
      if (!mounting) return;
      entry = { ring: null, rays: [], mainDots: [], subDots: [] };
      domMapRef.current.set(id, entry);
    }
    assign(entry);
  };

  const c = config.size / 2;
  return (
    <svg
      viewBox={`0 0 ${config.size} ${config.size}`}
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
      style={{ width: `${config.size}px`, height: `${config.size}px` }}
    >
      {bursts.map((b) => (
        <g key={b.id}>
          <circle
            ref={(el) => setDomRef(b.id, (e) => { e.ring = el; }, Boolean(el))}
            cx={c}
            cy={c}
            r={config.ringStart}
            stroke={config.primaryStroke}
            strokeWidth={config.ringStroke}
            opacity="0"
          />
          {RAY_INDICES.map((i) => (
            <React.Fragment key={i}>
              <line
                ref={(el) => setDomRef(b.id, (e) => { e.rays[i] = el; }, Boolean(el))}
                x1={c}
                y1={c}
                x2={c}
                y2={c}
                stroke={i % 2 === 0 ? config.primaryStroke : "var(--state-liked-secondary, #FDA4B8)"}
                strokeLinecap="round"
                strokeWidth={config.rayStrokeEven}
                opacity="0"
              />
              <circle
                ref={(el) => setDomRef(b.id, (e) => { e.mainDots[i] = el; }, Boolean(el))}
                cx={c}
                cy={c}
                r="0"
                fill={i % 2 === 0 ? config.primaryStroke : "var(--state-liked-secondary, #FDA4B8)"}
                opacity="0"
              />
              <circle
                ref={(el) => setDomRef(b.id, (e) => { e.subDots[i] = el; }, Boolean(el))}
                cx={c}
                cy={c}
                r="0"
                fill="var(--state-liked-soft, #FFE4EA)"
                opacity="0"
              />
            </React.Fragment>
          ))}
        </g>
      ))}
    </svg>
  );
}
