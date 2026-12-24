"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export interface Collaborator {
  id: string;
  name: string;
  activity: string;
  initials: string;
  /** Optional portrait photo URL rendered full-bleed inside the avatar circle. */
  avatarUrl?: string;
  /** Soft fallback tone when `avatarUrl` is omitted or unavailable. */
  fallbackBg?: string;
  /** Subtle highlight accent for the follow ring. */
  accent: string;
  online?: boolean;
}

export interface AvatarStackSpreadHandle {
  /** Preview hovering a specific index (0..items.length) without stealing focus. */
  previewIndex: (index: number | null) => void;
  /** Preview toggling Follow mode on a collaborator index. */
  previewFollow: (index: number | null) => void;
  /** Reset back to resting collapsed stack. */
  reset: () => void;
}

export interface AvatarStackSpreadProps {
  collaborators?: Collaborator[];
  /** Extra collaborators represented by the trailing +N badge (empty hides the badge). */
  overflowNames?: string[];
  /** Controlled active index (optional). */
  activeIndex?: number | null;
  /** Called when the active collaborator changes. */
  onActiveChange?: (index: number | null) => void;
  /** Disable pointer & keyboard interaction (e.g. non-interactive preview mode). */
  disabled?: boolean;
  className?: string;
}

export const DEFAULT_COLLABORATORS: Collaborator[] = [
  {
    id: "ava",
    name: "Ava Lin",
    activity: "Editing",
    initials: "AL",
    fallbackBg: "#262626",
    accent: "#4ADE80",
    online: true,
  },
  {
    id: "marcus",
    name: "Marcus Reed",
    activity: "Viewing",
    initials: "MR",
    fallbackBg: "#3A3532",
    accent: "#F59E0B",
    online: true,
  },
  {
    id: "sora",
    name: "Sora Kato",
    activity: "Commenting",
    initials: "SK",
    fallbackBg: "#2E3744",
    accent: "#60A5FA",
    online: true,
  },
  {
    id: "elena",
    name: "Elena Cruz",
    activity: "Design",
    initials: "EC",
    fallbackBg: "#2E3E37",
    accent: "#34D399",
    online: false,
  },
  {
    id: "jonas",
    name: "Jonas Tan",
    activity: "Frontend",
    initials: "JT",
    fallbackBg: "#443C35",
    accent: "#A78BFA",
    online: false,
  },
];

const DEFAULT_OVERFLOW_NAMES = ["Kai", "Nina", "Leo"];

const AVATAR_SIZE = 44;
const REST_STEP = 31;
const MAX_SPREAD_STEP = 50;
const NEIGHBOR_PUSH = 5;

// 2nd-order spring tuning (accordion spread + magnetic item wave + shared pill glide)
const SPREAD_K = 310;
const SPREAD_DAMP = 2 * Math.sqrt(SPREAD_K) * 0.74;
const ITEM_K = 430;
const ITEM_DAMP = 2 * Math.sqrt(ITEM_K) * 0.76;
const TIP_POS_K = 460;
const TIP_POS_DAMP = 2 * Math.sqrt(TIP_POS_K) * 0.82;
const TIP_VIS_K = 500;
const TIP_VIS_DAMP = 2 * Math.sqrt(TIP_VIS_K) * 0.8;

interface ItemSpring {
  x: number;
  vx: number;
  y: number;
  vy: number;
  s: number;
  vs: number;
}

