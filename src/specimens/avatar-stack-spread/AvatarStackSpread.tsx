"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface Collaborator {
  id: string;
  name: string;
  activity: string;
  initials: string;
  avatarUrl?: string;
  fallbackBg?: string;
  accent: string;
  online?: boolean;
}

export interface AvatarStackSpreadHandle {
  previewIndex: (index: number | null) => void;
  previewFollow: (index: number | null) => void;
  reset: () => void;
}

export interface AvatarStackSpreadProps {
  collaborators?: Collaborator[];
  overflowNames?: string[];
  activeIndex?: number | null;
  onActiveChange?: (index: number | null) => void;
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_COLLABORATORS: Collaborator[] = [
  { id: "ava", name: "Ava Lin", activity: "Editing", initials: "AL", fallbackBg: "#262626", accent: "#4ADE80", online: true },
  { id: "marcus", name: "Marcus Reed", activity: "Viewing", initials: "MR", fallbackBg: "#3A3532", accent: "#F59E0B", online: true },
  { id: "sora", name: "Sora Kato", activity: "Commenting", initials: "SK", fallbackBg: "#2E3744", accent: "#60A5FA", online: true },
  { id: "elena", name: "Elena Cruz", activity: "Design", initials: "EC", fallbackBg: "#2E3E37", accent: "#34D399", online: false },
  { id: "jonas", name: "Jonas Tan", activity: "Frontend", initials: "JT", fallbackBg: "#443C35", accent: "#A78BFA", online: false },
];

const DEFAULT_OVERFLOW = ["Kai", "Nina", "Leo"];
const AVATAR_SIZE = 44;
const REST_STEP = 31;
const MAX_SPREAD_STEP = 50;
const NEIGHBOR_PUSH = 5;

type Spring = { p: number; v: number };
type ItemSpring = { x: Spring; y: Spring; s: Spring };
type Cfg = { k: number; d: number };
const cfg = (k: number, z: number): Cfg => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = { spread: cfg(310, 0.74), item: cfg(430, 0.76), tipPos: cfg(460, 0.82), tipVis: cfg(500, 0.8) } as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const snap = (s: Spring, v: number) => { s.p = v; s.v = 0; };
const makeItem = (): ItemSpring => ({ x: { p: 0, v: 0 }, y: { p: 0, v: 0 }, s: { p: 1, v: 0 } });

function stepSpring(s: Spring, target: number, c: Cfg, dt: number, ep: number, ev: number): boolean {
  s.v += ((target - s.p) * c.k - s.v * c.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(target - s.p) < ep && Math.abs(s.v) < ev) {
    s.p = target;
    s.v = 0;
    return false;
  }
  return true;
}

function computeCenters(total: number, idx: number | null, spreadFactor: number, spreadStep: number): number[] {
  const stepPx = REST_STEP + (spreadStep - REST_STEP) * clamp(spreadFactor, -0.08, 1.12);
  const startX = -((total - 1) * stepPx) / 2;
  return Array.from({ length: total }, (_, i) => {
    const dist = idx === null ? 0 : i - idx;
    const offset = dist === 0 ? 0 : (dist < 0 ? -1 : 1) * (Math.abs(dist) === 1 ? NEIGHBOR_PUSH : NEIGHBOR_PUSH * 0.55);
    return startX + i * stepPx + offset;
  });
}

function itemPose(i: number, idx: number | null) {
  if (idx === null) return { y: 0, s: 1 };
  const d = Math.abs(i - idx);
  return d === 0 ? { y: -7, s: 1.14 } : d === 1 ? { y: -2, s: 1.02 } : { y: 0.5, s: 0.96 };
}

const AVATAR_CLS =
  "absolute top-1/2 left-1/2 -mt-[22px] -ml-[22px] inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full text-[12px] font-semibold tracking-[-0.02em] ring-[2.5px] ring-[#FFFFFF] transition-[opacity,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:ring-[#141414] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:group-hover:ring-[#181818]";

const KEYFRAMES = `@keyframes ld-avatar-tip-r{from{opacity:0;transform:translate(6px,0)}to{opacity:1;transform:translate(0,0)}}@keyframes ld-avatar-tip-l{from{opacity:0;transform:translate(-6px,0)}to{opacity:1;transform:translate(0,0)}}@keyframes ld-avatar-sonar{from{opacity:0.8;transform:scale(1)}to{opacity:0;transform:scale(1.42)}}`;

export const AvatarStackSpread = forwardRef<AvatarStackSpreadHandle, AvatarStackSpreadProps>(
  function AvatarStackSpread(
    {
      collaborators = DEFAULT_COLLABORATORS,
      overflowNames = DEFAULT_OVERFLOW,
      activeIndex: controlledIndex,
      onActiveChange,
      disabled = false,
      className = "",
    },
    ref
  ) {
    const overflowCount = overflowNames.length;
    const totalCount = collaborators.length + (overflowCount > 0 ? 1 : 0);
    const isControlled = controlledIndex !== undefined;

    const [uncontrolledIdx, setUncontrolledIdx] = useState<number | null>(null);
    const [followedIdx, setFollowedIdx] = useState<number | null>(null);
    const [ripple, setRipple] = useState<{ idx: number; key: number } | null>(null);
    const [displayedIdx, setDisplayedIdx] = useState(0);
    const [slideDir, setSlideDir] = useState<1 | -1>(1);
    const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(() => new Set());
    const [reducedMotion, setReducedMotion] = useState(false);

    const activeIdx = isControlled ? controlledIndex : uncontrolledIdx;

    const dom = useRef({
      root: null as HTMLDivElement | null,
      items: [] as Array<HTMLButtonElement | null>,
      tipWrap: null as HTMLDivElement | null,
      tipCaret: null as HTMLSpanElement | null,
      tipMeasure: null as HTMLDivElement | null,
    });

    const rt = useRef({
      totalCount,
      collabLen: collaborators.length,
      isControlled,
      onActiveChange,
      activeIdx: activeIdx as number | null,
      prevActiveIdx: null as number | null,
      reduced: false,
      availW: 340,
      maxSpreadStep: MAX_SPREAD_STEP,
      targetTipW: 140,
      tipWInit: false,
      wake: () => {},
    });

    const sp = useRef({
      spread: { p: 0, v: 0 },
      items: Array.from({ length: totalCount }, makeItem),
      tipX: { p: 0, v: 0 },
      caretX: { p: 0, v: 0 },
      tipW: { p: 140, v: 0 },
      tipP: { p: 0, v: 0 },
      tipSnapped: false,
    });

    const applyFrame = useCallback(() => {
      const st = sp.current;
      const d = dom.current;
      for (let i = 0; i < rt.current.totalCount; i++) {
        const el = d.items[i];
        const it = st.items[i];
        if (!el || !it) continue;
        const identity = Math.abs(it.x.p) < 0.02 && Math.abs(it.y.p) < 0.02 && Math.abs(it.s.p - 1) < 0.0005;
        el.style.transform = identity ? "none" : `translate(${it.x.p.toFixed(2)}px, ${it.y.p.toFixed(2)}px) scale(${it.s.p.toFixed(4)})`;
      }
      const p = clamp(st.tipP.p, 0, 1.08);
      const op = clamp(p, 0, 1).toFixed(3);
      const liftY = ((1 - p) * 7).toFixed(2);
      if (d.tipWrap) {
        d.tipWrap.style.opacity = op;
        d.tipWrap.style.width = `${Math.max(56, st.tipW.p).toFixed(2)}px`;
        d.tipWrap.style.transform = `translate(${st.tipX.p.toFixed(2)}px, ${liftY}px) translate(-50%, 0px) scale(${(0.9 + p * 0.1).toFixed(4)})`;
      }
      if (d.tipCaret) {
        d.tipCaret.style.opacity = op;
        d.tipCaret.style.transform = `translate(${st.caretX.p.toFixed(2)}px, ${liftY}px) translate(-50%, 0px) rotate(45deg)`;
      }
    }, []);

    const snapToRest = useCallback((idx: number | null) => {
      const st = sp.current;
      const r = rt.current;
      const spreadVal = idx !== null ? 1 : 0;
      const centers = computeCenters(r.totalCount, idx, spreadVal, r.maxSpreadStep);
      snap(st.spread, spreadVal);
      for (let i = 0; i < r.totalCount; i++) {
        const it = st.items[i];
        if (!it) continue;
        const pose = itemPose(i, idx);
        snap(it.x, centers[i] ?? 0);
        snap(it.y, pose.y);
        snap(it.s, pose.s);
      }
      if (idx !== null) {
        const rawX = centers[idx] ?? 0;
        const maxTipX = Math.max(0, r.availW / 2 - r.targetTipW / 2 - 6);
        snap(st.tipX, clamp(rawX, -maxTipX, maxTipX));
        snap(st.caretX, rawX);
        snap(st.tipW, r.targetTipW);
        snap(st.tipP, 1);
        st.tipSnapped = true;
      } else {
        snap(st.tipP, 0);
        st.tipSnapped = false;
      }
      applyFrame();
    }, [applyFrame]);

    const setActive = (next: number | null) => {
      if (!rt.current.isControlled) setUncontrolledIdx(next);
      rt.current.onActiveChange?.(next);
    };

    const impulsePress = (index: number) => {
      const it = sp.current.items[index];
      if (!it || rt.current.reduced) return;
      it.s.p = 0.94;
      it.s.v = -1.8;
      rt.current.wake();
    };

    useLayoutEffect(() => {
      const r = rt.current;
      r.totalCount = totalCount;
      r.collabLen = collaborators.length;
      r.isControlled = isControlled;
      r.onActiveChange = onActiveChange;
      if (sp.current.items.length !== totalCount) {
        sp.current.items = Array.from({ length: totalCount }, (_, i) => sp.current.items[i] ?? makeItem());
      }
    });

    useLayoutEffect(() => {
      rt.current.activeIdx = activeIdx;
      if (activeIdx !== null) {
        if (rt.current.prevActiveIdx !== null && rt.current.prevActiveIdx !== activeIdx) {
          setSlideDir(activeIdx > rt.current.prevActiveIdx ? 1 : -1);
        }
        rt.current.prevActiveIdx = activeIdx;
        setDisplayedIdx(activeIdx);
      } else {
        rt.current.prevActiveIdx = null;
      }
    }, [activeIdx]);

    useLayoutEffect(() => {
      const w = dom.current.tipMeasure?.getBoundingClientRect().width ?? 0;
      if (w > 0) {
        const nextW = Math.ceil(w) + 2;
        rt.current.targetTipW = nextW;
        if (!rt.current.tipWInit || sp.current.tipP.p < 0.05) {
          rt.current.tipWInit = true;
          snap(sp.current.tipW, nextW);
        }
      }
      if (rt.current.reduced) snapToRest(rt.current.activeIdx);
      else rt.current.wake();
    }, [activeIdx, displayedIdx, followedIdx, collaborators, overflowNames, snapToRest]);

    useLayoutEffect(() => {
      snapToRest(rt.current.activeIdx);
    }, [totalCount, snapToRest]);

    useEffect(() => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => {
        rt.current.reduced = mq.matches;
        setReducedMotion(mq.matches);
        if (mq.matches) snapToRest(rt.current.activeIdx);
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapToRest]);

    useEffect(() => {
      const node = dom.current.root;
      if (!node || typeof ResizeObserver === "undefined") return;
      const syncWidth = () => {
        const avail = node.getBoundingClientRect().width;
        if (avail <= 0) return;
        rt.current.availW = avail;
        const usable = Math.max(170, avail - 16);
        const fitStep =
          totalCount > 1
            ? Math.floor((usable - AVATAR_SIZE - NEIGHBOR_PUSH * 2.2) / (totalCount - 1))
            : MAX_SPREAD_STEP;
        rt.current.maxSpreadStep = clamp(fitStep, REST_STEP + 6, MAX_SPREAD_STEP);
        rt.current.wake();
      };
      syncWidth();
      const ro = new ResizeObserver(syncWidth);
      ro.observe(node);
      return () => ro.disconnect();
    }, [totalCount]);

    // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;
        const st = sp.current;
        const r = rt.current;
        const idx = r.activeIdx;

        if (r.reduced) {
          snapToRest(idx);
          lastTs = 0;
          return;
        }

        const spreadTarget = idx !== null ? 1 : 0;
        let active = stepSpring(st.spread, spreadTarget, SP.spread, dt, 0.002, 0.005);
        const centers = computeCenters(r.totalCount, idx, st.spread.p, r.maxSpreadStep);
        const finalCenters = computeCenters(r.totalCount, idx, spreadTarget, r.maxSpreadStep);

        for (let i = 0; i < r.totalCount; i++) {
          const it = st.items[i];
          if (!it) continue;
          const pose = itemPose(i, idx);
          if (stepSpring(it.x, centers[i] ?? 0, SP.item, dt, 0.05, 0.15) || Math.abs((finalCenters[i] ?? 0) - it.x.p) > 0.05) {
            active = true;
          }
          if (stepSpring(it.y, pose.y, SP.item, dt, 0.05, 0.15)) active = true;
          if (stepSpring(it.s, pose.s, SP.item, dt, 0.001, 0.004)) active = true;
        }

        if (stepSpring(st.tipP, spreadTarget, SP.tipVis, dt, 0.002, 0.005)) active = true;

        const tipW = r.targetTipW;
        const maxTipX = Math.max(0, r.availW / 2 - tipW / 2 - 6);
        const rawTipX = idx !== null ? (finalCenters[idx] ?? st.caretX.p) : st.caretX.p;
        const tipTargetX = clamp(rawTipX, -maxTipX, maxTipX);
        const caretTargetX = clamp(rawTipX, tipTargetX - tipW / 2 + 14, tipTargetX + tipW / 2 - 14);

        if (idx !== null && !st.tipSnapped) {
          snap(st.tipX, tipTargetX);
          snap(st.caretX, caretTargetX);
          snap(st.tipW, tipW);
          st.tipSnapped = true;
        } else {
          if (stepSpring(st.tipX, tipTargetX, SP.tipPos, dt, 0.05, 0.15)) active = true;
          if (stepSpring(st.caretX, caretTargetX, SP.tipPos, dt, 0.05, 0.15)) active = true;
          if (stepSpring(st.tipW, tipW, SP.tipPos, dt, 0.08, 0.2)) active = true;
        }

        if (idx === null && st.tipP.p <= 0.015 && Math.abs(st.tipP.v) < 0.04) {
          snap(st.tipP, 0);
          st.tipSnapped = false;
        }
        if (!active && idx === null) st.tipSnapped = false;

        applyFrame();
        if (active) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };

      const r = rt.current;
      r.wake = () => {
        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };

      return () => {
        r.wake = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [applyFrame, snapToRest]);

    useEffect(() => {
      if (activeIdx === null) return;
      const onDown = (e: PointerEvent) => {
        if (dom.current.root && !dom.current.root.contains(e.target as Node)) setActive(null);
      };
      document.addEventListener("pointerdown", onDown);
      return () => document.removeEventListener("pointerdown", onDown);
    }, [activeIdx]);

    useImperativeHandle(ref, () => ({
      previewIndex: (index) => setActive(index === null ? null : clamp(index, 0, rt.current.totalCount - 1)),
      previewFollow: (index) => {
        if (index === null) return setFollowedIdx(null);
        const clamped = clamp(index, 0, rt.current.collabLen - 1);
        setActive(clamped);
        impulsePress(clamped);
        setFollowedIdx(clamped);
        setRipple((r) => ({ idx: clamped, key: (r?.key ?? 0) + 1 }));
      },
      reset: () => { setFollowedIdx(null); setActive(null); },
    }), []);

    const bindItem = (idx: number, onClick: (e: React.MouseEvent<HTMLButtonElement>) => void) => ({
      ref: (el: HTMLButtonElement | null) => { dom.current.items[idx] = el; },
      type: "button" as const,
      disabled,
      onPointerEnter: (e: React.PointerEvent<HTMLButtonElement>) => { if (!disabled && e.pointerType !== "touch") setActive(idx); },
      onPointerDown: () => { if (!disabled) impulsePress(idx); },
      onClick,
      onFocus: () => { if (!disabled) setActive(idx); },
      onBlur: (e: React.FocusEvent<HTMLButtonElement>) => {
        if (!disabled && !dom.current.root?.contains(e.relatedTarget as Node | null)) setActive(null);
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;
        const focusIdx = (next: number) => { dom.current.items[next]?.focus(); setActive(next); };
        if (e.key === "ArrowRight") { e.preventDefault(); focusIdx((idx + 1) % totalCount); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); focusIdx((idx - 1 + totalCount) % totalCount); }
        else if (e.key === "Home") { e.preventDefault(); focusIdx(0); }
        else if (e.key === "End") { e.preventDefault(); focusIdx(totalCount - 1); }
        else if (e.key === "Escape") { e.preventDefault(); setActive(null); dom.current.items[idx]?.blur(); }
      },
    });

