"use client";

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface FolderPeekCard {
  id: string;
  index: string;
  title: string;
  meta: string;
  kind: "motion" | "type" | "grid";
}

export interface FanningFolderPeekProps {
  label?: string;
  cards?: readonly [FolderPeekCard, FolderPeekCard, FolderPeekCard];
  disabled?: boolean;
  onCardSelect?: (card: FolderPeekCard | null) => void;
  className?: string;
}

export interface FanningFolderPeekHandle {
  setPreview: (state: { open?: boolean; hoverIndex?: number | null; pulledIndex?: number | null }) => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
interface CardSprings { x: Spring1D; y: Spring1D; rot: Spring1D; s: Spring1D; op: Spring1D; }

const DEFAULT_CARDS: readonly [FolderPeekCard, FolderPeekCard, FolderPeekCard] = [
  { id: "motion", index: "01", title: "Motion", meta: "k=340 · ζ=0.72", kind: "motion" },
  { id: "type", index: "02", title: "Type", meta: "18px · -0.02em", kind: "type" },
  { id: "grid", index: "03", title: "Grid", meta: "4pt · 12 col", kind: "grid" },
];

const FOLDER_W = 156;
const FOLDER_H = 112;
const FLAP_REST_Y = 26;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  open: mkCfg(310, 0.7),
  pull: mkCfg(340, 0.78),
  cards: [mkCfg(360, 0.7), mkCfg(330, 0.68), mkCfg(305, 0.7)] as const,
  folder: mkCfg(340, 0.82),
  fade: mkCfg(520, 0.94),
};

// Cards render natively at 132x98px (1.0x when pulled) and scale down when tucked/fanned for crisp Retina text
const REST_POSE = [
  { x: -17, y: 2, rot: -4.5, s: 0.69 },
  { x: 0, y: -2, rot: 0, s: 0.72 },
  { x: 17, y: 2, rot: 4.5, s: 0.69 },
] as const;

const FAN_POSE = [
  { x: -48, y: -34, rot: -12, s: 0.76 },
  { x: 0, y: -45, rot: 0, s: 0.78 },
  { x: 48, y: -34, rot: 12, s: 0.76 },
] as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

/** Builds a smooth 2D trapezoidal folder flap path whose top edge drops & flares forward as `open` grows. */
function buildFlapPaths(open: number): { fillD: string; lipD: string } {
  const o = clamp(open, -0.1, 1.25);
  const topY = FLAP_REST_Y + o * 9.5;
  const flare = o * 4.5;
  const lx = -flare;
  const rx = FOLDER_W + flare;
  const rt = 11;
  const rb = 14;
  const botY = FOLDER_H;

  const fillD =
    `M ${(lx + rt).toFixed(2)} ${topY.toFixed(2)} ` +
    `L ${(rx - rt).toFixed(2)} ${topY.toFixed(2)} ` +
    `Q ${rx.toFixed(2)} ${topY.toFixed(2)} ${(rx - flare * 0.14).toFixed(2)} ${(topY + rt).toFixed(2)} ` +
    `L ${FOLDER_W} ${(botY - rb).toFixed(2)} ` +
    `Q ${FOLDER_W} ${botY} ${FOLDER_W - rb} ${botY} ` +
    `L ${rb} ${botY} ` +
    `Q 0 ${botY} 0 ${(botY - rb).toFixed(2)} ` +
    `L ${(lx + flare * 0.14).toFixed(2)} ${(topY + rt).toFixed(2)} ` +
    `Q ${lx.toFixed(2)} ${topY.toFixed(2)} ${(lx + rt).toFixed(2)} ${topY.toFixed(2)} Z`;

  const lipD = `M ${(lx + rt).toFixed(2)} ${(topY + 0.75).toFixed(2)} L ${(rx - rt).toFixed(2)} ${(topY + 0.75).toFixed(2)}`;
  return { fillD, lipD };
}

