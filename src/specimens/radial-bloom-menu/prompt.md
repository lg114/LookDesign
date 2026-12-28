Build a Hold-to-Bloom Radial Menu (`react` only; zero external CSS/icons): quiet `44×44px` circular orb (or press-and-hold anywhere on stage) that blooms a 4-wedge rounded annular ring around the pointer; sliding magnetically pops the aimed wedge outward with inverted contrast and an orbiting rim arc that leans slightly toward the pointer before snapping across sectors, and releasing fires a commit pulse ring + directional momentum into a cross-fading `✓` pill.

0. Setup
- Inspect stack (framework, Tailwind/CSS, action callbacks, reduced-motion); confirm custom 4 `items` vs defaults (`Pin` Top, `Share` Right, `Archive` Bottom, `Copy` Left) and hold-drag-release + quick-tap toggle (recommended) vs click-only.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Center Orb (`h-[44px] w-[44px] rounded-full`, morphs width via rAF): Light `#FFF ring-1 ring-black/[0.08] shadow-[0_3px_12px_-3px_rgba(0,0,0,0.09)]`; Dark flat `#222222` (hover `#2A2A2A`, `#242424` confirmed, zero ring/shadow). Idle `+` (`15px`, hover `rotate-90 scale-108`) cross-fades (`200ms cubic-bezier(0.22,1,0.36,1)`) into stroke-drawn emerald check (`#16A34A`/`#4ADE80`, `dasharray=16`, `240ms`) + label (`13px`) for `1250ms`.
- Radial Ring (`192×192px` SVG, clamped `86px` from stage edges, `ResizeObserver` `>0`): 4 tangent-filleted annular sectors (`R_IN=30, R_OUT=74`, `±42.5°`, corner radii `7/5px`) around `(-90°, 0°, 90°, 180°)`.
  - Idle wedges: Light `#FFF stroke-black/[0.07]` (`#F4F4F4` dimmed), Dark flat `#242424` (`#1D1D1D` dimmed, zero stroke). Active wedge flips inverted (`#141414`/`#FFF` Light, `#FAFAFA`/`#141414` Dark).
  - Outer indicator arc (`R=80`, `±24°`, `2.2px` round cap), dashed `18px` dead-zone cancel ring (`op 0.16`, fades when aimed), damped joystick tether, popping `11px` center label, and stage-level concentric commit pulse (`R 70→88`, `op 0.28→0`).

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): `bloom` (`420/0.72`, `scale 0.44→1`, `twist -10°→0°`), 4 `wedges` (`460/0.68`, radial pop `+7px`, `scale 1.032`, detent kick `v+=3.2` on crossing), `arcAngle` (`400/0.78`, shortest ±180° path blending 82% sector + 18% raw pointer angle), `arcVis` (`440/0.82`), `tether` (`520/0.80`), `orbW` (`420/0.78`), `orbX/Y` (`460/0.68`, directional swipe recoil `p=5u, v=48u`), `orbS` (`540/0.62`), `hubPop` (`560/0.68`, `0.88→1`), `pulse` (`260/0.82`).
- Gestures & A11y: `touch-none` + `setPointerCapture`; hold-drag-release commits (dead-zone cancels); quick tap (`<260ms`, `<7px`) on orb latches hover-click. `aria-haspopup="menu"`, `aria-expanded`, `menu`/`menuitem`, `Enter`/`Space`, `ArrowUp`/`Right`/`Down`/`Left`, `Escape`, `sr-only role="status"`; reduced motion snaps.

3. Verify
- Hold anywhere blooms clamped; dragging leans & detent-snaps active wedge + orbiting arc; releasing fires concentric pulse + directional recoil into stroke-drawn `✓` pill then retracts cleanly; dead-zone cancels; Light & Dark clean at 0% idle CPU.
