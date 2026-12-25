Build a flat, borderless Drill-Down Command Palette (`⌘K` recursive tree) with live filter, spring highlight pill, push/pop transitions, adaptive height, and breadcrumb back pill. Imports: `react`, `lucide-react` (`ChevronLeft`, `ChevronRight`, `Search`); no external CSS.

## 0. Setup
- Inspect stack (framework, styling, portals, shortcuts). Confirm: light/dark tokens, global `⌘K` modal vs inline, active-level vs flattened search.

## 1. Visuals & Tokens
- `CommandPaletteItem`: `id`, `label`, `hint?`, `icon?`, `shortcut?`, `keywords?`, `children?`, `onSelect?`, `active?`.
- Shell (`w-[258px] max-w-full r=16 overflow-hidden`, L `#F4F4F4`/D `#1F1F1F`, zero borders/shadows):
  - `38px` header + `1px` divider (`black/7`|`white/6`) + spring list (`EMPTY_LIST_H=54`).
  - Header swaps `Search` (`#737373`/`#868686`) <-> back pill (`< Parent`, `h=22 r=6 black/6`|`white/8`) + keycap (`⌘K` root / `Esc` nested/query).
  - `30px` rows (`r=8`, `5px` Y-pad, `12.5px` med) over shared pill (`black/6.5`|`white/8.5`). Active dot `#16A34A`/`#4ADE80`; `<kbd>` `black/6`|`white/7`.

## 2. Physics & Behavior
- Single rAF (`dt<=32ms`, 0% CPU rest, `useLayoutEffect` init, 2D transforms):
  - Height `k=380 ζ=0.84` (`39+listH`); pill Y `460/0.80`; slide `400/0.84` (`aria-hidden` exit snapshot recedes `-20px s=0.968`, child enters `+24px`; pop reverses).
- Keys/A11y: `ArrowUp/Down` wrap, `Enter` drill/run, `Escape` clear/pop, `Backspace` empty pops; `combobox`, `aria-controls`, `aria-activedescendant`, `listbox`/`option`, `sr-only` status, `prefers-reduced-motion` snaps. `ref`: `setQuery`, `setActiveIndex`, `drillInto`, `goBack`, `triggerActive`, `reset`.

## 3. Verify
- Hover/arrows glide pill; drill pushes child right + morphs height; filter resizes; `Backspace`/`Esc` pops back in L/D.
