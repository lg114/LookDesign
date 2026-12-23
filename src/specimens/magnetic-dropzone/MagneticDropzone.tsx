"use client";

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
  /** Optional real file callback invoked when a user drops or selects a file. */
  onFileSelect?: (file: File) => void;
  /** Show the built-in draggable sample file chip above the dropzone for instant testing. */
  showDemoChip?: boolean;
  /** Keep the demo chip hidden at rest (overlaying above the well only during drag/demo) so the dropzone stays pure and centered. */
  hideIdleChip?: boolean;
  /** Open the native file picker when clicking the well (false triggers a sample upload preview). */
  browseOnClick?: boolean;
  accept?: string;
  disabled?: boolean;
  className?: string;
  ref?: React.Ref<MagneticDropzoneHandle>;
}

type DropPhase = "idle" | "absorbing" | "uploading" | "done";

interface DisplayFile {
  name: string;
  size: string;
  kind: "code" | "design" | "doc";
}

const SAMPLE_FILES: readonly DisplayFile[] = [
  { name: "tokens.json", size: "14 KB", kind: "code" },
  { name: "motion.fig", size: "2.4 MB", kind: "design" },
  { name: "brief.pdf", size: "420 KB", kind: "doc" },
];

const ORBIT_PATH =
  "M 124 1 H 230 A 17 17 0 0 1 247 18 V 108 A 17 17 0 0 1 230 125 H 18 A 17 17 0 0 1 1 108 V 18 A 17 17 0 0 1 18 1 Z";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const stepDt = (now: number, lastTs: number) => (lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016);

