Build a borderless, pure-flat dark Stacked Toast Deck (Sonner / Vercel / Linear style) where up to 3 notifications rest in a compact 3-layer perspective stack (scaled 1.00 / 0.94 / 0.88 and stepped in flat dark grey tones #262626 -> #181818), spring open cleanly into an equal-spaced list on hover/click/focus, support bidirectional horizontal drag-and-fling dismissal with remaining cards springing into place, and allow pushing new toasts from below with smooth overflow fade-out. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing notification/toast provider or portal placement, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to mount this as a fixed bottom-right global toaster with an imperative toast() queue or as an inline demo/preview component, and (b) whether to add auto-dismiss timers (paused while expanded/hovered) in addition to manual swipe/click dismissal. Wait for my go-ahead.

1. Pure-Flat Perspective Stack & Expanded List (zero borders, zero drop shadows)
- Deck arena (w-[264px] max-w-full, h-[152px], relative) + optional quiet ghost "Push toast" trigger (h-[26px] px-[10px] rounded-full bg-transparent text-[#909090], softly revealing bg-white/[0.07] text-[#F0F0F0] on hover) below:
  - Each toast card (h-[46px], rounded-[13px], px-[11px], origin-bottom, absolute top-0 left-0 right-0):
    - Compact 24×24px semantic icon badge (success emerald #34D399 on #1C3327, info sky #60A5FA on #1D2A3A, warning amber #FBBF24 on #332A19, neutral #E5E5E5 on #313131), crisp title (#F2F2F2), detail (#919191, WCAG AA), and hover-only quick dismiss X button when expanded.
  - Collapsed (stacked) geometry: depth 0..2 sit at y = 82 - depth * 9px, scale = 1 - depth * 0.06, opacity = 1 / 0.92 / 0.78, flat surface tone interpolating #262626 -> #181818; depth >= 3 fades cleanly to opacity 0 behind the stack and is pruned once settled.
  - Expanded geometry (hover / tap / focus): depth 0..2 fan out cleanly to y = (2 - depth) * 53px (0, 53, 106px) at scale 1.00 and opacity 1.00.

2. Interruptible 2nd-Order Spring Physics, Fling-to-Dismiss & Accessibility
- Single demand-driven rAF loop drives every mounted toast's x (k=380 c=28 return, k=240 c=26 fling exit), y (k=360 c=28), scale (k=380 c=28), rotate (k=340 c=26), opacity (k=300 c=26), and surface tone (k=320 c=27; dt clamped <= 32ms; prunes dismissed/overflowed cards cleanly upon settling and stops at 0% CPU). Initialize imperative transforms/opacity in useLayoutEffect with zero JSX inline style conflicts.
- Bidirectional horizontal swipe (pointer capture + axis lock with touch-pan-y): dragging tilts the card (clamp(dx * 0.042, -6.5, 6.5)deg) and attenuates opacity; releasing past 72px or flicking faster than 480px/s launches the card off-screen (+/-290px) while remaining toasts immediately spring into their new slots. Keep the deck from collapsing mid-drag.
- Keyboard & a11y: focusing expands the deck, Delete/Backspace dismisses the focused toast, Escape collapses, dedicated sr-only role="status" aria-live="polite" announces push/dismiss events, and prefers-reduced-motion snaps cleanly.

3. Check
- Hovering or tapping expands the 3-card perspective stack cleanly into an equal-spaced list; dragging any card left or right past threshold flings it away while siblings glide smoothly into place; clicking "Push toast" springs a fresh notification from below and gracefully fades out the oldest overflow card.
