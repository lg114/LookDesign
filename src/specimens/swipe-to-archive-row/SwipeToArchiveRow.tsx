"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Archive, RotateCcw } from "lucide-react";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import { capturePointer, clamp, releasePointer, stepDt } from "@/lib/motion";
import type { SpecimenComponentProps } from "@/data/specimens";

interface InboxItem {
  id: string;
  sender: string;
  preview: string;
  initials: string;
}

const ITEMS: readonly InboxItem[] = [
  {
    id: "maya",
    sender: "Maya Lin",
    preview: "Updated spring curves for v2",
    initials: "ML",
  },
  {
    id: "linear",
    sender: "Linear",
    preview: "Motion tokens ready to ship",
    initials: "LN",
  },
  {
    id: "alex",
    sender: "Alex Chen",
    preview: "Can we tighten the card gap?",
    initials: "AC",
  },
];

const ROW_H = 50;
const ROW_GAP = 6;
const PILL_GAP = 6; // Crisp transparent gap between foreground card and action pill
const PILL_DOCK_W = 52; // Balanced 52×50px rounded squircle when docked
const PEEK_X = -(PILL_DOCK_W + PILL_GAP); // -58px
const ARM_THRESHOLD = 112;
const DISARM_THRESHOLD = 96;
const DISMISS_X = -278;
const FLICK_VELOCITY = -620; // px/s leftward flick commits immediately
const ICON_SIZE = 14;
const ARMED_CONTENT_W = 64; // 14px icon + 6px gap + ~44px "Archive"

interface RowPhysics {
  // Foreground card horizontal offset (0 rest, -58 docked, -278 dismissed)
  x: number;
  xVel: number;
  targetX: number;
  // Row vertical collapse envelope (1 expanded <-> 0 archived)
  open: number;
  openVel: number;
  targetOpen: number;
  // Threshold magnetic leap spring (0 right-anchored icon <-> 1 left-hugging icon + label)
  leap: number;
  leapVel: number;
  targetLeap: number;
  // Icon pop scale spring on threshold crossing
  iconScale: number;
  iconScaleVel: number;
  // Visual states
  armed: boolean;
  docked: boolean;
  archived: boolean;
  dragging: boolean;
}

