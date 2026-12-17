Build a borderless, pure-flat dark Magnetic Split Pane layout (Cursor / Linear / AI Canvas workbench feel) featuring two cleanly separated rounded-[14px] panes flanking a 12px interactive splitter channel with a centered tactile pill handle: dragging resizes both panes fluidly with a gentle magnetic groove at 50% (widening the handle scaleY -> 1.34 in crisp #FAFAFA), while dragging past either edge threshold (< 21% or > 79% with hysteresis) snaps the narrow pane cleanly into a 30px clickable icon rail via a 2nd-order spring — clicking the collapsed rail or dragging back springs it smoothly open again. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing dual-pane editor/preview or sidebar/inspector layout, and persisted panel size state) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to accept custom leftPane/rightPane React children or build around a specific existing view, and (b) whether to persist split ratio and collapsed state in localStorage. Wait for my go-ahead.

1. Pure-Flat Dual Panes, Center Handle & Collapsed 30px Icon Rails (zero borders or drop shadows)
- Outer flex container (w-[274px] max-w-full, h-[168px], measured live via ResizeObserver):
  - Left pane (rounded-[14px] bg-[#1E1E1E]) and right pane (rounded-[14px] bg-[#1B1B1B]) compute widths imperatively from avail = containerW - 12: expanded content fades/scales smoothly out across 74px -> 44px while a full-height 30px clickable collapsed rail (bg-[#242424] hover #2D2D2D with PanelLeftOpen / PanelRightOpen icon) crossfades seamlessly in — zero crushed or clipped text.
  - Center 12px separator channel (cursor-col-resize, touch-none, role="separator") contains a 3×28px rounded-full handle pill (#424242 idle, #9E9E9E hover, #D4D4D4 dragging, #FAFAFA when magnetically locked at 50%).

2. Center Magnetic Detent, Edge-Collapse Hysteresis & Accessibility
- Single demand-driven rAF loop drives split ratio (k=380, c=28) and handle pill vertical stretch (scaleY: k=420, c=24; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative widths and opacity synchronously in useLayoutEffect with zero JSX inline style conflicts.
- Pointer gestures (pointer capture):
  - Center magnetic band (|rawRatio - 0.5| <= 0.044): pulls targetRatio to 0.50 with 0.14x tactile micro-give and pops handle scaleY to 1.34 with a velocity kick (+4.6).
  - Edge collapse hysteresis: crossing < 0.21 collapses left pane to 30px (re-opens when dragged past 0.265); crossing > 0.79 collapses right pane to 30px (re-opens under 0.735).
  - Double-clicking the handle resets cleanly to 50/50; clicking either collapsed 30px rail restores lastOpenRatio.
- Keyboard & a11y: role="separator" exposes aria-valuenow/min/max, ArrowLeft / ArrowRight nudge or collapse panes, Enter/Home centers at 50%, sr-only role="status" aria-live="polite" announces state changes, and prefers-reduced-motion snaps cleanly.

3. Check
- Dragging the center handle resizes smoothly with a palpable magnetic catch at 50%; dragging past either edge snaps the narrow pane cleanly into a 30px icon rail with zero text crushing; clicking the collapsed rail or double-clicking the handle springs smoothly back to open.
