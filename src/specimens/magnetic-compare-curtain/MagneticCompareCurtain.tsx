"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface MagneticCompareCurtainHandle {
  /** Animate or snap the curtain split position (`0..1`). */
  setPosition: (next: number, options?: { snap?: boolean; notify?: boolean }) => void;
  /** Reset back to `defaultPosition`. */
  reset: () => void;
}

export interface MagneticCompareCurtainProps {
  /** Left-side content revealed from `0` up to the curtain divider. */
  before?: React.ReactNode;
  /** Right-side base content visible from the curtain divider to `1`. */
  after?: React.ReactNode;
  /** Controlled split ratio in `[0, 1]` (default uncontrolled `0.5`). */
  position?: number;
  /** Initial uncontrolled split ratio in `[0, 1]` (default `0.5`). */
  defaultPosition?: number;
  onPositionChange?: (position: number) => void;
  /** Optional corner label over the left (`before`) layer. */
  beforeLabel?: string;
  /** Optional corner label over the right (`after`) layer. */
  afterLabel?: string;
  /** Show corner labels when provided (default `true`). */
  showLabels?: boolean;
  /** Magnetic snap detents in `[0, 1]` (default `[0, 0.5, 1]`). */
  detents?: readonly number[];
  /** Accessible label for the slider handle. */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MagneticCompareCurtainHandle>;
}

const DEFAULT_DETENTS: readonly number[] = [0, 0.5, 1];
const DEFAULT_WIDTH = 256;

const POS_SPRING_K = 340;
const POS_SPRING_DAMP = 2 * Math.sqrt(POS_SPRING_K) * 0.82;
const POS_DRAG_K = 680;
const POS_DRAG_DAMP = 2 * Math.sqrt(POS_DRAG_K) * 0.9;
const HANDLE_SPRING_K = 480;
const HANDLE_SPRING_DAMP = 2 * Math.sqrt(HANDLE_SPRING_K) * 0.68;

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

/** Gentle magnetic well pull while actively dragging past a detent (never feels stuck). */
function applyMagneticDrag(raw: number, detents: readonly number[]): number {
  const clamped = clamp(raw, 0, 1);
  for (let i = 0; i < detents.length; i++) {
    const d = detents[i];
    const dist = Math.abs(clamped - d);
    const radius = d === 0 || d === 1 ? 0.028 : 0.042;
    if (dist < radius) {
      const pull = (1 - dist / radius) * 0.55;
      return clamped + (d - clamped) * pull;
    }
  }
  return clamped;
}

/** Project release velocity toward nearby detents; otherwise rest exactly where dropped. */
function snapDetentOnRelease(
  pos: number,
  vel: number,
  detents: readonly number[]
): number {
  const projected = clamp(pos + vel * 0.085, 0, 1);
  let best = clamp(pos, 0, 1);
  let bestDist = Infinity;
  for (let i = 0; i < detents.length; i++) {
    const d = detents[i];
    const dist = Math.abs(projected - d);
    if (dist < 0.11 && dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

function DefaultBefore() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#EFEFEF] dark:bg-[#181818]">
      <div className="h-[72px] w-[132px] rounded-[12px] bg-[#DEDEDE] dark:bg-[#242424]" />
    </div>
  );
}

function DefaultAfter() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#E5E5E5] dark:bg-[#1F1F1F]">
      <div className="h-[72px] w-[132px] rounded-[12px] bg-[#CCCCCC] dark:bg-[#343434]" />
    </div>
  );
}