/** Smooth continuous folder backplate silhouette with curved left tab shoulder. */
const BACK_PATH =
  "M 14 4 L 50 4 C 58 4 61 14 69 14 L 142 14 Q 156 14 156 28 L 156 98 Q 156 112 142 112 L 14 112 Q 0 112 0 98 L 0 18 Q 0 4 14 4 Z";

function makeCardSprings(i: number): CardSprings {
  const r = REST_POSE[i];
  return {
    x: { p: r.x, v: 0, t: r.x },
    y: { p: r.y, v: 0, t: r.y },
    rot: { p: r.rot, v: 0, t: r.rot },
    s: { p: r.s, v: 0, t: r.s },
    op: { p: 1, v: 0, t: 1 },
  };
}

function CardArtwork({ kind }: { kind: FolderPeekCard["kind"] }) {
  if (kind === "motion") {
    return (
      <svg viewBox="0 0 48 22" className="h-[20px] w-[44px] text-[#141414]/80 dark:text-[#FAFAFA]/85" fill="none" aria-hidden="true">
        <line x1="2" y1="11.5" x2="46" y2="11.5" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1" strokeDasharray="2 2.5" />
        <path d="M2 18 C 9 18, 12 4, 19 4 C 25 4, 26 14.5, 32 12 C 36 10.4, 38 11.8, 43 11.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        <circle cx="43" cy="11.5" r="2.2" fill="currentColor" />
      </svg>
    );
  }
  if (kind === "type") {
    return (
      <div aria-hidden="true" className="relative inline-flex items-baseline pb-[2px]">
        <span className="text-[19px] leading-none font-semibold tracking-[-0.045em] text-[#141414]/88 dark:text-[#FAFAFA]/92">
          Aa
        </span>
        <span className="absolute right-0 bottom-0 left-0 border-b border-dashed border-black/20 dark:border-white/22" />
      </div>
    );
  }
  return (
    <svg viewBox="0 0 32 20" className="h-[18px] w-[28px] text-[#141414]/80 dark:text-[#FAFAFA]/85" fill="currentColor" aria-hidden="true">
      <rect x="0" y="0" width="18" height="9" rx="2.2" opacity="0.9" />
      <rect x="20.5" y="0" width="11.5" height="9" rx="2.2" opacity="0.34" />
      <rect x="0" y="11.5" width="10.5" height="8.5" rx="2.2" opacity="0.34" />
      <rect x="13" y="11.5" width="19" height="8.5" rx="2.2" opacity="0.62" />
    </svg>
  );
}

