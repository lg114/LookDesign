"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

export interface BulkItem {
  id: string;
  title: string;
  meta: string;
}

export interface BulkSelectActionBarProps {
  items?: readonly BulkItem[];
  undoDurationMs?: number;
  disabled?: boolean;
  onArchive?: (ids: string[]) => void;
  onDelete?: (ids: string[]) => void;
  onUndo?: (ids: string[]) => void;
  className?: string;
}

export interface BulkSelectActionBarHandle {
  toggleItem: (id: string) => void;
  triggerAction: (kind: "archive" | "delete") => void;
  triggerUndo: () => void;
  reset: () => void;
}

interface Spring1D { p: number; v: number; t: number; }
type DockMode = "hidden" | "select" | "undo";

const DEFAULT_ITEMS: readonly BulkItem[] = [
  { id: "tokens", title: "Design tokens v4", meta: "2m" },
  { id: "spring", title: "Spring physics spec", meta: "18m" },
  { id: "billing", title: "Q4 billing export", meta: "1h" },
  { id: "onboard", title: "Onboarding checklist", meta: "3h" },
];

const ROW_H = 34;
const ROW_GAP = 3;
const RING_R = 5.5;
const RING_CIRC = 2 * Math.PI * RING_R;

const mkCfg = (k: number, z: number) => ({ k, d: 2 * Math.sqrt(k) * z });
const SP = {
  dock: mkCfg(420, 0.78),
  width: mkCfg(400, 0.8),
  mode: mkCfg(460, 0.86),
  row: mkCfg(360, 0.84),
  digit: mkCfg(480, 0.82),
  check: mkCfg(540, 0.7),
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function stepSpring(s: Spring1D, cfg: { k: number; d: number }, dt: number, eps: number, vEps: number): boolean {
  s.v += ((s.t - s.p) * cfg.k - s.v * cfg.d) * dt;
  s.p += s.v * dt;
  if (Math.abs(s.t - s.p) < eps && Math.abs(s.v) < vEps) { s.p = s.t; s.v = 0; return false; }
  return true;
}

export const BulkSelectActionBar = forwardRef<BulkSelectActionBarHandle, BulkSelectActionBarProps>(
  function BulkSelectActionBar(
    {
      items = DEFAULT_ITEMS,
      undoDurationMs = 4500,
      disabled = false,
      onArchive,
      onDelete,
      onUndo,
      className = "",
    },
    ref
  ) {
    const safeItems = items.length > 0 ? items : DEFAULT_ITEMS;

    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [removedIds, setRemovedIds] = useState<string[]>([]);
    const [undoBatch, setUndoBatch] = useState<{ ids: string[]; kind: "archive" | "delete" } | null>(null);
    const [liveStatus, setLiveStatus] = useState("");

    const selectedSet = new Set(selectedIds);
    const removedSet = new Set(removedIds);
    const visibleItems = safeItems.filter((it) => !removedSet.has(it.id));
    const allCleared = visibleItems.length === 0;
    const dockMode: DockMode = selectedIds.length > 0 ? "select" : undoBatch ? "undo" : "hidden";

    const dom = useRef({
      rowOuters: {} as Record<string, HTMLDivElement | null>,
      rowInners: {} as Record<string, HTMLButtonElement | null>,
      checkBoxes: {} as Record<string, HTMLSpanElement | null>,
      checkPaths: {} as Record<string, SVGPathElement | null>,
      dock: null as HTMLDivElement | null,
      selLayer: null as HTMLDivElement | null,
      undoLayer: null as HTMLDivElement | null,
      digitCur: null as HTMLSpanElement | null,
      digitPrev: null as HTMLSpanElement | null,
      ringArc: null as SVGCircleElement | null,
    });

    const sp = useRef({
      dockVis: { p: 0, v: 0, t: 0 } as Spring1D,
      dockW: { p: 240, v: 0, t: 240 } as Spring1D,
      modeMix: { p: 0, v: 0, t: 0 } as Spring1D, // 0 = select, 1 = undo
      digitRoll: { p: 1, v: 0, t: 1 } as Spring1D,
      rows: {} as Record<string, Spring1D>,
      checks: {} as Record<string, Spring1D>,
    });

    const rt = useRef({
      items: safeItems,
      selectedIds: [] as string[],
      removedIds: [] as string[],
      undoBatch: null as { ids: string[]; kind: "archive" | "delete" } | null,
      lastClickedId: null as string | null,
      dockMode: "hidden" as DockMode,
      selW: 240,
      undoW: 174,
      digitCurVal: 0,
      digitPrevVal: 0,
      digitDir: 1,
      undoRemMs: 0,
      undoDurMs: undoDurationMs,
      undoPaused: false,
      staggerTimers: [] as number[],
      reduced: false,
      disabled,
      onArchive,
      onDelete,
      onUndo,
      wake: () => {},
    });

    useLayoutEffect(() => {
      Object.assign(rt.current, {
        items: safeItems,
        undoDurMs: undoDurationMs,
        disabled,
        onArchive,
        onDelete,
        onUndo,
      });
      for (const it of safeItems) {
        if (!sp.current.rows[it.id]) sp.current.rows[it.id] = { p: 1, v: 0, t: 1 };
        if (!sp.current.checks[it.id]) sp.current.checks[it.id] = { p: 0, v: 0, t: 0 };
      }
    }, [safeItems, undoDurationMs, disabled, onArchive, onDelete, onUndo]);

    const clearStaggers = useCallback(() => {
      for (const id of rt.current.staggerTimers) window.clearTimeout(id);
      rt.current.staggerTimers = [];
    }, []);

    const measureDockWidths = useCallback(() => {
      const d = dom.current, r = rt.current;
      const sw = d.selLayer ? Math.ceil(d.selLayer.scrollWidth) + 16 : 0;
      const uw = d.undoLayer ? Math.ceil(d.undoLayer.scrollWidth) + 16 : 0;
      if (sw > 40) r.selW = sw;
      if (uw > 40) r.undoW = uw;
      if (r.dockMode === "select") sp.current.dockW.t = r.selW;
      else if (r.dockMode === "undo") sp.current.dockW.t = r.undoW;
    }, []);

    const applyFrame = useCallback(() => {
      const d = dom.current, s = sp.current, r = rt.current;

      // Per-row collapse/restore height & checkmark draw
      const itemsList = r.items;
      const lastVisibleIdx = (() => {
        for (let i = itemsList.length - 1; i >= 0; i--) {
          if ((s.rows[itemsList[i].id]?.p ?? 1) > 0.02) return i;
        }
        return -1;
      })();

      for (let i = 0; i < itemsList.length; i++) {
        const it = itemsList[i];
        const rv = clamp(s.rows[it.id]?.p ?? 1, 0, 1.04);
        const rvC = clamp(rv, 0, 1);
        const outer = d.rowOuters[it.id];
        if (outer) {
          outer.style.height = `${(ROW_H * rvC).toFixed(2)}px`;
          outer.style.marginBottom = i === lastVisibleIdx ? "0px" : `${(ROW_GAP * rvC).toFixed(2)}px`;
          outer.style.opacity = clamp((rvC - 0.14) / 0.86, 0, 1).toFixed(3);
          outer.style.pointerEvents = rvC > 0.4 ? "auto" : "none";
        }
        const inner = d.rowInners[it.id];
        if (inner) {
          const slideX = -(1 - rvC) * 12;
          const sc = 0.96 + 0.04 * rvC;
          inner.style.transform = `translate(${slideX.toFixed(2)}px, 0px) scale(${sc.toFixed(4)})`;
        }

        const cv = clamp(s.checks[it.id]?.p ?? 0, 0, 1.25);
        const cvC = clamp(cv, 0, 1);
        const box = d.checkBoxes[it.id];
        if (box) {
          const pop = 1 + Math.sin(cvC * Math.PI) * 0.12;
          box.style.transform = `scale(${pop.toFixed(4)})`;
        }
        const path = d.checkPaths[it.id];
        if (path) {
          path.style.strokeDashoffset = (14 * (1 - cvC)).toFixed(2);
          path.style.opacity = clamp(cvC * 1.8, 0, 1).toFixed(3);
        }
      }

      // Single persistent morphing floating action island
      const dv = clamp(s.dockVis.p, 0, 1.15);
      const dvC = clamp(dv, 0, 1);
      const mm = clamp(s.modeMix.p, 0, 1);

      if (d.dock) {
        const ty = (1 - dv) * 18;
        const sc = 0.92 + 0.08 * dv;
        d.dock.style.width = `${Math.max(120, s.dockW.p).toFixed(2)}px`;
        d.dock.style.transform = `translate(0px, ${ty.toFixed(2)}px) scale(${sc.toFixed(4)})`;
        d.dock.style.opacity = clamp(dvC * 1.45, 0, 1).toFixed(3);
        d.dock.style.pointerEvents = dvC > 0.35 ? "auto" : "none";
      }

      if (d.selLayer) {
        const op = clamp(1 - mm * 1.7, 0, 1);
        d.selLayer.style.opacity = op.toFixed(3);
        d.selLayer.style.transform = `translate(-50%, ${(-mm * 6).toFixed(2)}px)`;
        d.selLayer.style.pointerEvents = mm < 0.45 && dvC > 0.35 ? "auto" : "none";
      }
      if (d.undoLayer) {
        const op = clamp((mm - 0.32) / 0.68, 0, 1);
        d.undoLayer.style.opacity = op.toFixed(3);
        d.undoLayer.style.transform = `translate(-50%, ${((1 - mm) * 6).toFixed(2)}px)`;
        d.undoLayer.style.pointerEvents = mm > 0.55 && dvC > 0.35 ? "auto" : "none";
      }

      // Rolling odometer count digit inside selection pill
      const dr = clamp(s.digitRoll.p, 0, 1.12);
      const drC = clamp(dr, 0, 1);
      if (d.digitCur) {
        d.digitCur.textContent = String(r.digitCurVal);
        d.digitCur.style.transform = `translate(0px, ${(r.digitDir * (1 - dr) * 11).toFixed(2)}px)`;
        d.digitCur.style.opacity = clamp(drC * 1.35, 0, 1).toFixed(3);
      }
      if (d.digitPrev) {
        d.digitPrev.textContent = String(r.digitPrevVal);
        d.digitPrev.style.transform = `translate(0px, ${(-r.digitDir * dr * 11).toFixed(2)}px)`;
        d.digitPrev.style.opacity = clamp((1 - drC) * 1.35, 0, 1).toFixed(3);
      }

      // Hover-pausable Undo circular countdown ring
      if (d.ringArc) {
        const frac = r.undoDurMs > 0 ? clamp(r.undoRemMs / r.undoDurMs, 0, 1) : 0;
        d.ringArc.style.strokeDashoffset = (RING_CIRC * (1 - frac)).toFixed(2);
      }
    }, []);

    const snapAll = useCallback(() => {
      const s = sp.current;
      const list: Spring1D[] = [
        s.dockVis, s.dockW, s.modeMix, s.digitRoll,
        ...Object.values(s.rows),
        ...Object.values(s.checks),
      ];
      for (const a of list) { a.p = a.t; a.v = 0; }
      applyFrame();
    }, [applyFrame]);

    const syncDockMode = useCallback((nextMode: DockMode) => {
      const r = rt.current, s = sp.current;
      const wasHidden = r.dockMode === "hidden";
      r.dockMode = nextMode;
      measureDockWidths();

      if (nextMode === "hidden") {
        s.dockVis.t = 0;
      } else if (nextMode === "select") {
        s.dockVis.t = 1;
        s.modeMix.t = 0;
        s.dockW.t = r.selW;
        if (wasHidden) {
          s.modeMix.p = 0; s.modeMix.v = 0;
          s.dockW.p = r.selW; s.dockW.v = 0;
        }
      } else {
        s.dockVis.t = 1;
        s.modeMix.t = 1;
        s.dockW.t = r.undoW;
        if (wasHidden) {
          s.modeMix.p = 1; s.modeMix.v = 0;
          s.dockW.p = r.undoW; s.dockW.v = 0;
        }
      }
      if (r.reduced) snapAll();
      else r.wake();
    }, [measureDockWidths, snapAll]);

    const setSelection = useCallback((nextIds: string[], announce = true) => {
      const r = rt.current, s = sp.current;
      const prevLen = r.selectedIds.length;
      r.selectedIds = nextIds;
      setSelectedIds(nextIds);

      for (const it of r.items) {
        if (!s.checks[it.id]) s.checks[it.id] = { p: 0, v: 0, t: 0 };
        s.checks[it.id].t = nextIds.includes(it.id) ? 1 : 0;
      }

      if (nextIds.length > 0) {
        // Clear pending undo once user starts a fresh selection
        if (r.undoBatch) {
          r.undoBatch = null;
          r.undoRemMs = 0;
          setUndoBatch(null);
        }
        if (nextIds.length !== prevLen) {
          if (prevLen === 0 || r.reduced) {
            r.digitPrevVal = nextIds.length;
            r.digitCurVal = nextIds.length;
            s.digitRoll.p = 1; s.digitRoll.t = 1; s.digitRoll.v = 0;
          } else {
            r.digitPrevVal = prevLen;
            r.digitCurVal = nextIds.length;
            r.digitDir = nextIds.length > prevLen ? 1 : -1;
            s.digitRoll.p = 0; s.digitRoll.v = 0; s.digitRoll.t = 1;
          }
        }
        syncDockMode("select");
        if (announce) setLiveStatus(`${nextIds.length} selected`);
      } else {
        syncDockMode(r.undoBatch ? "undo" : "hidden");
        if (announce && prevLen > 0) setLiveStatus("Selection cleared");
      }
    }, [syncDockMode]);

    const toggleItemById = useCallback((id: string, shiftKey = false, announce = true) => {
      const r = rt.current;
      if (r.removedIds.includes(id)) return;
      const visible = r.items.filter((it) => !r.removedIds.includes(it.id));

      if (shiftKey && r.lastClickedId) {
        const a = visible.findIndex((it) => it.id === r.lastClickedId);
        const b = visible.findIndex((it) => it.id === id);
        if (a !== -1 && b !== -1) {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          const rangeIds = visible.slice(lo, hi + 1).map((it) => it.id);
          const merged = Array.from(new Set([...r.selectedIds, ...rangeIds]));
          r.lastClickedId = id;
          setSelection(merged, announce);
          return;
        }
      }

      r.lastClickedId = id;
      const exists = r.selectedIds.includes(id);
      const next = exists ? r.selectedIds.filter((x) => x !== id) : [...r.selectedIds, id];
      setSelection(next, announce);
    }, [setSelection]);

    const runBatchAction = useCallback((kind: "archive" | "delete", notify = true) => {
      const r = rt.current, s = sp.current;
      const targets = [...r.selectedIds];
      if (targets.length === 0) return;

      clearStaggers();
      r.selectedIds = [];
      r.lastClickedId = null;
      setSelectedIds([]);
      for (const it of r.items) {
        if (s.checks[it.id]) s.checks[it.id].t = 0;
      }

      const nextRemoved = Array.from(new Set([...r.removedIds, ...targets]));
      r.removedIds = nextRemoved;
      setRemovedIds(nextRemoved);

      const batch = { ids: targets, kind };
      r.undoBatch = batch;
      r.undoRemMs = r.undoDurMs;
      r.undoPaused = false;
      setUndoBatch(batch);

      // Stagger collective row collapse cleanly
      const ordered = r.items.map((it) => it.id).filter((id) => targets.includes(id));
      ordered.forEach((id, idx) => {
        const collapse = () => {
          if (!s.rows[id]) s.rows[id] = { p: 1, v: 0, t: 0 };
          s.rows[id].t = 0;
          if (r.reduced) snapAll();
          else r.wake();
        };
        if (r.reduced || idx === 0) collapse();
        else r.staggerTimers.push(window.setTimeout(collapse, idx * 36));
      });

      syncDockMode("undo");
      if (notify) {
        if (kind === "archive") r.onArchive?.(targets);
        else r.onDelete?.(targets);
        setLiveStatus(`${targets.length} ${kind === "archive" ? "archived" : "deleted"}`);
      }
    }, [clearStaggers, snapAll, syncDockMode]);

    const undoLastAction = useCallback((notify = true) => {
      const r = rt.current, s = sp.current;
      const batch = r.undoBatch;
      if (!batch) return;

      clearStaggers();
      const restored = batch.ids;
      r.undoBatch = null;
      r.undoRemMs = 0;
      r.undoPaused = false;
      setUndoBatch(null);

      const nextRemoved = r.removedIds.filter((id) => !restored.includes(id));
      r.removedIds = nextRemoved;
      setRemovedIds(nextRemoved);

      const ordered = r.items.map((it) => it.id).filter((id) => restored.includes(id));
      ordered.forEach((id, idx) => {
        const restore = () => {
          if (!s.rows[id]) s.rows[id] = { p: 0, v: 0, t: 1 };
          s.rows[id].t = 1;
          if (r.reduced) snapAll();
          else r.wake();
        };
        if (r.reduced || idx === 0) restore();
        else r.staggerTimers.push(window.setTimeout(restore, idx * 32));
      });

      syncDockMode("hidden");
      if (notify) {
        r.onUndo?.(restored);
        setLiveStatus(`Restored ${restored.length} ${restored.length === 1 ? "item" : "items"}`);
      }
    }, [clearStaggers, snapAll, syncDockMode]);

    const restoreAll = useCallback((notify = true) => {
      const r = rt.current, s = sp.current;
      clearStaggers();
      const restored = [...r.removedIds];
      r.selectedIds = [];
      r.removedIds = [];
      r.undoBatch = null;
      r.undoRemMs = 0;
      r.undoPaused = false;
      r.lastClickedId = null;
      r.digitCurVal = 0;
      r.digitPrevVal = 0;
      setSelectedIds([]);
      setRemovedIds([]);
      setUndoBatch(null);
      for (const it of r.items) {
        if (!s.rows[it.id]) s.rows[it.id] = { p: 1, v: 0, t: 1 };
        s.rows[it.id].t = 1;
        if (!s.checks[it.id]) s.checks[it.id] = { p: 0, v: 0, t: 0 };
        s.checks[it.id].t = 0;
      }
      syncDockMode("hidden");
      if (notify && restored.length > 0) {
        r.onUndo?.(restored);
        setLiveStatus("All items restored");
      }
    }, [clearStaggers, syncDockMode]);

    useLayoutEffect(() => {
      measureDockWidths();
      applyFrame();
    }, [applyFrame, measureDockWidths, undoBatch]);

    useEffect(() => {
      let alive = true;
      document.fonts?.ready.then(() => {
        if (!alive) return;
        measureDockWidths();
        applyFrame();
      }).catch(() => {});
      return () => { alive = false; };
    }, [applyFrame, measureDockWidths]);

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

    useEffect(() => clearStaggers, [clearStaggers]);

    // Single demand-driven rAF engine (handles springs + hover-pausable undo countdown; 0% idle CPU)
    useEffect(() => {
      let rafId = 0, lastTs = 0;
      const r = rt.current;
      const tick = (now: number) => {
        rafId = 0;
        const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
        lastTs = now;

        // Countdown tick when Undo island is active and not hovered
        let counting = false;
        if (r.undoBatch && r.dockMode === "undo") {
          if (!r.undoPaused) {
            r.undoRemMs = Math.max(0, r.undoRemMs - dt * 1000);
            if (r.undoRemMs <= 0) {
              r.undoBatch = null;
              setUndoBatch(null);
              syncDockMode("hidden");
            } else {
              counting = true;
            }
          }
        }

        if (r.reduced) {
          snapAll();
          if (counting) rafId = requestAnimationFrame(tick);
          else lastTs = 0;
          return;
        }

        const s = sp.current;
        let moving = counting;
        if (stepSpring(s.dockVis, SP.dock, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.dockW, SP.width, dt, 0.12, 0.5)) moving = true;
        if (stepSpring(s.modeMix, SP.mode, dt, 0.002, 0.01)) moving = true;
        if (stepSpring(s.digitRoll, SP.digit, dt, 0.002, 0.01)) moving = true;
        for (const key in s.rows) {
          if (stepSpring(s.rows[key], SP.row, dt, 0.002, 0.01)) moving = true;
        }
        for (const key in s.checks) {
          if (stepSpring(s.checks[key], SP.check, dt, 0.002, 0.01)) moving = true;
        }
        applyFrame();
        if (moving) rafId = requestAnimationFrame(tick);
        else lastTs = 0;
      };
      r.wake = () => { if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tick); } };
      return () => { r.wake = () => {}; if (rafId) cancelAnimationFrame(rafId); };
    }, [applyFrame, snapAll, syncDockMode]);

    useImperativeHandle(ref, () => ({
      toggleItem: (id) => toggleItemById(id, false, false),
      triggerAction: (kind) => runBatchAction(kind, false),
      triggerUndo: () => undoLastAction(false),
      reset: () => restoreAll(false),
    }), [restoreAll, runBatchAction, toggleItemById, undoLastAction]);

    const undoLabel = undoBatch
      ? `${undoBatch.ids.length} ${undoBatch.kind === "archive" ? "archived" : "deleted"}`
      : "1 archived";

    return (
      <div
        data-testid="bulk-select-action-bar"
        data-bulk-interactive=""
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Escape") {
            if (rt.current.selectedIds.length > 0) {
              e.preventDefault();
              setSelection([], true);
            } else if (rt.current.undoBatch) {
              e.preventDefault();
              rt.current.undoBatch = null;
              rt.current.undoRemMs = 0;
              setUndoBatch(null);
              syncDockMode("hidden");
            }
          } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
            const ids = rt.current.items.filter((it) => !rt.current.removedIds.includes(it.id)).map((it) => it.id);
            if (ids.length > 0) {
              e.preventDefault();
              setSelection(ids, true);
            }
          }
        }}
        className={`relative flex h-[200px] w-[268px] max-w-full flex-col items-center justify-start pt-[10px] select-none ${className}`}
      >
        {/* Selectable item list (rock-steady position so checkboxes never shift under pointer) */}
        <div
          role="group"
          aria-label="Selectable items"
          className="relative flex w-full flex-col"
        >
          {safeItems.map((item) => {
            const checked = selectedSet.has(item.id);
            const removed = removedSet.has(item.id);
            return (
              <div
                key={item.id}
                ref={(el) => { dom.current.rowOuters[item.id] = el; }}
                className="w-full overflow-hidden"
              >
                <button
                  ref={(el) => { dom.current.rowInners[item.id] = el; }}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={disabled || removed}
                  tabIndex={removed ? -1 : 0}
                  onClick={(e) => {
                    if (disabled) return;
                    e.stopPropagation();
                    toggleItemById(item.id, e.shiftKey, true);
                  }}
                  className={`group/row flex h-[34px] w-full origin-left cursor-pointer items-center gap-[9px] rounded-[8px] px-[10px] text-left transition-colors duration-150 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/35 dark:focus-visible:outline-white/45 ${
                    checked
                      ? "bg-[#EFEFEF] dark:bg-[#222222]"
                      : "bg-transparent [@media(hover:hover)]:hover:bg-black/[0.035] dark:[@media(hover:hover)]:hover:bg-white/[0.04]"
                  }`}
                >
                  <span
                    ref={(el) => { dom.current.checkBoxes[item.id] = el; }}
                    aria-hidden="true"
                    className={`flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[5px] transition-colors duration-150 ${
                      checked
                        ? "bg-[#141414] text-[#FFFFFF] ring-0 dark:bg-[#F2F2F2] dark:text-[#141414]"
                        : "bg-[#FFFFFF] text-transparent ring-1 ring-black/[0.16] [@media(hover:hover)]:group-hover/row:ring-black/[0.3] dark:bg-[#2A2A2A] dark:ring-0 dark:[@media(hover:hover)]:group-hover/row:bg-[#343434]"
                    }`}
                  >
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                      <path
                        ref={(el) => { dom.current.checkPaths[item.id] = el; }}
                        d="M2.4 6.2L4.9 8.7L9.6 3.5"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray="14"
                      />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] leading-none font-medium tracking-[-0.01em] text-[#171717] dark:text-[#ECECEC]">
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[10.5px] leading-none tabular-nums text-[#8F8F8F] dark:text-[#666666]">
                    {item.meta}
                  </span>
                </button>
              </div>
            );
          })}

          {allCleared ? (
            <div className="flex flex-col items-center gap-[6px] py-[28px] text-center">
              <span className="text-[12px] font-medium text-[#737373] dark:text-[#787878]">All clear</span>
              {!undoBatch ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => restoreAll(true)}
                  className="cursor-pointer rounded-full bg-[#EFEFEF] px-[10px] py-[4px] text-[11px] font-medium text-[#262626] transition-colors [@media(hover:hover)]:hover:bg-[#E4E4E4] dark:bg-[#242424] dark:text-[#D4D4D4] dark:[@media(hover:hover)]:hover:bg-[#2E2E2E]"
                >
                  Restore items
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Single persistent floating action island (morphs smoothly between Selection & Undo) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[4px] z-20 flex justify-center">
        <div
          ref={(el) => { dom.current.dock = el; }}
          role="toolbar"
          aria-label={dockMode === "undo" ? "Undo bulk action" : "Bulk actions"}
          aria-hidden={dockMode === "hidden"}
          onPointerEnter={() => {
            if (rt.current.dockMode === "undo") rt.current.undoPaused = true;
          }}
          onPointerLeave={() => {
            if (rt.current.undoPaused) {
              rt.current.undoPaused = false;
              if (rt.current.undoBatch) rt.current.wake();
            }
          }}
          className="pointer-events-none relative flex h-[36px] max-w-full items-center justify-center overflow-hidden rounded-full bg-[#161616] text-[#F5F5F5] opacity-0 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.3)] dark:bg-[#2A2A2A] dark:text-[#F4F4F4] dark:shadow-none"
        >
          {/* Layer A: Selection controls */}
          <div
            ref={(el) => { dom.current.selLayer = el; }}
            className="absolute inset-y-0 left-1/2 flex items-center gap-[2px] whitespace-nowrap"
          >
            <div className="flex items-center gap-[4px] pl-[4px] pr-[2px] text-[11.5px] leading-none font-medium text-white/90">
              <span className="relative inline-flex h-[16px] min-w-[11px] items-center justify-center overflow-hidden tabular-nums">
                <span ref={(el) => { dom.current.digitPrev = el; }} className="absolute inset-0 flex items-center justify-center" />
                <span ref={(el) => { dom.current.digitCur = el; }} className="absolute inset-0 flex items-center justify-center" />
              </span>
              <span className="text-white/65">selected</span>
            </div>

            <span aria-hidden="true" className="mx-[2px] h-[13px] w-[1px] bg-white/[0.14]" />

            <button
              type="button"
              disabled={disabled || dockMode !== "select"}
              tabIndex={dockMode === "select" ? 0 : -1}
              onClick={(e) => { e.stopPropagation(); runBatchAction("archive", true); }}
              className="inline-flex h-[25px] cursor-pointer items-center gap-[4px] rounded-full px-[7px] text-[11px] leading-none font-medium text-white/92 transition-colors duration-150 outline-none [@media(hover:hover)]:hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-white/55"
            >
              <svg width="11.5" height="11.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="2" y="2.5" width="12" height="3" rx="0.8" stroke="currentColor" strokeWidth="1.4" />
                <path d="M3.2 5.5V12.5C3.2 13.05 3.65 13.5 4.2 13.5H11.8C12.35 13.5 12.8 13.05 12.8 12.5V5.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M6.5 8.6H9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              Archive
            </button>

            <button
              type="button"
              disabled={disabled || dockMode !== "select"}
              tabIndex={dockMode === "select" ? 0 : -1}
              onClick={(e) => { e.stopPropagation(); runBatchAction("delete", true); }}
              className="inline-flex h-[25px] cursor-pointer items-center gap-[4px] rounded-full px-[7px] text-[11px] leading-none font-medium text-white/80 transition-colors duration-150 outline-none [@media(hover:hover)]:hover:bg-[#EF4444]/20 [@media(hover:hover)]:hover:text-[#FCA5A5] focus-visible:outline-2 focus-visible:outline-white/55"
            >
              <svg width="11.5" height="11.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M2.8 4.4H13.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M6 4.4V3.1C6 2.65 6.35 2.3 6.8 2.3H9.2C9.65 2.3 10 2.65 10 3.1V4.4" stroke="currentColor" strokeWidth="1.4" />
                <path d="M4.2 4.4L4.8 12.6C4.85 13.15 5.3 13.6 5.85 13.6H10.15C10.7 13.6 11.15 13.15 11.2 12.6L11.8 4.4" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              Delete
            </button>

            <button
              type="button"
              aria-label="Clear selection"
              disabled={disabled || dockMode !== "select"}
              tabIndex={dockMode === "select" ? 0 : -1}
              onClick={(e) => { e.stopPropagation(); setSelection([], true); }}
              className="inline-flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded-full text-white/55 transition-colors duration-150 outline-none [@media(hover:hover)]:hover:bg-white/[0.12] [@media(hover:hover)]:hover:text-white focus-visible:outline-2 focus-visible:outline-white/55"
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* Layer B: Morphing Undo confirmation with hover-pausable countdown ring */}
          <div
            ref={(el) => { dom.current.undoLayer = el; }}
            className="pointer-events-none absolute inset-y-0 left-1/2 flex items-center gap-[7px] whitespace-nowrap opacity-0"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="-rotate-90 shrink-0">
              <circle cx="7" cy="7" r={RING_R} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
              <circle
                ref={(el) => { dom.current.ringArc = el; }}
                cx="7"
                cy="7"
                r={RING_R}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRC.toFixed(2)}
              />
            </svg>
            <span className="text-[11.5px] leading-none font-medium tabular-nums text-white/88">{undoLabel}</span>
            <span aria-hidden="true" className="h-[13px] w-[1px] bg-white/[0.14]" />
            <button
              type="button"
              disabled={disabled || dockMode !== "undo"}
              tabIndex={dockMode === "undo" ? 0 : -1}
              onClick={(e) => { e.stopPropagation(); undoLastAction(true); }}
              className="inline-flex h-[24px] cursor-pointer items-center gap-[4px] rounded-full bg-white/[0.14] px-[9px] text-[11px] leading-none font-medium text-white transition-colors duration-150 outline-none [@media(hover:hover)]:hover:bg-white/[0.24] focus-visible:outline-2 focus-visible:outline-white/55"
            >
              <svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M4.2 5.2H9.2C10.8 5.2 12 6.4 12 8C12 9.6 10.8 10.8 9.2 10.8H6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M5.8 3.2L3.5 5.2L5.8 7.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Undo
            </button>
          </div>
        </div>
        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </span>
      </div>
    );
  }
);
