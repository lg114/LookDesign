Build a Spring Tab Pill (`react` only; no CSS): borderless segmented control with 2nd-order spring indicator, velocity stretch, opaque `clip-path` text masking, in-place ghost hover, press squeeze, and coupled track inertia.

0. Setup
- Inspect stack (framework, CSS, tabs/tokens, reduced-motion); confirm neutral Light/Dark vs custom tokens, controlled vs uncontrolled, tab labels & panel linkage.

1. Visuals & Tokens (monochrome `R=G=B`, borderless/shadowless, 2D transforms)
- Shell (`rounded-full p-[4px]`): Light `#EAEAEA`; Dark flat `#0C0C0C`. Inner `relative isolate flex items-center` with 3 layers:
  - L1 Ghost (`z-0`, `black/[0.055]`/`white/[0.045]`): ignore touch; first entry snaps `(left,width)` (`transition:none`+`offsetWidth`) then fades `160ms`; glides `220ms cubic-bezier(0.22,1,0.36,1)` (`opacity:0` on active); fades in place on leave.
  - L2 Buttons: `h-[38px] px-[clamp(10px,3.5vw,15px)]` (`13.5px font-medium tracking-[-0.015em]`), ink `black/[0.56→0.84]`/`white/[0.52→0.78]`; label `scale-[0.97]` pressed; `z-30` `group-focus-visible/tab:outline-2 outline-offset-2` ring stays above L3. SSR fallback styles active tab directly.
  - L3 Capsule (`z-20`, `aria-hidden`, `#141414`/`#FAFAFA` ink): opaque `#FFF`(`#F6F6F6` pressed) / `#282828`(`#303030` pressed), `clip-path: inset(pressY rightInset pressY lx round 999px)`.

2. Physics & Behavior (demand rAF `dt<=32ms`, 0% idle)
- Measure `offsetLeft`/`offsetWidth`/`track.offsetWidth` in `useLayoutEffect`, `ResizeObserver` (`>0`), `fonts.ready`.
- Springs: pill X/W (`k=460,ζ=0.80`), shell (`k=380,ζ=0.82`), press (`k=520,ζ=0.86`).
- Stretch `min(15,|xVel|*0.0085)` (60% trail/40% lead, clamped `[0,trackW]`); press insets `2px` X/`1.5px` Y; switch adds `shellVel+=sign(dx)*min(30,|dx|*0.19)`.
- Clear press on button/shell/window `pointerup`/`pointercancel`/`blur`. WAI-ARIA `radiogroup`/`radio`, roving `tabIndex`, wrapping Arrows+`Home`/`End`; reduced motion snaps.

3. Verify
- Ghost fades in place; press never sticks; focus ring above capsule; hops stretch cleanly without glyph distortion; snaps on reduced motion.