    const activeEntry = displayedIdx < collaborators.length ? collaborators[displayedIdx] : null;
    const isDisplayedFollowed = activeEntry !== null && followedIdx === displayedIdx;

    const renderTip = () => {
      const label = activeEntry ? (isDisplayedFollowed ? `Following ${activeEntry.name}` : activeEntry.name) : overflowNames.join(", ");
      const sub = activeEntry ? (isDisplayedFollowed ? null : activeEntry.activity) : "Viewing";
      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {activeEntry && isDisplayedFollowed ? (
            <span aria-hidden="true" className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ backgroundColor: activeEntry.accent }} />
          ) : activeEntry?.online ? (
            <span aria-hidden="true" className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
          ) : null}
          <span className="text-[12px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]">{label}</span>
          {sub ? (
            <>
              <span aria-hidden="true" className="text-[11px] leading-none text-[#B0B0B0] dark:text-[#555555]">·</span>
              <span className="text-[11.5px] leading-none font-normal text-[#666666] dark:text-[#9A9A9A]">{sub}</span>
            </>
          ) : null}
        </span>
      );
    };

    const statusText =
      activeIdx === null ? ""
        : activeIdx < collaborators.length
          ? `${followedIdx === activeIdx ? "Following " : ""}${collaborators[activeIdx].name}, ${collaborators[activeIdx].activity}`
          : `${overflowNames.join(", ")} viewing`;
    const rowMaxW = (totalCount - 1) * MAX_SPREAD_STEP + AVATAR_SIZE + NEIGHBOR_PUSH * 2 + 20;

    return (
      <div ref={(el) => { dom.current.root = el; }} className={`relative flex w-full flex-col items-center justify-center select-none ${className}`}>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{statusText}</span>

        <div ref={(el) => { dom.current.tipMeasure = el; }} aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center px-3 py-[7px]">
          {renderTip()}
        </div>

        <div style={{ width: `min(100%, ${rowMaxW}px)` }} onPointerLeave={() => { if (!disabled) setActive(null); }} className="relative flex flex-col items-center pt-[38px] pb-[20px]">
          <span ref={(el) => { dom.current.tipCaret = el; }} aria-hidden="true" style={{ opacity: 0 }} className="pointer-events-none absolute top-[26px] left-1/2 z-30 h-[7px] w-[7px] rounded-[1.5px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0" />
          <div ref={(el) => { dom.current.tipWrap = el; }} aria-hidden="true" style={{ opacity: 0 }} className="pointer-events-none absolute top-0 left-1/2 z-30 flex h-[30px] items-center justify-center overflow-hidden rounded-full bg-[#FFFFFF] px-3 ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:ring-0 dark:shadow-none">
            <div
              key={`${displayedIdx}-${isDisplayedFollowed ? "f" : "n"}`}
              className="inline-flex items-center"
              style={reducedMotion ? undefined : { animation: `ld-avatar-tip-${slideDir > 0 ? "r" : "l"} 165ms cubic-bezier(0.22, 1, 0.36, 1) both` }}
            >
              {renderTip()}
            </div>
          </div>

          <div role="group" aria-label="Collaborators" className="relative flex h-[54px] w-full items-center justify-center">
            {collaborators.map((person, idx) => {
              const isActive = activeIdx === idx;
              const isFollowed = followedIdx === idx;
              const isDimmed = activeIdx !== null && !isActive && Math.abs(activeIdx - idx) > 1;
              const showImg = Boolean(person.avatarUrl) && !failedImgs.has(person.id);

              return (
                <button
                  key={person.id}
                  {...bindItem(idx, (e) => {
                    if (disabled) return;
                    if ((e.nativeEvent as PointerEvent).pointerType === "touch" && activeIdx !== idx) return setActive(idx);
                    setActive(idx);
                    setFollowedIdx((prev) => {
                      const next = prev === idx ? null : idx;
                      if (next !== null) setRipple((r) => ({ idx: next, key: (r?.key ?? 0) + 1 }));
                      return next;
                    });
                  })}
                  aria-label={`${person.name}, ${person.activity}${isFollowed ? " (following)" : ""}`}
                  aria-pressed={isFollowed}
                  style={{
                    zIndex: isActive ? 25 : isFollowed ? 15 : idx + 1,
                    backgroundColor: person.fallbackBg ?? "#262626",
                    boxShadow: isFollowed ? `0 0 0 2px var(--ld-av-cutout), 0 0 0 4px ${person.accent}` : undefined,
                  }}
                  className={`[--ld-av-cutout:#FFFFFF] [@media(hover:hover)]:group-hover:[--ld-av-cutout:#F9F9F9] dark:[--ld-av-cutout:#141414] dark:[@media(hover:hover)]:group-hover:[--ld-av-cutout:#181818] text-[#FAFAFA] ${AVATAR_CLS} ${isDimmed ? "opacity-75" : "opacity-100"}`}
                >
                  <span className="inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full ring-1 ring-inset ring-black/[0.06] dark:ring-0">
                    {showImg ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={person.avatarUrl}
                        alt=""
                        draggable={false}
                        decoding="async"
                        onError={() => setFailedImgs((p) => (p.has(person.id) ? p : new Set(p).add(person.id)))}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <span aria-hidden="true">{person.initials}</span>
                    )}
                  </span>

                  {ripple?.idx === idx && !reducedMotion ? (
                    <span
                      key={ripple.key}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[-2px] rounded-full"
                      style={{ border: `1.5px solid ${person.accent}`, animation: "ld-avatar-sonar 540ms cubic-bezier(0.22, 1, 0.36, 1) forwards" }}
                    />
                  ) : null}

                  {person.online ? (
                    <span aria-hidden="true" className="absolute right-0 bottom-0 h-[10px] w-[10px] rounded-full bg-[#16A34A] ring-[2px] ring-[#FFFFFF] transition-[box-shadow] duration-200 [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:bg-[#4ADE80] dark:ring-[#141414] dark:[@media(hover:hover)]:group-hover:ring-[#181818]" />
                  ) : null}
                </button>
              );
            })}

            {overflowCount > 0 ? (
              <button
                {...bindItem(collaborators.length, () => {
                  if (!disabled) setActive(activeIdx === collaborators.length ? null : collaborators.length);
                })}
                aria-label={`${overflowCount} more collaborators: ${overflowNames.join(", ")}`}
                style={{ zIndex: activeIdx === collaborators.length ? 25 : collaborators.length + 1 }}
                className={`bg-[#EBEBEB] text-[#4A4A4A] tabular-nums dark:bg-[#242424] dark:text-[#B5B5B5] ${AVATAR_CLS} ${activeIdx !== null && activeIdx < collaborators.length - 1 ? "opacity-75" : "opacity-100"}`}
              >
                +{overflowCount}
              </button>
            ) : null}
          </div>
        </div>

        <style>{KEYFRAMES}</style>
      </div>
    );
  }
);
