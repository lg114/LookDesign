"use client";

import React, { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface RedactedInkRevealHandle {
  setPreview: (next: [boolean, boolean], fromLeft?: [boolean, boolean]) => void;
}

export interface RedactedInkRevealProps {
  token?: string;
  date?: string;
  disabled?: boolean;
  ref?: React.Ref<RedactedInkRevealHandle>;
  className?: string;
}

interface FieldPhysics { reveal: number; revealVel: number; targetReveal: number; fromLeft: boolean; }

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stepSpring = (v: number, vel: number, t: number, k: number, c: number, dt: number): [number, number] => {
  const nv = vel + ((t - v) * k - vel * c) * dt;
  return [v + nv * dt, nv];
};
const isLeftHalf = (el: HTMLElement, clientX: number) => {
  const r = el.getBoundingClientRect();
  return clientX > 0 ? clientX <= r.left + r.width * 0.5 : true;
};
const setPair = (setter: React.Dispatch<React.SetStateAction<[boolean, boolean]>>, idx: 0 | 1, val: boolean) =>
  setter((p) => (idx === 0 ? [val, p[1]] : [p[0], val]));

export function RedactedInkReveal({
  token = "sk_live_9x4K",
  date = "Oct 18",
  disabled = false,
  ref,
  className = "",
}: RedactedInkRevealProps) {
  const patternId = useId();
  const fields = [
    { id: "token", secret: token, label: "API token", mono: true },
    { id: "date", secret: date, label: "deploy date", mono: false },
  ] as const;

  const domRef = useRef({
    covers: [] as Array<HTMLSpanElement | null>,
    secrets: [] as Array<HTMLSpanElement | null>,
    edges: [] as Array<HTMLSpanElement | null>,
  });

  const [reducedMotion, setReducedMotion] = useState(false);
  const [hovered, setHovered] = useState<[boolean, boolean]>([false, false]);
  const [pinned, setPinned] = useState<[boolean, boolean]>([false, false]);
  const [preview, setPreview] = useState<[boolean, boolean]>([false, false]);
  const [liveStatus, setLiveStatus] = useState("");

  const loopRef = useRef({ raf: 0, lastTime: 0, reduced: false });
  const physRef = useRef<FieldPhysics[]>([
    { reveal: 0, revealVel: 0, targetReveal: 0, fromLeft: true },
    { reveal: 0, revealVel: 0, targetReveal: 0, fromLeft: true },
  ]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => { loopRef.current.reduced = reducedMotion; }, [reducedMotion]);

  useEffect(() => {
    if (!disabled) return;
    setHovered([false, false]); setPinned([false, false]); setLiveStatus("");
  }, [disabled]);

  useImperativeHandle(
    ref,
    () => ({
      setPreview(next, fromLeft) {
        if (fromLeft) { physRef.current[0].fromLeft = fromLeft[0]; physRef.current[1].fromLeft = fromLeft[1]; }
        setPreview(next);
      },
    }),
    []
  );

  const paintAll = useCallback(() => {
    const reduced = loopRef.current.reduced;
    const { covers, secrets, edges } = domRef.current;
    for (let i = 0; i < 2; i++) {
      const p = physRef.current[i];
      const r = clamp(p.reveal, 0, 1);
      const cover = covers[i], secret = secrets[i], edge = edges[i];

      if (cover) {
        if (reduced) {
          cover.style.clipPath = "inset(0 0 0 0 round 6px)";
          cover.style.opacity = (1 - r).toFixed(3);
        } else {
          const pct = (r * 100).toFixed(2);
          cover.style.clipPath = p.fromLeft ? `inset(0 0 0 ${pct}% round 6px)` : `inset(0 ${pct}% 0 0 round 6px)`;
          cover.style.opacity = r > 0.992 ? "0" : "1";
        }
      }
      if (secret) {
        if (reduced) { secret.style.filter = "none"; secret.style.opacity = r > 0.5 ? "1" : "0.12"; }
        else {
          const blur = (1 - r) * 2.4;
          secret.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "none";
          secret.style.opacity = clamp(0.15 + r * 0.85, 0.15, 1).toFixed(3);
        }
      }
      if (edge) {
        if (reduced || r <= 0.02 || r >= 0.98) edge.style.opacity = "0";
        else {
          edge.style.left = `${((p.fromLeft ? r : 1 - r) * 100).toFixed(2)}%`;
          edge.style.opacity = clamp(Math.sin(r * Math.PI) * 0.95, 0, 1).toFixed(3);
        }
      }
    }
  }, []);

  const kickLoop = useCallback(() => {
    const l = loopRef.current;
    if (l.raf !== 0) return;
    l.lastTime = 0;

    const tick = (now: number) => {
      const dt = l.lastTime ? Math.min(0.032, (now - l.lastTime) / 1000) : 0.016;
      l.lastTime = now;
      if (l.reduced) {
        physRef.current.forEach((p) => { p.reveal = p.targetReveal; p.revealVel = 0; });
        paintAll(); l.raf = 0; return;
      }

      let moving = false;
      for (const p of physRef.current) {
        [p.reveal, p.revealVel] = stepSpring(p.reveal, p.revealVel, p.targetReveal, 210, 23, dt);
        if (Math.abs(p.reveal - p.targetReveal) > 0.003 || Math.abs(p.revealVel) > 0.02) moving = true;
        else { p.reveal = p.targetReveal; p.revealVel = 0; }
      }
      paintAll();
      l.raf = moving ? window.requestAnimationFrame(tick) : 0;
    };
    l.raf = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);

  const effective0 = hovered[0] || pinned[0] || preview[0];
  const effective1 = hovered[1] || pinned[1] || preview[1];
  const allRevealed = effective0 && effective1;

  useEffect(() => {
    physRef.current[0].targetReveal = effective0 ? 1 : 0;
    physRef.current[1].targetReveal = effective1 ? 1 : 0;
    kickLoop();
  }, [effective0, effective1, kickLoop]);

  useEffect(() => () => {
    if (loopRef.current.raf !== 0) { window.cancelAnimationFrame(loopRef.current.raf); loopRef.current.raf = 0; }
  }, []);

  const renderToken = (idx: 0 | 1) => {
    const field = fields[idx];
    const isRevealed = idx === 0 ? effective0 : effective1;
    return (
      <button
        type="button"
        disabled={disabled}
        aria-pressed={isRevealed}
        aria-label={isRevealed ? `Hide ${field.label} ${field.secret}` : `Reveal redacted ${field.label}`}
        onPointerEnter={(e) => {
          if (disabled || e.pointerType !== "mouse") return;
          setPreview([false, false]);
          physRef.current[idx].fromLeft = isLeftHalf(e.currentTarget, e.clientX);
          setPair(setHovered, idx, true);
        }}
        onPointerLeave={(e) => {
          if (disabled || e.pointerType !== "mouse") return;
          physRef.current[idx].fromLeft = isLeftHalf(e.currentTarget, e.clientX);
          setPair(setHovered, idx, false);
        }}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          setPreview([false, false]);
          physRef.current[idx].fromLeft = isLeftHalf(e.currentTarget, e.clientX);
          const next = !pinned[idx];
          setPair(setPinned, idx, next);
          setLiveStatus(next ? `Revealed ${field.label}: ${field.secret}` : `Redacted ${field.label}`);
        }}
        className={`relative mx-[3px] inline-flex items-center overflow-hidden rounded-[6px] bg-[#F3F3F3] px-[7px] py-[1px] align-baseline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 dark:bg-[#1E1E1E] dark:focus-visible:outline-white/80 ${disabled ? "pointer-events-none" : "cursor-pointer"}`}
      >
        <span ref={(el) => { domRef.current.secrets[idx] = el; }} className={`whitespace-nowrap text-[#141414] dark:text-[#FAFAFA] ${field.mono ? "font-mono text-[13px] tracking-[-0.02em]" : "font-semibold tracking-[-0.015em]"}`}>
          {field.secret}
        </span>
        <span ref={(el) => { domRef.current.covers[idx] = el; }} aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[6px] bg-[#DCDCDC] dark:bg-[#2D2D2D]">
          <svg aria-hidden="true" className="h-full w-full opacity-55" width="100%" height="100%"><rect width="100%" height="100%" fill={`url(#${patternId})`} /></svg>
        </span>
        <span ref={(el) => { domRef.current.edges[idx] = el; }} aria-hidden="true" className="pointer-events-none absolute inset-y-[2px] w-[1.5px] -translate-x-1/2 rounded-full bg-[#141414] opacity-0 dark:bg-[#FAFAFA]" />
      </button>
    );
  };

  return (
    <div
      className={`relative inline-flex flex-col items-center select-none [--ink-dot-1:#9E9E9E] [--ink-dot-2:#B5B5B5] [--ink-dot-3:#A8A8A8] [--ink-dot-4:#BFBFBF] dark:[--ink-dot-1:#636363] dark:[--ink-dot-2:#4C4C4C] dark:[--ink-dot-3:#5B5B5B] dark:[--ink-dot-4:#474747] ${className}`}
      onKeyDown={(e) => {
        if (!disabled && e.key === "Escape" && (pinned[0] || pinned[1] || hovered[0] || hovered[1])) {
          e.preventDefault();
          physRef.current[0].fromLeft = physRef.current[1].fromLeft = false;
          setPinned([false, false]); setHovered([false, false]); setLiveStatus("All fields redacted");
        }
      }}
    >
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.8" r="0.7" fill="var(--ink-dot-1)" />
            <circle cx="5.4" cy="3.2" r="0.55" fill="var(--ink-dot-2)" />
            <circle cx="3.2" cy="6.1" r="0.65" fill="var(--ink-dot-3)" />
            <circle cx="6.8" cy="6.8" r="0.5" fill="var(--ink-dot-4)" />
          </pattern>
        </defs>
      </svg>

      <p className="w-[266px] max-w-full text-center text-[15px] leading-[1.9] font-medium tracking-[-0.015em] text-[#555555] dark:text-[#B8B8B8]">
        <span>Rotate token</span>{renderToken(0)}<span>before the</span>{renderToken(1)}<span>deploy.</span>
      </p>

      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          if (disabled) return;
          e.stopPropagation();
          setPreview([false, false]); setHovered([false, false]);
          const next = !allRevealed;
          physRef.current[0].fromLeft = physRef.current[1].fromLeft = next;
          setPinned([next, next]);
          setLiveStatus(next ? "All redacted fields revealed" : "All fields redacted");
        }}
        className={`mt-[18px] inline-flex h-[27px] items-center gap-[5.5px] rounded-full bg-[#EFEFEF] px-[11px] text-[11px] leading-none font-medium tracking-[-0.01em] text-[#555555] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/40 motion-reduce:transition-none dark:bg-[#1E1E1E] dark:text-[#A8A8A8] dark:focus-visible:outline-white/75 ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#E2E2E2] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#282828] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"}`}
      >
        {allRevealed ? <><EyeOff className="h-[11.5px] w-[11.5px]" strokeWidth={2.1} aria-hidden="true" /><span>Redact all</span></> : <><Eye className="h-[11.5px] w-[11.5px]" strokeWidth={2.1} aria-hidden="true" /><span>Reveal all</span></>}
      </button>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
