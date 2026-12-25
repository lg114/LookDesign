Borderless Skeleton Reveal card (React only; zero external CSS/icons): zero-CLS CSS Grid overlap, low-contrast shimmer halting at 0% GPU on load, and staggered soft-focus reveal.

## 0. Setup
Inspect stack, existing skeletons/tokens, reduced-motion hooks. Confirm theme adaptation and which card/list layout to wrap with this zero-CLS overlap.

## 1. Visuals & Tokens
- **Container**: single-cell CSS `grid` (262px max-w-full `rounded-[18px] p-[16px]`, flat). Content and skeleton share `col-start-1 row-start-1` to lock height. L `#F4F4F4`/`#EFEFEF` hover, D `#1C1C1C`/`#202020`.
- **Content (L/D)**: 34px avatar (`#E5E5E5`/`#171717` vs `#2A2A2A`/`#EAEAEA`); title 13.5/18px (`#141414`/`#F2F2F2`); meta 11.5/15px mt 2px (`#666`/`#8F8F8F`); body mt 14px gap 6px 12.5/18px (`#4A4A4A`/`#C8C8C8`).
- **Skeleton bars**: L `#E6E6E6` sheen `rgba(255,255,255,0.68)`, D `#262626` sheen `rgba(255,255,255,0.065)`→`rgba(255,255,255,0)`. Exact pairing: 34px circle; 18px->11x108px (max 78%); 15px->9x84px (max 60%); 18px body->10px cycling 92%/76%/84%.

## 2. Physics & Behavior
- **Shimmer**: `translate(-110%,0)->(110%,0)` 1550ms `cubic-bezier(.4,0,.2,1)` infinite, delays 0/40/75/110+45i ms; set `animation: none` on load.
- **Reveal**: skeleton fades out 260ms ease-out (in 160ms); content reveals top-to-bottom (0/45/85/125+45i ms) from opacity 0, y +4px, blur 2px -> clear (340ms opacity/blur, 380ms transform, `cubic-bezier(.22,1,.36,1)`), delays folded into `transition` shorthand.
- **API & A11y**: controlled `loading` or click-to-replay (1350ms) + `replay()`/`setLoading()`; `aria-busy`, `aria-hidden` skeleton, sr-only status, `prefers-reduced-motion` disables shimmer/blur/motion.

## 3. Verify
Height stays sub-pixel identical across replay; shimmer halts on load; content settles top-to-bottom with zero jump.
