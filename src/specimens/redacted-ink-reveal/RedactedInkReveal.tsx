"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { clamp, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

interface RedactedField {
  id: string;
  secret: string;
  label: string;
  mono?: boolean;
}

const FIELDS: readonly RedactedField[] = [
  { id: "token", secret: "sk_live_9x4K", label: "API token", mono: true },
  { id: "date", secret: "Oct 18", label: "deploy date", mono: false },
];

interface FieldPhysics {
  reveal: number; // 0 sealed redacted bar -> 1 fully wiped open
  revealVel: number;
  targetReveal: number;
  fromLeft: boolean; // true: wipes left->right, false: wipes right->left
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): [number, number] {
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * dt;
  return [value + nextVel * dt, nextVel];
}

export function RedactedInkReveal({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  const patternId = useId();

  // Imperative DOM refs per redacted field (zero JSX inline style conflict with rAF)
  const coverRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const secretRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const edgeRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [hovered, setHovered] = useState<[boolean, boolean]>([false, false]);
  const [pinned, setPinned] = useState<[boolean, boolean]>([false, false]);
  const [demoRevealed, setDemoRevealed] = useState<[boolean, boolean]>([false, false]);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const prevInteractiveRef = useRef(interactive);

  const physicsRef = useRef<FieldPhysics[]>(
    FIELDS.map(() => ({
      reveal: 0,
      revealVel: 0,
      targetReveal: 0,
      fromLeft: true,
    }))
  );

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const demoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const paintAll = useCallback(() => {
    const phys = physicsRef.current;
    for (let i = 0; i < FIELDS.length; i++) {
      const p = phys[i];
      const cover = coverRefs.current[i];
      const secret = secretRefs.current[i];
      const edge = edgeRefs.current[i];

      const r = clamp(p.reveal, 0, 1);

      if (cover) {
        if (reducedRef.current) {
          cover.style.clipPath = "inset(0 0 0 0 round 6px)";
          cover.style.opacity = (1 - r).toFixed(3);
        } else {
          const pct = (r * 100).toFixed(2);
          // Wipe ink bar away along entry direction (left->right or right->left)
          cover.style.clipPath = p.fromLeft
            ? `inset(0 0 0 ${pct}% round 6px)`
            : `inset(0 ${pct}% 0 0 round 6px)`;
          cover.style.opacity = r > 0.992 ? "0" : "1";
        }
      }

      if (secret) {
        if (reducedRef.current) {
          secret.style.filter = "none";
          secret.style.opacity = r > 0.5 ? "1" : "0.12";
        } else {
          const blur = (1 - r) * 2.4;
          secret.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : "none";
          secret.style.opacity = clamp(0.15 + r * 0.85, 0.15, 1).toFixed(3);
        }
      }

      if (edge) {
        if (reducedRef.current || r <= 0.02 || r >= 0.98) {
          edge.style.opacity = "0";
        } else {
          const posPct = p.fromLeft ? r * 100 : (1 - r) * 100;
          const fade = Math.sin(r * Math.PI);
          edge.style.left = `${posPct.toFixed(2)}%`;
          edge.style.opacity = clamp(fade * 0.95, 0, 1).toFixed(3);
        }
      }
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;

      const phys = physicsRef.current;

      if (reducedRef.current) {
        for (let i = 0; i < FIELDS.length; i++) {
          phys[i].reveal = phys[i].targetReveal;
          phys[i].revealVel = 0;
        }
        paintAll();
        rafRef.current = 0;
        return;
      }

      let anyMoving = false;

      for (let i = 0; i < FIELDS.length; i++) {
        const p = phys[i];
        const nr = stepSpring(p.reveal, p.revealVel, p.targetReveal, 210, 23, dt);
        p.reveal = nr[0];
        p.revealVel = nr[1];

        if (Math.abs(p.reveal - p.targetReveal) > 0.003 || Math.abs(p.revealVel) > 0.02) {
          anyMoving = true;
        } else {
          p.reveal = p.targetReveal;
          p.revealVel = 0;
        }
      }

      paintAll();

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  const effective0 = hovered[0] || pinned[0] || demoRevealed[0];
  const effective1 = hovered[1] || pinned[1] || demoRevealed[1];
  const allRevealed = effective0 && effective1;

  useEffect(() => {
    physicsRef.current[0].targetReveal = effective0 ? 1 : 0;
    physicsRef.current[1].targetReveal = effective1 ? 1 : 0;
    kickLoop();
  }, [effective0, effective1, kickLoop]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  // Clean reset when interactivity turns off
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      setHovered([false, false]);
      setPinned([false, false]);
      setLiveStatus("");
    }
  }, [interactive]);

  // Autonomous showcase: redacted -> wipe token L->R -> wipe date L->R -> reseal R->L cascade
  useEffect(() => {
    if (!runAutoDemo) {
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (!userTookControl) {
        setDemoRevealed([false, false]);
      }
      return;
    }

    let active = true;
    let step = 0;

    const schedule = (waitMs: number) => {
      demoTimerRef.current = window.setTimeout(() => {
        demoTimerRef.current = null;
        if (!active) return;
        if (document.hidden) {
          schedule(900);
          return;
        }
        const beat = step % 4;
        step += 1;

        if (beat === 0) {
          physicsRef.current[0].fromLeft = true;
          setDemoRevealed([true, false]);
          schedule(1050);
        } else if (beat === 1) {
          physicsRef.current[1].fromLeft = true;
          setDemoRevealed([true, true]);
          schedule(1550);
        } else if (beat === 2) {
          physicsRef.current[1].fromLeft = false;
          setDemoRevealed([true, false]);
          schedule(340);
        } else {
          physicsRef.current[0].fromLeft = false;
          setDemoRevealed([false, false]);
          schedule(1150);
        }
      }, waitMs);
    };

    schedule(820);

    return () => {
      active = false;
      if (demoTimerRef.current !== null) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
    };
  }, [runAutoDemo, userTookControl]);

  const handleEnter = useCallback(
    (idx: 0 | 1, e: React.PointerEvent<HTMLButtonElement>) => {
      if (!interactiveRef.current || e.pointerType !== "mouse") return;
      stopAutoDemo();
      setDemoRevealed([false, false]);

      const rect = e.currentTarget.getBoundingClientRect();
      const midX = rect.left + rect.width * 0.5;
      physicsRef.current[idx].fromLeft = e.clientX <= midX;

      setHovered((prev) => {
        const next: [boolean, boolean] = [prev[0], prev[1]];
        next[idx] = true;
        return next;
      });
    },
    [stopAutoDemo]
  );

  const handleLeave = useCallback(
    (idx: 0 | 1, e: React.PointerEvent<HTMLButtonElement>) => {
      if (!interactiveRef.current || e.pointerType !== "mouse") return;
      const rect = e.currentTarget.getBoundingClientRect();
      const midX = rect.left + rect.width * 0.5;
      physicsRef.current[idx].fromLeft = e.clientX <= midX;

      setHovered((prev) => {
        const next: [boolean, boolean] = [prev[0], prev[1]];
        next[idx] = false;
        return next;
      });
    },
    []
  );

  const handleToggleOne = useCallback(
    (idx: 0 | 1, e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!interactiveRef.current) return;
      stopAutoDemo();
      setDemoRevealed([false, false]);

      const rect = e.currentTarget.getBoundingClientRect();
      if (e.clientX > 0) {
        physicsRef.current[idx].fromLeft = e.clientX <= rect.left + rect.width * 0.5;
      } else {
        physicsRef.current[idx].fromLeft = true;
      }

      setPinned((prev) => {
        const next: [boolean, boolean] = [prev[0], prev[1]];
        next[idx] = !prev[idx];
        setLiveStatus(
          next[idx]
            ? `Revealed ${FIELDS[idx].label}: ${FIELDS[idx].secret}`
            : `Redacted ${FIELDS[idx].label}`
        );
        return next;
      });
    },
    [stopAutoDemo]
  );

  const handleToggleAll = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!interactiveRef.current) return;
      stopAutoDemo();
      setDemoRevealed([false, false]);
      setHovered([false, false]);

      const nextOpen = !allRevealed;
      physicsRef.current[0].fromLeft = nextOpen;
      physicsRef.current[1].fromLeft = nextOpen;
      setPinned([nextOpen, nextOpen]);
      setLiveStatus(nextOpen ? "All redacted fields revealed" : "All fields redacted");
    },
    [allRevealed, stopAutoDemo]
  );

  const renderRedactedToken = (idx: 0 | 1) => {
    const field = FIELDS[idx];
    const isRevealed = idx === 0 ? effective0 : effective1;

    return (
      <button
        type="button"
        disabled={!interactive}
        aria-pressed={isRevealed}
        aria-label={
          isRevealed
            ? `Hide ${field.label} ${field.secret}`
            : `Reveal redacted ${field.label}`
        }
        onPointerEnter={(e) => handleEnter(idx, e)}
        onPointerLeave={(e) => handleLeave(idx, e)}
        onClick={(e) => handleToggleOne(idx, e)}
        className={`relative mx-[3px] inline-flex items-center overflow-hidden rounded-[6px] bg-[#1E1E1E] px-[7px] py-[1px] align-baseline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 ${
          interactive ? "cursor-pointer" : "pointer-events-none"
        }`}
      >
        {/* Revealed secret text underneath */}
        <span
          ref={(el) => {
            secretRefs.current[idx] = el;
          }}
          className={`whitespace-nowrap text-[#FAFAFA] ${
            field.mono
              ? "font-mono text-[13px] tracking-[-0.02em]"
              : "font-semibold tracking-[-0.015em]"
          }`}
        >
          {field.secret}
        </span>

        {/* Tactile matte redaction ink bar with subtle micro-grain pattern */}
        <span
          ref={(el) => {
            coverRefs.current[idx] = el;
          }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[6px] bg-[#2D2D2D]"
        >
          <svg
            aria-hidden="true"
            className="h-full w-full opacity-55"
            width="100%"
            height="100%"
          >
            <rect width="100%" height="100%" fill={`url(#${patternId})`} />
          </svg>
        </span>

        {/* Crisp 1.5px white leading wiper hairline riding the reveal edge */}
        <span
          ref={(el) => {
            edgeRefs.current[idx] = el;
          }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-[2px] w-[1.5px] -translate-x-1/2 rounded-full bg-[#FAFAFA] opacity-0"
        />
      </button>
    );
  };

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 select-none"
      onKeyDown={(e) => {
        if (!interactive) return;
        if (e.key === "Escape" && (pinned[0] || pinned[1] || hovered[0] || hovered[1])) {
          e.preventDefault();
          physicsRef.current[0].fromLeft = false;
          physicsRef.current[1].fromLeft = false;
          setPinned([false, false]);
          setHovered([false, false]);
          setLiveStatus("All fields redacted");
        }
      }}
    >
      {/* Shared zero-cost inline SVG micro-grain pattern for the redaction ink bars */}
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <pattern
            id={patternId}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.8" r="0.7" fill="#636363" />
            <circle cx="5.4" cy="3.2" r="0.55" fill="#4C4C4C" />
            <circle cx="3.2" cy="6.1" r="0.65" fill="#5B5B5B" />
            <circle cx="6.8" cy="6.8" r="0.5" fill="#474747" />
          </pattern>
        </defs>
      </svg>

      {/* Editorial Redacted Sentence */}
      <p className="w-[266px] max-w-full text-center text-[15px] leading-[1.9] font-medium tracking-[-0.015em] text-[#B8B8B8]">
        <span>Rotate token</span>
        {renderRedactedToken(0)}
        <span>before the</span>
        {renderRedactedToken(1)}
        <span>deploy.</span>
      </p>

      {/* Compact Pure-Flat Reveal / Redact Toggle */}
      <button
        type="button"
        disabled={!interactive}
        onClick={handleToggleAll}
        className={`mt-[18px] inline-flex h-[27px] items-center gap-[5.5px] rounded-full bg-[#1E1E1E] px-[11px] text-[11px] leading-none font-medium tracking-[-0.01em] text-[#A8A8A8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none ${
          interactive
            ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#282828] [@media(hover:hover)]:hover:text-[#FAFAFA]"
            : "pointer-events-none"
        }`}
      >
        {allRevealed ? (
          <>
            <EyeOff className="h-[11.5px] w-[11.5px]" strokeWidth={2.1} aria-hidden="true" />
            <span>Redact all</span>
          </>
        ) : (
          <>
            <Eye className="h-[11.5px] w-[11.5px]" strokeWidth={2.1} aria-hidden="true" />
            <span>Reveal all</span>
          </>
        )}
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
