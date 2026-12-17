Build a borderless, pure-flat dark Spring Reorder List (zero third-party drag-and-drop libraries) where grabbing any item lifts it cleanly via tonal elevation (#1E1E1E -> #2D2D2D) and scale (1 -> 1.032) with velocity-responsive micro-tilt, sibling rows smoothly make way using interruptible 2nd-order springs (never teleporting DOM nodes mid-drag), a subtle recessed target slot glides underneath, and releasing preserves vertical inertia as the card lands precisely into its new slot. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing task/sidebar/queue lists, and whether ordered IDs are persisted to state or a backend) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the list fixed-height rows (42px + 6px gap) or support variable row heights, and (b) whether reordering should emit the new ordered item array via onReorder or manage order internally. Wait for my go-ahead.

1. Pure-Flat Rows, Absolute Slot Mapping & Recessed Target Slot (zero borders, zero drop shadows)
- Container (w-[262px] max-w-full, relative, height = items.length * 42 + (items.length - 1) * 6):
  - Keep all items stably mounted in original DOM order (position: absolute; top: 0; left: 0; right: 0; h-[42px]) and store logical positions in orderRef ([0, 1, 2, 3]), mapping each item's resting targetY = slotIndex * 48px so sibling springs stay 100% interruptible.
  - Row surface: rounded-[12px], bg-[#1E1E1E] resting (hover #242424), interpolating smoothly to #2D2D2D while lifted (zIndex 20 until landing settles). Left GripVertical handle (opacity 0.48 -> 1.0), crisp label (#F0F0F0), and right tag pill (bg-[#272727] text-[#9A9A9A], WCAG AA).
  - Underlay target slot indicator (z-0, h-[42px], rounded-[12px], bg-[#181818]) fades in and springs to desiredSlot * 48px underneath the dragged row.

2. Interruptible 2nd-Order Spring Physics & Keyboard Reordering
- Single demand-driven rAF loop drives all items' vertical position (y: k=420, c=29), lift scale (scale: k=460, c=27), velocity micro-tilt (rotate: k=340, c=24, clamped +/-1.35deg), tonal lift (lift: k=380, c=28), and target slot ghost (y: k=440, c=30, opacity: k=360, c=28; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize all positions synchronously inside useLayoutEffect with zero JSX inline style conflicts.
- Pointer gestures (pointer capture + touch-none):
  - Dragging applies 0.28x rubber-band resistance past the top/bottom bounds and splices logical order immediately whenever Math.round(y / 48) crosses a new slot, triggering sibling springs in real time.
  - Releasing injects 0.4x of pointer release velocity (clamped +/-460px/s) into yVel for natural inertia landing while keeping zIndex elevated until settled.
- Keyboard & a11y: focused rows reorder with ArrowUp / ArrowDown (with a crisp tactile scale impulse), dedicated sr-only role="status" aria-live="polite" announces the new 1-based position, and prefers-reduced-motion snaps instantly with zero wobble.

3. Check
- Dragging any row lifts it cleanly without shadows or borders, siblings spring aside smoothly even under rapid direction reversals, releasing lands with damped inertia into the recessed target slot, and ArrowUp/ArrowDown reorders cleanly via keyboard.
