Build a standalone borderless FAQ Disclosure Accordion component made of stacked dark-gray rounded cards where each card expands smoothly to its intrinsic content height via an interruptible 2nd-order spring (zero hardcoded max-height), while its right-hand circular toggle morphs calmly from a muted dark "+" into a soft tonal "×" via a single 45° detent rotation. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing accordion/disclosure primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#1D1D1D idle / #222222 hover / #252525 open with soft #363636 circular toggle) or bind to my existing theme tokens, (b) whether multiple items can stay open simultaneously (recommended for long FAQs, exclusive=false) or enforce single-open exclusivity (exclusive=true), and (c) the question/answer items to render. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Stack container: flex flex-col gap-[8px], max-w-full (w-[276px] in compact card showcase; full-width in FAQ sections).
- Each card: overflow-hidden rounded-[14px], zero 1px border strokes, zero drop shadows:
  - Closed idle: #1D1D1D
  - Closed desktop non-touch hover: #222222
  - Open surface: #252525
- Trigger button: flex w-full items-center justify-between gap-3 px-[15px] py-[12px] text-left, focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/40.
  - Title text: 13px font-medium leading-[1.35] tracking-[-0.015em], #D8D8D8 idle → #FAFAFA open/hover.
  - Right circular toggle badge (24×24px, rounded-full, shrink-0):
    - Closed idle: #2A2A2A circle + #9A9A9A "+" icon.
    - Closed hover: #323232 circle + #E8E8E8 "+" icon + subtle scale(1.04); active press squeezes to scale(0.9).
    - Open: restrained tonal #363636 circle + #F0F0F0 "×" icon.
    - Single orthogonal "+" icon (13×13, strokeWidth 2.1) rotates 0deg → 45deg with cubic-bezier(0.34, 1.45, 0.64, 1) over 280ms rather than swapping icons.
- Body copy: 12px leading-[1.52] text-[#9A9A9A] with right inset (pr-[44px]) aligned clear of the circular badge:
  - Opening: opacity 0 → 1 (220ms delay 45ms) & translateY -4px → 0 (260ms delay 35ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Closing: fast exit (110ms opacity, 130ms transform, 0ms delay) so text clears cleanly before the panel closes.

2. Interruptible 2nd-Order Spring Height Engine (React 19 StrictMode-Safe)
- Drive each panel wrapper's height via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 380 and damping = 2 * sqrt(380) * 0.88 (~34.3).
- Measure real intrinsic height dynamically from the inner content wrapper's offsetHeight; release height to "auto" once settled open (for responsive reflow) and snap to "0px" once settled closed.
- Omit height from the panel's JSX inline style and initialize panelEl.style.height ("auto" or "0px") plus spring state imperatively in useLayoutEffect (paired with static initial h-auto/h-0 utility classes) so React re-renders never conflict with live rAF heights.
- Track the last synced open state in a ref (never a fragile hasMountedRef boolean) so React 19 StrictMode double-mounts never trigger spurious spring runs; sync prefers-reduced-motion inside useEffect (never mutating refs during render) and snap immediately to target heights whenever reduced motion turns on.

3. Accessibility, WAI-ARIA Keyboard Navigation & Pointer Safety
- Follow the WAI-ARIA Accordion pattern: native <button type="button" aria-expanded aria-controls> triggers with a trigger ref array supporting ArrowDown / ArrowUp (wrapping across headers), Home, and End to move focus between triggers without changing expanded state, while Space and Enter toggle expansion.
- Mark each panel container with role="region" and aria-labelledby={triggerId}, plus inert and aria-hidden on collapsed panels so hidden links/content stay out of tab order and assistive tech while keeping DOM height measurable.
- Clear pressed state on pointerleave (including touch), blur, and window-level pointerup / pointercancel / blur listeners while pressed so touch drag-off never leaves press scale stuck.

4. Check
- Clicking any card smoothly springs its height open while rotating "+" 45° into the white "×" circle; rapid clicks mid-animation reverse cleanly with preserved velocity and zero 1-frame snap; ArrowUp/ArrowDown/Home/End move focus across triggers without toggling panels; panels expose role="region" and collapsed panels stay inert to Tab focus; dragging a touch press off a trigger clears pressed scale; React StrictMode double-mount stays quiet; prefers-reduced-motion snaps cleanly with zero animation.