export function MagneticCompareCurtain({
  before,
  after,
  position: controlledPosition,
  defaultPosition = 0.5,
  onPositionChange,
  beforeLabel = "Before",
  afterLabel = "After",
  showLabels = true,
  detents = DEFAULT_DETENTS,
  ariaLabel = "Compare before and after",
  disabled = false,
  className = "h-[164px] w-[256px] max-w-full",
  ref,
}: MagneticCompareCurtainProps) {
  const [internalPos, setInternalPos] = useState(() => clamp(defaultPosition, 0, 1));
  const position = clamp(
    controlledPosition !== undefined ? controlledPosition : internalPos,
    0,
    1
  );
  const [reducedMotion, setReducedMotion] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const afterClipRef = useRef<HTMLDivElement | null>(null);
  const beforeClipRef = useRef<HTMLDivElement | null>(null);
  const dividerRef = useRef<HTMLDivElement | null>(null);
  const lineWrapRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLSpanElement | null>(null);
  const handleKnobRef = useRef<HTMLDivElement | null>(null);
  const beforeLabelRef = useRef<HTMLSpanElement | null>(null);
  const afterLabelRef = useRef<HTMLSpanElement | null>(null);

  const stageWRef = useRef(DEFAULT_WIDTH);
  const posRef = useRef(position);
  const detentsRef = useRef(detents);
  const reducedRef = useRef(false);
  const disabledRef = useRef(disabled);
  const onPositionChangeRef = useRef(onPositionChange);
  const wakeRef = useRef<() => void>(() => {});

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    lastX: 0,
    lastTs: 0,
    velPos: 0,
  });

  const phys = useRef({
    pos: position,
    posVel: 0,
    posTarget: position,
    press: 0, // 0 = rest, 1 = actively held/squeezed
    pressVel: 0,
    pressTarget: 0,
  });

  useEffect(() => {
    detentsRef.current = detents;
    disabledRef.current = disabled;
    onPositionChangeRef.current = onPositionChange;
  }, [detents, disabled, onPositionChange]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const paintAll = useCallback(() => {
    const p = phys.current;
    const clamped = clamp(p.pos, 0, 1);
    const pct = clamped * 100;
    const xPx = clamped * stageWRef.current;

    if (beforeClipRef.current) {
      if (clamped <= 0.001) {
        beforeClipRef.current.style.visibility = "hidden";
        beforeClipRef.current.style.clipPath = "inset(0 100% 0 0)";
      } else if (clamped >= 0.999) {
        beforeClipRef.current.style.visibility = "visible";
        beforeClipRef.current.style.clipPath = "none";
      } else {
        beforeClipRef.current.style.visibility = "visible";
        // Extend 0.5px under the opaque divider seam to eliminate subpixel bleed at any DPR
        beforeClipRef.current.style.clipPath = `inset(0 calc(${(100 - pct).toFixed(3)}% - 0.5px) 0 0)`;
      }
    }

    if (afterClipRef.current) {
      if (clamped >= 0.999) {
        afterClipRef.current.style.visibility = "hidden";
        afterClipRef.current.style.clipPath = "inset(0 0 0 100%)";
      } else if (clamped <= 0.001) {
        afterClipRef.current.style.visibility = "visible";
        afterClipRef.current.style.clipPath = "none";
      } else {
        afterClipRef.current.style.visibility = "visible";
        afterClipRef.current.style.clipPath = `inset(0 0 0 calc(${pct.toFixed(3)}% - 0.5px))`;
      }
    }

    if (dividerRef.current) {
      dividerRef.current.style.transform = `translate(${xPx.toFixed(2)}px, 0)`;
    }
    if (lineWrapRef.current) {
      lineWrapRef.current.style.transform = `translate(${xPx.toFixed(2)}px, 0)`;
    }

    const pr = clamp(p.press, 0, 1.25);
    if (lineRef.current) {
      const lineScaleX = 1 + pr * 0.45;
      // Fade the vertical hairline right at the curved extreme corners while keeping it 100% opaque everywhere else
      const edgeFade = clamp(Math.min(clamped, 1 - clamped) / 0.035, 0, 1);
      lineRef.current.style.transform = `translateX(-50%) scaleX(${lineScaleX.toFixed(3)})`;
      lineRef.current.style.opacity = edgeFade.toFixed(3);
    }

    if (handleKnobRef.current) {
      const kx = 1 + pr * 0.2;
      const ky = 1 - pr * 0.14;
      handleKnobRef.current.style.transform = `translate(-50%, -50%) scale(${kx.toFixed(4)}, ${ky.toFixed(4)})`;
    }

    if (beforeLabelRef.current) {
      const bOp = clamp((clamped - 0.16) / 0.14, 0, 1);
      beforeLabelRef.current.style.opacity = bOp.toFixed(3);
    }

    if (afterLabelRef.current) {
      const aOp = clamp((0.84 - clamped) / 0.14, 0, 1);
      afterLabelRef.current.style.opacity = aOp.toFixed(3);
    }
  }, []);

  const snapAll = useCallback(
    (nextPos: number) => {
      const p = phys.current;
      p.pos = clamp(nextPos, 0, 1);
      p.posVel = 0;
      p.posTarget = p.pos;
      p.press = 0;
      p.pressVel = 0;
      p.pressTarget = 0;
      paintAll();
    },
    [paintAll]
  );

  useLayoutEffect(() => {
    if (stageRef.current && stageRef.current.clientWidth > 0) {
      stageWRef.current = stageRef.current.clientWidth;
    }
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) {
        stageWRef.current = w;
        paintAll();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [paintAll]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    if (reducedMotion) {
      snapAll(posRef.current);
    }
  }, [reducedMotion, snapAll]);

  useEffect(() => {
    posRef.current = position;
    phys.current.posTarget = position;
    if (reducedRef.current) {
      snapAll(position);
    } else {
      wakeRef.current();
    }
  }, [position, snapAll]);

  useEffect(() => {
    if (!disabled) return;
    const d = dragRef.current;
    if (d.active) {
      try {
        if (stageRef.current?.hasPointerCapture(d.pointerId)) {
          stageRef.current.releasePointerCapture(d.pointerId);
        }
      } catch {}
      d.active = false;
      d.pointerId = -1;
    }
    phys.current.pressTarget = 0;
    if (reducedRef.current) snapAll(posRef.current);
    else wakeRef.current();
  }, [disabled, snapAll]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const tick = (now: number) => {
      rafId = 0;
      const dt = stepDt(now, lastTs);
      lastTs = now;
      const p = phys.current;

      if (reducedRef.current) {
        snapAll(posRef.current);
        lastTs = 0;
        return;
      }

      const pk = dragRef.current.active ? POS_DRAG_K : POS_SPRING_K;
      const pd = dragRef.current.active ? POS_DRAG_DAMP : POS_SPRING_DAMP;
      let moving = false;

      [p.pos, p.posVel] = stepSpring(p.pos, p.posVel, p.posTarget, pk, pd, dt);
      if (Math.abs(p.posTarget - p.pos) < 0.0008 && Math.abs(p.posVel) < 0.006) {
        p.pos = p.posTarget;
        p.posVel = 0;
      } else {
        moving = true;
      }

      [p.press, p.pressVel] = stepSpring(
        p.press,
        p.pressVel,
        p.pressTarget,
        HANDLE_SPRING_K,
        HANDLE_SPRING_DAMP,
        dt
      );
      if (Math.abs(p.pressTarget - p.press) < 0.002 && Math.abs(p.pressVel) < 0.02) {
        p.press = p.pressTarget;
        p.pressVel = 0;
      } else {
        moving = true;
      }

      paintAll();

      if (moving) rafId = window.requestAnimationFrame(tick);
      else lastTs = 0;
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
  }, [paintAll, snapAll]);

  const commitPosition = useCallback(
    (next: number, options?: { notify?: boolean; vel?: number; snap?: boolean }) => {
      const clamped = clamp(next, 0, 1);
      posRef.current = clamped;
      if (controlledPosition === undefined) setInternalPos(clamped);
      if (options?.notify !== false) onPositionChangeRef.current?.(clamped);

      const p = phys.current;
      p.posTarget = clamped;
      if (typeof options?.vel === "number") {
        p.posVel = clamp(options.vel, -4.5, 4.5);
      }
      if (options?.snap || reducedRef.current) {
        snapAll(clamped);
      } else {
        wakeRef.current();
      }
    },
    [controlledPosition, snapAll]
  );

  useImperativeHandle(
    ref,
    () => ({
      setPosition: (next: number, options) => {
        commitPosition(next, {
          notify: options?.notify ?? false,
          snap: options?.snap ?? false,
        });
      },
      reset: () => {
        commitPosition(defaultPosition, { notify: false, snap: true });
      },
    }),
    [commitPosition, defaultPosition]
  );

  const ratioFromClientX = useCallback((clientX: number): number => {
    const el = stageRef.current;
    if (!el) return posRef.current;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return posRef.current;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  }, []);

  const endDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
      d.active = false;
      d.pointerId = -1;
      phys.current.pressTarget = 0;

      if (cancelled) {
        wakeRef.current();
        return;
      }

      const idleMs = Math.max(0, performance.now() - d.lastTs);
      const decay = idleMs >= 75 ? 0 : 1 - idleMs / 75;
      const releaseVel = d.velPos * decay;
      const target = snapDetentOnRelease(phys.current.pos, releaseVel, detentsRef.current);
      commitPosition(target, { notify: true, vel: releaseVel * 0.55 });
    },
    [commitPosition]
  );

  const pctRounded = Math.round(position * 100);

  return (
    <div
      ref={stageRef}
      data-testid="magnetic-compare-curtain"
      data-position={pctRounded}
      onPointerDown={(e) => {
        if (disabledRef.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        const raw = ratioFromClientX(e.clientX);
        const magnetic = applyMagneticDrag(raw, detentsRef.current);
        dragRef.current = {
          active: true,
          pointerId: e.pointerId,
          lastX: e.clientX,
          lastTs: performance.now(),
          velPos: 0,
        };
        phys.current.pressTarget = 1;
        commitPosition(magnetic, { notify: true });
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d.active || d.pointerId !== e.pointerId) return;
        const now = performance.now();
        const dtSec = Math.max(0.012, (now - d.lastTs) / 1000);
        const width = Math.max(1, stageWRef.current);
        const instantVel = clamp((e.clientX - d.lastX) / width / dtSec, -3.5, 3.5);
        d.velPos = d.velPos * 0.45 + instantVel * 0.55;
        d.lastX = e.clientX;
        d.lastTs = now;

        const raw = ratioFromClientX(e.clientX);
        const magnetic = applyMagneticDrag(raw, detentsRef.current);
        commitPosition(magnetic, { notify: true });
      }}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      onDoubleClick={(e) => {
        if (disabledRef.current) return;
        e.stopPropagation();
        commitPosition(0.5, { notify: true });
      }}
      className={`relative select-none ${
        disabled ? "pointer-events-none" : "cursor-ew-resize active:cursor-grabbing"
      } ${className}`}
      style={{ touchAction: "none" }}
    >
      {/* Rounded clipped media frame (handle sits outside so it is never sliced in half at 0%/100%) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[18px] bg-[#F3F3F3] dark:bg-[#181818]">
        {/* Right layer (`after`) */}
        <div ref={afterClipRef} className="pointer-events-none absolute inset-0">
          {after ?? <DefaultAfter />}
        </div>

        {/* Left layer (`before`) */}
        <div ref={beforeClipRef} className="pointer-events-none absolute inset-0">
          {before ?? <DefaultBefore />}
        </div>

        {/* Subtle corner labels fading gracefully as the curtain passes over */}
        {showLabels && beforeLabel ? (
          <span
            ref={beforeLabelRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[10px] left-[10px] rounded-full bg-black/55 px-[7px] py-[3px] text-[9.5px] leading-none font-medium tracking-[0.01em] text-[#DFDFDF]"
          >
            {beforeLabel}
          </span>
        ) : null}

        {showLabels && afterLabel ? (
          <span
            ref={afterLabelRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[10px] right-[10px] rounded-full bg-black/55 px-[7px] py-[3px] text-[9.5px] leading-none font-medium tracking-[0.01em] text-[#DFDFDF]"
          >
            {afterLabel}
          </span>
        ) : null}

        {/* Vertical divider line clipped strictly inside the rounded corners */}
        <div
          ref={lineWrapRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-0"
        >
          <span
            ref={lineRef}
            className="absolute inset-y-0 left-0 block w-[1.75px] origin-center bg-[#FFFFFF] shadow-[0_0_3px_rgba(0,0,0,0.2)] dark:bg-[#FAFAFA] dark:shadow-none"
          />
        </div>
      </div>

      {/* Unclipped tactile handle so the circle stays intact at 0% and 100% */}
      <div
        ref={dividerRef}
        aria-hidden={false}
        className="pointer-events-none absolute inset-y-0 left-0 w-0"
      >

        <div
          ref={handleKnobRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pctRounded}
          aria-valuetext={`${pctRounded}% split`}
          data-testid="magnetic-compare-handle"
          onKeyDown={(e) => {
            if (disabledRef.current) return;
            const step = e.shiftKey ? 0.01 : 0.05;
            let next: number | null = null;
            if (e.key === "ArrowLeft") next = posRef.current - step;
            else if (e.key === "ArrowRight") next = posRef.current + step;
            else if (e.key === "Home") next = 0;
            else if (e.key === "End") next = 1;
            else if (e.key === "Enter" || e.key === " ") next = 0.5;
            if (next === null) return;
            e.preventDefault();
            e.stopPropagation();
            commitPosition(next, { notify: true });
          }}
          className={`pointer-events-auto absolute top-1/2 left-0 flex h-[24px] w-[24px] origin-center items-center justify-center rounded-full bg-[#FFFFFF] text-[#141414] shadow-[0_2px_8px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/45 dark:bg-[#FAFAFA] dark:shadow-none dark:ring-0 dark:focus-visible:outline-white/75 ${
            disabled ? "pointer-events-none" : "cursor-ew-resize"
          }`}
        >
          <svg
            viewBox="0 0 16 16"
            className="h-[11px] w-[11px]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5.6 4.8 2.4 8l3.2 3.2" />
            <path d="M10.4 4.8 13.6 8l-3.2 3.2" />
          </svg>
        </div>
      </div>
    </div>
  );
}
