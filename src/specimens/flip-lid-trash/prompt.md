Build a practical, production-ready Flip-Lid Trash icon button — zero gimmicks or flying props, just a mathematically centered trash icon inside a clean square button whose hinged lid subtly lifts on destructive hover, dips on pointer press, and snaps briskly open and shut with a restrained squash-and-settle and crimson tonal wash (`#F87171`) on click. Fits seamlessly inside toolbars, table rows, and modals from `28px` to `64px`; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing delete icon buttons, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind `onDelete` directly or hook it into an undo/confirm flow, and (b) default button size (recommended `32px–36px` in dense toolbars / `48px` standalone). Wait for my go-ahead.

1. Dead-Center Vector Geometry (`viewBox="0 0 64 64"`)
- Center the entire resting icon mathematically at `(32, 32)` with zero vertical offset hack:
  - Handle outer top `y = 16.0` (centerline `17.3`, `strokeWidth = 2.6`) and body outer bottom `y = 48.0` (centerline `46.7`) -> exact midpoint `32.0`.
  - Lid bar spans `x = 17.8..46.2` (`y = 22.8`) -> outer `x = 16.5..47.5`, exact midpoint `32.0`.
  - Tapered body from `y = 26.8` (`x = 21.0..43.0`) to `y = 46.7` (`x = 22.6..41.4`) with two proportional interior ribs (`y = 32.0..41.2`).
- Keep the button square (`size × size`, `borderRadius = Math.round(size * 0.27)`) so every state — including peak lid swing (`36°`) — stays cleanly contained inside the button bounds without overlapping neighboring controls.

2. Restrained Mechanical Physics (single demand-driven rAF loop, 0% CPU at rest)
- Resting: neutral `#9A9A9A` stroke on transparent background.
- Hover (`pointerType !== "touch"`): lid lifts smoothly to `16°` around the right corner hinge `(43.0, 22.8)` (`k = 360, zeta = 0.74`), stroke shifts toward `#F87171` (`0.85` mix), and button surface washes softly to `rgba(248, 113, 113, 0.09)`.
- Press: icon compresses subtly to `scale(0.93)` and lid opens slightly further to `20°` (anticipating the click rather than reversing downward), while surface deepens to `rgba(248, 113, 113, 0.14)`.
- Click / `trigger()` (`~0.48s` total):
  - Lid follows smoothly through to `30°` (`0..0.09s`, `k = 420, zeta = 0.72`, velocity kick `+110`) with full `#F87171` ink and `0.16` surface wash.
  - At `0.09s`, fires `onDelete()`, updates `sr-only role="status" aria-live="polite"` to `"Deleted"`, snaps the lid cleanly shut to `0°` (`k = 600, zeta = 0.62`, velocity kick `-95`, rim bounce `0.2x`), and imparts a restrained volume-preserving bottom-anchored squash (`bodySyVel = -1.05`, `scaleX = 1 / Math.sqrt(scaleY)`, `k = 520, zeta = 0.66`).
  - Fires `onAnimationComplete()` once the full shut + squash + wash sequence settles (`0.48s`, or after the `320ms` reduced-motion flash). **Important for list rows:** wait for `onAnimationComplete` (or delay removal ~`400ms` after `onDelete`) before unmounting the row, otherwise the closing animation gets cut off at `0.09s`.
  - Latches the lid **calmly closed at `0°`** after clicking even if the pointer remains hovered — preventing any awkward post-click ghost reopen — and re-arms the hover lift once the pointer leaves and re-enters.

3. Accessibility & Reduced Motion
- Native `<button type="button" aria-label={ariaLabel}>` with keyboard `Enter`/`Space`, `focus-visible` ring, `prefers-reduced-motion: reduce` fallback (brief tonal highlight + immediate callback, no rotation/squash), and imperative `ref` (`trigger`, `setHoverPreview`).

4. Check
- Resting trash icon sits dead-center inside the square hover tile with equal margins on all 4 sides; hovering lifts the lid subtly with a calm destructive tint; pressing compresses with slight lid dip; clicking completes a crisp, tight open-and-shut mechanical snap with zero overflow beyond the button bounds and returns cleanly to 0% CPU.
