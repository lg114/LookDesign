Build a flat, borderless Cookie Consent Pill morphing Banner/Manage/Saved w/ live matte SVG cookie (chips toggle w/ settings; rim bites + crumbs fall on save). Imports: `react`, `lucide-react` (`Lock`); no external CSS.

## 0. Setup
- Inspect stack (framework, styling, consent storage, theme). Confirm: L/D tokens, `labels` + `onSave`, `reopenable` (`true`).

## 1. Visuals & Tokens
- Controlled/uncontrolled `phase`/`analytics`/`preferences`, `labels`, `reopenable`, `ref` (`setPhase`, `setAnalytics`, `setPreferences`, `reset`).
- Shell (`overflow-hidden`, L `#F4F4F4`/D `#1E1E1E`, no borders/shadows), `46px` header (`12.5px` semibold `#141414`/`#F5F5F5`, `10.5px` tabular `#6E6E6E`/`#858585`):
  - Banner `256×92 r=18`: Manage/Essential (`#E8E8E8/#333`|`#282828/#D0D0D0`), Accept (`#141414/#FFF`|`#FAFAFA/#141414`).
  - Manage `256×188 r=18`: 3× `28px` rows (`r=9 #EAEAEA`|`#242424`, `Lock` + `28×16` switches), Back/Save.
  - Saved `186×46 r=23`: bitten cookie + summary, sibling reopen `<button>`.
- SVG cookie (`28×28`): crust `#B88B56`, dough `#DCBA8B`, dimples `#C49A67`, 3 `#3B2314` chips (Essential static; Analytics/Prefs scaled `transformBox:fill-box`). `useId()` `<mask>` scallops: `(21.4,5) r=4.7`, `(24.4,8.8) r=4.0`, `(25.2,13) r=3.3`.

## 2. Physics & Behavior
- Single rAF (`dt<=32ms`, 0% CPU rest, `useLayoutEffect`, 2D transforms, `ResizeObserver` `0.72..1` w/ `<=0` guard): Shell `330/0.80`; Bite `480/0.68`; Chips `460/0.64`; Crunch (`s=0.86 v=1.9`, `rot=-11° v=72`) `520/0.58`; 3 crumbs (`#DCBA8B/#BA8E58/#52321D`) `g=420px/s²`, fade `2.35/s`.
- A11y: sibling reopen btn, `role="switch"` + `aria-checked`, `sr-only`, `prefers-reduced-motion` snaps w/o crumbs.

## 3. Verify
- Manage expands; toggles pop chips; Accept/Essential/Save bites w/ crumbs into Saved; Saved reopens & heals (L/D).
