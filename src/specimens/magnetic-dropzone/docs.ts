import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a borderless, pure-flat dark Magnetic Dropzone component where dragging a file close magnetically pulls the dropzone well inward (scale 1 -> 0.972), brightens its dashed SVG perimeter (#383838 -> #D4D4D4), leans a custom articulated pure-flat SVG folder toward the approaching pointer, and hinges open the folder's front flap while its inner paper sheet peeks up ready to catch the file. Dropping elastically absorbs the file with a crisp folder squash-and-stretch snap, then turns the dropzone's own rounded-[18px] perimeter into a clockwise white Perimeter Orbit progress stroke starting from top-center (0% -> 100%) around a calm unified file card; upon closing the 360deg loop, the perimeter flashes softly emerald (#34D399) and fades out while a 14×14px emerald check badge pops onto the corner of the file icon with zero layout jump. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing file upload API/hook, accepted MIME types/size limits, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to connect to an actual upload handler (onUpload with real progress) or simulate local completion for prototyping, and (b) whether to accept single-file or multi-file drops. Wait for my go-ahead.

1. Pure-Flat Dropzone Well, Articulated Folder & Perimeter Orbit Progress (zero drop shadows or inset highlights)
- Dropzone well (w-[248px] max-w-full, h-[126px], rounded-[18px], bg-[#1B1B1B] -> #232323 when engaged):
  - Inline SVG (viewBox 0 0 248 126, preserveAspectRatio="none", vectorEffect="non-scaling-stroke") layers:
    - Base dashed rect (strokeWidth 1.25, strokeDasharray "5 5", stroke #383838 -> #D4D4D4 on magnetic pull, dimmed to 0.24 opacity while uploading/done).
    - Top-center clockwise solid orbit <path pathLength={100}> (strokeWidth 1.75, strokeLinecap="round", strokeDasharray 100, strokeDashoffset = 100 * (1 - progress)): sweeps pure white (#FAFAFA) from 0% to 100%, then flashes emerald (#34D399) and fades cleanly out on loop closure.
  - Centerpiece articulated SVG folder (54×46): back plate (#313131), inner paper (#DEDEDE lifting -5.2px), and hinged front flap (#444444 -> #545454 armed, pivoting via SVG skewX(-8.5 * m) scale(1, 1 - 0.24 * m) around y=43).
  - Unified uploading -> done file card (zero structure jump!): mounts immediately once upload begins (#212121 -> #252525 on done) with the file's own 30×30px icon badge (subtle pulse while uploading), filename (#F2F2F2), tabular "Uploading · 0–100%" -> "Uploaded · size", spring-popped 14×14px emerald check badge (#22C55E) on the icon's bottom-right corner, and a quiet 24×24px X remove button fading in upon completion.

2. Magnetic Proximity Physics, Perimeter Closure & Accessibility
- Single demand-driven rAF loop drives magnetic pull (k=360 c=26), well inward brace scale (k=380 c=26), folder cursor-lean X/Y (k=280 c=22), elastic swallow squash-and-stretch (folderSX/SY k=460 c=21 with impulse +3.2 / -2.8), draggable chip springs (k=340 c=26), clockwise orbit strokeDashoffset & live percentage text, closure emerald flash fadeout, and done check badge spring pop (k=420 c=20; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative transforms/attributes in useLayoutEffect with zero JSX inline style or Tailwind v4 scale-0 conflicts.
- Native OS drag-and-drop + hidden <input type="file"> click-to-browse + optional draggable mini file chip with pointer capture and live distance-based magnetic falloff.
- Keyboard & a11y: Enter/Space triggers file selection/upload, sr-only role="status" aria-live="polite" announces state changes, and prefers-reduced-motion disables oscillation cleanly.

3. Check
- Dragging a file near the well pulls it inward, opens the folder flap, and leans toward the pointer; dropping snaps the folder shut and sweeps a crisp white Perimeter Orbit clockwise around all 4 rounded corners from top-center; closing the loop flashes emerald, pops the green check onto the file icon, and exposes the quiet X remove button with zero layout shift.`,
  code: `"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Check, FileCode2, FileText, Layers, X } from "lucide-react";

export interface MagneticDropzoneProps {
  /** Optional real file callback invoked when a user drops or selects a file. */
  onFileSelect?: (file: File) => void;
  /** Show the built-in draggable sample file chip above the dropzone for instant testing. */
  showDemoChip?: boolean;
  accept?: string;
  className?: string;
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return \`\${bytes} B\`;
  if (bytes < 1024 * 1024) return \`\${Math.max(1, Math.round(bytes / 1024))} KB\`;
  return \`\${(bytes / (1024 * 1024)).toFixed(1)} MB\`;
}

function mixStrokeColor(magnet: number): string {
  const v = Math.round(56 + clamp(magnet, 0, 1) * 156);
  return \`rgb(\${v}, \${v}, \${v})\`;
}

function mixWellBg(magnet: number): string {
  const v = Math.round(27 + clamp(magnet, 0, 1) * 8);
  return \`rgb(\${v}, \${v}, \${v})\`;
}

function mixOrbitStroke(completeFlash: number): string {
  const t = clamp(completeFlash, 0, 1);
  const r = Math.round(250 + (52 - 250) * t);
  const g = Math.round(250 + (211 - 250) * t);
  const b = Math.round(250 + (153 - 250) * t);
  return \`rgb(\${r}, \${g}, \${b})\`;
}

function SampleFileIcon({ kind }: { kind: DisplayFile["kind"] }) {
  if (kind === "code") {
    return <FileCode2 className="h-[13px] w-[13px] text-[#60A5FA]" strokeWidth={2} aria-hidden="true" />;
  }
  if (kind === "design") {
    return <Layers className="h-[13px] w-[13px] text-[#34D399]" strokeWidth={2} aria-hidden="true" />;
  }
  return <FileText className="h-[13px] w-[13px] text-[#D4D4D4]" strokeWidth={2} aria-hidden="true" />;
}

export function MagneticDropzone({
  onFileSelect,
  showDemoChip = true,
  accept,
  className = "",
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

  const [reducedMotion, setReducedMotion] = useState(false);
  const [phase, setPhase] = useState<DropPhase>("idle");
  const [sampleIdx, setSampleIdx] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<DisplayFile>(SAMPLE_FILES[0]);
  const [isArmed, setIsArmed] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");

  const reducedRef = useRef(reducedMotion);
  const phaseRef = useRef<DropPhase>(phase);
  const sampleIdxRef = useRef(sampleIdx);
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
    chipOpacity: 1,
    chipOpacityVel: 0,
    targetChipOpacity: 1,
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
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    sampleIdxRef.current = sampleIdx;
  }, [sampleIdx]);

  const paintAll = useCallback(() => {
    const a = animRef.current;
    const m = clamp(a.magnet, 0, 1.1);

    if (wellRef.current) {
      wellRef.current.style.transform = \`scale(\${a.wellScale.toFixed(4)})\`;
      wellRef.current.style.backgroundColor = mixWellBg(m);
    }

    if (wellBorderRef.current) {
      wellBorderRef.current.setAttribute("stroke", mixStrokeColor(m));
      const dimDashed = phaseRef.current === "uploading" || phaseRef.current === "done";
      wellBorderRef.current.setAttribute("stroke-opacity", dimDashed ? "0.24" : "1");
    }

    if (orbitPathRef.current) {
      const p = clamp(a.uploadProgress, 0, 1);
      const offset = 100 * (1 - p);
      orbitPathRef.current.setAttribute("stroke-dashoffset", offset.toFixed(3));
      orbitPathRef.current.setAttribute("stroke", mixOrbitStroke(a.orbitFlash));
      const op = p > 0.002 ? clamp(a.orbitOpacity, 0, 1) : 0;
      orbitPathRef.current.setAttribute("stroke-opacity", op.toFixed(3));
    }

    if (folderWrapRef.current) {
      folderWrapRef.current.style.transform = \`translate3d(\${a.leanX.toFixed(2)}px, \${a.leanY.toFixed(2)}px, 0) scale(\${a.folderSX.toFixed(4)}, \${a.folderSY.toFixed(4)})\`;
    }

    if (folderPaperRef.current) {
      const paperLift = -clamp(m, 0, 1.1) * 5.2;
      folderPaperRef.current.setAttribute("transform", \`translate(0 \${paperLift.toFixed(2)})\`);
    }

    if (folderFlapRef.current) {
      const sy = 1 - clamp(m, 0, 1.1) * 0.24;
      const skew = -clamp(m, 0, 1.1) * 8.5;
      folderFlapRef.current.setAttribute(
        "transform",
        \`translate(0 43) skewX(\${skew.toFixed(2)}) scale(1 \${sy.toFixed(4)}) translate(0 -43)\`
      );
    }

    if (chipRef.current) {
      chipRef.current.style.transform = \`translate3d(\${a.chipX.toFixed(2)}px, \${a.chipY.toFixed(2)}px, 0) scale(\${a.chipScale.toFixed(4)}) rotate(\${a.chipRotate.toFixed(2)}deg)\`;
      chipRef.current.style.opacity = clamp(a.chipOpacity, 0, 1).toFixed(3);
    }

    if (pctTextRef.current && phaseRef.current === "uploading") {
      pctTextRef.current.textContent = \`Uploading · \${Math.round(clamp(a.uploadProgress, 0, 1) * 100)}%\`;
    }

    if (checkBadgeRef.current) {
      checkBadgeRef.current.style.transform = \`scale(\${Math.max(0, a.checkScale).toFixed(4)})\`;
    }
  }, []);

  const kickLoop = useCallback(() => {
    const a = animRef.current;
    if (a.rafId !== 0) return;
    a.lastTime = 0;

    const tick = (now: number) => {
      const dt = a.lastTime === 0 ? 1 / 60 : Math.min((now - a.lastTime) / 1000, 0.032);
      a.lastTime = now;

      let anyMoving = false;

      if (phaseRef.current === "uploading") {
        const duration = reducedRef.current ? 320 : 1040;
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
          a.checkScale = reducedRef.current ? 1 : 0.42;
          a.checkScaleVel = reducedRef.current ? 0 : 7.8;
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

      if (reducedRef.current) {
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
        paintAll();

        if (!anyMoving) {
          a.rafId = 0;
          return;
        }
        a.rafId = window.requestAnimationFrame(tick);
        return;
      }

      const mg = stepSpring(a.magnet, a.magnetVel, a.targetMagnet, 360, 26, dt);
      a.magnet = mg[0];
      a.magnetVel = mg[1];

      const ws = stepSpring(a.wellScale, a.wellScaleVel, a.targetWellScale, 380, 26, dt);
      a.wellScale = ws[0];
      a.wellScaleVel = ws[1];

      const lx = stepSpring(a.leanX, a.leanXVel, a.targetLeanX, 280, 22, dt);
      a.leanX = lx[0];
      a.leanXVel = lx[1];

      const ly = stepSpring(a.leanY, a.leanYVel, a.targetLeanY, 280, 22, dt);
      a.leanY = ly[0];
      a.leanYVel = ly[1];

      const fsx = stepSpring(a.folderSX, a.folderSXVel, 1, 460, 21, dt);
      a.folderSX = fsx[0];
      a.folderSXVel = fsx[1];

      const fsy = stepSpring(a.folderSY, a.folderSYVel, 1, 460, 21, dt);
      a.folderSY = fsy[0];
      a.folderSYVel = fsy[1];

      if (!a.chipDragging) {
        const cx = stepSpring(a.chipX, a.chipXVel, a.targetChipX, 340, 26, dt);
        a.chipX = cx[0];
        a.chipXVel = cx[1];

        const cy = stepSpring(a.chipY, a.chipYVel, a.targetChipY, 340, 26, dt);
        a.chipY = cy[0];
        a.chipYVel = cy[1];
      }

      const cs = stepSpring(a.chipScale, a.chipScaleVel, a.targetChipScale, 380, 26, dt);
      a.chipScale = cs[0];
      a.chipScaleVel = cs[1];

      const cr = stepSpring(a.chipRotate, a.chipRotateVel, a.targetChipRotate, 340, 24, dt);
      a.chipRotate = cr[0];
      a.chipRotateVel = cr[1];

      const co = stepSpring(a.chipOpacity, a.chipOpacityVel, a.targetChipOpacity, 360, 28, dt);
      a.chipOpacity = co[0];
      a.chipOpacityVel = co[1];

      const chk = stepSpring(a.checkScale, a.checkScaleVel, a.targetCheckScale, 420, 20, dt);
      a.checkScale = chk[0];
      a.checkScaleVel = chk[1];

      paintAll();

      const settled =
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

      if (!anyMoving && settled) {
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
      if (absorbTimerRef.current !== null) {
        window.clearTimeout(absorbTimerRef.current);
        absorbTimerRef.current = null;
      }
      if (a.rafId !== 0) {
        window.cancelAnimationFrame(a.rafId);
        a.rafId = 0;
      }
    };
  }, []);

  const resetToIdle = useCallback(() => {
    if (absorbTimerRef.current !== null) {
      window.clearTimeout(absorbTimerRef.current);
      absorbTimerRef.current = null;
    }
    setIsArmed(false);
    const nextIdx = (sampleIdxRef.current + 1) % SAMPLE_FILES.length;
    sampleIdxRef.current = nextIdx;
    setSampleIdx(nextIdx);

    const a = animRef.current;
    a.chipDragging = false;
    a.targetMagnet = 0;
    a.targetWellScale = 1;
    a.targetLeanX = 0;
    a.targetLeanY = 0;
    a.chipX = 0;
    a.targetChipX = 0;
    a.chipY = reducedRef.current ? 0 : -12;
    a.targetChipY = 0;
    a.chipScale = reducedRef.current ? 1 : 0.88;
    a.targetChipScale = 1;
    a.chipRotate = 0;
    a.targetChipRotate = 0;
    a.chipOpacity = reducedRef.current ? 1 : 0;
    a.targetChipOpacity = 1;
    a.uploadProgress = 0;
    a.orbitOpacity = 0;
    a.orbitFlash = 0;
    a.orbitClosing = false;
    a.checkScale = 0;
    a.targetCheckScale = 0;

    setPhase("idle");
    phaseRef.current = "idle";
    setLiveStatus("Ready for another file");
    kickLoop();
  }, [kickLoop]);

  const commitUpload = useCallback(
    (display: DisplayFile, nativeFile?: File) => {
      if (absorbTimerRef.current !== null) {
        window.clearTimeout(absorbTimerRef.current);
        absorbTimerRef.current = null;
      }

      if (nativeFile) onFileSelect?.(nativeFile);
      setUploadedFile(display);
      setIsArmed(false);
      setPhase("absorbing");
      phaseRef.current = "absorbing";
      setLiveStatus(\`Uploading \${display.name}\`);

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
        reducedRef.current ? 50 : 250
      );
    },
    [kickLoop, onFileSelect]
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
      commitUpload(display, file);
    },
    [commitUpload]
  );

  const handleChipPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (phaseRef.current !== "idle") return;
      if (e.pointerType === "mouse" && e.button !== 0) return;

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer events
      }

      const a = animRef.current;
      a.chipDragging = true;
      a.targetChipScale = reducedRef.current ? 1 : 1.06;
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
    [kickLoop]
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
      } catch {
        // Ignore
      }
      d.active = false;
      d.pointerId = -1;

      const a = animRef.current;
      a.chipDragging = false;

      if (!cancelled && d.overZone && phaseRef.current === "idle") {
        commitUpload(SAMPLE_FILES[sampleIdxRef.current % SAMPLE_FILES.length]);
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

  const currentSample = SAMPLE_FILES[sampleIdx % SAMPLE_FILES.length];
  const isIdle = phase === "idle";
  const isUploading = phase === "uploading";
  const isDone = phase === "done";
  const showFileCard = isUploading || isDone;

  return (
    <div className={\`relative flex w-[248px] max-w-full flex-col items-center select-none \${className}\`}>
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) ingestNativeFile(picked);
          e.target.value = "";
        }}
      />

      {showDemoChip ? (
        <div className="relative z-20 mb-[10px] flex h-[30px] items-center justify-center">
          <div
            ref={chipRef}
            role="button"
            tabIndex={isIdle ? 0 : -1}
            aria-hidden={!isIdle || undefined}
            aria-label={\`Drag \${currentSample.name} into dropzone or press Enter to upload\`}
            onPointerDown={handleChipPointerDown}
            onPointerMove={handleChipPointerMove}
            onPointerUp={(e) => endChipDrag(e, false)}
            onPointerCancel={(e) => endChipDrag(e, true)}
            onKeyDown={(e) => {
              if (!isIdle) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                commitUpload(currentSample);
              }
            }}
            className={\`inline-flex h-[30px] items-center gap-[6px] rounded-[10px] bg-[#262626] px-[10px] text-[11.5px] font-medium tracking-[-0.01em] text-[#EAEAEA] transition-colors duration-150 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
              isIdle
                ? "cursor-grab touch-none active:cursor-grabbing [@media(hover:hover)]:hover:bg-[#303030]"
                : "pointer-events-none"
            }\`}
          >
            <SampleFileIcon kind={currentSample.kind} />
            <span>{currentSample.name}</span>
          </div>
        </div>
      ) : null}

      <div
        ref={wellRef}
        role="button"
        tabIndex={isIdle ? 0 : -1}
        aria-label="Drop file or click to browse"
        onDragOver={(e) => {
          if (phaseRef.current !== "idle") return;
          e.preventDefault();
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
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsArmed(false);
          const a = animRef.current;
          a.targetMagnet = 0;
          a.targetWellScale = 1;
          a.targetLeanX = 0;
          a.targetLeanY = 0;
          kickLoop();
        }}
        onDrop={(e) => {
          if (phaseRef.current !== "idle") return;
          e.preventDefault();
          const dropped = e.dataTransfer?.files?.[0];
          if (dropped) ingestNativeFile(dropped);
          else commitUpload(currentSample);
        }}
        onClick={() => {
          if (!isIdle) return;
          fileInputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (!isIdle) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={\`relative flex h-[126px] w-full flex-col items-center justify-center overflow-hidden rounded-[18px] bg-[#1B1B1B] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 \${
          isIdle ? "cursor-pointer" : ""
        }\`}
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
            stroke="#383838"
            strokeWidth="1.25"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            ref={orbitPathRef}
            d={ORBIT_PATH}
            pathLength={100}
            fill="none"
            stroke="#FAFAFA"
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
          className={\`flex flex-col items-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
            showFileCard
              ? "pointer-events-none scale-90 opacity-0"
              : "scale-100 opacity-100"
          }\`}
        >
          <div ref={folderWrapRef} className="will-change-transform">
            <svg width="54" height="46" viewBox="0 0 54 46" fill="none" aria-hidden="true" className="overflow-visible">
              <path
                d="M4 11C4 8.23858 6.23858 6 9 6H19.5C21.1 6 22.5 6.8 23.4 8.1L25 10.4C25.6 11.2 26.5 11.7 27.5 11.7H45C47.7614 11.7 50 13.9386 50 16.7V38C50 40.7614 47.7614 43 45 43H9C6.23858 43 4 40.7614 4 38V11Z"
                fill="#313131"
              />
              <rect ref={folderPaperRef} x="11" y="14" width="32" height="22" rx="4" fill="#DEDEDE" />
              <g ref={folderFlapRef}>
                <rect x="4" y="17" width="46" height="26" rx="6" fill={isArmed ? "#545454" : "#444444"} />
              </g>
            </svg>
          </div>
          <span
            className={\`mt-[8px] text-[11.5px] font-medium tracking-[-0.01em] transition-colors duration-150 \${
              isArmed ? "text-[#F2F2F2]" : "text-[#8E8E8E]"
            }\`}
          >
            {isArmed ? "Release to drop" : "Drop file or click"}
          </span>
        </div>

        <div
          aria-hidden={!showFileCard}
          className={\`absolute inset-0 flex items-center justify-center px-4 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none \${
            showFileCard ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
          }\`}
        >
          <div
            className={\`flex w-full items-center gap-[10px] rounded-[13px] py-[8px] pr-[8px] pl-[10px] transition-colors duration-250 motion-reduce:transition-none \${
              isDone ? "bg-[#252525]" : "bg-[#212121]"
            }\`}
          >
            <span
              className={\`relative inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-[#303030] \${
                isUploading ? "animate-pulse motion-reduce:animate-none" : ""
              }\`}
            >
              <SampleFileIcon kind={uploadedFile.kind} />
              <span
                ref={checkBadgeRef}
                aria-hidden="true"
                className="absolute -right-[3px] -bottom-[3px] inline-flex h-[14px] w-[14px] items-center justify-center rounded-full bg-[#22C55E] text-[#111111] ring-2 ring-[#252525] will-change-transform"
              >
                <Check className="h-[8.5px] w-[8.5px]" strokeWidth={3.2} />
              </span>
            </span>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] leading-[1.3] font-medium tracking-[-0.01em] text-[#F2F2F2]">
                {uploadedFile.name}
              </div>
              <div className="mt-[1px] text-[10.5px] leading-[1.2] tabular-nums text-[#919191]">
                {isDone ? (
                  <span>Uploaded · {uploadedFile.size}</span>
                ) : (
                  <span ref={pctTextRef}>Uploading · 0%</span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={!isDone}
              tabIndex={isDone ? 0 : -1}
              aria-label="Remove uploaded file"
              onClick={(e) => {
                e.stopPropagation();
                resetToIdle();
              }}
              className={\`inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full text-[#8C8C8C] transition-[opacity,background-color,color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 motion-reduce:transition-none \${
                isDone
                  ? "cursor-pointer opacity-100 [@media(hover:hover)]:hover:bg-[#353535] [@media(hover:hover)]:hover:text-[#FAFAFA]"
                  : "pointer-events-none opacity-0"
              }\`}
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
`,
};
