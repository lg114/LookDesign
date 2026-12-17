Build a smooth Word Roll typography component with an anchored static sentence phrase, a vertically feathered roller window, a physics-based spring roll transition (vertical overshoot on transform separated from monotonic opacity fade), and a dynamically measured adaptive width slot so surrounding words and punctuation glide seamlessly instead of snapping. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, font setup, existing hero/headline or badge copy, reduced-motion hooks) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) where to place the Word Roll and what prefix/words/suffix copy to display, and (b) whether it should auto-cycle, advance on click, or both. Wait for my go-ahead.

1. Anchored Typography & Smooth Adaptive Width Slot
- Render prefix, rolling slot, and suffix inside a single flex row (inline-flex items-center whitespace-nowrap) so text metrics align on one crisp shared baseline despite overflow-hidden on the roller slot:
  - Static prefix/suffix: muted ink (e.g. text-[#858585] font-normal) so the rolling keyword pops clearly in crisp foreground ink (text-[#FAFAFA] font-medium).
- Pre-measure every candidate word using invisible mirror spans inside the exact font/size context via useLayoutEffect, ResizeObserver, and document.fonts?.ready, adding a +0.5px rounding margin (Math.ceil(rect.width + 0.5)) so overflow-hidden never clips final glyph curves.
- Transition the slot wrapper width smoothly over 380ms cubic-bezier(0.22, 1, 0.36, 1) (critical damping — no negative overshoot that could temporarily crop shrinking words).

2. Masked Vertical Spring Roll (Separated Transform & Opacity Curves)
- Give the roller window h-[1.9em] with overflow-hidden and vertical edge feathering (mask-image: linear-gradient(to bottom, transparent 0%, #000 16%, #000 84%, transparent 100%)). Keep the outer focusable <button> unmasked so :focus-visible outlines are never clipped by mask-image.
- Mount only two spans during transition (exiting word absolute inset-0, incoming word relative h-full):
  - Incoming word transform: translate3d(0, 88%, 0) scale(0.96) -> translate3d(0, 0, 0) scale(1) over 440ms using a multi-stop CSS linear() spring easing (peak 1.052 subtle overshoot, preceded by cubic-bezier(0.22, 1, 0.36, 1) fallback).
  - Incoming word opacity & blur (separate non-overshooting animation!): opacity 0 -> 1 and blur(2px) -> 0px over 240ms cubic-bezier(0.22, 1, 0.36, 1) so opacity never overshoots or flickers.
  - Exiting word: translate3d(0, 0, 0) -> translate3d(0, -88%, 0) scale(0.96), opacity 1 -> 0, blur 2px over 290ms cubic-bezier(0.32, 0, 0.2, 1), unmounted after 420ms.

3. Interactive Control & Reduced Motion
- Advance automatically on an optional interval (pausing when document.hidden) and advance immediately on click with a gentle active:scale-[0.985] tap press; announce manual clicks via a dedicated sr-only role="status" aria-live="polite" node (without narrating automatic interval ticks).
- Under prefers-reduced-motion: reduce, disable keyframe animations and width transitions and skip timed auto-rolling while allowing direct click switches in place.

4. Check
- Rolling from short to long words ("fluid" -> "effortless") smoothly glides the trailing punctuation with zero layout snap or letter clipping; fast repeated clicks stay cleanly aligned inside the feathered slot.