export const AvatarStackSpread = forwardRef<AvatarStackSpreadHandle, AvatarStackSpreadProps>(
  function AvatarStackSpread(
    {
      collaborators = DEFAULT_COLLABORATORS,
      overflowNames = DEFAULT_OVERFLOW_NAMES,
      activeIndex: controlledIndex,
      onActiveChange,
      disabled = false,
      className = "",
    },
    ref
  ) {
    const overflowCount = overflowNames.length;
    const hasOverflow = overflowCount > 0;
    const totalCount = collaborators.length + (hasOverflow ? 1 : 0);

    const [uncontrolledIdx, setUncontrolledIdx] = useState<number | null>(null);
    const [followedIdx, setFollowedIdx] = useState<number | null>(null);
    const [rippleState, setRippleState] = useState<{ idx: number; key: number } | null>(null);
    const [displayedIdx, setDisplayedIdx] = useState<number>(0);
    const [slideDir, setSlideDir] = useState<1 | -1>(1);
    const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(() => new Set());
    const [reducedMotion, setReducedMotion] = useState(false);

    const isControlled = controlledIndex !== undefined;
    const activeIdx = isControlled ? controlledIndex : uncontrolledIdx;

    const rootRef = useRef<HTMLDivElement | null>(null);
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const tipWrapRef = useRef<HTMLDivElement | null>(null);
    const tipCaretRef = useRef<HTMLSpanElement | null>(null);
    const tipMeasureRef = useRef<HTMLDivElement | null>(null);

    const activeIdxRef = useRef<number | null>(activeIdx);
    const prevActiveIdxRef = useRef<number | null>(null);
    const reducedRef = useRef(false);
    const availWidthRef = useRef(340);
    const maxSpreadStepRef = useRef(MAX_SPREAD_STEP);
    const targetTipWRef = useRef(140);
    const tipWidthInitializedRef = useRef(false);

    const springsRef = useRef<{
      spread: number;
      vSpread: number;
      items: ItemSpring[];
      tipX: number;
      vTipX: number;
      caretX: number;
      vCaretX: number;
      tipW: number;
      vTipW: number;
      tipP: number;
      vTipP: number;
      tipSnapped: boolean;
    }>({
      spread: 0,
      vSpread: 0,
      items: Array.from({ length: totalCount }, () => ({
        x: 0,
        vx: 0,
        y: 0,
        vy: 0,
        s: 1,
        vs: 0,
      })),
      tipX: 0,
      vTipX: 0,
      caretX: 0,
      vCaretX: 0,
      tipW: 140,
      vTipW: 0,
      tipP: 0,
      vTipP: 0,
      tipSnapped: false,
    });

    const wakeRef = useRef<() => void>(() => {});

    if (springsRef.current.items.length !== totalCount) {
      springsRef.current.items = Array.from({ length: totalCount }, (_, i) => {
        const prev = springsRef.current.items[i];
        return prev ?? { x: 0, vx: 0, y: 0, vy: 0, s: 1, vs: 0 };
      });
    }

    const computeTargets = useCallback(
      (idx: number | null, spreadFactor: number, spreadStep: number) => {
        const clampedSpread = Math.max(-0.08, Math.min(1.12, spreadFactor));
        const step = REST_STEP + (spreadStep - REST_STEP) * clampedSpread;
        const rowW = (totalCount - 1) * step + AVATAR_SIZE;
        const startX = -rowW / 2 + AVATAR_SIZE / 2;

        const centers: number[] = [];
        for (let i = 0; i < totalCount; i++) {
          let offset = 0;
          if (idx !== null) {
            const dist = i - idx;
            if (dist === -1) offset = -NEIGHBOR_PUSH;
            else if (dist === 1) offset = NEIGHBOR_PUSH;
            else if (dist < -1) offset = -NEIGHBOR_PUSH * 0.55;
            else if (dist > 1) offset = NEIGHBOR_PUSH * 0.55;
          }
          centers.push(startX + i * step + offset);
        }
        return { centers };
      },
      [totalCount]
    );

    const getItemRestPose = useCallback((i: number, idx: number | null) => {
      if (idx === null) return { y: 0, s: 1 };
      const d = Math.abs(i - idx);
      if (d === 0) return { y: -7, s: 1.14 };
      if (d === 1) return { y: -2, s: 1.02 };
      return { y: 0.5, s: 0.96 };
    }, []);

    const applyFrame = useCallback(() => {
      const st = springsRef.current;
      for (let i = 0; i < totalCount; i++) {
        const el = itemRefs.current[i];
        const it = st.items[i];
        if (!el || !it) continue;
        const scaleClose = Math.abs(it.s - 1) < 0.0005;
        const xClose = Math.abs(it.x) < 0.02;
        const yClose = Math.abs(it.y) < 0.02;
        if (xClose && yClose && scaleClose) {
          el.style.transform = "none";
        } else {
          el.style.transform = `translate(${it.x.toFixed(2)}px, ${it.y.toFixed(2)}px) scale(${it.s.toFixed(4)})`;
        }
      }

      const tipEl = tipWrapRef.current;
      if (tipEl) {
        const p = Math.max(0, Math.min(1.08, st.tipP));
        const opacity = Math.max(0, Math.min(1, p));
        const liftY = (1 - p) * 7;
        const scale = 0.9 + p * 0.1;
        tipEl.style.opacity = opacity.toFixed(3);
        tipEl.style.width = `${Math.max(56, st.tipW).toFixed(2)}px`;
        tipEl.style.transform = `translate(${st.tipX.toFixed(2)}px, ${liftY.toFixed(2)}px) translate(-50%, 0px) scale(${scale.toFixed(4)})`;
      }

      const caretEl = tipCaretRef.current;
      if (caretEl) {
        const p = Math.max(0, Math.min(1.08, st.tipP));
        const opacity = Math.max(0, Math.min(1, p));
        const liftY = (1 - p) * 7;
        caretEl.style.opacity = opacity.toFixed(3);
        caretEl.style.transform = `translate(${st.caretX.toFixed(2)}px, ${liftY.toFixed(2)}px) translate(-50%, 0px) rotate(45deg)`;
      }
    }, [totalCount]);

    const snapToRest = useCallback(
      (idx: number | null) => {
        const st = springsRef.current;
        const spreadVal = idx !== null ? 1 : 0;
        const { centers } = computeTargets(idx, spreadVal, maxSpreadStepRef.current);
        st.spread = spreadVal;
        st.vSpread = 0;
        for (let i = 0; i < totalCount; i++) {
          const it = st.items[i];
          if (!it) continue;
          const pose = getItemRestPose(i, idx);
          it.x = centers[i] ?? 0;
          it.vx = 0;
          it.y = pose.y;
          it.vy = 0;
          it.s = pose.s;
          it.vs = 0;
        }
        if (idx !== null) {
          const rawX = centers[idx] ?? 0;
          const maxTipX = Math.max(0, availWidthRef.current / 2 - targetTipWRef.current / 2 - 6);
          st.tipX = Math.max(-maxTipX, Math.min(maxTipX, rawX));
          st.vTipX = 0;
          st.caretX = rawX;
          st.vCaretX = 0;
          st.tipW = targetTipWRef.current;
          st.vTipW = 0;
          st.tipP = 1;
          st.vTipP = 0;
          st.tipSnapped = true;
        } else {
          st.tipP = 0;
          st.vTipP = 0;
          st.tipSnapped = false;
        }
        applyFrame();
      },
      [computeTargets, getItemRestPose, totalCount, applyFrame]
    );

    useEffect(() => {
      if (typeof window === "undefined") return;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      const update = () => {
        reducedRef.current = mq.matches;
        setReducedMotion(mq.matches);
        if (mq.matches) snapToRest(activeIdxRef.current);
      };
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }, [snapToRest]);

    // Fluid container width clamping (guarding against display:none 0-width readings)
    useEffect(() => {
      const node = rootRef.current;
      if (!node || typeof ResizeObserver === "undefined") return;
      const syncWidth = () => {
        const avail = node.getBoundingClientRect().width;
        if (avail <= 0) return;
        availWidthRef.current = avail;
        const usable = Math.max(170, avail - 16);
        const fitStep =
          totalCount > 1
            ? Math.floor((usable - AVATAR_SIZE - NEIGHBOR_PUSH * 2.2) / (totalCount - 1))
            : MAX_SPREAD_STEP;
        maxSpreadStepRef.current = Math.max(REST_STEP + 6, Math.min(MAX_SPREAD_STEP, fitStep));
        wakeRef.current();
      };
      syncWidth();
      const ro = new ResizeObserver(syncWidth);
      ro.observe(node);
      return () => ro.disconnect();
    }, [totalCount]);

    // Synchronize activeIdxRef + measure active tooltip width on the exact same pre-paint frame
    useLayoutEffect(() => {
      activeIdxRef.current = activeIdx;
      if (activeIdx !== null) {
        if (prevActiveIdxRef.current !== null && prevActiveIdxRef.current !== activeIdx) {
          setSlideDir(activeIdx > prevActiveIdxRef.current ? 1 : -1);
        }
        prevActiveIdxRef.current = activeIdx;
        setDisplayedIdx(activeIdx);
      } else {
        prevActiveIdxRef.current = null;
      }
    }, [activeIdx]);

    useLayoutEffect(() => {
      const measureEl = tipMeasureRef.current;
      if (measureEl) {
        const w = measureEl.getBoundingClientRect().width;
        if (w > 0) {
          const nextW = Math.ceil(w) + 2;
          targetTipWRef.current = nextW;
          if (!tipWidthInitializedRef.current || springsRef.current.tipP < 0.05) {
            tipWidthInitializedRef.current = true;
            springsRef.current.tipW = nextW;
            springsRef.current.vTipW = 0;
          }
        }
      }
      if (reducedRef.current) {
        snapToRest(activeIdxRef.current);
      } else {
        wakeRef.current();
      }
    }, [activeIdx, displayedIdx, followedIdx, collaborators, overflowNames, snapToRest]);

    // Set initial resting layout synchronously before first paint
    useLayoutEffect(() => {
      snapToRest(activeIdxRef.current);
    }, [snapToRest]);

    // Single demand-driven 2nd-order spring rAF loop (0% CPU when settled)
    useEffect(() => {
      let rafId = 0;
      let lastTs = 0;

      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;

        const st = springsRef.current;
        const idx = activeIdxRef.current;

        if (reducedRef.current) {
          snapToRest(idx);
          lastTs = 0;
          return;
        }

        const spreadTarget = idx !== null ? 1 : 0;
        st.vSpread += ((spreadTarget - st.spread) * SPREAD_K - st.vSpread * SPREAD_DAMP) * dt;
        st.spread += st.vSpread * dt;

        const { centers } = computeTargets(idx, st.spread, maxSpreadStepRef.current);
        const { centers: finalCenters } = computeTargets(idx, spreadTarget, maxSpreadStepRef.current);

        let settled =
          Math.abs(spreadTarget - st.spread) < 0.002 && Math.abs(st.vSpread) < 0.005;

        for (let i = 0; i < totalCount; i++) {
          const it = st.items[i];
          if (!it) continue;
          const pose = getItemRestPose(i, idx);
          const tx = centers[i] ?? 0;

          it.vx += ((tx - it.x) * ITEM_K - it.vx * ITEM_DAMP) * dt;
          it.x += it.vx * dt;
          it.vy += ((pose.y - it.y) * ITEM_K - it.vy * ITEM_DAMP) * dt;
          it.y += it.vy * dt;
          it.vs += ((pose.s - it.s) * ITEM_K - it.vs * ITEM_DAMP) * dt;
          it.s += it.vs * dt;

          const fx = finalCenters[i] ?? 0;
          if (
            Math.abs(fx - it.x) > 0.05 ||
            Math.abs(it.vx) > 0.15 ||
            Math.abs(pose.y - it.y) > 0.05 ||
            Math.abs(it.vy) > 0.15 ||
            Math.abs(pose.s - it.s) > 0.001 ||
            Math.abs(it.vs) > 0.004
          ) {
            settled = false;
          }
        }

        const tipVisTarget = idx !== null ? 1 : 0;
        st.vTipP += ((tipVisTarget - st.tipP) * TIP_VIS_K - st.vTipP * TIP_VIS_DAMP) * dt;
        st.tipP += st.vTipP * dt;

        const tipTargetW = targetTipWRef.current;
        const maxTipX = Math.max(0, availWidthRef.current / 2 - tipTargetW / 2 - 6);
        const rawTipX = idx !== null ? (finalCenters[idx] ?? st.caretX) : st.caretX;
        const tipTargetX = Math.max(-maxTipX, Math.min(maxTipX, rawTipX));
        const caretMin = tipTargetX - tipTargetW / 2 + 14;
        const caretMax = tipTargetX + tipTargetW / 2 - 14;
        const caretTargetX = Math.max(caretMin, Math.min(caretMax, rawTipX));

        if (idx !== null && !st.tipSnapped) {
          st.tipX = tipTargetX;
          st.vTipX = 0;
          st.caretX = caretTargetX;
          st.vCaretX = 0;
          st.tipW = tipTargetW;
          st.vTipW = 0;
          st.tipSnapped = true;
        } else {
          st.vTipX += ((tipTargetX - st.tipX) * TIP_POS_K - st.vTipX * TIP_POS_DAMP) * dt;
          st.tipX += st.vTipX * dt;
          st.vCaretX += ((caretTargetX - st.caretX) * TIP_POS_K - st.vCaretX * TIP_POS_DAMP) * dt;
          st.caretX += st.vCaretX * dt;
          st.vTipW += ((tipTargetW - st.tipW) * TIP_POS_K - st.vTipW * TIP_POS_DAMP) * dt;
          st.tipW += st.vTipW * dt;
        }

        if (idx === null && st.tipP <= 0.015 && Math.abs(st.vTipP) < 0.04) {
          st.tipP = 0;
          st.vTipP = 0;
          st.tipSnapped = false;
        }

        if (
          Math.abs(tipVisTarget - st.tipP) > 0.002 ||
          Math.abs(st.vTipP) > 0.005 ||
          Math.abs(tipTargetX - st.tipX) > 0.05 ||
          Math.abs(st.vTipX) > 0.15 ||
          Math.abs(caretTargetX - st.caretX) > 0.05 ||
          Math.abs(st.vCaretX) > 0.15 ||
          Math.abs(tipTargetW - st.tipW) > 0.08 ||
          Math.abs(st.vTipW) > 0.2
        ) {
          settled = false;
        }

        if (settled) {
          st.spread = spreadTarget;
          st.vSpread = 0;
          for (let i = 0; i < totalCount; i++) {
            const it = st.items[i];
            if (!it) continue;
            const pose = getItemRestPose(i, idx);
            it.x = finalCenters[i] ?? 0;
            it.vx = 0;
            it.y = pose.y;
            it.vy = 0;
            it.s = pose.s;
            it.vs = 0;
          }
          st.tipP = tipVisTarget;
          st.vTipP = 0;
          if (idx !== null) {
            st.tipX = tipTargetX;
            st.vTipX = 0;
            st.caretX = caretTargetX;
            st.vCaretX = 0;
            st.tipW = tipTargetW;
            st.vTipW = 0;
          } else {
            st.tipSnapped = false;
          }
        }

        applyFrame();
        if (!settled) {
          rafId = requestAnimationFrame(tick);
        } else {
          lastTs = 0;
        }
      };

      wakeRef.current = () => {
        if (!rafId) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      };

      return () => {
        wakeRef.current = () => {};
        if (rafId) cancelAnimationFrame(rafId);
      };
    }, [computeTargets, getItemRestPose, totalCount, applyFrame, snapToRest]);

    // Dismiss touch selection when tapping outside
    useEffect(() => {
      if (activeIdx === null) return;
      const onDocPointerDown = (e: PointerEvent) => {
        if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
          if (!isControlled) setUncontrolledIdx(null);
          onActiveChange?.(null);
        }
      };
      document.addEventListener("pointerdown", onDocPointerDown);
      return () => document.removeEventListener("pointerdown", onDocPointerDown);
    }, [activeIdx, isControlled, onActiveChange]);

    const setActive = useCallback(
      (next: number | null) => {
        if (!isControlled) setUncontrolledIdx(next);
        onActiveChange?.(next);
      },
      [isControlled, onActiveChange]
    );

    const impulsePress = useCallback((index: number) => {
      const it = springsRef.current.items[index];
      if (!it || reducedRef.current) return;
      it.s = 0.94;
      it.vs = -1.8;
      wakeRef.current();
    }, []);

    const toggleFollow = useCallback(
      (index: number) => {
        if (index >= collaborators.length) return;
        setFollowedIdx((prev) => {
          const next = prev === index ? null : index;
          if (next !== null) {
            setRippleState((r) => ({ idx: next, key: (r?.key ?? 0) + 1 }));
          }
          return next;
        });
      },
      [collaborators.length]
    );

    useImperativeHandle(
      ref,
      () => ({
        previewIndex: (index: number | null) => {
          const clamped = index === null ? null : Math.max(0, Math.min(totalCount - 1, index));
          setActive(clamped);
        },
        previewFollow: (index: number | null) => {
          if (index === null) {
            setFollowedIdx(null);
            return;
          }
          const clamped = Math.max(0, Math.min(collaborators.length - 1, index));
          setActive(clamped);
          impulsePress(clamped);
          setFollowedIdx(clamped);
          setRippleState((r) => ({ idx: clamped, key: (r?.key ?? 0) + 1 }));
        },
        reset: () => {
          setFollowedIdx(null);
          setActive(null);
        },
      }),
      [setActive, totalCount, collaborators.length, impulsePress]
    );

    const activeEntry = displayedIdx < collaborators.length ? collaborators[displayedIdx] : null;
    const isDisplayedFollowed = activeEntry !== null && followedIdx === displayedIdx;

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
        if (disabled) return;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          const next = (idx + 1) % totalCount;
          itemRefs.current[next]?.focus();
          setActive(next);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          const next = (idx - 1 + totalCount) % totalCount;
          itemRefs.current[next]?.focus();
          setActive(next);
        } else if (e.key === "Home") {
          e.preventDefault();
          itemRefs.current[0]?.focus();
          setActive(0);
        } else if (e.key === "End") {
          e.preventDefault();
          itemRefs.current[totalCount - 1]?.focus();
          setActive(totalCount - 1);
        } else if (e.key === "Escape") {
          e.preventDefault();
          setActive(null);
          itemRefs.current[idx]?.blur();
        }
      },
      [disabled, totalCount, setActive]
    );

    const renderTipContent = () => {
      if (activeEntry) {
        return (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            {isDisplayedFollowed ? (
              <span
                aria-hidden="true"
                className="h-[6px] w-[6px] shrink-0 rounded-full"
                style={{ backgroundColor: activeEntry.accent }}
              />
            ) : activeEntry.online ? (
              <span
                aria-hidden="true"
                className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]"
              />
            ) : null}
            <span className="text-[12px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]">
              {isDisplayedFollowed ? `Following ${activeEntry.name}` : activeEntry.name}
            </span>
            {!isDisplayedFollowed ? (
              <>
                <span aria-hidden="true" className="text-[11px] leading-none text-[#B0B0B0] dark:text-[#555555]">
                  ·
                </span>
                <span className="text-[11.5px] leading-none font-normal text-[#666666] dark:text-[#9A9A9A]">
                  {activeEntry.activity}
                </span>
              </>
            ) : null}
          </span>
        );
      }

      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-[12px] leading-none font-medium tracking-[-0.01em] text-[#141414] dark:text-[#FAFAFA]">
            {overflowNames.join(", ")}
          </span>
          <span aria-hidden="true" className="text-[11px] leading-none text-[#B0B0B0] dark:text-[#555555]">
            ·
          </span>
          <span className="text-[11.5px] leading-none font-normal text-[#666666] dark:text-[#9A9A9A]">
            Viewing
          </span>
        </span>
      );
    };

    const statusText =
      activeIdx === null
        ? ""
        : activeIdx < collaborators.length
          ? `${followedIdx === activeIdx ? "Following " : ""}${collaborators[activeIdx].name}, ${collaborators[activeIdx].activity}`
          : `${overflowNames.join(", ")} viewing`;

    const rowMaxW = (totalCount - 1) * MAX_SPREAD_STEP + AVATAR_SIZE + NEIGHBOR_PUSH * 2 + 20;
    const tipKey = `${displayedIdx}-${isDisplayedFollowed ? "f" : "n"}`;

    return (
      <div
        ref={rootRef}
        className={`relative flex w-full flex-col items-center justify-center select-none ${className}`}
      >
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {statusText}
        </span>

        {/* Invisible intrinsic width probe for smooth shared-tooltip width spring */}
        <div
          ref={tipMeasureRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute top-0 left-0 inline-flex items-center px-3 py-[7px]"
        >
          {renderTipContent()}
        </div>

        {/* Interactive zone wrapping both tooltip & avatar rail so moving cursor slightly upward never collapses */}
        <div
          style={{ width: `min(100%, ${rowMaxW}px)` }}
          onPointerLeave={() => {
            if (disabled) return;
            setActive(null);
          }}
          className="relative flex flex-col items-center pt-[42px] pb-2"
        >
          {/* Independent tracking caret pointing dead-center at active avatar even when pill clamps at edges */}
          <span
            ref={tipCaretRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-[26px] left-1/2 z-30 h-[7px] w-[7px] rounded-[1.5px] bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#242424] dark:ring-0"
            style={{ opacity: 0 }}
          />

          {/* Single shared floating nameplate pill: glides X & morphs width across avatars */}
          <div
            ref={tipWrapRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 z-30 flex h-[30px] items-center justify-center overflow-hidden rounded-full bg-[#FFFFFF] px-3 ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:ring-0 dark:shadow-none"
            style={{ opacity: 0 }}
          >
            <div
              key={tipKey}
              className="inline-flex items-center"
              style={
                reducedMotion
                  ? undefined
                  : {
                      animation: `ld-avatar-tip-${slideDir > 0 ? "r" : "l"} 165ms cubic-bezier(0.22, 1, 0.36, 1) both`,
                    }
              }
            >
              {renderTipContent()}
            </div>
          </div>

          {/* Avatar stack anchor rail */}
          <div
            role="group"
            aria-label="Collaborators"
            className="relative flex h-[54px] w-full items-center justify-center"
          >
            {collaborators.map((person, idx) => {
              const isActive = activeIdx === idx;
              const isFollowed = followedIdx === idx;
              const isDimmed = activeIdx !== null && !isActive && Math.abs(activeIdx - idx) > 1;
              const showImage = Boolean(person.avatarUrl) && !failedImgs.has(person.id);

              return (
                <button
                  key={person.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  disabled={disabled}
                  aria-label={`${person.name}, ${person.activity}${isFollowed ? " (following)" : ""}`}
                  aria-pressed={isFollowed}
                  onPointerEnter={(e) => {
                    if (disabled || e.pointerType === "touch") return;
                    setActive(idx);
                  }}
                  onPointerDown={() => {
                    if (disabled) return;
                    impulsePress(idx);
                  }}
                  onClick={(e) => {
                    if (disabled) return;
                    if ((e.nativeEvent as PointerEvent).pointerType === "touch" && activeIdx !== idx) {
                      setActive(idx);
                      return;
                    }
                    setActive(idx);
                    toggleFollow(idx);
                  }}
                  onFocus={() => {
                    if (disabled) return;
                    setActive(idx);
                  }}
                  onBlur={(e) => {
                    if (disabled) return;
                    if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
                      setActive(null);
                    }
                  }}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  style={{
                    zIndex: isActive ? 25 : isFollowed ? 15 : idx + 1,
                    backgroundColor: person.fallbackBg ?? "#262626",
                    boxShadow: isFollowed
                      ? `0 0 0 2px var(--ld-av-cutout), 0 0 0 4px ${person.accent}`
                      : undefined,
                  }}
                  className={`[--ld-av-cutout:#FFFFFF] [@media(hover:hover)]:group-hover:[--ld-av-cutout:#F9F9F9] dark:[--ld-av-cutout:#141414] dark:[@media(hover:hover)]:group-hover:[--ld-av-cutout:#181818] absolute top-1/2 left-1/2 -mt-[22px] -ml-[22px] inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full text-[12px] font-semibold tracking-[-0.02em] text-[#FAFAFA] ring-[2.5px] ring-[#FFFFFF] transition-[opacity,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:ring-[#141414] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:group-hover:ring-[#181818] ${
                    isDimmed ? "opacity-75" : "opacity-100"
                  }`}
                >
                  <span className="inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]">
                    {showImage ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={person.avatarUrl}
                        alt=""
                        draggable={false}
                        decoding="async"
                        onError={() =>
                          setFailedImgs((prev) => {
                            if (prev.has(person.id)) return prev;
                            const next = new Set(prev);
                            next.add(person.id);
                            return next;
                          })
                        }
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <span aria-hidden="true">{person.initials}</span>
                    )}
                  </span>

                  {/* Follow sonar ripple */}
                  {rippleState && rippleState.idx === idx && !reducedMotion ? (
                    <span
                      key={rippleState.key}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[-2px] rounded-full"
                      style={{
                        border: `1.5px solid ${person.accent}`,
                        animation: "ld-avatar-sonar 540ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
                      }}
                    />
                  ) : null}

                  {/* Live online presence indicator */}
                  {person.online ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-[0px] bottom-[0px] h-[10px] w-[10px] rounded-full bg-[#16A34A] ring-[2px] ring-[#FFFFFF] transition-[box-shadow] duration-200 [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:bg-[#4ADE80] dark:ring-[#141414] dark:[@media(hover:hover)]:group-hover:ring-[#181818]"
                    />
                  ) : null}
                </button>
              );
            })}

            {hasOverflow ? (
              <button
                ref={(el) => {
                  itemRefs.current[collaborators.length] = el;
                }}
                type="button"
                disabled={disabled}
                aria-label={`${overflowCount} more collaborators: ${overflowNames.join(", ")}`}
                onPointerEnter={(e) => {
                  if (disabled || e.pointerType === "touch") return;
                  setActive(collaborators.length);
                }}
                onPointerDown={() => {
                  if (disabled) return;
                  impulsePress(collaborators.length);
                }}
                onClick={() => {
                  if (disabled) return;
                  setActive(activeIdx === collaborators.length ? null : collaborators.length);
                }}
                onFocus={() => {
                  if (disabled) return;
                  setActive(collaborators.length);
                }}
                onBlur={(e) => {
                  if (disabled) return;
                  if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
                    setActive(null);
                  }
                }}
                onKeyDown={(e) => handleKeyDown(e, collaborators.length)}
                style={{
                  zIndex: activeIdx === collaborators.length ? 25 : collaborators.length + 1,
                }}
                className={`absolute top-1/2 left-1/2 -mt-[22px] -ml-[22px] inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full bg-[#EBEBEB] text-[12px] font-semibold tracking-[-0.02em] text-[#4A4A4A] tabular-nums ring-[2.5px] ring-[#FFFFFF] transition-[opacity,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 disabled:cursor-default [@media(hover:hover)]:group-hover:ring-[#F9F9F9] dark:bg-[#242424] dark:text-[#B5B5B5] dark:ring-[#141414] dark:focus-visible:outline-white/45 dark:[@media(hover:hover)]:group-hover:ring-[#181818] ${
                  activeIdx !== null && activeIdx < collaborators.length - 1 ? "opacity-75" : "opacity-100"
                }`}
              >
                +{overflowCount}
              </button>
            ) : null}
          </div>
        </div>

        <style>{`
          @keyframes ld-avatar-tip-r {
            from { opacity: 0; transform: translate(6px, 0px); }
            to { opacity: 1; transform: translate(0px, 0px); }
          }
          @keyframes ld-avatar-tip-l {
            from { opacity: 0; transform: translate(-6px, 0px); }
            to { opacity: 1; transform: translate(0px, 0px); }
          }
          @keyframes ld-avatar-sonar {
            from { opacity: 0.8; transform: scale(1); }
            to { opacity: 0; transform: scale(1.42); }
          }
        `}</style>
      </div>
    );
  }
);
