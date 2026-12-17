import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Redacted Ink Reveal typography component (API key redaction, sensitive logs, and spoiler protection feel) where classified tokens inside a sentence are sealed under matte dark ink bars textured with a zero-cost inline SVG micro-grain pattern: hovering or clicking any redacted bar wipes it smoothly away along the pointer's entry direction (left-to-right or right-to-left) via a 2nd-order spring clip-path while a crisp 1.5px pure-white leading wiper hairline rides the boundary and the secret text beneath sharpens from blur(2.4px) to razor-clear #FAFAFA. Includes a compact "Reveal all / Redact all" toggle pill and Escape-to-reseal support. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing secret/API-key display or spoiler components, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to expose a reusable inline <RedactedSpan secret="..." /> primitive or a full sentence/card wrapper with a master toggle, and (b) whether clicking a revealed secret should keep it pinned open or copy it to the clipboard. Wait for my go-ahead.

1. Pure-Flat Redaction Ink Bars, Micro-Grain Pattern & Leading Wiper Edge (zero borders)
- Sentence typography (15px leading-[1.9] font-medium tracking-[-0.015em] text-[#B8B8B8]):
  - Each redacted token sits inside an inline-flex rounded-[6px] housing (bg-[#1E1E1E], px-[7px] py-[1px], mx-[3px], overflow-hidden):
    - Secret text underneath (#FAFAFA, font-mono 13px for tokens like "sk_live_9x4K", semibold for dates like "Oct 18") sharpens smoothly from blur(2.4px) / opacity 0.15 -> blur(0px) / opacity 1 as reveal progresses 0 -> 1.
    - Overlay redaction bar (bg-[#2D2D2D] rounded-[6px]) textured with a lightweight shared <pattern width="8" height="8"> of subtle matte dark circles (#474747–#636363) at 55% opacity.
    - Crisp 1.5px pure-white leading wiper hairline (bg-[#FAFAFA]) tracks the exact clip boundary (left = fromLeft ? reveal*100% : (1-reveal)*100%) with sinusoidal fade sin(reveal * PI) so it appears strictly during the wipe sweep.
- Below the sentence: a single pure-flat pill button (h-[27px] rounded-full bg-[#1E1E1E] hover #282828, Eye / EyeOff icon) toggles "Reveal all" <-> "Redact all".

2. Entry-Direction-Aware 2nd-Order Spring Clip-Path & Accessibility
- Single demand-driven rAF loop drives each redacted field's reveal progress 0..1 with a 2nd-order damped spring (k=210, c=23; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative clipPath, filter, and opacity synchronously inside useLayoutEffect with zero JSX inline style conflicts.
- Direction detection: compare pointer clientX against the token button's horizontal midpoint on pointerenter/leave/click — entering from the left sets clip-path inset(0 0 0 reveal% round 6px) (left->right wipe), entering from the right sets inset(0 reveal% 0 0 round 6px) (right->left wipe).
- Dual hover + click: mouse hover previews immediately and re-seals on leave; clicking pins/unpins a field (ideal for touch and keyboard); Escape immediately re-seals all fields; dedicated sr-only role="status" aria-live="polite" announces manual reveal/redact actions; prefers-reduced-motion swaps cleanly via opacity without blur or clip-path motion.

3. Check
- Hovering a redacted bar from the left wipes the ink open left-to-right with a crisp white leading hairline; hovering from the right wipes right-to-left; clicking pins the secret visible; clicking "Reveal all / Redact all" cascades both fields cleanly.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Eye, EyeOff } from "lucide-react";

export interface RedactedInkRevealProps {
  token?: string;
  date?: string;
  className?: string;
}

interface FieldPhysics {
  reveal: number;
  revealVel: number;
  targetReveal: number;
  fromLeft: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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
  token = "sk_live_9x4K",
  date = "Oct 18",
  className = "",
}: RedactedInkRevealProps) {
  const patternId = useId();
  const fields = [
    { id: "token", secret: token, label: "API token", mono: true },
    { id: "date", secret: date, label: "deploy date", mono: false },
  ] as const;

  const coverRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const secretRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const edgeRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [hovered, setHovered] = useState<[boolean, boolean]>([false, false]);
  const [pinned, setPinned] = useState<[boolean, boolean]>([false, false]);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const physicsRef = useRef<FieldPhysics[]>([
    { reveal: 0, revealVel: 0, targetReveal: 0, fromLeft: true },
    { reveal: 0, revealVel: 0, targetReveal: 0, fromLeft: true },
  ]);

  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const paintAll = useCallback(() => {
    const phys = physicsRef.current;
    for (let i = 0; i < 2; i++) {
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
          cover.style.clipPath = p.fromLeft
            ? \`inset(0 0 0 \${pct}% round 6px)\`
            : \`inset(0 \${pct}% 0 0 round 6px)\`;
          cover.style.opacity = r > 0.992 ? "0" : "1";
        }
      }

      if (secret) {
        if (reducedRef.current) {
          secret.style.filter = "none";
          secret.style.opacity = r > 0.5 ? "1" : "0.12";
        } else {
          const blur = (1 - r) * 2.4;
          secret.style.filter = blur > 0.08 ? \`blur(\${blur.toFixed(2)}px)\` : "none";
          secret.style.opacity = clamp(0.15 + r * 0.85, 0.15, 1).toFixed(3);
        }
      }

      if (edge) {
        if (reducedRef.current || r <= 0.02 || r >= 0.98) {
          edge.style.opacity = "0";
        } else {
          const posPct = p.fromLeft ? r * 100 : (1 - r) * 100;
          edge.style.left = \`\${posPct.toFixed(2)}%\`;
          edge.style.opacity = clamp(Math.sin(r * Math.PI) * 0.95, 0, 1).toFixed(3);
        }
      }
    }
  }, []);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt =
        lastTimeRef.current === 0 ? 1 / 60 : Math.min((now - lastTimeRef.current) / 1000, 0.032);
      lastTimeRef.current = now;

      const phys = physicsRef.current;

      if (reducedRef.current) {
        for (let i = 0; i < 2; i++) {
          phys[i].reveal = phys[i].targetReveal;
          phys[i].revealVel = 0;
        }
        paintAll();
        rafRef.current = 0;
        return;
      }

      let anyMoving = false;
      for (let i = 0; i < 2; i++) {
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

  const effective0 = hovered[0] || pinned[0];
  const effective1 = hovered[1] || pinned[1];
  const allRevealed = effective0 && effective1;

  useEffect(() => {
    physicsRef.current[0].targetReveal = effective0 ? 1 : 0;
    physicsRef.current[1].targetReveal = effective1 ? 1 : 0;
    kickLoop();
  }, [effective0, effective1, kickLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const renderRedactedToken = (idx: 0 | 1) => {
    const field = fields[idx];
    const isRevealed = idx === 0 ? effective0 : effective1;

    return (
      <button
        type="button"
        aria-pressed={isRevealed}
        aria-label={
          isRevealed ? \`Hide \${field.label} \${field.secret}\` : \`Reveal redacted \${field.label}\`
        }
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          const rect = e.currentTarget.getBoundingClientRect();
          physicsRef.current[idx].fromLeft = e.clientX <= rect.left + rect.width * 0.5;
          setHovered((prev) => {
            const next: [boolean, boolean] = [prev[0], prev[1]];
            next[idx] = true;
            return next;
          });
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          const rect = e.currentTarget.getBoundingClientRect();
          physicsRef.current[idx].fromLeft = e.clientX <= rect.left + rect.width * 0.5;
          setHovered((prev) => {
            const next: [boolean, boolean] = [prev[0], prev[1]];
            next[idx] = false;
            return next;
          });
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          physicsRef.current[idx].fromLeft =
            e.clientX > 0 ? e.clientX <= rect.left + rect.width * 0.5 : true;
          setPinned((prev) => {
            const next: [boolean, boolean] = [prev[0], prev[1]];
            next[idx] = !prev[idx];
            setLiveStatus(
              next[idx]
                ? \`Revealed \${field.label}: \${field.secret}\`
                : \`Redacted \${field.label}\`
            );
            return next;
          });
        }}
        className="relative mx-[3px] inline-flex cursor-pointer items-center overflow-hidden rounded-[6px] bg-[#1E1E1E] px-[7px] py-[1px] align-baseline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
      >
        <span
          ref={(el) => {
            secretRefs.current[idx] = el;
          }}
          className={\`whitespace-nowrap text-[#FAFAFA] \${
            field.mono
              ? "font-mono text-[13px] tracking-[-0.02em]"
              : "font-semibold tracking-[-0.015em]"
          }\`}
        >
          {field.secret}
        </span>

        <span
          ref={(el) => {
            coverRefs.current[idx] = el;
          }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[6px] bg-[#2D2D2D]"
        >
          <svg aria-hidden="true" className="h-full w-full opacity-55" width="100%" height="100%">
            <rect width="100%" height="100%" fill={\`url(#\${patternId})\`} />
          </svg>
        </span>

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
      className={\`relative inline-flex flex-col items-center select-none \${className}\`}
      onKeyDown={(e) => {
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
      <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
        <defs>
          <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.8" r="0.7" fill="#636363" />
            <circle cx="5.4" cy="3.2" r="0.55" fill="#4C4C4C" />
            <circle cx="3.2" cy="6.1" r="0.65" fill="#5B5B5B" />
            <circle cx="6.8" cy="6.8" r="0.5" fill="#474747" />
          </pattern>
        </defs>
      </svg>

      <p className="w-[266px] max-w-full text-center text-[15px] leading-[1.9] font-medium tracking-[-0.015em] text-[#B8B8B8]">
        <span>Rotate token</span>
        {renderRedactedToken(0)}
        <span>before the</span>
        {renderRedactedToken(1)}
        <span>deploy.</span>
      </p>

      <button
        type="button"
        onClick={() => {
          setHovered([false, false]);
          const nextOpen = !allRevealed;
          physicsRef.current[0].fromLeft = nextOpen;
          physicsRef.current[1].fromLeft = nextOpen;
          setPinned([nextOpen, nextOpen]);
          setLiveStatus(nextOpen ? "All redacted fields revealed" : "All fields redacted");
        }}
        className="mt-[18px] inline-flex h-[27px] cursor-pointer items-center gap-[5.5px] rounded-full bg-[#1E1E1E] px-[11px] text-[11px] leading-none font-medium tracking-[-0.01em] text-[#A8A8A8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 [@media(hover:hover)]:hover:bg-[#282828] [@media(hover:hover)]:hover:text-[#FAFAFA] motion-reduce:transition-none"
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
`,
};