export const FanningFolderPeek = forwardRef<FanningFolderPeekHandle, FanningFolderPeekProps>(
  function FanningFolderPeek(
    { label = "Library", cards = DEFAULT_CARDS, disabled = false, onCardSelect, className = "" },
    ref
  ) {
    const uid = useId();
    const pocketGradId = `${uid}-pocket`;

    const [pulledIdx, setPulledIdx] = useState<number | null>(null);
    const [liveStatus, setLiveStatus] = useState("");

    const dom = useRef({
      root: null as HTMLDivElement | null,
      backShell: null as HTMLDivElement | null,
      frontShell: null as HTMLDivElement | null,
      flapPath: null as SVGPathElement | null,
      flapLip: null as SVGPathElement | null,
      flapLabel: null as HTMLDivElement | null,
      cards: [null, null, null] as Array<HTMLButtonElement | null>,
      metas: [null, null, null] as Array<HTMLSpanElement | null>,
      closeBadges: [null, null, null] as Array<HTMLSpanElement | null>,
    });

    const sp = useRef({
      open: { p: 0, v: 0, t: 0 },
      pull: { p: 0, v: 0, t: 0 },
      folderY: { p: 0, v: 0, t: 0 },
      folderS: { p: 1, v: 0, t: 1 },
      frontOp: { p: 1, v: 0, t: 1 },
      backOp: { p: 1, v: 0, t: 1 },
      cards: [makeCardSprings(0), makeCardSprings(1), makeCardSprings(2)] as [CardSprings, CardSprings, CardSprings],
    });

    const rt = useRef({
      cards,
      onCardSelect,
      reduced: false,
      isOpen: false,
      touchOpen: false,
      hoverIdx: null as number | null,
      pulledIdx: null as number | null,
      leaveTimer: null as number | null,
      wake: () => {},
    });

    const clearLeaveTimer = useCallback(() => {
      if (rt.current.leaveTimer !== null) {
        window.clearTimeout(rt.current.leaveTimer);
        rt.current.leaveTimer = null;
      }
    }, []);

    const syncTargets = useCallback(() => {
      const r = rt.current, s = sp.current;
      const pulled = r.pulledIdx;
      const opened = r.isOpen || pulled !== null;

      // When pulled out, close folder cleanly, dissolve backplate + tucked cards to 0 (zero X-ray overlap)
      s.open.t = pulled !== null ? 0 : opened ? 1 : 0;
      s.pull.t = pulled !== null ? 1 : 0;
      s.folderY.t = pulled !== null ? 30 : 0;
      s.folderS.t = pulled !== null ? 0.84 : 1;
      s.frontOp.t = pulled !== null ? 0.22 : 1;
      s.backOp.t = pulled !== null ? 0 : 1;

      for (let i = 0; i < 3; i++) {
        const cs = s.cards[i];
        if (pulled === i) {
          cs.x.t = 0;
          cs.y.t = -22;
          cs.rot.t = 0;
          cs.s.t = 1;
          cs.op.t = 1;
        } else if (pulled !== null) {
          const rest = REST_POSE[i];
          cs.x.t = rest.x * 0.5;
          cs.y.t = rest.y + 26;
          cs.rot.t = rest.rot * 0.4;
          cs.s.t = rest.s * 0.84;
          cs.op.t = 0;
        } else if (opened) {
          const fan = FAN_POSE[i];
          const hi = r.hoverIdx;
          const isHov = hi === i;
          const pushX = hi !== null && !isHov ? (i < hi ? -6 : 6) : 0;
          const liftY = isHov ? -14 : hi !== null ? 3 : 0;
          cs.x.t = fan.x + pushX;
          cs.y.t = fan.y + liftY;
          cs.rot.t = isHov ? fan.rot * 0.42 : fan.rot;
          cs.s.t = isHov ? 0.85 : fan.s;
          cs.op.t = 1;
        } else {
          const rest = REST_POSE[i];
          cs.x.t = rest.x;
          cs.y.t = rest.y;
          cs.rot.t = rest.rot;
          cs.s.t = rest.s;
          cs.op.t = 1;
        }
      }
    }, []);

    const applyFrame = useCallback(() => {
      const d = dom.current, s = sp.current, r = rt.current;
      const openP = s.open.p;
      const pullP = clamp(s.pull.p, 0, 1);

      const shellIdentity = Math.abs(s.folderY.p) < 0.05 && Math.abs(s.folderS.p - 1) < 0.001;
      const shellTf = shellIdentity
        ? "none"
        : `translate(0px, ${s.folderY.p.toFixed(2)}px) scale(${s.folderS.p.toFixed(4)})`;
      const blurPx = pullP * 2.4;
      const shellFilter = blurPx < 0.08 ? "none" : `blur(${blurPx.toFixed(2)}px)`;

      if (d.backShell) {
        d.backShell.style.transform = shellTf;
        d.backShell.style.opacity = clamp(s.backOp.p, 0, 1).toFixed(3);
        d.backShell.style.filter = shellFilter;
      }
      if (d.frontShell) {
        d.frontShell.style.transform = shellTf;
        d.frontShell.style.opacity = clamp(s.frontOp.p, 0, 1).toFixed(3);
        d.frontShell.style.filter = shellFilter;
      }

      const { fillD, lipD } = buildFlapPaths(openP);
      if (d.flapPath) d.flapPath.setAttribute("d", fillD);
      if (d.flapLip) d.flapLip.setAttribute("d", lipD);
      if (d.flapLabel) {
        const sy = clamp(1 - openP * 0.08, 0.88, 1.02);
        const ty = openP * 3.5;
        d.flapLabel.style.transform = Math.abs(openP) < 0.002 ? "none" : `translate(0px, ${ty.toFixed(2)}px) scale(1, ${sy.toFixed(4)})`;
        // Completely fade folder label when a card is pulled so zero blurry text competes behind it
        d.flapLabel.style.opacity = clamp(1 - pullP * 1.4, 0, 1).toFixed(3);
      }

      for (let i = 0; i < 3; i++) {
        const el = d.cards[i];
        const cs = s.cards[i];
        const isPulled = r.pulledIdx === i;
        if (el) {
          const isIdentity = Math.abs(cs.x.p) < 0.04 && Math.abs(cs.y.p) < 0.04 && Math.abs(cs.rot.p) < 0.02 && Math.abs(cs.s.p - 1) < 0.0008;
          el.style.transform = isIdentity
            ? "none"
            : `translate(${cs.x.p.toFixed(2)}px, ${cs.y.p.toFixed(2)}px) rotate(${cs.rot.p.toFixed(2)}deg) scale(${cs.s.p.toFixed(4)})`;
          el.style.opacity = clamp(cs.op.p, 0, 1).toFixed(3);
          const isHov = r.hoverIdx === i && r.pulledIdx === null;
          el.style.zIndex = isPulled && pullP > 0.22 ? "30" : isHov ? "15" : String(10 + (i === 1 ? 2 : i === 0 ? 1 : 0));
          el.style.pointerEvents = r.pulledIdx !== null && !isPulled ? "none" : "";
        }
        const metaEl = d.metas[i];
        if (metaEl) {
          const mp = isPulled ? clamp((pullP - 0.3) / 0.7, 0, 1) : 0;
          metaEl.style.opacity = mp.toFixed(3);
          metaEl.style.transform = mp > 0.99 ? "none" : `translate(0px, ${((1 - mp) * 4).toFixed(2)}px)`;
        }
        const closeEl = d.closeBadges[i];
        if (closeEl) {
          const cp = isPulled ? clamp((pullP - 0.45) / 0.55, 0, 1) : 0;
          closeEl.style.opacity = cp.toFixed(3);
          closeEl.style.transform = cp > 0.99 ? "none" : `scale(${(0.75 + 0.25 * cp).toFixed(3)})`;
        }
      }
    }, []);

    const snapAll = useCallback(() => {
      syncTargets();
      const s = sp.current;
      for (const a of [s.open, s.pull, s.folderY, s.folderS, s.frontOp, s.backOp]) { a.p = a.t; a.v = 0; }
      for (const cs of s.cards) {
        for (const a of [cs.x, cs.y, cs.rot, cs.s, cs.op]) { a.p = a.t; a.v = 0; }
      }
      applyFrame();
    }, [applyFrame, syncTargets]);

    const commitState = useCallback((next: { open?: boolean; hover?: number | null; pulled?: number | null }, notify = false) => {
      const r = rt.current;
      if (next.open !== undefined) r.isOpen = next.open;
      if (next.hover !== undefined) r.hoverIdx = next.hover;
      if (next.pulled !== undefined) {
        const prev = r.pulledIdx;
        r.pulledIdx = next.pulled;
        setPulledIdx(next.pulled);
        if (notify && prev !== next.pulled) {
          const picked = next.pulled !== null ? r.cards[next.pulled] : null;
          r.onCardSelect?.(picked);
          setLiveStatus(picked ? `Opened ${picked.title}: ${picked.meta}` : "Returned card to folder");
        }
      }
      syncTargets();
      if (r.reduced) snapAll();
      else r.wake();
    }, [snapAll, syncTargets]);

    useLayoutEffect(() => {
      rt.current.cards = cards;
      rt.current.onCardSelect = onCardSelect;
      snapAll();
    }, [cards, onCardSelect, snapAll]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        rt.current.reduced = mq.matches;
        if (mq.matches) snapAll();
      };
      sync();
      mq.addEventListener("change", sync);
      return () => mq.removeEventListener("change", sync);
    }, [snapAll]);

    useEffect(() => {
      if (!disabled) return;
      clearLeaveTimer();
      rt.current.touchOpen = false;
      commitState({ open: false, hover: null, pulled: null });
    }, [disabled, clearLeaveTimer, commitState]);

    useEffect(() => {
      const onDocDown = (e: PointerEvent) => {
        const r = rt.current;
        if ((r.pulledIdx !== null || r.touchOpen) && dom.current.root && !dom.current.root.contains(e.target as Node)) {
          r.touchOpen = false;
          commitState({ open: false, hover: null, pulled: null }, r.pulledIdx !== null);
        }
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape" && rt.current.pulledIdx !== null) {
          commitState({ pulled: null }, true);
        }
      };
      document.addEventListener("pointerdown", onDocDown);
      document.addEventListener("keydown", onKey);
      return () => {
        document.removeEventListener("pointerdown", onDocDown);
        document.removeEventListener("keydown", onKey);
      };
    }, [commitState]);

    useEffect(() => clearLeaveTimer, [clearLeaveTimer]);

    // Single demand-driven rAF engine (0% idle CPU when settled)
    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        if (r.reduced) { snapAll(); lastTs = 0; return; }
        const s = sp.current;
        let moving = [
          stepSpring(s.open, SP.open, dt, 0.0015, 0.008),
          stepSpring(s.pull, SP.pull, dt, 0.0015, 0.008),
          stepSpring(s.folderY, SP.folder, dt, 0.06, 0.3),
          stepSpring(s.folderS, SP.folder, dt, 0.001, 0.008),
          stepSpring(s.frontOp, SP.folder, dt, 0.002, 0.01),
          stepSpring(s.backOp, SP.fade, dt, 0.002, 0.01),
        ].some(Boolean);
        for (let i = 0; i < 3; i++) {
          const cs = s.cards[i];
          const cfg = SP.cards[i];
          if (
            [
              stepSpring(cs.x, cfg, dt, 0.06, 0.3),
              stepSpring(cs.y, cfg, dt, 0.06, 0.3),
              stepSpring(cs.rot, cfg, dt, 0.04, 0.25),
              stepSpring(cs.s, cfg, dt, 0.001, 0.008),
              stepSpring(cs.op, SP.fade, dt, 0.002, 0.01),
            ].some(Boolean)
          ) {
            moving = true;
          }
        }
        applyFrame();
        if (moving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll]);

    useImperativeHandle(ref, () => ({
      setPreview: ({ open, hoverIndex, pulledIndex }) => {
        clearLeaveTimer();
        commitState({
          ...(open !== undefined ? { open } : {}),
          ...(hoverIndex !== undefined ? { hover: hoverIndex } : {}),
          ...(pulledIndex !== undefined ? { pulled: pulledIndex } : {}),
        });
      },
      reset: () => {
        clearLeaveTimer();
        rt.current.touchOpen = false;
        commitState({ open: false, hover: null, pulled: null });
      },
    }), [clearLeaveTimer, commitState]);

    const handleEnter = (pointerType: string) => {
      if (disabled || pointerType === "touch") return;
      clearLeaveTimer();
      commitState({ open: true });
    };

    const handleLeave = () => {
      if (disabled || rt.current.touchOpen) return;
      clearLeaveTimer();
      rt.current.leaveTimer = window.setTimeout(() => {
        rt.current.leaveTimer = null;
        if (rt.current.pulledIdx === null) commitState({ open: false, hover: null });
        else commitState({ hover: null });
      }, 90);
    };

    return (
      <div
        ref={(el) => { dom.current.root = el; }}
        data-testid="fanning-folder-peek"
        data-folder-interactive=""
        onPointerEnter={(e) => handleEnter(e.pointerType)}
        onPointerLeave={handleLeave}
        className={`relative mt-[20px] flex h-[112px] w-[156px] items-center justify-center select-none ${disabled ? "pointer-events-none" : ""} ${className}`}
      >
        {/* Backplate (z-0; dissolves cleanly to 0 when a card is pulled so zero double-layer bands show) */}
        <div
          ref={(el) => { dom.current.backShell = el; }}
          onClick={(e) => {
            if (disabled) return;
            e.stopPropagation();
            const r = rt.current;
            if (r.pulledIdx !== null) {
              commitState({ pulled: null }, true);
              return;
            }
            if (!r.isOpen) {
              r.touchOpen = true;
              commitState({ open: true });
            } else if (r.touchOpen) {
              r.touchOpen = false;
              commitState({ open: false, hover: null });
            }
          }}
          className="pointer-events-auto absolute inset-0 cursor-pointer"
        >
          <svg
            width={FOLDER_W}
            height={FOLDER_H}
            viewBox={`0 0 ${FOLDER_W} ${FOLDER_H}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 overflow-visible"
          >
            <defs>
              <linearGradient id={pocketGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#000000" stopOpacity="0" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
              </linearGradient>
            </defs>
            <path d={BACK_PATH} className="fill-[#DCDCDC] stroke-black/[0.06] dark:fill-[#1F1F1F] dark:stroke-none" strokeWidth="1" />
            <path d={BACK_PATH} fill={`url(#${pocketGradId})`} />
          </svg>
        </div>

        {/* 3 Native-resolution 132x98px document sheets (scaled down when tucked/fanned, crisp 1.0x when pulled) */}
        {cards.map((card, i) => {
          const isPulled = pulledIdx === i;
          return (
            <button
              key={card.id}
              ref={(el) => { dom.current.cards[i] = el; }}
              type="button"
              disabled={disabled}
              aria-expanded={isPulled}
              aria-label={`${card.title} (${card.meta})`}
              onPointerEnter={(e) => {
                if (disabled || e.pointerType === "touch") return;
                clearLeaveTimer();
                if (rt.current.pulledIdx === null) commitState({ open: true, hover: i });
              }}
              onFocus={() => {
                if (disabled) return;
                clearLeaveTimer();
                if (rt.current.pulledIdx === null) commitState({ open: true, hover: i });
              }}
              onBlur={(e) => {
                if (dom.current.root && !dom.current.root.contains(e.relatedTarget as Node | null)) {
                  if (rt.current.pulledIdx === null) commitState({ open: false, hover: null });
                }
              }}
              onKeyDown={(e) => {
                if (disabled) return;
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  const next = (i + 1) % 3;
                  dom.current.cards[next]?.focus();
                  if (rt.current.pulledIdx !== null) commitState({ pulled: next, hover: next }, true);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  const next = (i + 2) % 3;
                  dom.current.cards[next]?.focus();
                  if (rt.current.pulledIdx !== null) commitState({ pulled: next, hover: next }, true);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  if (rt.current.pulledIdx !== null) commitState({ pulled: null }, true);
                  else commitState({ open: false, hover: null });
                }
              }}
              onClick={(e) => {
                if (disabled) return;
                e.stopPropagation();
                const r = rt.current;
                if (!r.isOpen && r.pulledIdx === null) {
                  r.touchOpen = true;
                  commitState({ open: true, hover: i });
                  return;
                }
                if (r.pulledIdx === i) {
                  commitState({ pulled: null, hover: r.touchOpen ? null : i }, true);
                } else {
                  commitState({ open: true, pulled: i, hover: i }, true);
                }
              }}
              className={`absolute top-[6px] left-[12px] flex h-[98px] w-[132px] cursor-pointer flex-col justify-between rounded-[13px] p-[12px] text-left transition-shadow duration-200 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                isPulled
                  ? "bg-[#FFFFFF] ring-1 ring-black/[0.08] shadow-[0_18px_38px_-10px_rgba(0,0,0,0.16),0_2px_6px_rgba(0,0,0,0.04)] dark:bg-[#2E2E2E] dark:ring-0 dark:shadow-[0_20px_42px_-12px_rgba(0,0,0,0.65)]"
                  : i === 1
                    ? "bg-[#FFFFFF] ring-1 ring-black/[0.08] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.09)] dark:bg-[#323232] dark:ring-0 dark:shadow-none"
                    : "bg-[#FAFAFA] ring-1 ring-black/[0.07] shadow-[0_3px_10px_-4px_rgba(0,0,0,0.08)] dark:bg-[#2C2C2C] dark:ring-0 dark:shadow-none"
              }`}
            >
              <div className="flex items-start justify-between">
                <CardArtwork kind={card.kind} />
                <div className="relative flex h-[16px] w-[16px] items-center justify-center">
                  <span
                    aria-hidden="true"
                    className={`font-mono text-[9.5px] leading-none font-medium text-[#9A9A9A] tabular-nums transition-opacity duration-150 dark:text-[#666666] ${
                      isPulled ? "opacity-0" : "opacity-100"
                    }`}
                  >
                    {card.index}
                  </span>
                  <span
                    ref={(el) => { dom.current.closeBadges[i] = el; }}
                    aria-hidden="true"
                    style={{ opacity: 0 }}
                    className="absolute inset-0 inline-flex items-center justify-center rounded-full text-[#737373] dark:text-[#8A8A8A]"
                  >
                    <svg viewBox="0 0 12 12" className="h-[10px] w-[10px]" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round">
                      <path d="M3 3 9 9M9 3 3 9" />
                    </svg>
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-[3.5px]">
                <span className="text-[13.5px] leading-none font-semibold tracking-[-0.02em] text-[#141414] dark:text-[#FAFAFA]">
                  {card.title}
                </span>
                <span
                  ref={(el) => { dom.current.metas[i] = el; }}
                  style={{ opacity: 0 }}
                  className="font-mono text-[10px] leading-none text-[#6E6E6E] tabular-nums dark:text-[#9A9A9A]"
                >
                  {card.meta}
                </span>
              </div>
            </button>
          );
        })}

        {/* Front hinged folder flap (z-20; becomes the single clean blurred silhouette when pulled) */}
        <div
          ref={(el) => { dom.current.frontShell = el; }}
          aria-hidden="true"
          onClick={(e) => {
            if (disabled || rt.current.pulledIdx === null) return;
            e.stopPropagation();
            commitState({ pulled: null }, true);
          }}
          className={`absolute inset-0 z-20 ${pulledIdx !== null ? "pointer-events-auto cursor-pointer" : "pointer-events-none"}`}
        >
          <svg
            width={FOLDER_W}
            height={FOLDER_H}
            viewBox={`0 0 ${FOLDER_W} ${FOLDER_H}`}
            className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(0,0,0,0.07)] dark:drop-shadow-none"
          >
            <path ref={(el) => { dom.current.flapPath = el; }} d={buildFlapPaths(0).fillD} className="fill-[#EAEAEA] stroke-black/[0.06] dark:fill-[#272727] dark:stroke-none" strokeWidth="1" />
            <path ref={(el) => { dom.current.flapLip = el; }} d={buildFlapPaths(0).lipD} fill="none" className="stroke-white/80 dark:stroke-[#333333]" strokeWidth="1" strokeLinecap="round" />
          </svg>

          <div
            ref={(el) => { dom.current.flapLabel = el; }}
            style={{ transformOrigin: "50% 100%" }}
            className="absolute inset-x-0 bottom-[13px] flex items-baseline justify-between px-[15px]"
          >
            <span className="text-[11.5px] leading-none font-medium tracking-[-0.015em] text-[#404040] dark:text-[#C8C8C8]">
              {label}
            </span>
            <span className="text-[10.5px] leading-none font-medium text-[#808080] tabular-nums dark:text-[#6E6E6E]">
              {cards.length}
            </span>
          </div>
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </span>
      </div>
    );
  }
);