function stepSpring(value: number, velocity: number, target: number, stiffness: number, damping: number, dt: number): [number, number] {
  const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
  return [value + nextVel * dt, nextVel];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mixStrokeColor(magnet: number): string {
  const pct = (clamp(magnet, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--dz-stroke-armed) ${pct}%, var(--dz-stroke-rest))`;
}

function mixWellBg(magnet: number): string {
  const pct = (clamp(magnet, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--dz-bg-armed) ${pct}%, var(--dz-bg-rest))`;
}

function mixOrbitStroke(completeFlash: number): string {
  const pct = (clamp(completeFlash, 0, 1) * 100).toFixed(1);
  return `color-mix(in srgb, var(--dz-orbit-done) ${pct}%, var(--dz-orbit))`;
}

function SampleFileIcon({ kind }: { kind: DisplayFile["kind"] }) {
  if (kind === "code") {
    return <FileCode2 className="h-[13px] w-[13px] text-[#2563EB] dark:text-[#60A5FA]" strokeWidth={2} aria-hidden="true" />;
  }
  if (kind === "design") {
    return <Layers className="h-[13px] w-[13px] text-[#16A34A] dark:text-[#34D399]" strokeWidth={2} aria-hidden="true" />;
  }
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wellRef = useRef<HTMLDivElement | null>(null);
  const wellBorderRef = useRef<SVGRectElement | null>(null);
  const orbitPathRef = useRef<SVGPathElement | null>(null);
  const folderWrapRef = useRef<HTMLDivElement | null>(null);
  const folderPaperRef = useRef<SVGRectElement | null>(null);
  const folderFlapRef = useRef<SVGGElement | null>(null);
  const chipRef = useRef<HTMLDivElement | null>(null);
  const pctTextRef = useRef<HTMLSpanElement | null>(null);
  const checkBadgeRef = useRef<HTMLSpanElement | null>(null);

  const [phase, setPhase] = useState<DropPhase>("idle");
  const [sampleIdx, setSampleIdx] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<DisplayFile>(SAMPLE_FILES[0]);
  const [isArmed, setIsArmed] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const disabledRef = useRef(disabled);
  const prevDisabledRef = useRef(disabled);
  const hideIdleChipRef = useRef(hideIdleChip);
  const phaseRef = useRef<DropPhase>(phase);
  const sampleIdxRef = useRef(sampleIdx);
  const onFileSelectRef = useRef(onFileSelect);
  const absorbTimerRef = useRef<number | null>(null);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTs: 0,
    velX: 0,
    overZone: false,
  });

  const animRef = useRef({
    rafId: 0,
    lastTime: 0,
    magnet: 0,
    magnetVel: 0,
    targetMagnet: 0,
    wellScale: 1,
    wellScaleVel: 0,
    targetWellScale: 1,
    leanX: 0,
    leanXVel: 0,
    targetLeanX: 0,
    leanY: 0,
    leanYVel: 0,
    targetLeanY: 0,
    folderSX: 1,
    folderSXVel: 0,
    folderSY: 1,
    folderSYVel: 0,
    chipX: 0,
    chipXVel: 0,
    targetChipX: 0,
    chipY: 0,
    chipYVel: 0,
    targetChipY: 0,
    chipScale: 1,
    chipScaleVel: 0,
    targetChipScale: 1,
    chipRotate: 0,
    chipRotateVel: 0,
    targetChipRotate: 0,
    chipOpacity: hideIdleChip ? 0 : 1,
    chipOpacityVel: 0,
    targetChipOpacity: hideIdleChip ? 0 : 1,
    chipDragging: false,
    uploadProgress: 0,
    uploadStartMs: 0,
    orbitOpacity: 0,
    orbitFlash: 0,
    orbitClosing: false,
    checkScale: 0,
    checkScaleVel: 0,
    targetCheckScale: 0,
  });

  useEffect(() => {
    disabledRef.current = disabled;
    hideIdleChipRef.current = hideIdleChip;
    onFileSelectRef.current = onFileSelect;
  }, [disabled, hideIdleChip, onFileSelect]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    sampleIdxRef.current = sampleIdx;
  }, [sampleIdx]);

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clearAbsorbTimer = useCallback(() => {
    if (absorbTimerRef.current !== null) {
      window.clearTimeout(absorbTimerRef.current);
      absorbTimerRef.current = null;
    }
  }, []);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const m = clamp(a.magnet, 0, 1.1);

    if (wellRef.current) {
      wellRef.current.style.transform = `scale(${a.wellScale.toFixed(4)})`;
      wellRef.current.style.backgroundColor = mixWellBg(m);
    }

    if (wellBorderRef.current) {
      wellBorderRef.current.style.stroke = mixStrokeColor(m);
      const dimDashed = phaseRef.current === "uploading" || phaseRef.current === "done";
      wellBorderRef.current.setAttribute("stroke-opacity", dimDashed ? "0.24" : "1");
    }

    if (orbitPathRef.current) {
      const p = clamp(a.uploadProgress, 0, 1);
      const offset = 100 * (1 - p);
      orbitPathRef.current.setAttribute("stroke-dashoffset", offset.toFixed(3));
      orbitPathRef.current.style.stroke = mixOrbitStroke(a.orbitFlash);
      const op = p > 0.002 ? clamp(a.orbitOpacity, 0, 1) : 0;
      orbitPathRef.current.setAttribute("stroke-opacity", op.toFixed(3));
    }

    if (folderWrapRef.current) {
      folderWrapRef.current.style.transform = `translate(${a.leanX.toFixed(2)}px, ${a.leanY.toFixed(2)}px) scale(${a.folderSX.toFixed(4)}, ${a.folderSY.toFixed(4)})`;
    }

    if (folderPaperRef.current) {
      const paperLift = -clamp(m, 0, 1.1) * 5.2;
      folderPaperRef.current.setAttribute("transform", `translate(0 ${paperLift.toFixed(2)})`);
    }

    if (folderFlapRef.current) {
      const sy = 1 - clamp(m, 0, 1.1) * 0.24;
      const skew = -clamp(m, 0, 1.1) * 8.5;
      folderFlapRef.current.setAttribute(
        "transform",
        `translate(0 43) skewX(${skew.toFixed(2)}) scale(1 ${sy.toFixed(4)}) translate(0 -43)`
      );
    }

    if (chipRef.current) {
      chipRef.current.style.transform = `translate(${a.chipX.toFixed(2)}px, ${a.chipY.toFixed(2)}px) scale(${a.chipScale.toFixed(4)}) rotate(${a.chipRotate.toFixed(2)}deg)`;
      chipRef.current.style.opacity = clamp(a.chipOpacity, 0, 1).toFixed(3);
    }

    if (pctTextRef.current && phaseRef.current === "uploading") {
      pctTextRef.current.textContent = `Uploading · ${Math.round(clamp(a.uploadProgress, 0, 1) * 100)}%`;
    }

    if (checkBadgeRef.current) {
      checkBadgeRef.current.style.transform = `scale(${Math.max(0, a.checkScale).toFixed(4)})`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = stepDt(now, a.lastTime);
      a.lastTime = now;
      const reduced = isReducedMotion();

      let anyMoving = false;

      if (phaseRef.current === "uploading") {
        const duration = reduced ? 320 : 1040;
        const rawT = clamp((now - a.uploadStartMs) / duration, 0, 1);
        const eased =
          rawT < 0.72
            ? Math.pow(rawT / 0.72, 0.88) * 0.84
            : 0.84 + ((rawT - 0.72) / 0.28) * 0.16;
        a.uploadProgress = eased;
        a.orbitOpacity = 1;
        a.orbitFlash = 0;
        anyMoving = true;

        if (rawT >= 1) {
          a.uploadProgress = 1;
          a.orbitFlash = 1;
          a.orbitClosing = true;
          a.checkScale = reduced ? 1 : 0.42;
          a.checkScaleVel = reduced ? 0 : 7.8;
          a.targetCheckScale = 1;
          setPhase("done");
          phaseRef.current = "done";
        }
      } else if (a.orbitClosing) {
        a.orbitOpacity = Math.max(0, a.orbitOpacity - dt * 2.15);
        if (a.orbitOpacity > 0.005) {
          anyMoving = true;
        } else {
          a.orbitOpacity = 0;
          a.orbitClosing = false;
        }
      }

      if (reduced) {
        a.magnet = a.targetMagnet;
        a.magnetVel = 0;
        a.wellScale = a.targetWellScale;
        a.wellScaleVel = 0;
        a.leanX = 0;
        a.leanY = 0;
        a.folderSX = 1;
        a.folderSY = 1;
        if (!a.chipDragging) {
          a.chipX = a.targetChipX;
          a.chipY = a.targetChipY;
          a.chipScale = a.targetChipScale;
          a.chipRotate = 0;
          a.chipOpacity = a.targetChipOpacity;
        }
        a.checkScale = a.targetCheckScale;
        a.checkScaleVel = 0;
        paintAll();

        if (!anyMoving) {
          a.rafId = 0;
          return;
        }
        a.rafId = window.requestAnimationFrame(tick);
        return;
      }

      [a.magnet, a.magnetVel] = stepSpring(a.magnet, a.magnetVel, a.targetMagnet, 360, 26, dt);
      [a.wellScale, a.wellScaleVel] = stepSpring(a.wellScale, a.wellScaleVel, a.targetWellScale, 380, 26, dt);
      [a.leanX, a.leanXVel] = stepSpring(a.leanX, a.leanXVel, a.targetLeanX, 280, 22, dt);
      [a.leanY, a.leanYVel] = stepSpring(a.leanY, a.leanYVel, a.targetLeanY, 280, 22, dt);
      [a.folderSX, a.folderSXVel] = stepSpring(a.folderSX, a.folderSXVel, 1, 460, 21, dt);
      [a.folderSY, a.folderSYVel] = stepSpring(a.folderSY, a.folderSYVel, 1, 460, 21, dt);

      if (!a.chipDragging) {
        [a.chipX, a.chipXVel] = stepSpring(a.chipX, a.chipXVel, a.targetChipX, 340, 26, dt);
        [a.chipY, a.chipYVel] = stepSpring(a.chipY, a.chipYVel, a.targetChipY, 340, 26, dt);
      }

      [a.chipScale, a.chipScaleVel] = stepSpring(a.chipScale, a.chipScaleVel, a.targetChipScale, 380, 26, dt);
      [a.chipRotate, a.chipRotateVel] = stepSpring(a.chipRotate, a.chipRotateVel, a.targetChipRotate, 340, 24, dt);
      [a.chipOpacity, a.chipOpacityVel] = stepSpring(a.chipOpacity, a.chipOpacityVel, a.targetChipOpacity, 360, 28, dt);
      [a.checkScale, a.checkScaleVel] = stepSpring(a.checkScale, a.checkScaleVel, a.targetCheckScale, 420, 20, dt);

      paintAll();

      const springsSettled =
        !a.chipDragging &&
        Math.abs(a.magnet - a.targetMagnet) < 0.005 &&
        Math.abs(a.magnetVel) < 0.03 &&
        Math.abs(a.wellScale - a.targetWellScale) < 0.0005 &&
        Math.abs(a.wellScaleVel) < 0.003 &&
        Math.abs(a.leanX - a.targetLeanX) < 0.08 &&
        Math.abs(a.leanY - a.targetLeanY) < 0.08 &&
        Math.abs(a.folderSX - 1) < 0.002 &&
        Math.abs(a.folderSXVel) < 0.02 &&
        Math.abs(a.folderSY - 1) < 0.002 &&
        Math.abs(a.folderSYVel) < 0.02 &&
        Math.abs(a.chipX - a.targetChipX) < 0.12 &&
        Math.abs(a.chipY - a.targetChipY) < 0.12 &&
        Math.abs(a.chipScale - a.targetChipScale) < 0.002 &&
        Math.abs(a.chipOpacity - a.targetChipOpacity) < 0.008 &&
        Math.abs(a.checkScale - a.targetCheckScale) < 0.004 &&
        Math.abs(a.checkScaleVel) < 0.03;

      if (!anyMoving && springsSettled) {
        a.magnet = a.targetMagnet;
        a.magnetVel = 0;
        a.wellScale = a.targetWellScale;
        a.wellScaleVel = 0;
        a.leanX = a.targetLeanX;
        a.leanY = a.targetLeanY;
        a.folderSX = 1;
        a.folderSY = 1;
        a.chipX = a.targetChipX;
        a.chipY = a.targetChipY;
        a.chipScale = a.targetChipScale;
        a.chipRotate = a.targetChipRotate;
        a.chipOpacity = a.targetChipOpacity;
        a.checkScale = a.targetCheckScale;
        a.checkScaleVel = 0;
        paintAll();
        a.rafId = 0;
        return;
      }

      a.rafId = window.requestAnimationFrame(tick);
    };

    a.rafId = window.requestAnimationFrame(tick);
  }, [paintAll]);

  useLayoutEffect(() => {
    paintAll();
  }, [paintAll]);

  useEffect(() => {
    const a = animRef.current;
    return () => {
      clearAbsorbTimer();
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, [clearAbsorbTimer]);

  const resetToIdle = useCallback(
    (advanceSample = true, announce = false) => {
      clearAbsorbTimer();
      setIsArmed(false);
      if (advanceSample) {
        const nextIdx = (sampleIdxRef.current + 1) % SAMPLE_FILES.length;
        sampleIdxRef.current = nextIdx;
        setSampleIdx(nextIdx);
      }

      const reduced = isReducedMotion();
      const a = animRef.current;
      a.chipDragging = false;
      a.targetMagnet = 0;
      a.targetWellScale = 1;
      a.targetLeanX = 0;
      a.targetLeanY = 0;
      a.chipX = 0;
      a.chipXVel = 0;
      a.targetChipX = 0;
      a.chipY = reduced ? 0 : -12;
      a.chipYVel = 0;
      a.targetChipY = 0;
      a.chipScale = reduced ? 1 : 0.88;
      a.chipScaleVel = 0;
      a.targetChipScale = 1;
      a.chipRotate = 0;
      a.targetChipRotate = 0;
      a.chipOpacity = reduced ? (hideIdleChipRef.current ? 0 : 1) : 0;
      a.targetChipOpacity = hideIdleChipRef.current ? 0 : 1;
      a.uploadProgress = 0;
      a.orbitOpacity = 0;
      a.orbitFlash = 0;
      a.orbitClosing = false;
      a.checkScale = 0;
      a.targetCheckScale = 0;

      setPhase("idle");
      phaseRef.current = "idle";
      if (announce) setLiveStatus("Ready for another file");
      kickLoop();
    },
    [clearAbsorbTimer, kickLoop]
  );

  const commitUpload = useCallback(
    (file: DisplayFile, nativeFile?: File, announce = true) => {
      clearAbsorbTimer();
      if (nativeFile) onFileSelectRef.current?.(nativeFile);

      setUploadedFile(file);
      setIsArmed(false);
      setPhase("absorbing");
      phaseRef.current = "absorbing";
      if (announce) setLiveStatus(`Uploading ${file.name}`);

      const a = animRef.current;
      a.chipDragging = false;
      a.targetChipX = 0;
      a.targetChipY = 74;
      a.targetChipScale = 0.28;
      a.targetChipRotate = 0;
      a.targetChipOpacity = 0;
      a.targetMagnet = 0;
      a.targetWellScale = 1;
      a.targetLeanX = 0;
      a.targetLeanY = 0;
      a.folderSXVel = 3.2;
      a.folderSYVel = -2.8;
      a.uploadProgress = 0;
      a.orbitOpacity = 0;
      a.orbitFlash = 0;
      a.orbitClosing = false;
      a.checkScale = 0;
      a.targetCheckScale = 0;
      kickLoop();

      absorbTimerRef.current = window.setTimeout(
        () => {
          absorbTimerRef.current = null;
          animRef.current.uploadStartMs = performance.now();
          setPhase("uploading");
          phaseRef.current = "uploading";
          kickLoop();
        },
        isReducedMotion() ? 50 : 250
      );
    },
    [clearAbsorbTimer, kickLoop]
  );

  const ingestNativeFile = useCallback(
    (file: File) => {
      const display: DisplayFile = {
        name: file.name,
        size: formatBytes(file.size),
        kind:
          file.name.endsWith(".json") || file.name.endsWith(".ts")
            ? "code"
            : file.name.endsWith(".fig") || file.name.endsWith(".svg")
              ? "design"
              : "doc",
      };
      commitUpload(display, file, true);
    },
    [commitUpload]
  );

  useEffect(() => {
    const wasDisabled = prevDisabledRef.current;
    prevDisabledRef.current = disabled;
    if (!wasDisabled && disabled) {
      dragRef.current.active = false;
      setLiveStatus("");
      resetToIdle(false, false);
    }
  }, [disabled, resetToIdle]);

  useImperativeHandle(
    ref,
    () => ({
      setDemoPose: (pose) => {
        const a = animRef.current;
        a.chipDragging = pose.dragging;
        if (hideIdleChipRef.current) {
          a.targetChipOpacity = pose.dragging ? 1 : 0;
          if (!pose.dragging && isReducedMotion()) a.chipOpacity = 0;
        }
        if (pose.chipX !== undefined) a.chipX = pose.chipX;
        if (pose.chipY !== undefined) a.chipY = pose.chipY;
        if (pose.chipScale !== undefined) a.targetChipScale = pose.chipScale;
        if (pose.chipRotate !== undefined) a.targetChipRotate = pose.chipRotate;
        if (pose.magnet !== undefined) a.targetMagnet = pose.magnet;
        if (pose.wellScale !== undefined) a.targetWellScale = pose.wellScale;
        if (pose.leanX !== undefined) a.targetLeanX = pose.leanX;
        if (pose.leanY !== undefined) a.targetLeanY = pose.leanY;
        if (pose.armed !== undefined) setIsArmed(pose.armed);
        kickLoop();
        paintAll();
      },
      commitSampleUpload: (announce = false) => {
        const file = SAMPLE_FILES[sampleIdxRef.current % SAMPLE_FILES.length];
        commitUpload(file, undefined, announce);
      },
      reset: (advanceSample = false, announce = false) => {
        resetToIdle(advanceSample, announce);
      },
    }),
    [commitUpload, kickLoop, paintAll, resetToIdle]
  );

  const handleChipPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabledRef.current || phaseRef.current !== "idle") return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      e.stopPropagation();
      clearAbsorbTimer();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}

      const a = animRef.current;
      a.chipDragging = true;
      a.targetChipScale = isReducedMotion() ? 1 : 1.06;
      kickLoop();

      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastTs: performance.now(),
        velX: 0,
        overZone: false,
      };
    },
    [clearAbsorbTimer, kickLoop]
  );

  const handleChipPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      const now = performance.now();
      const dtMs = Math.max(4, now - d.lastTs);
      const instantVelX = ((e.clientX - d.lastX) / dtMs) * 1000;
      d.velX = d.velX * 0.45 + instantVelX * 0.55;
      d.lastX = e.clientX;
      d.lastTs = now;

      const a = animRef.current;
      a.chipX = clamp(dx, -110, 110);
      a.chipY = clamp(dy, -26, 128);
      a.targetChipRotate = clamp(d.velX * 0.008, -7, 7);

      const wellRect = wellRef.current?.getBoundingClientRect();
      if (wellRect) {
        const cx = wellRect.left + wellRect.width * 0.5;
        const cy = wellRect.top + wellRect.height * 0.5;
        const inside =
          e.clientX >= wellRect.left - 8 &&
          e.clientX <= wellRect.right + 8 &&
          e.clientY >= wellRect.top - 12 &&
          e.clientY <= wellRect.bottom + 8;

        const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
        const prox = inside ? 1 : clamp(1 - (dist - 62) / 68, 0, 0.55);

        a.targetMagnet = prox;
        a.targetWellScale = 1 - prox * 0.028;
        a.targetLeanX = clamp(((e.clientX - cx) / (wellRect.width * 0.5)) * 5, -5, 5) * prox;
        a.targetLeanY = clamp(((e.clientY - cy) / (wellRect.height * 0.5)) * 3.5, -3.5, 3.5) * prox;

        if (inside !== d.overZone) {
          d.overZone = inside;
          setIsArmed(inside);
        }
      }

      kickLoop();
      paintAll();
    },
    [kickLoop, paintAll]
  );

  const endChipDrag = useCallback(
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

      const a = animRef.current;
      a.chipDragging = false;

      if (!cancelled && d.overZone && phaseRef.current === "idle") {
        commitUpload(SAMPLE_FILES[sampleIdxRef.current % SAMPLE_FILES.length], undefined, true);
        return;
      }

      setIsArmed(false);
      a.targetChipX = 0;
      a.targetChipY = 0;
      a.targetChipScale = 1;
      a.targetChipRotate = 0;
      a.targetMagnet = 0;
      a.targetWellScale = 1;
      a.targetLeanX = 0;
      a.targetLeanY = 0;
      kickLoop();
    },
    [commitUpload, kickLoop]
  );

  const handleNativeDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (disabledRef.current || phaseRef.current !== "idle") return;
      e.preventDefault();
      e.stopPropagation();
      clearAbsorbTimer();

      const wellRect = wellRef.current?.getBoundingClientRect();
      const a = animRef.current;
      a.targetMagnet = 1;
      a.targetWellScale = 0.972;
      if (wellRect) {
        const cx = wellRect.left + wellRect.width * 0.5;
        const cy = wellRect.top + wellRect.height * 0.5;
        a.targetLeanX = clamp(((e.clientX - cx) / (wellRect.width * 0.5)) * 5, -5, 5);
        a.targetLeanY = clamp(((e.clientY - cy) / (wellRect.height * 0.5)) * 3.5, -3.5, 3.5);
      }
      setIsArmed(true);
      kickLoop();
    },
    [clearAbsorbTimer, kickLoop]
  );

  const handleNativeDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (disabledRef.current) return;
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      setIsArmed(false);
      const a = animRef.current;
      a.targetMagnet = 0;
      a.targetWellScale = 1;
      a.targetLeanX = 0;
      a.targetLeanY = 0;
      kickLoop();
    },
    [kickLoop]
  );

  const handleNativeDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (disabledRef.current || phaseRef.current !== "idle") return;
      e.preventDefault();
      e.stopPropagation();
      clearAbsorbTimer();

      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) ingestNativeFile(dropped);
      else commitUpload(SAMPLE_FILES[sampleIdxRef.current % SAMPLE_FILES.length], undefined, true);
    },
    [clearAbsorbTimer, commitUpload, ingestNativeFile]
  );

  const currentSample = SAMPLE_FILES[sampleIdx % SAMPLE_FILES.length];
  const isIdle = phase === "idle";
  const isUploading = phase === "uploading";
  const isDone = phase === "done";
  const showFileCard = isUploading || isDone;

  return (
    <div
      className={`relative flex w-[248px] max-w-full flex-col items-center select-none [--dz-bg-armed:#EBEBEB] [--dz-bg-rest:#F4F4F4] [--dz-orbit-done:#16A34A] [--dz-orbit:#141414] [--dz-stroke-armed:#262626] [--dz-stroke-rest:#CFCFCF] dark:[--dz-bg-armed:#232323] dark:[--dz-bg-rest:#1B1B1B] dark:[--dz-orbit-done:#34D399] dark:[--dz-orbit:#FAFAFA] dark:[--dz-stroke-armed:#D4D4D4] dark:[--dz-stroke-rest:#383838] ${className}`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) ingestNativeFile(picked);
          e.target.value = "";
        }}
      />

      {showDemoChip ? (
        <div
          className={
            hideIdleChip
              ? "pointer-events-none absolute -top-[36px] left-1/2 z-20 flex h-[30px] -translate-x-1/2 items-center justify-center"
              : "relative z-20 mb-[10px] flex h-[30px] items-center justify-center"
          }
        >
          <div
            ref={chipRef}
            role={hideIdleChip ? undefined : "button"}
            tabIndex={!hideIdleChip && !disabled && isIdle ? 0 : -1}
            aria-hidden={hideIdleChip || !isIdle || undefined}
            aria-label={hideIdleChip ? undefined : `Drag ${currentSample.name} into dropzone or press Enter to upload`}
            onPointerDown={hideIdleChip ? undefined : handleChipPointerDown}
            onPointerMove={hideIdleChip ? undefined : handleChipPointerMove}
            onPointerUp={hideIdleChip ? undefined : (e) => endChipDrag(e, false)}
            onPointerCancel={hideIdleChip ? undefined : (e) => endChipDrag(e, true)}
            onKeyDown={
              hideIdleChip
                ? undefined
                : (e) => {
                    if (disabled || !isIdle) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      commitUpload(currentSample, undefined, true);
                    }
                  }
            }
            className={`inline-flex h-[30px] items-center gap-[6px] rounded-[10px] bg-[#FFFFFF] px-[10px] text-[11.5px] font-medium tracking-[-0.01em] text-[#141414] ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:bg-[#262626] dark:text-[#EAEAEA] dark:ring-0 dark:shadow-none dark:focus-visible:outline-white/75 ${
              !hideIdleChip && !disabled && isIdle
                ? "cursor-grab touch-none active:cursor-grabbing [@media(hover:hover)]:hover:bg-[#E4E4E4] dark:[@media(hover:hover)]:hover:bg-[#303030]"
                : "pointer-events-none"
            }`}
          >
            <SampleFileIcon kind={currentSample.kind} />
            <span>{currentSample.name}</span>
          </div>
        </div>
      ) : null}

      <div
        ref={wellRef}
        role={browseOnClick ? "button" : "region"}
        tabIndex={browseOnClick && !disabled && isIdle ? 0 : -1}
        aria-label={browseOnClick ? "Drop file or click to browse" : "Magnetic file dropzone"}
        onDragOver={handleNativeDragOver}
        onDragLeave={handleNativeDragLeave}
        onDrop={handleNativeDrop}
        onClick={(e) => {
          if (disabled || !isIdle) return;
          e.stopPropagation();
          if (browseOnClick) fileInputRef.current?.click();
          else commitUpload(currentSample, undefined, true);
        }}
        onKeyDown={(e) => {
          if (!browseOnClick || disabled || !isIdle) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`relative flex h-[126px] w-full flex-col items-center justify-center overflow-hidden rounded-[18px] bg-[#F4F4F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 dark:bg-[#1B1B1B] dark:focus-visible:outline-white/75 ${
          !disabled && isIdle ? "cursor-pointer" : ""
        }`}
      >
        <svg
          viewBox="0 0 248 126"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <rect
            ref={wellBorderRef}
            x="1"
            y="1"
            width="246"
            height="124"
            rx="17"
            ry="17"
            fill="none"
            style={{ stroke: "var(--dz-stroke-rest)" }}
            strokeWidth="1.25"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            ref={orbitPathRef}
            d={ORBIT_PATH}
            pathLength={100}
            fill="none"
            style={{ stroke: "var(--dz-orbit)" }}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeDasharray="100"
            strokeDashoffset="100"
            strokeOpacity="0"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div
          aria-hidden={showFileCard}
          className={`flex flex-col items-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            showFileCard ? "pointer-events-none scale-90 opacity-0" : "scale-100 opacity-100"
          }`}
        >
          <div ref={folderWrapRef} className="">
            <svg width="54" height="46" viewBox="0 0 54 46" fill="none" aria-hidden="true" className="overflow-visible">
              <path
                d="M4 11C4 8.23858 6.23858 6 9 6H19.5C21.1 6 22.5 6.8 23.4 8.1L25 10.4C25.6 11.2 26.5 11.7 27.5 11.7H45C47.7614 11.7 50 13.9386 50 16.7V38C50 40.7614 47.7614 43 45 43H9C6.23858 43 4 40.7614 4 38V11Z"
                className="fill-[#CCCCCC] dark:fill-[#313131]"
              />
              <rect
                ref={folderPaperRef}
                x="11"
                y="14"
                width="32"
                height="22"
                rx="4"
                className="fill-[#FFFFFF] dark:fill-[#DEDEDE]"
              />
              <g ref={folderFlapRef}>
                <rect
                  x="4"
                  y="17"
                  width="46"
                  height="26"
                  rx="6"
                  className={isArmed ? "fill-[#A3A3A3] dark:fill-[#545454]" : "fill-[#B8B8B8] dark:fill-[#444444]"}
                />
              </g>
            </svg>
          </div>

          <span
            className={`mt-[8px] text-[11.5px] font-medium tracking-[-0.01em] transition-colors duration-150 ${
              isArmed ? "text-[#141414] dark:text-[#F2F2F2]" : "text-[#666666] dark:text-[#8E8E8E]"
            }`}
          >
            {isArmed ? "Release to drop" : "Drop file or click"}
          </span>
        </div>

        <div
          aria-hidden={!showFileCard}
          className={`absolute inset-0 flex items-center justify-center px-4 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            showFileCard ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
          }`}
        >
          <div
            className={`flex w-full items-center gap-[10px] rounded-[13px] py-[8px] pr-[8px] pl-[10px] transition-colors duration-250 motion-reduce:transition-none ${
              isDone
                ? "bg-[#FFFFFF] ring-1 ring-black/[0.06] dark:bg-[#252525] dark:ring-0"
                : "bg-[#FAFAFA] ring-1 ring-black/[0.06] dark:bg-[#212121] dark:ring-0"
            }`}
          >
            <span
              className={`relative inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-[#EFEFEF] dark:bg-[#303030] ${
                isUploading ? "animate-pulse motion-reduce:animate-none" : ""
              }`}
            >
              <SampleFileIcon kind={uploadedFile.kind} />
              <span
                ref={checkBadgeRef}
                aria-hidden="true"
                className="absolute -right-[3px] -bottom-[3px] inline-flex h-[14px] w-[14px] items-center justify-center rounded-full bg-[#16A34A] text-[#FFFFFF] ring-2 ring-[#FFFFFF] dark:bg-[#22C55E] dark:text-[#111111] dark:ring-[#252525]"
              >
                <Check className="h-[8.5px] w-[8.5px]" strokeWidth={3.2} />
              </span>
            </span>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] leading-[1.3] font-medium tracking-[-0.01em] text-[#141414] dark:text-[#F2F2F2]">
                {uploadedFile.name}
              </div>
              <div className="mt-[1px] text-[10.5px] leading-[1.2] tabular-nums text-[#666666] dark:text-[#919191]">
                {isDone ? (
                  <span>Uploaded · {uploadedFile.size}</span>
                ) : (
                  <span ref={pctTextRef}>Uploading · 0%</span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={disabled || !isDone}
              tabIndex={!disabled && isDone ? 0 : -1}
              aria-label="Remove uploaded file"
              onClick={(e) => {
                e.stopPropagation();
                if (disabled) return;
                resetToIdle(true, true);
              }}
              className={`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full text-[#666666] transition-[opacity,background-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black/35 motion-reduce:transition-none dark:text-[#8C8C8C] dark:focus-visible:outline-white/75 ${
                isDone
                  ? `opacity-100 ${
                      disabled
                        ? "pointer-events-none"
                        : "cursor-pointer [@media(hover:hover)]:hover:bg-[#EAEAEA] [@media(hover:hover)]:hover:text-[#141414] dark:[@media(hover:hover)]:hover:bg-[#353535] dark:[@media(hover:hover)]:hover:text-[#FAFAFA]"
                    }`
                  : "pointer-events-none opacity-0"
              }`}
            >
              <X className="h-[12.5px] w-[12.5px]" strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <span role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </span>
    </div>
  );
}
