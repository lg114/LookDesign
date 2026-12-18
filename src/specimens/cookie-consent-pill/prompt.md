Build a borderless, pure-flat dark Cookie Consent Pill component where a single morphing capsule transitions cleanly across three states — compact Banner (256×92px), expanded Manage settings (256×188px), and collapsed Saved confirmation pill (186×46px) — featuring a hand-baked matte SVG cookie (organic toasted biscuit silhouette #B88B56 / #DCBA8B with 3 chunky cocoa chips #3B2314) whose chocolate chips stay live-linked to the 3 cookie tiers (Essential always on + Analytics + Preferences popping in/out with spring physics), and whose top-right rim takes a 3-scallop SVG mask bite with crunch recoil and 3 tiny gravity-falling biscuit/cocoa crumbs when choices are accepted or saved. Expose controlled & uncontrolled `phase`/`analytics`/`preferences` props, customizable `labels` for localization, and `reopenable` badge behavior. Icons use `lucide-react` (`Lock`). Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing consent storage or analytics flags, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) which cookie categories / labels (`labels` override) to expose and how `onSave` should persist consent, and (b) whether the saved pill should remain clickable corner UI (`reopenable={true}`) or lock after confirmation (`reopenable={false}`). Wait for my go-ahead.

1. Single-Container Spring Morph & Live-Linked Geometric Cookie SVG (pure flat, zero borders/shadows)
- Configurable API: supports controlled (`phase`, `analytics`, `preferences` + change callbacks) and uncontrolled (`defaultPhase`, `defaultAnalytics`, `defaultPreferences`) modes, imperative `ref` handle (`setPhase`, `setAnalytics`, `setPreferences`, `reset`), `labels?: Partial<CookieConsentLabels>`, and `reopenable` (default `true`).
- Outer morphing shell (`bg-[#1E1E1E]`, `overflow-hidden`): drive width, height, and border-radius via 2nd-order springs (stiffness 330, dampingRatio 0.80) across:
  - Banner: 256×92px, r=18px (top 46px header + Manage / Essential / Accept row).
  - Manage: 256×188px, r=18px (same top 46px header + 3 flat `#242424` rows + Back / Save choices).
  - Saved: 186×46px, r=23px (same top 46px header now vertically centered, showing the bitten cookie + saved summary, optionally clickable to reopen).
- Hand-baked matte SVG Cookie (28×28px, viewBox 0 0 28 28, zero gradients/shadows):
  - Gently organic cubic-Bézier biscuit contour: outer toasted crust (`#B88B56`) + inner warm oat dough (`#DCBA8B`) + 3 faint baked dimples (`#C49A67`) so it reads unmistakably as a cookie rather than a sterile circle.
  - Use a unique `useId()` SVG `<mask>` with a 3-scallop tooth-arc cutout at the top-right rim (`(21.4, 5.0)` r=0->4.7, `(24.4, 8.8)` r=0->4.0, `(25.2, 13.0)` r=0->3.3) driven by a 2nd-order spring (stiffness 480, dampingRatio 0.68).
  - Keep all 3 tilted organic cocoa chunks (`#3B2314`) clear of the bite zone: Chip 1 Essential (bottom-left, always visible), Chip 2 Analytics (top-left, scales 0 <-> 1 via `transformBox: fill-box`), Chip 3 Preferences (bottom-right, scales 0 <-> 1) with stiffness 460, dampingRatio 0.64.
  - On save/accept, trigger a crisp crunch recoil on the cookie SVG (scale 0.86 vel 1.9, rot -11deg vel 72, stiffness 520, dampingRatio 0.58) and release 3 tiny biscuit & cocoa crumbs (`#DCBA8B` / `#BA8E58` / `#52321D`) falling under gravity (420 px/s²) and fading out cleanly.

2. Initialization, Accessibility & Reduced Motion
- Initialize shell width/height/radius and SVG attributes imperatively inside `useLayoutEffect` (paired with default Tailwind classes and zero JSX inline width/height/transform styles) so React re-renders never flash live rAF frames.
- Keep the saved-state reopen `<button>` as an independent sibling of banner/manage buttons (never nested buttons), use `role="switch"` + `aria-checked` on mapped optional rows, announce state changes via `sr-only role="status" aria-live="polite"`, and snap all springs immediately without crumbs under `prefers-reduced-motion: reduce`.

3. Check
- Clicking Manage expands the pill smoothly; toggling Analytics or Preferences pops the matching chocolate chip off/onto the cookie live; clicking Accept, Essential, or Save takes a crisp bite out of the cookie with falling crumbs and springs into the compact Saved pill; clicking the Saved pill (when `reopenable`) heals the cookie and reopens the banner.
