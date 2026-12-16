import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Fluid Text Unfold editorial typography component that replaces abrupt CSS line-clamp snapping with 2nd-order spring height expansion, a horizontal line-2 fade curtain that sweeps smoothly rightward on unfold, a transit-only bottom ink mist softening newly revealed lines, and a single continuous riding "more / less" button (with a rotating chevron) anchored at the bottom-right baseline that glides smoothly down with the expanding edge without ever colliding with the final word. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card surface background token so the fade gradient matches seamlessly, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to accept arbitrary text + configurable collapsedLines (default 2) or wire it into an existing comment/AI summary card, and (b) whether clicking anywhere on the card should toggle unfold or only the "more / less" button. Wait for my go-ahead.

1. Pure-Flat Editorial Surface, Curtain Veil & Collision-Free Riding Toggle (zero borders)
- Card shell (w-[268px] max-w-full, rounded-[16px], bg-[#1B1B1B], px-[16px] py-[14px]): keep surface tone constant so the fade gradients (#1B1B1B) stay 100% seam-free on hover and at rest.
- Spring-clipped viewport (overflow-hidden, collapsed height = collapsedLines * 21px = 42px, expanded height measured live via textRef.scrollHeight and kept synced with ResizeObserver):
  - Paragraph (13px leading-[21px] tracking-[-0.01em] text-[#D8D8D8]) appends an inline trailing spacer (<span className="inline-block w-[58px]" />) so the riding bottom-right "less" button never overlaps the final word at any width.
  - Line-2 horizontal fade curtain (right-0 bottom-0 h-[22px] w-[124px], linear-gradient(90deg, rgba(27,27,27,0) 0%, #1B1B1B 46%, #1B1B1B 100%)) sweeps rightward (translate3d(veil * 64px, 0, 0)) and fades out (opacity = 1 - veil * 1.45) as the text unfolds.
  - Bottom transit ink mist (inset-x-0 bottom-0 h-[26px], linear-gradient(180deg, rgba(27,27,27,0) 0%, #1B1B1B 92%)) appears only mid-travel (opacity = sin(heightProg * PI) * 0.85) to soften newly revealed lines and vanishes cleanly at rest.
  - Single continuous toggle button (absolute right-0 bottom-0 h-[21px], text-[#FAFAFA], rotating 11.5px ChevronDown 0 -> 180deg) rides smoothly from Line 2 down to the last line while switching "more" <-> "less".

2. Synchronized 2nd-Order Spring Physics & Accessibility
- Single demand-driven rAF loop drives viewport height (k=240, c=25) and curtain/chevron progress veil (k=280, c=26; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative height/transform/opacity inside useLayoutEffect with zero JSX inline style conflicts.
- Keyboard & a11y: toggle button carries aria-expanded and aria-controls linked to the viewport via useId(), dedicated sr-only role="status" aria-live="polite" announces expand/collapse state, text remains selectable (select-text), and prefers-reduced-motion snaps cleanly without spring wobble.

3. Check
- Collapsed state cleanly clips to 2 lines with a seamless right-edge curtain fade into "more"; clicking unfolds the height with a 2nd-order spring while sweeping the curtain rightward, misting newly emerging lines into crisp focus, and riding the toggle down into "less" with zero text overlap.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ChevronDown } from "lucide-react";

export interface FluidTextUnfoldProps {
  text?: string;
  collapsedLines?: number;
  defaultExpanded?: boolean;
  onToggle?: (expanded: boolean) => void;
  className?: string;
}

const DEFAULT_TEXT =
  "Good interfaces feel quiet before you touch them. Motion shouldn't perform for attention; it should clarify where space came from, carry real weight, and settle naturally.";

const LINE_H = 21;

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

export function FluidTextUnfold({
  text = DEFAULT_TEXT,
  collapsedLines = 2,
  defaultExpanded = false,
  onToggle,
  className = "",
}: FluidTextUnfoldProps) {
  const contentId = useId();
  const collapsedH = Math.max(1, collapsedLines) * LINE_H;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const mistRef = useRef<HTMLDivElement | null>(null);
  const chevronRef = useRef<HTMLSpanElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const expandedRef = useRef(expanded);

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    collapsedH,
    expandedH: collapsedH,
    h: collapsedH,
    hVel: 0,
    targetH: collapsedH,
    veil: defaultExpanded ? 1 : 0,
    veilVel: 0,
    targetVeil: defaultExpanded ? 1 : 0,
  });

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

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const span = Math.max(1, a.expandedH - a.collapsedH);
    const heightProg = clamp((a.h - a.collapsedH) / span, 0, 1);
    const veilProg = clamp(a.veil, 0, 1);

    if (viewportRef.current) {
      viewportRef.current.style.height = \`\${Math.max(a.collapsedH, a.h).toFixed(2)}px\`;
    }

    if (curtainRef.current) {
      const shiftX = veilProg * 64;
      const op = clamp(1 - veilProg * 1.45, 0, 1);
      curtainRef.current.style.transform = \`translate3d(\${shiftX.toFixed(2)}px, 0, 0)\`;
      curtainRef.current.style.opacity = op.toFixed(3);
    }

    if (mistRef.current) {
      const transitMist = Math.sin(heightProg * Math.PI) * 0.85;
      mistRef.current.style.opacity = clamp(transitMist, 0, 0.85).toFixed(3);
    }

    if (chevronRef.current) {
      chevronRef.current.style.transform = \`rotate(\${(veilProg * 180).toFixed(2)}deg)\`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
      a.lastTime = now;

      if (reducedRef.current) {
        a.h = a.targetH;
        a.hVel = 0;
        a.veil = a.targetVeil;
        a.veilVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      const nh = stepSpring(a.h, a.hVel, a.targetH, 240, 25, dt);
      a.h = nh[0];
      a.hVel = nh[1];

      const nv = stepSpring(a.veil, a.veilVel, a.targetVeil, 280, 26, dt);
      a.veil = nv[0];
      a.veilVel = nv[1];

      paintAll();

      const settled =
        Math.abs(a.h - a.targetH) < 0.12 &&
        Math.abs(a.hVel) < 0.5 &&
        Math.abs(a.veil - a.targetVeil) < 0.005 &&
        Math.abs(a.veilVel) < 0.03;

      if (settled) {
        a.h = a.targetH;
        a.hVel = 0;
        a.veil = a.targetVeil;
        a.veilVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  const measureHeights = useCallback(() => {
    const textEl = textRef.current;
    if (!textEl) return;
    const fullH = Math.max(collapsedH, Math.ceil(textEl.scrollHeight));
    const a = animRef.current;
    a.collapsedH = collapsedH;
    a.expandedH = fullH;
    a.targetH = expandedRef.current ? fullH : collapsedH;
    if (a.rafId === 0) {
      a.h = a.targetH;
    }
    paintAll();
  }, [collapsedH, paintAll]);

  useLayoutEffect(() => {
    measureHeights();
  }, [measureHeights, text]);

  useEffect(() => {
    const textEl = textRef.current;
    if (!textEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureHeights());
    ro.observe(textEl);
    return () => ro.disconnect();
  }, [measureHeights]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const handleToggle = useCallback(() => {
    const next = !expandedRef.current;
    const a = animRef.current;
    if (textRef.current) {
      a.expandedH = Math.max(a.collapsedH, Math.ceil(textRef.current.scrollHeight));
    }
    a.targetH = next ? a.expandedH : a.collapsedH;
    a.targetVeil = next ? 1 : 0;

    expandedRef.current = next;
    setExpanded(next);
    setLiveStatus(next ? "Expanded full text" : "Collapsed text");
    onToggle?.(next);
    kickLoop();
  }, [kickLoop, onToggle]);

  return (
    <div
      onClick={handleToggle}
      className={\`group relative w-[268px] max-w-full cursor-pointer rounded-[16px] bg-[#1B1B1B] px-[16px] py-[14px] select-none \${className}\`}
    >
      <div
        ref={viewportRef}
        id={contentId}
        className="relative h-[42px] w-full overflow-hidden"
      >
        <p
          ref={textRef}
          className="text-[13px] leading-[21px] font-normal tracking-[-0.01em] text-[#D8D8D8] select-text"
        >
          {text}
          <span className="inline-block w-[58px]" aria-hidden="true" />
        </p>

        <div
          ref={mistRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[26px] opacity-0"
          style={{
            background: "linear-gradient(180deg, rgba(27, 27, 27, 0) 0%, #1B1B1B 92%)",
          }}
        />

        <div
          ref={curtainRef}
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 h-[22px] w-[124px] will-change-transform"
          style={{
            background:
              "linear-gradient(90deg, rgba(27, 27, 27, 0) 0%, #1B1B1B 46%, #1B1B1B 100%)",
          }}
        />

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={(e) => {
            e.stopPropagation();
            handleToggle();
          }}
          className="absolute right-0 bottom-0 z-10 inline-flex h-[21px] cursor-pointer items-center gap-[3px] rounded-full pl-[8px] text-[12px] leading-none font-medium tracking-[-0.01em] text-[#FAFAFA] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 [@media(hover:hover)]:hover:opacity-80 motion-reduce:transition-none"
        >
          <span>{expanded ? "less" : "more"}</span>
          <span
            ref={chevronRef}
            aria-hidden="true"
            className="inline-flex h-[12px] w-[12px] items-center justify-center text-[#A3A3A3] will-change-transform"
          >
            <ChevronDown className="h-[11.5px] w-[11.5px]" strokeWidth={2.2} />
          </span>
        </button>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
`,
};
