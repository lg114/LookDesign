"use client";

import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Check, FileCode2, FileText, Layers, X } from "lucide-react";

export interface MagneticDropzonePose {
  dragging: boolean;
  chipX?: number;
  chipY?: number;
  chipScale?: number;
  chipRotate?: number;
  magnet?: number;
  wellScale?: number;
  leanX?: number;
  leanY?: number;
  armed?: boolean;
}

export interface MagneticDropzoneHandle {
  setDemoPose: (pose: MagneticDropzonePose) => void;
  commitSampleUpload: (announce?: boolean) => void;
  reset: (advanceSample?: boolean, announce?: boolean) => void;
}

export interface MagneticDropzoneProps {
  onFileSelect?: (file: File) => void;
  showDemoChip?: boolean;
  hideIdleChip?: boolean;
  browseOnClick?: boolean;
  accept?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MagneticDropzoneHandle>;
}

type DropPhase = "idle" | "absorbing" | "uploading" | "done";
interface DisplayFile { name: string; size: string; kind: "code" | "design" | "doc"; }
interface Spring { v: number; dv: number; t: number; k: number; c: number; eps: number; dvEps?: number; }

const SAMPLE_FILES: readonly DisplayFile[] = [
  { name: "tokens.json", size: "14 KB", kind: "code" },
  { name: "motion.fig", size: "2.4 MB", kind: "design" },
  { name: "brief.pdf", size: "420 KB", kind: "doc" },
];

const ORBIT_PATH = "M 124 1 H 230 A 17 17 0 0 1 247 18 V 108 A 17 17 0 0 1 230 125 H 18 A 17 17 0 0 1 1 108 V 18 A 17 17 0 0 1 18 1 Z";
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const mixVar = (a: string, b: string, r: number) => `color-mix(in srgb, var(${a}) ${(clamp(r, 0, 1) * 100).toFixed(1)}%, var(${b}))`;
const mkSpring = (v: number, k: number, c: number, eps: number, dvEps?: number): Spring => ({ v, dv: 0, t: v, k, c, eps, dvEps });
const isReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const formatBytes = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

function SampleFileIcon({ kind }: { kind: DisplayFile["kind"] }) {
  if (kind === "code") return <FileCode2 className="h-[13px] w-[13px] text-[#2563EB] dark:text-[#60A5FA]" strokeWidth={2} aria-hidden="true" />;
  if (kind === "design") return <Layers className="h-[13px] w-[13px] text-[#16A34A] dark:text-[#34D399]" strokeWidth={2} aria-hidden="true" />;
  return <FileText className="h-[13px] w-[13px] text-[#525252] dark:text-[#D4D4D4]" strokeWidth={2} aria-hidden="true" />;
}

