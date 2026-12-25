Borderless Spotlight Text Reveal headline (React only; zero external CSS): radial CSS mask overlay tracks pointers with critically-damped springs, rests upper-left, sweeps diagonally on click/keyboard.

## 0. Setup
Inspect stack, display font family, reduced-motion hooks. Confirm theme, display lines (`["Hello", "world."]`) & size, and upper-left rest glow (recommended) vs. fade-out on leave.

## 1. Visuals & Tokens
- **Typography**: borderless `<button type="button">` (`px-3 py-2 rounded-[12px] text-[42px] leading-[1.06] font-semibold tracking-[-0.035em]`). Base: L `#C8C8C8`, D `#4A4A4A`. Stacked `aria-hidden pointer-events-none` overlay (`absolute inset-0`): L `#141414`, D `#FAFAFA`.
- **Mask ownership**: keep only `maskRepeat`/`WebkitMaskRepeat: "no-repeat"` in JSX; drive `maskImage`/`webkitMaskImage` imperatively in `useLayoutEffect` + rAF: `radial-gradient(circle <r>px at <x>px <y>px, rgba(0,0,0,1) 0%, rgba(0,0,0,0.92) 34%, rgba(0,0,0,0.32) 66%, transparent 100%)`.
- **Radii & rest**: rest 92px at (28%, 34%), hover 108px, sweep (hoverRadius+6)*(0.85+0.15*sin(u*PI)).

## 2. Physics & Behavior
- **Springs** (1 rAF, dt<=32ms, 0% idle CPU): (x,y) k=220 zeta=0.92; r k=180 zeta=0.92; settles <0.25px & <0.8px/s.
- **Layout & visibility**: cache size via `ResizeObserver` (`borderBoxSize[0]` / `offsetWidth`, ignoring <=0) for zero per-frame reflow. Pause rAF on `document.hidden`/`visibilitychange` and shift `sweepStart` by hidden duration.
- **Sweep & A11y**: click/tap/Enter/Space runs 860ms cubic S-curve (x -12%->112%, y 26%->74%); `aria-label` reads lines once; `prefers-reduced-motion` sets `maskImage: "none"` and static opacity 0.94.

## 3. Verify
Resting glow is legible with zero jump; pointer glides without reflow; click/Enter sweeps cleanly; hidden tabs pause rAF without jumps.
