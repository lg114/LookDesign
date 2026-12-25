Build a borderless Directional Letter Roll (`react` + Tailwind; zero external CSS) where each character rolls vertically in a feathered slot via a pointer-direction-aware staggered 2nd-order spring wave, with optional click-to-cycle word swaps.

0. Setup
- Inspect stack, target link/heading/button, font, and reduced-motion utilities.
- Confirm: single-label hover trigger vs. multi-word cycling display, and copy/font size.

1. Visuals & Tokens
- Unmasked outer `<button>` (`rounded-[14px] px-4 py-2.5 text-[36px] leading-[1.18] font-medium -0.025em`) keeps `focus-visible` outline intact.
- Inner `aria-hidden` row applies vertical mask `linear-gradient(to bottom, transparent 0%, #000 12%, #000 88%, transparent 100%)`.
- Per-char `inline-grid h-[1.24em] place-items-center overflow-hidden` stacks two `col-start-1 row-start-1` spans (no JSX inline transform or Tailwind `translate-y-*`):
  - Top (Light / Dark): `#6E6E6E`/`#B8B8B8` (or `#141414`/`#FAFAFA` during lit swap), `translate(0, -p*108%)`, `op = clamp(1 - p*.9, 0, 1)`.
  - Bottom: `#141414`/`#FAFAFA` (starts `opacity-0`), `translate(0, (1-p)*108%)`, `op = clamp(.1 + p*.9, 0, 1)`.

2. Physics & Behavior
- Wave direction: `clientX < rect.left + rect.width / 2 ? "ltr" : "rtl"`.
- Single rAF (`dt <= 32ms`, settles `<.002`/`<.015`) drives char springs (`k=310, zeta=.72`) staggered `26ms` enter / `22ms` exit; init in `useLayoutEffect`.
- Word swap: reset `pos=0` in `useLayoutEffect` (`top=outgoing`, `bottom=incoming`), roll to `1`, then normalize `top=settledWord` so leave rolls back; auto-relax `1050ms` unhovered. Ref: `wave()`, `swapNext()`, `reset()`.
- A11y: `aria-label`, `sr-only role="status"` on manual swap, instant snap on `prefers-reduced-motion`.

3. Verify
- Left hover ripples LTR, right reverses RTL; click swaps words from clicked side with zero 1-frame flash; focus ring stays unclipped.
