Build a Bulk-Select Action Bar (`react` only; zero external CSS/icons): a `268px` selectable list whose persistent bottom floating island rises on selection with a rolling odometer count (`1 selected · Archive · Delete · ×`), collapses archived/deleted rows smoothly in unison, and morphs in-place into a hover-pausable `Undo` countdown pill.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `items`, `undoDurationMs` (`4500ms`), and `onArchive`/`onDelete`/`onUndo` callbacks vs defaults (4 realistic inbox rows).

1. Visuals & Tokens (2D transforms, no static `will-change`)
- List (`w-[268px] h-[200px] pt-[10px]`, fixed position so rows never jump under pointer): `34px rounded-[8px] px-[10px]` rows (`3px` gap). Selected: Light `#EFEFEF`, Dark `#222222`. Checkbox (`16×16px rounded-[5px]`): Light `#FFF ring-black/[0.16]` → `#141414` checked; Dark flat `#2A2A2A` → `#F2F2F2` checked (zero white ring), SVG check draws via `stroke-dashoffset` with scale pop.
- Single Persistent Floating Island (`h-[36px] rounded-full bottom-[4px]`): Light inverted `#161616` (`shadow-[0_8px_22px_-6px_rgba(0,0,0,0.3)]`); Dark flat `#2A2A2A` (zero ring/shadow).
  - Selection Layer: rolling `16px` clipped odometer digit + `selected`, `1px` `white/14` divider, `Archive`, `Delete` (hover `#EF4444/20` `#FCA5A5`), `×` clear.
  - Undo Layer: `14px` SVG circular countdown ring (`r=5.5`) + `N archived/deleted` + `Undo` pill (`bg-white/[0.14]`).

2. Physics & Behavior (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Springs (`k/ζ`): island entrance (`420/0.78`), adaptive capsule width (`400/0.80`), mode crossfade (`460/0.86`), row collapse/restore (`360/0.84`), odometer digit roll (`480/0.82`), checkmark draw (`540/0.70`).
- Collective collapse & Undo morph: clicking `Archive`/`Delete` staggers (`36ms`) selected rows to `height/margin/opacity -> 0` + `-12px` slide while the exact same island springs horizontally from selection width to undo width and crossfades to `Undo`. Hovering the Undo island pauses the countdown ring; clicking `Undo` springs rows cleanly back in (`32ms` stagger).
- Gestures & A11y: `role="checkbox"` rows with `Shift+Click` range selection, `Cmd/Ctrl+A` select all, `Escape` clear/dismiss, `role="toolbar"`, `sr-only role="status"`; empty state provides `Restore items` if Undo expires; reduced motion snaps.

3. Verify
- Selecting 1st item lifts island cleanly; toggling more rolls the count directionally; `Archive` collapses rows smoothly while the same capsule morphs into hover-pausable `Undo`; clicking `Undo` restores exact row positions; Light & Dark clean at 0% idle CPU.
