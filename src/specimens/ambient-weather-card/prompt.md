Build a borderless Ambient Weather Card (`react` + Tailwind + `lucide-react`; zero external CSS) with an orthogonal SVG atmosphere engine (`Clear`, `Cloudy`, `Rain`, `Snow`, `Fog`, `Storm`), per-digit odometer wheel, pointer parallax, and 6-preset sliding pill bar.

0. Setup
- Inspect stack, weather data, theme tokens, and reduced-motion utilities.
- Confirm: live API binding (`customAtmosphere`) vs. presets, and `°C` vs. `°F`.

1. Visuals & Tokens
- Card: `266x178px rounded-[20px] p-[14px] overflow-hidden`, no borders/shadows. Sky RGB interpolates across Dark / Light palettes (synced via `MutationObserver` on `html.dark`):
  - `Clear` `24°`: `35,30,25`/`46,122,209`, corona (`#FCD34D` 0.34→`#F5B951` 0.14/0.03/0)+sun (`#FDE68A->#E5A23A`). `Cloudy` `19°`: `29,33,39`/`86,111,138`, sun `.62` (`scale .84`), dual-depth clouds.
  - `Rain` `14°`: `23,31,41`/`64,86,112`, dark clouds + 16 slanted `#93C5FD` streaks (`x=146..250, y=54..142`). `Snow` `-1°`: `27,34,44`/`78,108,140`, 16 swaying `#F1F5F9` dots (`x=142..252, y=50..138`).
  - `Fog` `13°`: `28,32,37`/`94,108,122`, mist veil + veiled sun + 2 counter-drifting `532px` waves + 4 mist plumes. `Storm` `12°`: `21,24,36`/`46,56,82`, darkest clouds + rain + 3 wind curves + 3 branched bolts (`#F8FAFC`/`#A5B4FC`, double-flicker lighting cloud undersides).
- Readout: `38px font-semibold tabular-nums` odometer (`h-[44px]`, mask `16%..84%`), `13px` `#F2F2F2` label, `11px` metric (`white/85`/`#A2ACB8`).
- Selector: `h-[32px] grid-cols-6 rounded-full bg-black/20 dark:bg-black/30 p-[3px]`, sliding pill (`bg-white/24 dark:bg-white/16`), active tints `#FCD34D/#F1F5F9/#93C5FD/#E0F2FE/#CBD5E1/#C7D2FE`.

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, pauses when `document.hidden` or offscreen via `IntersectionObserver`) blends recipe via `1 - exp(-5.4 * dt)`.
- Springs: parallax (`140/20`, `2.2..5.6px`), 30-digit wheels (`160+i*24`/`22+i*1.2`), slot/sign width (`270/26`) & opacity (`280/26`), meta (`300/28`), pill (`380/28`, `ResizeObserver`).
- A11y: `tablist`/`tab`, `ArrowLeft`/`Right`, `sr-only role="status"`; snap & freeze ambient motion under `prefers-reduced-motion`.

3. Verify
- Rapid switches morph sky, clouds, particles, and digits smoothly; Storm double-flickers cloud undersides; hidden/offscreen pauses rAF.