function createRowPhysics(): RowPhysics {
  return {
    x: 0,
    xVel: 0,
    targetX: 0,
    open: 1,
    openVel: 0,
    targetOpen: 1,
    leap: 0,
    leapVel: 0,
    targetLeap: 0,
    iconScale: 1,
    iconScaleVel: 0,
    armed: false,
    docked: false,
    archived: false,
    dragging: false,
  };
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

function mixArchiveBg(leap: number): string {
  // Restrained deep emerald (#1D6A44) -> active crisp emerald (#22995D) past threshold
  const t = clamp(leap, 0, 1);
  const r = Math.round(29 + (34 - 29) * t);
  const g = Math.round(106 + (153 - 106) * t);
  const b = Math.round(68 + (93 - 68) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

export function SwipeToArchiveRow({
  interactive = false,
  playing = false,
}: SpecimenComponentProps) {
  const { reducedMotion, userTookControl, runAutoDemo, stopAutoDemo } = useAutoDemo(
    playing,
    interactive
  );

  // DOM refs per row (mutated imperatively inside rAF — zero JSX style conflicts)
  const slotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const contentRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const iconRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);

  // Physics array & rAF handle
  const rowsRef = useRef<RowPhysics[]>(ITEMS.map(() => createRowPhysics()));
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);

  // React state only for semantic UI (Undo stack, docked flags for a11y, live announcements)
  const [archivedOrder, setArchivedOrder] = useState<number[]>([]);
  const [dockedIndex, setDockedIndex] = useState<number | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  // React 19 StrictMode-safe refs
  const interactiveRef = useRef(interactive);
  const reducedRef = useRef(reducedMotion);
  const archivedOrderRef = useRef<number[]>(archivedOrder);
  const prevInteractiveRef = useRef(interactive);

  // Active pointer drag state
  const dragRef = useRef({
    active: false,
    rowIndex: -1,
    pointerId: -1,
    startX: 0,
    startY: 0,
    baseX: 0,
    lastX: 0,
    lastTs: 0,
    velX: 0,
    lockedAxis: "" as "" | "x" | "y",
    moved: false,
  });

  // Autonomous demo scripted pull handle
  const demoRef = useRef({
    timerId: null as number | null,
    pullRafId: 0,
    nextIndex: 0,
  });

  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    archivedOrderRef.current = archivedOrder;
  }, [archivedOrder]);

  const paintRow = useCallback((idx: number) => {
    const r = rowsRef.current[idx];
    const slot = slotRefs.current[idx];
    const card = cardRefs.current[idx];
    const pill = pillRefs.current[idx];
    const content = contentRefs.current[idx];
    const icon = iconRefs.current[idx];
    const label = labelRefs.current[idx];

    const open = clamp(r.open, 0, 1.06);
    if (slot) {
      const h = Math.max(0, open * ROW_H);
      const mb = idx < ITEMS.length - 1 ? Math.max(0, open * ROW_GAP) : 0;
      slot.style.height = `${h.toFixed(2)}px`;
      slot.style.marginBottom = `${mb.toFixed(2)}px`;
      slot.style.opacity = clamp(open * 1.4, 0, 1).toFixed(3);
    }

    if (card) {
      card.style.transform = `translate3d(${r.x.toFixed(2)}px, 0, 0)`;
    }

    const revealed = Math.max(0, -r.x);
    const slotW = slot ? slot.clientWidth || 266 : 266;
    // Always maintain a razor-sharp 6px gap between card & action pill (clamped to full slot width once dismissed)
    const pillW = clamp(revealed - PILL_GAP, 0, slotW);

    if (pill) {
      pill.style.width = `${pillW.toFixed(2)}px`;
      pill.style.opacity = clamp((revealed - 10) / 18, 0, 1).toFixed(3);
      pill.style.backgroundColor = mixArchiveBg(r.leap);
    }

    if (content) {
      // Unarmed: icon dead-center inside the right min(pillW, 52px) dock zone (zero phantom gap!)
      const dockZone = Math.min(pillW, PILL_DOCK_W);
      const rightAnchorX = Math.max(0, pillW - dockZone * 0.5 - ICON_SIZE * 0.5);
      // Armed: icon + "Archive" leaps across the pill to hug the card edge (or centers cleanly on full dismiss)
      const leftHugX = r.archived
        ? Math.max(16, (pillW - ARMED_CONTENT_W) * 0.5)
        : 16;
      const contentX = rightAnchorX + (leftHugX - rightAnchorX) * r.leap;
      content.style.transform = `translate3d(${contentX.toFixed(2)}px, 0, 0)`;
    }

    if (icon) {
      const revealScale = clamp(0.68 + (pillW / PILL_DOCK_W) * 0.32, 0.68, 1);
      const finalScale = revealScale * r.iconScale;
      icon.style.transform = `scale(${finalScale.toFixed(3)})`;
    }

    if (label) {
      const t = clamp((r.leap - 0.25) / 0.65, 0, 1);
      label.style.opacity = t.toFixed(3);
      label.style.transform = `translate3d(${((1 - t) * -5).toFixed(2)}px, 0, 0)`;
    }
  }, []);

  const paintAll = useCallback(() => {
    for (let i = 0; i < ITEMS.length; i++) {
      paintRow(i);
    }
  }, [paintRow]);

  const kickLoop = useCallback(() => {
    if (rafRef.current !== 0) return;
    lastTimeRef.current = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, lastTimeRef.current);
      lastTimeRef.current = now;

      let anyMoving = false;

      for (let i = 0; i < ITEMS.length; i++) {
        const r = rowsRef.current[i];

        if (reducedRef.current) {
          if (!r.dragging) {
            r.x = r.targetX;
            r.xVel = 0;
          }
          r.open = r.targetOpen;
          r.openVel = 0;
          r.leap = r.targetLeap;
          r.leapVel = 0;
          r.iconScale = 1;
          r.iconScaleVel = 0;
          paintRow(i);
          continue;
        }

        if (!r.dragging) {
          const stiffness = r.archived ? 260 : 360;
          const damping = r.archived ? 28 : 27;
          const nx = stepSpring(r.x, r.xVel, r.targetX, stiffness, damping, dt);
          r.x = nx[0];
          r.xVel = nx[1];
        }

        const op = stepSpring(r.open, r.openVel, r.targetOpen, 310, 27, dt);
        r.open = op[0];
        r.openVel = op[1];

        const lp = stepSpring(r.leap, r.leapVel, r.targetLeap, 430, 26, dt);
        r.leap = lp[0];
        r.leapVel = lp[1];

        const is = stepSpring(r.iconScale, r.iconScaleVel, 1, 460, 20, dt);
        r.iconScale = is[0];
        r.iconScaleVel = is[1];

        paintRow(i);

        const rowSettled =
          !r.dragging &&
          Math.abs(r.x - r.targetX) < 0.15 &&
          Math.abs(r.xVel) < 0.8 &&
          Math.abs(r.open - r.targetOpen) < 0.004 &&
          Math.abs(r.openVel) < 0.03 &&
          Math.abs(r.leap - r.targetLeap) < 0.006 &&
          Math.abs(r.leapVel) < 0.04 &&
          Math.abs(r.iconScale - 1) < 0.004 &&
          Math.abs(r.iconScaleVel) < 0.04;

        if (!rowSettled) {
          anyMoving = true;
        } else {
          r.x = r.targetX;
          r.xVel = 0;
          r.open = r.targetOpen;
          r.openVel = 0;
          r.leap = r.targetLeap;
          r.leapVel = 0;
          r.iconScale = 1;
          r.iconScaleVel = 0;
          paintRow(i);
        }
      }

      if (!anyMoving) {
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [paintRow]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  const stopDemoTimers = useCallback(() => {
    if (demoRef.current.timerId !== null) {
      window.clearTimeout(demoRef.current.timerId);
      demoRef.current.timerId = null;
    }
    if (demoRef.current.pullRafId !== 0) {
      window.cancelAnimationFrame(demoRef.current.pullRafId);
      demoRef.current.pullRafId = 0;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopDemoTimers();
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [stopDemoTimers]);

  const closeAllDocked = useCallback(
    (exceptIdx = -1) => {
      let changed = false;
      for (let i = 0; i < ITEMS.length; i++) {
        const r = rowsRef.current[i];
        if (i !== exceptIdx && !r.archived && (r.docked || r.targetX !== 0)) {
          r.docked = false;
          r.armed = false;
          r.targetX = 0;
          r.targetLeap = 0;
          changed = true;
        }
      }
      if (changed) {
        setDockedIndex(exceptIdx >= 0 && rowsRef.current[exceptIdx]?.docked ? exceptIdx : null);
        kickLoop();
      }
    },
    [kickLoop]
  );

  const archiveRow = useCallback(
    (idx: number, announce = false, initialVelX = 0) => {
      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      r.archived = true;
      r.docked = false;
      r.dragging = false;
      r.armed = true;
      r.targetX = DISMISS_X;
      r.xVel = Math.min(r.xVel, initialVelX - 240);
      r.targetOpen = 0;
      r.targetLeap = 1;
      r.iconScaleVel = 3.0;

      const nextStack = [...archivedOrderRef.current.filter((i) => i !== idx), idx];
      archivedOrderRef.current = nextStack;
      setArchivedOrder(nextStack);
      setDockedIndex((prev) => (prev === idx ? null : prev));
      if (announce) setLiveStatus(`Archived ${ITEMS[idx].sender}`);
      kickLoop();
    },
    [kickLoop]
  );

  const restoreLast = useCallback(
    (announce = false) => {
      const stack = archivedOrderRef.current;
      if (stack.length === 0) return;

      const idx = stack[stack.length - 1];
      const nextStack = stack.slice(0, -1);
      archivedOrderRef.current = nextStack;
      setArchivedOrder(nextStack);

      const r = rowsRef.current[idx];
      if (!r) return;

      r.archived = false;
      r.docked = false;
      r.armed = false;
      r.dragging = false;
      r.x = reducedRef.current ? 0 : -190;
      r.xVel = 0;
      r.targetX = 0;
      r.targetOpen = 1;
      r.leap = 0;
      r.targetLeap = 0;

      if (announce) setLiveStatus(`Restored ${ITEMS[idx].sender}`);
      kickLoop();
    },
    [kickLoop]
  );

  const restoreAll = useCallback(
    (announce = false) => {
      if (archivedOrderRef.current.length === 0) return;
      for (let i = 0; i < ITEMS.length; i++) {
        const r = rowsRef.current[i];
        if (r.archived) {
          r.archived = false;
          r.docked = false;
          r.armed = false;
          r.dragging = false;
          r.x = reducedRef.current ? 0 : -170;
          r.xVel = 0;
          r.targetX = 0;
          r.targetOpen = 1;
          r.leap = 0;
          r.targetLeap = 0;
        }
      }
      archivedOrderRef.current = [];
      setArchivedOrder([]);
      setDockedIndex(null);
      if (announce) setLiveStatus("Restored all messages");
      kickLoop();
    },
    [kickLoop]
  );

  // Clean up drags & reset manual state when interactivity disables
  useEffect(() => {
    const wasInteractive = prevInteractiveRef.current;
    prevInteractiveRef.current = interactive;
    if (wasInteractive && !interactive) {
      dragRef.current.active = false;
      dragRef.current.rowIndex = -1;
      setLiveStatus("");
      for (let i = 0; i < ITEMS.length; i++) {
        const r = rowsRef.current[i];
        r.dragging = false;
        r.docked = false;
        r.armed = false;
        r.archived = false;
        r.targetX = 0;
        r.targetOpen = 1;
        r.targetLeap = 0;
      }
      archivedOrderRef.current = [];
      setArchivedOrder([]);
      setDockedIndex(null);
      kickLoop();
    }
  }, [interactive, kickLoop]);

  // Autonomous showcase: smooth left swipe -> magnetic icon leap detent -> collapse -> Undo spring back
  useEffect(() => {
    if (!runAutoDemo) {
      stopDemoTimers();
      if (!userTookControl) {
        for (let i = 0; i < ITEMS.length; i++) {
          const r = rowsRef.current[i];
          r.dragging = false;
          r.docked = false;
          r.armed = false;
          r.archived = false;
          r.targetX = 0;
          r.targetOpen = 1;
          r.targetLeap = 0;
        }
        archivedOrderRef.current = [];
        setArchivedOrder([]);
        setDockedIndex(null);
        kickLoop();
      }
      return;
    }

    let active = true;

    const schedule = (fn: () => void, ms: number) => {
      demoRef.current.timerId = window.setTimeout(() => {
        demoRef.current.timerId = null;
        if (!active) return;
        if (document.hidden) {
          schedule(fn, 900);
          return;
        }
        fn();
      }, ms);
    };

    const runCycle = () => {
      if (!active) return;
      const idx = demoRef.current.nextIndex % ITEMS.length;
      demoRef.current.nextIndex += 1;
      const r = rowsRef.current[idx];
      if (!r) return;

      if (reducedRef.current) {
        archiveRow(idx, false);
        schedule(() => {
          if (!active) return;
          restoreLast(false);
          schedule(runCycle, 1100);
        }, 1450);
        return;
      }

      // Script a smooth drag across the overswipe threshold so the clean pill growth + icon leap shines
      r.dragging = true;
      r.armed = false;
      r.targetLeap = 0;
      const startTs = performance.now();
      const pullDuration = 720;
      const targetPull = -142;

      const animatePull = (now: number) => {
        if (!active || !r.dragging) return;
        const t = clamp((now - startTs) / pullDuration, 0, 1);
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        r.x = eased * targetPull;

        if (!r.armed && -r.x >= ARM_THRESHOLD) {
          r.armed = true;
          r.targetLeap = 1;
          r.iconScaleVel = 4.6;
          kickLoop();
        }
        paintRow(idx);

        if (t < 1) {
          demoRef.current.pullRafId = window.requestAnimationFrame(animatePull);
        } else {
          demoRef.current.pullRafId = 0;
          schedule(() => {
            if (!active) return;
            archiveRow(idx, false, -320);
            schedule(() => {
              if (!active) return;
              restoreLast(false);
              schedule(runCycle, 1250);
            }, 1450);
          }, 280);
        }
      };

      demoRef.current.pullRafId = window.requestAnimationFrame(animatePull);
    };

    schedule(runCycle, 760);

    return () => {
      active = false;
      stopDemoTimers();
    };
  }, [runAutoDemo, userTookControl, archiveRow, kickLoop, paintRow, restoreLast, stopDemoTimers]);

  // Pointer handlers on each row foreground card
  const handleRowPointerDown = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactiveRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      e.stopPropagation();
      stopAutoDemo();
      stopDemoTimers();
      closeAllDocked(idx);
      capturePointer(e.currentTarget, e.pointerId);

      dragRef.current = {
        active: true,
        rowIndex: idx,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseX: r.x,
        lastX: e.clientX,
        lastTs: performance.now(),
        velX: 0,
        lockedAxis: "",
        moved: false,
      };
    },
    [stopAutoDemo, stopDemoTimers, closeAllDocked]
  );

  const handleRowPointerMove = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.rowIndex !== idx || d.pointerId !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;

      if (!d.lockedAxis) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        d.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      }
      if (d.lockedAxis !== "x") return;

      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      d.moved = true;
      r.dragging = true;

      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVel = ((e.clientX - d.lastX) / dtMs) * 1000;
      d.velX = d.velX * 0.45 + instantVel * 0.55;
      d.lastX = e.clientX;
      d.lastTs = now;

      let nextX = d.baseX + dx;
      if (nextX > 0) {
        nextX = nextX * 0.22;
      } else if (nextX < -190) {
        nextX = -190 + (nextX + 190) * 0.35;
      }

      r.x = nextX;
      r.xVel = 0;

      // Hysteresis around overswipe threshold for a crisp magnetic icon leap
      if (!r.armed && -nextX >= ARM_THRESHOLD) {
        r.armed = true;
        r.targetLeap = 1;
        r.iconScaleVel = 4.8;
        kickLoop();
      } else if (r.armed && -nextX < DISARM_THRESHOLD) {
        r.armed = false;
        r.targetLeap = 0;
        r.iconScaleVel = -2.2;
        kickLoop();
      }

      paintRow(idx);
    },
    [kickLoop, paintRow]
  );

  const endRowDrag = useCallback(
    (idx: number, e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
      const d = dragRef.current;
      if (!d.active || d.rowIndex !== idx || d.pointerId !== e.pointerId) return;

      releasePointer(e.currentTarget, e.pointerId);
      d.active = false;
      d.rowIndex = -1;
      d.pointerId = -1;

      const r = rowsRef.current[idx];
      if (!r || r.archived) return;

      r.dragging = false;

      if (!d.moved) {
        if (r.docked) {
          r.docked = false;
          r.armed = false;
          r.targetX = 0;
          r.targetLeap = 0;
          setDockedIndex(null);
          kickLoop();
        }
        return;
      }

      if (cancelled) {
        r.docked = false;
        r.armed = false;
        r.targetX = 0;
        r.targetLeap = 0;
        setDockedIndex(null);
        kickLoop();
        return;
      }

      const isFastFlick = d.velX < FLICK_VELOCITY && r.x < -42;
      if (r.armed || isFastFlick) {
        archiveRow(idx, true, d.velX);
        return;
      }

      if (-r.x >= 34) {
        r.docked = true;
        r.armed = false;
        r.targetX = PEEK_X;
        r.targetLeap = 0;
        setDockedIndex(idx);
        kickLoop();
        return;
      }

      r.docked = false;
      r.armed = false;
      r.targetX = 0;
      r.targetLeap = 0;
      setDockedIndex((prev) => (prev === idx ? null : prev));
      kickLoop();
    },
    [archiveRow, kickLoop]
  );

  const allArchived = archivedOrder.length === ITEMS.length;
  const hasArchived = archivedOrder.length > 0;
  const lastArchivedItem = hasArchived
    ? ITEMS[archivedOrder[archivedOrder.length - 1]]
    : null;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 select-none">
      <div className="relative flex w-[266px] max-w-full flex-col">
        {/* Stacked swipeable inbox rows */}
        <div role="list" aria-label="Inbox messages" className="relative flex w-full flex-col">
          {ITEMS.map((item, idx) => {
            const isArchived = archivedOrder.includes(idx);
            const isDocked = dockedIndex === idx;

            return (
              <div
                key={item.id}
                role="listitem"
                ref={(el) => {
                  slotRefs.current[idx] = el;
                }}
                aria-hidden={isArchived || undefined}
                className={`relative h-[50px] w-full overflow-hidden rounded-[14px] ${
                  idx < ITEMS.length - 1 ? "mb-[6px]" : "mb-0"
                }`}
              >
                {/* Clean transparent underlay: action pill always keeps an exact 6px gap & symmetrical 14px radius */}
                <div className="absolute inset-0 flex items-center justify-end">
                  <button
                    type="button"
                    disabled={!interactive || isArchived}
                    tabIndex={isArchived ? -1 : isDocked ? 0 : -1}
                    aria-label={`Archive ${item.sender}`}
                    ref={(el) => {
                      pillRefs.current[idx] = el;
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!interactive) return;
                      stopAutoDemo();
                      archiveRow(idx, true);
                    }}
                    className={`relative h-full w-0 overflow-hidden rounded-[14px] bg-[#1D6A44] text-[#FAFAFA] opacity-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/80 ${
                      interactive ? "cursor-pointer" : "pointer-events-none"
                    }`}
                  >
                    <span
                      ref={(el) => {
                        contentRefs.current[idx] = el;
                      }}
                      className="pointer-events-none absolute inset-y-0 left-0 inline-flex items-center will-change-transform"
                    >
                      <span
                        ref={(el) => {
                          iconRefs.current[idx] = el;
                        }}
                        className="inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center will-change-transform"
                      >
                        <Archive className="h-[14px] w-[14px]" strokeWidth={2.1} aria-hidden="true" />
                      </span>
                      <span
                        ref={(el) => {
                          labelRefs.current[idx] = el;
                        }}
                        className="ml-[6px] text-[11.5px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap opacity-0 will-change-transform"
                      >
                        Archive
                      </span>
                    </span>
                  </button>
                </div>

                {/* Foreground draggable pure-flat dark row card */}
                <div
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  tabIndex={interactive && !isArchived ? 0 : -1}
                  role="group"
                  aria-label={`${item.sender}: ${item.preview}. Swipe left or press Delete to archive.`}
                  onPointerDown={(e) => handleRowPointerDown(idx, e)}
                  onPointerMove={(e) => handleRowPointerMove(idx, e)}
                  onPointerUp={(e) => endRowDrag(idx, e, false)}
                  onPointerCancel={(e) => endRowDrag(idx, e, true)}
                  onKeyDown={(e) => {
                    if (!interactive || isArchived) return;
                    if (e.key === "Delete" || e.key === "Backspace") {
                      e.preventDefault();
                      stopAutoDemo();
                      archiveRow(idx, true);
                    }
                  }}
                  className={`relative z-10 flex h-full w-full items-center gap-[10px] rounded-[14px] bg-[#1E1E1E] px-[12px] transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white/75 motion-reduce:transition-none ${
                    interactive
                      ? "cursor-grab touch-pan-y active:cursor-grabbing [@media(hover:hover)]:hover:bg-[#232323]"
                      : "pointer-events-none"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full bg-[#2A2A2A] text-[10.5px] font-semibold tracking-[-0.01em] text-[#D4D4D4]"
                  >
                    {item.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] leading-[1.3] font-medium tracking-[-0.01em] text-[#F2F2F2]">
                      {item.sender}
                    </div>
                    <div className="mt-[1px] truncate text-[11px] leading-[1.3] tracking-[-0.005em] text-[#8F8F8F]">
                      {item.preview}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty inbox state when all rows are archived */}
        {allArchived ? (
          <div className="flex h-[56px] w-full items-center justify-between rounded-[14px] bg-[#1A1A1A] px-[14px]">
            <span className="text-[12px] font-medium tracking-[-0.01em] text-[#9A9A9A]">
              Inbox zero
            </span>
            <button
              type="button"
              disabled={!interactive}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                stopAutoDemo();
                restoreAll(true);
              }}
              className={`inline-flex items-center gap-[5px] rounded-full bg-[#2A2A2A] px-[10px] py-[5px] text-[11px] font-medium text-[#FAFAFA] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 ${
                interactive
                  ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#353535]"
                  : "pointer-events-none"
              }`}
            >
              <RotateCcw className="h-[11px] w-[11px]" strokeWidth={2.2} aria-hidden="true" />
              Restore all
            </button>
          </div>
        ) : null}

        {/* Floating Undo pill when 1..2 items are archived */}
        <div
          aria-hidden={!hasArchived || allArchived}
          className={`flex justify-center overflow-hidden transition-[height,opacity,transform,margin] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            hasArchived && !allArchived
              ? "mt-[10px] h-[30px] translate-y-0 opacity-100"
              : "pointer-events-none mt-0 h-0 translate-y-[6px] opacity-0"
          }`}
        >
          <button
            type="button"
            disabled={!interactive || !hasArchived || allArchived}
            tabIndex={hasArchived && !allArchived ? 0 : -1}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              stopAutoDemo();
              restoreLast(true);
            }}
            className={`inline-flex h-[28px] items-center gap-[7px] rounded-full bg-[#262626] px-[12px] text-[11.5px] font-medium tracking-[-0.01em] text-[#D8D8D8] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 ${
              interactive
                ? "cursor-pointer [@media(hover:hover)]:hover:bg-[#303030]"
                : "pointer-events-none"
            }`}
          >
            <span className="max-w-[110px] truncate text-[#9A9A9A]">
              {lastArchivedItem ? `Archived ${lastArchivedItem.sender}` : "Archived"}
            </span>
            <span className="inline-flex items-center gap-[3.5px] text-[#FAFAFA]">
              <RotateCcw className="h-[11px] w-[11px]" strokeWidth={2.2} aria-hidden="true" />
              Undo
            </span>
          </button>
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {liveStatus}
        </span>
      </div>
    </div>
  );
}
