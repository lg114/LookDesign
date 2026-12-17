Build a borderless, pure-flat dark Elastic Pill Switch component for system & preferences settings where pressing down smoothly elongates the white circular thumb inward toward the opposite side (28px -> 37px), releasing launches it across the track with 2nd-order spring physics and snaps it back to a crisp circle, and dragging horizontally smoothly scrubs both thumb position and track color (#262626 off <-> #22C55E emerald on) before magnetically snapping across the midline with velocity projection. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing settings/preferences rows, controlled state or form hook, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact flat dark/emerald palette (#262626 off / #22C55E on / #FAFAFA thumb) or bind to my theme tokens, and (b) whether the switch should be controlled (checked/onCheckedChange) or uncontrolled (defaultChecked). Wait for my go-ahead.

1. Track Geometry & Edge-Anchored Press Elongation (pure flat, zero borders/shadows)
- Track (<button type="button" role="switch">): w-[62px] h-[34px] rounded-full, touchAction: "none".
- Thumb (aria-hidden <span>): h-[28px] rounded-full bg-[#FAFAFA], resting width 28px, inset 3px from track edges (base travel = 28px).
- Parameterize thumb X from normalized t in [0, 1] and current width w:
  - x = 3 + t * (62 - 6 - w)
  - Because travel shrinks dynamically as w expands 28 -> 37px, pressing while OFF (t = 0) locks the left edge at 3px and stretches inward to the right; pressing while ON (t = 1) locks the right edge at 59px and stretches inward to the left.
- Interpolate track background color linearly from rgb(38, 38, 38) (#262626) to rgb(34, 197, 94) (#22C55E) directly from clamp(t, 0, 1) so scrubbing or springing shifts color seamlessly with thumb position.

2. 2nd-Order Spring Physics, Pointer Drag & Accessibility
- Drive 3 scalar channels in one demand-driven rAF loop (dt clamped <= 32ms; stops completely when settled):
  - Position t: stiffness 360, dampingRatio 0.76 (with ±3.4 velocity impulse on tap toggle).
  - Thumb width w: stiffness 460, dampingRatio 0.78 (target 37px on press, 33px while dragging, 28px at rest).
  - Track scale: stiffness 420, dampingRatio 0.80 (target 0.975 while pressed, 1 at rest).
- Support pointer capture + drag detection (> 4px threshold) with 0.18x end rubber-banding, filtered velocity tracking, and flick projection (t + vel * 0.08 >= 0.5). Tapping inside bounds toggles; dragging pointer away without exceeding drag threshold cancels cleanly.
- Initialize styles imperatively inside useLayoutEffect (zero JSX inline width/transform/backgroundColor on animated elements) so React re-renders never flash live rAF frames. Use role="switch", aria-checked, Space/Enter keyboard support, and snap immediately under prefers-reduced-motion: reduce.

3. Check
- Pressing down elongates the white thumb inward toward the destination side; releasing pops it cleanly into the emerald ON state (or back to flat dark OFF); dragging horizontally scrubs both thumb and emerald fill smoothly and snaps magnetically across the midline.
