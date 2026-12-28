Build a Hold-to-Bloom Radial Menu (`react` only; zero external CSS/icons): quiet `44×44px` circular orb (or press-and-hold anywhere on stage) that blooms a 4-wedge rounded annular ring around the pointer; sliding toward a direction magnetically pops that wedge outward with inverted contrast and an orbiting rim arc, and releasing commits into a morphing `✓` confirmation pill.

0. Setup
- Inspect stack (framework, Tailwind/CSS, action callbacks, reduced-motion); confirm custom 4 `items` vs defaults (`Pin` Top, `Share` Right, `Archive` Bottom, `Copy` Left) and hold-drag-release + quick-tap toggle (recommended) vs click-only.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Center Orb (`h-[44px] rounded-full`, morphs to fitted confirmation pill): Light `#FFF ring-1 ring-black/[0.08] shadow-[0_3px_12px_-3px_rgba(0,0,0,0.09)]`; Dark flat `#222222` (hover `#2A2A2A`, `#242424` confirmed, zero ring/shadow). Center `+` (`15px`) swaps to emerald check (`#16A34A`/`#4ADE80`) + confirmed label (`13px`) for `1250ms`.
- Radial Ring (`184×184px` SVG, clamped `84px` from stage edges): 4 tangent-filleted annular sectors (`R_IN=30, R_OUT=74`, `±42.5°`, corner radii `7/5px`) around `(-90°, 0°, 90°, 180°)`.
  - Idle wedges: Light `#FFF stroke-black/[0.07]` (`#F4F4F4` dimmed), Dark flat `#242424` (`#1D1D1D` dimmed, zero stroke).
  - Active wedge: high-contrast inverted fill `#141414`/`#FFF` (Light) or `#FAFAFA`/`#141414` (Dark).
  - Outer indicator arc (`R=80`, `±24°`, `2.2px` round cap); center hub (`60px`) shows damped joystick tether + dot inside `18px` dead-zone, swapping to crisp `11px` active label outside dead-zone.

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): `bloom` (`420/0.72` → `scale 0.42→1`, `twist -10°→0°`), 4 `wedges` (`460/0.70` → radial pop `+7px`, `scale 1.03`), `arcAngle` (`380/0.78`, shortest ±180° path), `arcVis` (`440/0.82`), `tether` (`520/0.80`, clamped `17px`), `orbW` (`420/0.78`, hidden probe width), `orbS` (`540/0.62`, commit pulse `0.92, v=3.2`).
- Gestures & A11y: `touch-none` + `setPointerCapture`; hold-drag-release commits active wedge (dead-zone cancels); quick tap (`<260ms`, `<7px`) on orb latches open for hover-click. `aria-haspopup="menu"`, `aria-expanded`, `menu`/`menuitem`, `Enter`/`Space` open & commit, `ArrowUp`/`Right`/`Down`/`Left` aim cardinal sectors, `Escape` cancels; `sr-only role="status"`; reduced motion snaps.

3. Verify
- Hold anywhere blooms cleanly clamped inside stage; dragging pops active wedge + orbits outer arc smoothly across ±180°; releasing commits to emerald `✓` pill then retracts to `44px` orb; dead-zone cancels; Light & Dark clean at 0% idle CPU.
