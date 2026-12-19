Build a borderless, pure-flat dark Drill-Down Command Palette layout inspired by Raycast and Linear (`⌘K` recursive tree command menu) featuring real-time filtering, a shared 2nd-order spring sliding active highlight bar across mouse hover and keyboard navigation, push/pop directional submenu transitions (current level gently recedes and scales down left while the child level glides in from right, reversing on pop), a spring-animated adaptive panel height (`k=380, zeta=0.84`) matching the active list count, and a morphing header breadcrumb back button. Zero external CSS required; imports only `react` and `lucide-react` (`ChevronLeft`, `ChevronRight`, `Search`).

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing command menu or modal portal, keyboard shortcuts, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to mount this palette inside a global `⌘K` modal overlay or inline in a panel, and (b) whether search should filter only the active level or flatten nested descendants into results. Wait for my go-ahead.

1. Pure-Flat Shell, Header Breadcrumb & Recursive Tree Data Model (zero borders/shadows)
- Generic recursive `CommandPaletteItem` interface: `id`, `label`, optional `hint`, `icon`, `shortcut`, `keywords`, `children?: readonly CommandPaletteItem[]`, `onSelect`, `active`.
- Outer shell (`w-[258px] max-w-full rounded-[16px] bg-[#1F1F1F] overflow-hidden`), fixed `38px` header + `1px` `bg-white/[0.06]` divider + spring-sized list viewport:
  - Header swaps cleanly between a leading `Search` icon (root) and a clickable breadcrumb back button (`< ParentLabel`, `bg-white/[0.08]`, `rounded-[6px]`) when drilled into a submenu, paired with a compact keycap hint (`⌘K` at root, `Esc` when filtering or inside a submenu).
  - Compact `30px` rows (`rounded-[8px]`, `5px` vertical padding) with a shared `bg-white/[0.085]` active highlight pill positioned imperatively beneath the rows. Leaf rows show optional active status dot (`#4ADE80`) or shortcut keycap (`bg-white/[0.07]`), keeping actions clean without inline `"Done"` badges.

2. Interruptible Spring Physics, Push/Pop Depth Choreography & Accessibility
- Single demand-driven rAF loop (clamped `dt <= 32ms`, stops cleanly at 0% CPU when settled; zero `will-change` sprawl or infinite CSS animations):
  - Panel height: `k=380, zeta=0.84` tracking `HEADER_H + DIVIDER_H + listHeight`.
  - Shared active highlight pill Y: `k=460, zeta=0.80` gliding smoothly between rows on hover, keyboard `ArrowUp/ArrowDown`, or scripted ref control.
  - Push/pop transition (`k=400, zeta=0.84`): snapshots the outgoing list layer momentarily in an `aria-hidden` absolute overlay — pushing recedes it left (`-20px`, `scale 0.968`, fade out) while entering slides from `+24px`; popping slides child out right (`+24px`) while parent restores from `-20px` / `scale 0.968`.
- Full keyboard navigation: `ArrowUp` / `ArrowDown` wrap selection, `Enter` drills into submenus or executes leaf commands, `Escape` clears query then pops back, `Backspace` on an empty query pops back, proper `role="combobox"` / `aria-controls` / `aria-activedescendant` + `role="listbox"` / `role="option"` + `sr-only` live status announcements, and instant snapping under `prefers-reduced-motion: reduce`.
- Expose imperative `ref` handle (`setQuery`, `setActiveIndex`, `drillInto`, `goBack`, `triggerActive`, `reset`). Initialize imperative heights and pill transforms in `useLayoutEffect`.

3. Check
- Hovering or pressing `ArrowUp`/`ArrowDown` slides the highlight pill smoothly with spring inertia; selecting a submenu item (`Export As` / `Theme`) pushes it cleanly in from the right while shrinking/expanding the panel height; typing filters rows and morphs height fluidly; pressing `Backspace` on an empty input or `Esc` pops cleanly back to the parent row.
