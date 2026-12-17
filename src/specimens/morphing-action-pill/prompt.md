Build a Dynamic Island–style Morphing Action Pill button whose single continuous container fluidly morphs its width, scale, and tonal surface across async submission states (Idle CTA pill -> 44×44px orbital loading circle -> SVG stroke-draw Success or damped shake Error -> Idle) using demand-driven 2nd-order spring physics in requestAnimationFrame. All UI icons use lucide-react (ArrowUpRight, X) plus an inline SVG orbital spinner and animated Check stroke path. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing submit/mutation CTA buttons, async handlers) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which action button should adopt this morphing lifecycle and its labels (default "Deploy" / "Deployed" / "Failed"), and (b) whether to drive it declaratively via a status prop or wrap an async onAction handler. Wait for my go-ahead.

1. Continuous 2nd-Order Spring Container (single button, zero text-wrap flicker)
- Keep one <button type="button" className="relative inline-flex h-[44px] w-[120px] items-center justify-center overflow-hidden rounded-full">. Initialize width and transform imperatively via useLayoutEffect (with zero JSX inline width style) so state re-renders never flash live rAF spring widths back to static values.
- Drive button width and scale inside a demand-driven rAF loop (2nd-order damped spring integrating dt clamped <= 32ms; cancels cleanly when settled):
  - Width spring: stiffness 340, dampingRatio 0.74 targeting idle (120px) <-> loading circle (44px) <-> success (132px) <-> error (116px).
  - Scale spring: stiffness 420, dampingRatio 0.66 targeting 0.94 on pointer press in idle, with micro velocity kicks on state transitions (-0.65 into loading contraction, +1.15 bloom out to success/error).
  - Error state applies a crisp decaying horizontal shake (translateX) while holding width settled.
- Layer each phase inside pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap overlays so inner text never wraps or clips while container width contracts through 70px:
  - Outgoing overlay exits faster (130ms, scale(0.84) + 2px blur-fade) before container walls narrow; incoming overlay enters with 75–85ms delay (220ms cubic-bezier(0.22, 1, 0.36, 1)) once pill nears target width.

2. Pure-Flat Surface Hierarchy & SVG Details (zero borders or inset highlights)
- Idle: crisp high-contrast primary pill (bg-[#FAFAFA] text-[#141414], hover #EAEAEA) with label + ArrowUpRight.
- Loading: recedes smoothly into a 44×44px flat dark tonal circle (bg-[#232323]) with a 18×18 spinning white orbital SVG arc over a faint 16% white track.
- Success: flat dark emerald tonal pill (bg-[#183224] text-[#E6FAEE]) framing an inline SVG checkmark whose stroke draws in (strokeDasharray 18, strokeDashoffset 18 -> 0 over 280ms).
- Error (optional status="error"): flat dark crimson tonal pill (bg-[#32191D] text-[#FEE2E2]) with X icon.

3. Accessibility & Reduced Motion
- Reflect aria-busy={status === "loading"} and announce status updates via a visually hidden role="status" aria-live="polite" region.
- Respect prefers-reduced-motion: reduce by jumping widths immediately without oscillation, disabling orbital rotation, shake, and stroke draw delays.

4. Check
- Clicking the pill compresses it cleanly into a 44px spinning circle with zero text wrap, springs open smoothly to the emerald checkmark pill (or shakes cleanly on error), and returns smoothly to idle.