export function MagneticDropzone({
  onFileSelect,
  showDemoChip = true,
  hideIdleChip = false,
  browseOnClick = true,
  accept,
  disabled = false,
  className = "",
  ref,
}: MagneticDropzoneProps) {
  const dom = useRef<{
    input: HTMLInputElement | null; well: HTMLDivElement | null; border: SVGRectElement | null;
    orbit: SVGPathElement | null; folder: HTMLDivElement | null; paper: SVGRectElement | null;
    flap: SVGGElement | null; chip: HTMLDivElement | null; pct: HTMLSpanElement | null; check: HTMLSpanElement | null;
  }>({ input: null, well: null, border: null, orbit: null, folder: null, paper: null, flap: null, chip: null, pct: null, check: null });

  const [phase, setPhase] = useState<DropPhase>("idle");
  const [sampleIdx, setSampleIdx] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<DisplayFile>(SAMPLE_FILES[0]);
  const [isArmed, setIsArmed] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const rt = useRef({
    disabled, prevDisabled: disabled, hideIdleChip, phase, sampleIdx, onFileSelect,
    absorbTimer: null as number | null,
    drag: { active: false, pointerId: -1, startX: 0, startY: 0, lastX: 0, lastTs: 0, velX: 0, overZone: false },
    rafId: 0, lastTime: 0, chipDragging: false,
    uploadProgress: 0, uploadStartMs: 0, orbitOpacity: 0, orbitFlash: 0, orbitClosing: false,
    s: {
      magnet: mkSpring(0, 360, 26, 0.005, 0.03),
      wellScale: mkSpring(1, 380, 26, 0.0005, 0.003),
      leanX: mkSpring(0, 280, 22, 0.08),
      leanY: mkSpring(0, 280, 22, 0.08),
      folderSX: mkSpring(1, 460, 21, 0.002, 0.02),
      folderSY: mkSpring(1, 460, 21, 0.002, 0.02),
      chipX: mkSpring(0, 340, 26, 0.12),
      chipY: mkSpring(0, 340, 26, 0.12),
      chipScale: mkSpring(1, 380, 26, 0.002),
      chipRotate: mkSpring(0, 340, 24, 0.5),
      chipOpacity: mkSpring(hideIdleChip ? 0 : 1, 360, 28, 0.008),
      checkScale: mkSpring(0, 420, 20, 0.004, 0.03),
    },
  });

  useEffect(() => {
    Object.assign(rt.current, { disabled, hideIdleChip, onFileSelect, phase, sampleIdx });
  }, [disabled, hideIdleChip, onFileSelect, phase, sampleIdx]);

  const clearAbsorb = useCallback(() => {
    if (rt.current.absorbTimer !== null) { window.clearTimeout(rt.current.absorbTimer); rt.current.absorbTimer = null; }
  }, []);

  const paintAll = useCallback(() => {
    const a = rt.current, { s } = a, el = dom.current;
    const m = clamp(s.magnet.v, 0, 1.1);
    if (el.well) {
      el.well.style.transform = `scale(${s.wellScale.v.toFixed(4)})`;
      el.well.style.backgroundColor = mixVar("--dz-bg-armed", "--dz-bg-rest", m);
    }
    if (el.border) {
      el.border.style.stroke = mixVar("--dz-stroke-armed", "--dz-stroke-rest", m);
      el.border.setAttribute("stroke-opacity", a.phase === "uploading" || a.phase === "done" ? "0.24" : "1");
    }
    if (el.orbit) {
      const p = clamp(a.uploadProgress, 0, 1);
      el.orbit.setAttribute("stroke-dashoffset", (100 * (1 - p)).toFixed(3));
      el.orbit.style.stroke = mixVar("--dz-orbit-done", "--dz-orbit", a.orbitFlash);
      el.orbit.setAttribute("stroke-opacity", (p > 0.002 ? clamp(a.orbitOpacity, 0, 1) : 0).toFixed(3));
    }
    if (el.folder) el.folder.style.transform = `translate(${s.leanX.v.toFixed(2)}px, ${s.leanY.v.toFixed(2)}px) scale(${s.folderSX.v.toFixed(4)}, ${s.folderSY.v.toFixed(4)})`;
    if (el.paper) el.paper.setAttribute("transform", `translate(0 ${(-m * 5.2).toFixed(2)})`);
    if (el.flap) el.flap.setAttribute("transform", `translate(0 43) skewX(${(-m * 8.5).toFixed(2)}) scale(1 ${(1 - m * 0.24).toFixed(4)}) translate(0 -43)`);
    if (el.chip) {
      el.chip.style.transform = `translate(${s.chipX.v.toFixed(2)}px, ${s.chipY.v.toFixed(2)}px) scale(${s.chipScale.v.toFixed(4)}) rotate(${s.chipRotate.v.toFixed(2)}deg)`;
      el.chip.style.opacity = clamp(s.chipOpacity.v, 0, 1).toFixed(3);
    }
    if (el.pct && a.phase === "uploading") el.pct.textContent = `Uploading · ${Math.round(clamp(a.uploadProgress, 0, 1) * 100)}%`;
    if (el.check) el.check.style.transform = `scale(${Math.max(0, s.checkScale.v).toFixed(4)})`;
  }, []);

  const kickLoop = useCallback(() => {
    const a = rt.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime ? Math.min(0.032, (now - a.lastTime) / 1000) : 0.016;
      a.lastTime = now;
      const reduced = isReduced(), { s } = a;
      let anyMoving = false;

      if (a.phase === "uploading") {
        const rawT = clamp((now - a.uploadStartMs) / (reduced ? 320 : 1040), 0, 1);
        a.uploadProgress = rawT < 0.72 ? Math.pow(rawT / 0.72, 0.88) * 0.84 : 0.84 + ((rawT - 0.72) / 0.28) * 0.16;
        a.orbitOpacity = 1; a.orbitFlash = 0; anyMoving = true;
        if (rawT >= 1) {
          a.uploadProgress = a.orbitFlash = 1; a.orbitClosing = true;
          s.checkScale.v = reduced ? 1 : 0.42; s.checkScale.dv = reduced ? 0 : 7.8; s.checkScale.t = 1;
          a.phase = "done"; setPhase("done");
        }
      } else if (a.orbitClosing) {
        a.orbitOpacity = Math.max(0, a.orbitOpacity - dt * 2.15);
        if (a.orbitOpacity > 0.005) anyMoving = true;
        else { a.orbitOpacity = 0; a.orbitClosing = false; }
      }

      if (reduced) {
        s.magnet.v = s.magnet.t; s.magnet.dv = 0; s.wellScale.v = s.wellScale.t; s.wellScale.dv = 0;
        s.leanX.v = s.leanY.v = 0; s.folderSX.v = s.folderSY.v = 1;
        if (!a.chipDragging) { s.chipX.v = s.chipX.t; s.chipY.v = s.chipY.t; s.chipScale.v = s.chipScale.t; s.chipRotate.v = 0; s.chipOpacity.v = s.chipOpacity.t; }
        s.checkScale.v = s.checkScale.t; s.checkScale.dv = 0;
        paintAll();
        a.rafId = anyMoving ? window.requestAnimationFrame(tick) : 0;
        return;
      }

      let settled = !a.chipDragging;
      for (const [key, ch] of Object.entries(s) as [keyof typeof s, Spring][]) {
        if (a.chipDragging && (key === "chipX" || key === "chipY")) continue;
        ch.dv += ((ch.t - ch.v) * ch.k - ch.dv * ch.c) * dt;
        ch.v += ch.dv * dt;
        if (key !== "chipRotate" && (Math.abs(ch.v - ch.t) >= ch.eps || (ch.dvEps !== undefined && Math.abs(ch.dv) >= ch.dvEps))) settled = false;
      }
      if (!anyMoving && settled) {
        for (const ch of Object.values(s)) { ch.v = ch.t; ch.dv = 0; }
        paintAll(); a.rafId = 0; return;
      }
      paintAll();
      a.rafId = window.requestAnimationFrame(tick);
    };
    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => { paintAll(); }, [paintAll]);
  useEffect(() => {
    const a = rt.current;
    return () => { clearAbsorb(); if (a.rafId) { window.cancelAnimationFrame(a.rafId); a.rafId = 0; } };
  }, [clearAbsorb]);

  const resetToIdle = useCallback((advanceSample = true, announce = false) => {
    clearAbsorb(); setIsArmed(false);
    const a = rt.current, { s } = a, reduced = isReduced();
    if (advanceSample) { a.sampleIdx = (a.sampleIdx + 1) % SAMPLE_FILES.length; setSampleIdx(a.sampleIdx); }
    a.chipDragging = a.orbitClosing = false;
    a.uploadProgress = a.orbitOpacity = a.orbitFlash = 0;
    s.magnet.t = s.leanX.t = s.leanY.t = 0; s.wellScale.t = 1;
    s.chipX.v = s.chipX.dv = s.chipX.t = 0;
    s.chipY.v = reduced ? 0 : -12; s.chipY.dv = s.chipY.t = 0;
    s.chipScale.v = reduced ? 1 : 0.88; s.chipScale.dv = 0; s.chipScale.t = 1;
    s.chipRotate.v = s.chipRotate.t = 0;
    const idleOp = a.hideIdleChip ? 0 : 1;
    s.chipOpacity.v = reduced ? idleOp : 0; s.chipOpacity.t = idleOp;
    s.checkScale.v = s.checkScale.t = 0;
    a.phase = "idle"; setPhase("idle");
    if (announce) setLiveStatus("Ready for another file");
    kickLoop();
  }, [clearAbsorb, kickLoop]);

  const commitUpload = useCallback((file: DisplayFile, nativeFile?: File, announce = true) => {
    clearAbsorb();
    if (nativeFile) rt.current.onFileSelect?.(nativeFile);
    setUploadedFile(file); setIsArmed(false);
    const a = rt.current, { s } = a;
    a.phase = "absorbing"; setPhase("absorbing");
    if (announce) setLiveStatus(`Uploading ${file.name}`);
    a.chipDragging = a.orbitClosing = false;
    a.uploadProgress = a.orbitOpacity = a.orbitFlash = 0;
    s.chipX.t = s.chipRotate.t = s.chipOpacity.t = s.magnet.t = s.leanX.t = s.leanY.t = 0;
    s.chipY.t = 74; s.chipScale.t = 0.28; s.wellScale.t = 1;
    s.folderSX.dv = 3.2; s.folderSY.dv = -2.8; s.checkScale.v = s.checkScale.t = 0;
    kickLoop();
    a.absorbTimer = window.setTimeout(() => {
      a.absorbTimer = null; a.uploadStartMs = performance.now();
      a.phase = "uploading"; setPhase("uploading"); kickLoop();
    }, isReduced() ? 50 : 250);
  }, [clearAbsorb, kickLoop]);

  const ingestNativeFile = (file: File) => {
    const n = file.name;
    commitUpload({
      name: n, size: formatBytes(file.size),
      kind: n.endsWith(".json") || n.endsWith(".ts") ? "code" : n.endsWith(".fig") || n.endsWith(".svg") ? "design" : "doc",
    }, file, true);
  };

  useEffect(() => {
    const was = rt.current.prevDisabled;
    rt.current.prevDisabled = disabled;
    if (!was && disabled) { rt.current.drag.active = false; setLiveStatus(""); resetToIdle(false, false); }
  }, [disabled, resetToIdle]);

  useImperativeHandle(ref, () => ({
    setDemoPose: (pose) => {
      const a = rt.current, { s } = a;
      a.chipDragging = pose.dragging;
      if (a.hideIdleChip) { s.chipOpacity.t = pose.dragging ? 1 : 0; if (!pose.dragging && isReduced()) s.chipOpacity.v = 0; }
      if (pose.chipX !== undefined) s.chipX.v = pose.chipX;
      if (pose.chipY !== undefined) s.chipY.v = pose.chipY;
      if (pose.chipScale !== undefined) s.chipScale.t = pose.chipScale;
      if (pose.chipRotate !== undefined) s.chipRotate.t = pose.chipRotate;
      if (pose.magnet !== undefined) s.magnet.t = pose.magnet;
      if (pose.wellScale !== undefined) s.wellScale.t = pose.wellScale;
      if (pose.leanX !== undefined) s.leanX.t = pose.leanX;
      if (pose.leanY !== undefined) s.leanY.t = pose.leanY;
      if (pose.armed !== undefined) setIsArmed(pose.armed);
      kickLoop(); paintAll();
    },
    commitSampleUpload: (announce = false) => commitUpload(SAMPLE_FILES[rt.current.sampleIdx % SAMPLE_FILES.length], undefined, announce),
    reset: (advance = false, announce = false) => resetToIdle(advance, announce),
  }), [commitUpload, kickLoop, paintAll, resetToIdle]);

  const applyPull = (cx: number, cy: number, prox: number) => {
    const { s } = rt.current;
    s.magnet.t = prox; s.wellScale.t = 1 - prox * 0.028;
    const r = dom.current.well?.getBoundingClientRect();
    if (r) {
      s.leanX.t = clamp(((cx - (r.left + r.width * 0.5)) / (r.width * 0.5)) * 5, -5, 5) * prox;
      s.leanY.t = clamp(((cy - (r.top + r.height * 0.5)) / (r.height * 0.5)) * 3.5, -3.5, 3.5) * prox;
    }
  };
  const resetPull = () => { const { s } = rt.current; s.magnet.t = s.leanX.t = s.leanY.t = 0; s.wellScale.t = 1; };

  const endChipDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = rt.current.drag;
    if (!d.active || d.pointerId !== e.pointerId) return;
    try { if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    d.active = false; d.pointerId = -1; rt.current.chipDragging = false;
    if (!cancelled && d.overZone && rt.current.phase === "idle") {
      commitUpload(SAMPLE_FILES[rt.current.sampleIdx % SAMPLE_FILES.length], undefined, true);
      return;
    }
    setIsArmed(false);
    const { s } = rt.current;
    s.chipX.t = s.chipY.t = s.chipRotate.t = 0; s.chipScale.t = 1;
    resetPull(); kickLoop();
  };

  const currentSample = SAMPLE_FILES[sampleIdx % SAMPLE_FILES.length];
  const isIdle = phase === "idle", isUploading = phase === "uploading", isDone = phase === "done", showFileCard = isUploading || isDone;

  return (
    <div className={`relative flex w-[248px] max-w-full flex-col items-center select-none [--dz-bg-armed:#EBEBEB] [--dz-bg-rest:#F4F4F4] [--dz-orbit-done:#16A34A] [--dz-orbit:#141414] [--dz-stroke-armed:#262626] [--dz-stroke-rest:#CFCFCF] dark:[--dz-bg-armed:#232323] dark:[--dz-bg-rest:#1B1B1B] dark:[--dz-orbit-done:#34D399] dark:[--dz-orbit:#FAFAFA] dark:[--dz-stroke-armed:#D4D4D4] dark:[--dz-stroke-rest:#383838] ${className}`}>
      <input
        ref={(el) => { dom.current.input = el; }}
        type="file" accept={accept} tabIndex={-1} aria-hidden="true" className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) ingestNativeFile(f); e.target.value = ""; }}
      />

      {showDemoChip ? (
        <div className={hideIdleChip ? "pointer-events-none absolute -top-[36px] left-1/2 z-20 flex h-[30px] -translate-x-1/2 items-center justify-center" : "relative z-20 mb-[10px] flex h-[30px] items-center justify-center"}>
          <div
            ref={(el) => { dom.current.chip = el; }}
            role={hideIdleChip ? undefined : "button"}
            tabIndex={!hideIdleChip && !disabled && isIdle ? 0 : -1}
            aria-hidden={hideIdleChip || !isIdle || undefined}
            aria-label={hideIdleChip ? undefined : `Drag ${currentSample.name} into dropzone or press Enter to upload`}
            onPointerDown={hideIdleChip ? undefined : (e) => {
              if (rt.current.disabled || rt.current.phase !== "idle" || (e.pointerType === "mouse" && e.button !== 0)) return;
              e.stopPropagation(); clearAbsorb();
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
              rt.current.chipDragging = true; rt.current.s.chipScale.t = isReduced() ? 1 : 1.06; kickLoop();
              rt.current.drag = { active: true, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastTs: performance.now(), velX: 0, overZone: false };
            }}
            onPointerMove={hideIdleChip ? undefined : (e) => {
              const d = rt.current.drag;
              if (!d.active || d.pointerId !== e.pointerId) return;
              const now = performance.now();
              d.velX = d.velX * 0.45 + (((e.clientX - d.lastX) / Math.max(4, now - d.lastTs)) * 1000) * 0.55;
              d.lastX = e.clientX; d.lastTs = now;
              const { s } = rt.current;
              s.chipX.v = clamp(e.clientX - d.startX, -110, 110);
              s.chipY.v = clamp(e.clientY - d.startY, -26, 128);
              s.chipRotate.t = clamp(d.velX * 0.008, -7, 7);
              const r = dom.current.well?.getBoundingClientRect();
              if (r) {
                const inside = e.clientX >= r.left - 8 && e.clientX <= r.right + 8 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 8;
                const dist = Math.hypot(e.clientX - (r.left + r.width * 0.5), e.clientY - (r.top + r.height * 0.5));
                applyPull(e.clientX, e.clientY, inside ? 1 : clamp(1 - (dist - 62) / 68, 0, 0.55));
                if (inside !== d.overZone) { d.overZone = inside; setIsArmed(inside); }
              }
              kickLoop(); paintAll();
            }}
            onPointerUp={hideIdleChip ? undefined : (e) => endChipDrag(e, false)}
            onPointerCancel={hideIdleChip ? undefined : (e) => endChipDrag(e, true)}
            onKeyDown={hideIdleChip ? undefined : (e) => { if (!disabled && isIdle && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); commitUpload(currentSample, undefined, true); } }}
            className={`inline-flex h-[30px] items-center gap-[6px] rounded-[10px] bg-[#FFFFFF] px-[10px] text-[11.5px] font-medium tracking-[-0.01em] text-[#141414] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:bg-[#262626] dark:text-[#EAEAEA] dark:ring-0 dark:shadow-none dark:focus-visible:outline-white/75 ${
              !hideIdleChip && !disabled && isIdle ? "cursor-grab touch-none active:cursor-grabbing [@media(hover:hover)]:hover:bg-[#E4E4E4] dark:[@media(hover:hover)]:hover:bg-[#303030]" : "pointer-events-none"
            }`}
          >
            <SampleFileIcon kind={currentSample.kind} />
            <span>{currentSample.name}</span>
          </div>
        </div>
      ) : null}

      <div
        ref={(el) => { dom.current.well = el; }}
        role={browseOnClick ? "button" : "region"}
        tabIndex={browseOnClick && !disabled && isIdle ? 0 : -1}
        aria-label={browseOnClick ? "Drop file or click to browse" : "Magnetic file dropzone"}
        onDragOver={(e) => {
          if (rt.current.disabled || rt.current.phase !== "idle") return;
          e.preventDefault(); e.stopPropagation(); clearAbsorb(); applyPull(e.clientX, e.clientY, 1); setIsArmed(true); kickLoop();
        }}
        onDragLeave={(e) => {
          if (rt.current.disabled || e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsArmed(false); resetPull(); kickLoop();
        }}
        onDrop={(e) => {
          if (rt.current.disabled || rt.current.phase !== "idle") return;
          e.preventDefault(); e.stopPropagation(); clearAbsorb();
          const dropped = e.dataTransfer?.files?.[0];
          if (dropped) ingestNativeFile(dropped);
          else commitUpload(SAMPLE_FILES[rt.current.sampleIdx % SAMPLE_FILES.length], undefined, true);
        }}
        onClick={(e) => {
          if (disabled || !isIdle) return;
          e.stopPropagation();
          if (browseOnClick) dom.current.input?.click();
          else commitUpload(currentSample, undefined, true);
        }}
        onKeyDown={(e) => { if (browseOnClick && !disabled && isIdle && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); dom.current.input?.click(); } }}
        className={`relative flex h-[126px] w-full flex-col items-center justify-center overflow-hidden rounded-[18px] bg-[#F4F4F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:bg-[#1B1B1B] dark:focus-visible:outline-white/75 ${!disabled && isIdle ? "cursor-pointer" : ""}`}
      >
        <svg viewBox="0 0 248 126" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
          <rect ref={(el) => { dom.current.border = el; }} x="1" y="1" width="246" height="124" rx="17" ry="17" fill="none" style={{ stroke: "var(--dz-stroke-rest)" }} strokeWidth="1.25" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
          <path ref={(el) => { dom.current.orbit = el; }} d={ORBIT_PATH} pathLength={100} fill="none" style={{ stroke: "var(--dz-orbit)" }} strokeWidth="1.75" strokeLinecap="round" strokeDasharray="100" strokeDashoffset="100" strokeOpacity="0" vectorEffect="non-scaling-stroke" />
        </svg>

        <div aria-hidden={showFileCard} className={`flex flex-col items-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${showFileCard ? "pointer-events-none scale-90 opacity-0" : "scale-100 opacity-100"}`}>
          <div ref={(el) => { dom.current.folder = el; }}>
            <svg width="54" height="46" viewBox="0 0 54 46" fill="none" aria-hidden="true" className="overflow-visible">
              <path d="M4 11C4 8.23858 6.23858 6 9 6H19.5C21.1 6 22.5 6.8 23.4 8.1L25 10.4C25.6 11.2 26.5 11.7 27.5 11.7H45C47.7614 11.7 50 13.9386 50 16.7V38C50 40.7614 47.7614 43 45 43H9C6.23858 43 4 40.7614 4 38V11Z" className="fill-[#CCCCCC] dark:fill-[#313131]" />
              <rect ref={(el) => { dom.current.paper = el; }} x="11" y="14" width="32" height="22" rx="4" className="fill-[#FFFFFF] dark:fill-[#DEDEDE]" />
              <g ref={(el) => { dom.current.flap = el; }}>
                <rect x="4" y="17" width="46" height="26" rx="6" className={isArmed ? "fill-[#A3A3A3] dark:fill-[#545454]" : "fill-[#B8B8B8] dark:fill-[#444444]"} />
              </g>
            </svg>
          </div>
          <span className={`mt-[8px] text-[11.5px] font-medium tracking-[-0.01em] transition-colors duration-150 ${isArmed ? "text-[#141414] dark:text-[#F2F2F2]" : "text-[#666666] dark:text-[#8E8E8E]"}`}>
            {isArmed ? "Release to drop" : "Drop file or click"}
          </span>
        </div>

        <div aria-hidden={!showFileCard} className={`absolute inset-0 flex items-center justify-center px-4 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${showFileCard ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"}`}>
          <div className={`flex w-full items-center gap-[10px] rounded-[13px] py-[8px] pr-[8px] pl-[10px] transition-colors duration-250 motion-reduce:transition-none ${isDone ? "bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#252525] dark:ring-0" : "bg-[#FAFAFA] ring-1 ring-black/[0.06] dark:bg-[#212121] dark:ring-0"}`}>
            <span className={`relative inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-[#EFEFEF] dark:bg-[#303030] ${isUploading ? "animate-pulse motion-reduce:animate-none" : ""}`}>
              <SampleFileIcon kind={uploadedFile.kind} />
              <span ref={(el) => { dom.current.check = el; }} aria-hidden="true" className="absolute -right-[3px] -bottom-[3px] inline-flex h-[14px] w-[14px] items-center justify-center rounded-full bg-[#16A34A] text-[#FFFFFF] ring-2 ring-[#FFFFFF] dark:bg-[#22C55E] dark:text-[#111111] dark:ring-[#252525]">
                <Check className="h-[8.5px] w-[8.5px]" strokeWidth={3.2} />
              </span>
            </span>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] leading-[1.3] font-medium tracking-[-0.01em] text-[#141414] dark:text-[#F2F2F2]">{uploadedFile.name}</div>
              <div className="mt-[1px] text-[10.5px] leading-[1.2] tabular-nums text-[#666666] dark:text-[#919191]">
                {isDone ? <span>Uploaded · {uploadedFile.size}</span> : <span ref={(el) => { dom.current.pct = el; }}>Uploading · 0%</span>}
              </div>
            </div>

            <button
              type="button" disabled={disabled || !isDone} tabIndex={!disabled && isDone ? 0 : -1} aria-label="Remove uploaded file"
              onClick={(e) => { e.stopPropagation(); if (!disabled) resetToIdle(true, true); }}
              className={`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full text-[#666666] transition-[opacity,background-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:text-[#8C8C8C] dark:focus-visible:outline-white/75 ${
                isDone ? `opacity-100 ${disabled ? "pointer-events-none" : "cursor-pointer [@media(hover:hover)]:hover:bg-[#EAEAEA] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#353535] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"}` : "pointer-events-none opacity-0"
              }`}
            >
              <X className="h-[12.5px] w-[12.5px]" strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">{liveStatus}</span>
    </div>
  );
}
