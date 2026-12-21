Build a borderless, pure-flat dark Swipe-to-Archive Row list (Apple Mail / Things 3 / Linear Inbox feel) with a razor-clean floating emerald action pill and magnetic icon-leap overswipe detent: as you swipe a row left, a symmetrical rounded-[14px] emerald pill grows smoothly beside the card (always preserving a clean 6px transparent gap — never overlapping behind the card or forming concave corners). Light swipes dock cleanly at -58px exposing a balanced 52×50px squircle with a mathematically centered Archive icon; pulling past -112px triggers a crisp 2nd-order spring magnetic leap where the Archive icon springs from the right side of the pill across to hug the card edge with an "Archive" label reveal and emerald pulse. Releasing collapses the row smoothly (50px -> 0px) while lower rows glide up and a floating Undo pill restores archived items with reversible spring re-entry. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing inbox/notification/task list items, and undo/toast state management) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to connect archive/restore to an external data store or keep local state with an undo stack, and (b) whether to keep Archive-only (emerald) or add a secondary destructive Delete color token. Wait for my go-ahead.

1. Pure-Flat Inbox Rows, Symmetrical Floating Action Pill & Magnetic Icon Leap (zero borders or inset highlights)
- List container (w-[266px] max-w-full):
  - Each row slot (h-[50px], mb-[6px] except last, rounded-[14px], overflow-hidden, transparent background) layers:
    - Right-aligned emerald action pill (width = clamp(revealed - 6, 0, slotW), rounded-[14px], bg-[#1D6A44] -> #22995D on armed leap, text-[#FAFAFA]). Never overlaps under the card, keeping a clean 6px gap and pure 14px corners at every drag offset.
    - Inside the pill, an absolutely positioned icon+label group computes exact horizontal offset: when unarmed (leap = 0), the 14px Archive icon is mathematically centered inside the right min(pillW, 52px) dock zone with zero phantom flex gap; when armed past -112px (leap -> 1), the icon springs across the pill to x=16px beside the card edge with a scale pop while "Archive" fades in smoothly beside it.
    - Foreground card (bg-[#1E1E1E], hover #232323, rounded-[14px], px-[12px], touch-pan-y): 28×28px circular initials badge (bg-[#2A2A2A] text-[#D4D4D4]), sender (#F2F2F2), and preview (#8F8F8F, WCAG AA).
  - Below the list: a floating Undo pill (h-[28px] rounded-full bg-[#262626]) springs into view whenever 1+ items are archived, plus a calm "Inbox zero" bar with "Restore all" when all items are cleared.

2. Two-Stage Swipe Physics, Hysteresis Detent & Accessibility
- Single demand-driven rAF loop drives horizontal offset (x: k=360 c=27 idle/dock, k=260 c=28 dismiss), vertical collapse (open: k=310 c=27), magnetic icon leap (leap: k=430 c=26), and icon pop scale (iconScale: k=460 c=20, dt clamped <= 32ms; stops cleanly at rest). Initialize imperative height/margin/transform/width in useLayoutEffect with zero JSX inline style conflicts.
- Gesture physics (pointer capture + axis locking so vertical page scroll never breaks):
  - Hysteresis detent: crossing -112px arms the leap (icon springs left to hug the card edge, iconScaleVel = +4.8, pill brightens to #22995D); pulling back under -96px cleanly springs the icon back to the right anchor.
  - Release rules: fast leftward flick (< -620px/s past -42px) or armed release commits archive (launches card cleanly off-screen to `-(slotWidth + 16)px` while collapsing row height 50px -> 0px); mid-swipe (>= 34px) docks cleanly at -58px exposing the balanced 52×50px Archive squircle; tapping a docked card closes it; Undo re-expands height (0 -> 50px) while springing the card back from -190px -> 0.
- Keyboard & a11y: Delete/Backspace archives the focused row, Tab reaches docked Archive & Undo buttons, dedicated sr-only role="status" aria-live="polite" announces archive/restore actions, and prefers-reduced-motion snaps cleanly.

3. Check
- Light left swipe docks cleanly at a symmetrical 52×50px squircle with a perfectly centered Archive icon and clean 6px gap; pulling past -112px springs the icon across the pill to hug the card edge with "Archive" revealed; releasing collapses the row smoothly while lower rows glide up and Undo springs it back.
