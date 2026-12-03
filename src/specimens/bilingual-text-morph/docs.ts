import type { SpecimenDocs } from "@/specimens/types";

export const docs: SpecimenDocs = {
  prompt: `Build a generalized Multilingual Text Morph primitive and toolbar supporting any set of languages (Record<LocaleKey, string> across CJK, Latin, Kana, accented European scripts, etc.) so switching languages eases slot widths smoothly, keeps baselines locked, and dissolves with subtle micro-blur and light stagger. Every value below comes from the working demo and is a sensible default, not a rigid lock — match my project's i18n setup and header/toolbar styling.

0. Start from what exists
- Inspect my project's i18n dictionary structure, font loading setup, header/nav/button components, dark/light theme, and reduced-motion preferences, and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to wrap all visible nav tabs & action labels or only the locale switcher + header, (b) the target list of languages to support, and (c) whether to keep fixed-width centering for small toggles (EN ↔ 中) while width-easing wider navigation items. Wait for my go-ahead.

1. Visual & Material Tokens (demo showcase defaults)
- Warm paper canvas (adapt to host canvas when embedded): radial-gradient #FBF9F5 → #F1EFE8 → #E7E4DA; top locale pill (bg-black/[0.06] rounded-full p-[3px], active bg-white text-[#181715] shadow-[0_1px_3px_rgba(0,0,0,0.12)], inactive #6F6C65, active:scale-[0.96]).
- Baseline-locked toolbar: flex items-baseline justify-center bg-white rounded-[18px] px-5 py-3.5 gap-5, shadow 0 0 0 0.5px rgba(0,0,0,0.05), 0 8px 24px rgba(0,0,0,0.05). Nav items at 13.5px leading-[1.35] (#181715 first, #6F6C65 secondary); primary pill CTA (bg-[#181715] text-[#FAF8F4] rounded-full px-3.5 py-1.5 text-[13px] leading-[1.35]).

2. MorphLabel Mechanics & Baseline Lock (defaults: duration 180ms, blur 2.5px, stagger 25ms)
- Accept labels: Record<string, string> + activeKey (and optional easeWidth=true, align="left"|"center").
- Pre-measure every locale's intrinsic rendered width off-flow (position: absolute; visibility: hidden; white-space: nowrap) via getBoundingClientRect() in useLayoutEffect, and re-measure when document.fonts.ready resolves or typography classes change. Wait until all widths are non-zero before setting explicit pixel width.
- Apply explicit style.width = widths[activeKey] on the container (relative inline-flex shrink-0 items-baseline whitespace-nowrap), transitioning width over durationMs cubic-bezier(0.22, 1, 0.36, 1) with delay = index * staggerMs.
- Keep ONLY the active language span in normal flow (relative inline-block) and place all inactive language spans out of flow (absolute top-0 left-0, or inset-x-0 text-center for fixed-width toggles) sharing identical line-height (1.35) — avoid inline-grid overlapping tracks, which stretch shorter active labels off-center or clip neighbors.
- Short blurred dissolve: keep duration crisp (100–220ms), cross-fade opacity (1↔0), micro-blur (0px↔blurPx), and directional translateY (active 0px; inactive idx < activeIdx ? -2px : 2px — never use big vertical slides).

3. Keep it cheap & Fallbacks
- Measure widths once per font/label mount (zero continuous rAF polling). Only transform, opacity, blur, and the active slot's explicit width animate during switches.
- Keep all inactive text spans marked aria-hidden={true} and pointer-events: none so screen readers announce only the active language. Clear auto-cycle intervals on unmount and stop auto-cycling permanently once the user clicks any language option.
- Under prefers-reduced-motion: reduce, disable width, opacity, transform, and blur transitions cleanly (!transition-none) for instant swaps. Without font metrics/DOM measurement, fall back to a soft 160ms opacity cross-fade with whitespace-nowrap.

4. Check
- Switching across short CJK (概览, 部品一覧) and longer Latin/French (Components, Composants) keeps constant single-row toolbar height, uniform sibling gaps, zero baseline bobbing, and zero text clipping.
- Every tab, CTA button, and compact EN ↔ 中 toggle keeps its exact optical alignment; reduced motion swaps instantaneously without console or hydration warnings.`,
  skillMd: `# Multilingual Text Morph

## When to Use
- Navigation bars, segmented toolbars, action buttons, and i18n headers switching across **any number of languages and scripts** (CJK, Latin, Kana, accented European scripts, etc.) where string lengths vary from \`1.5×\` to \`3×\` and naive swaps cause layout snaps or baseline jumps.

## Visual & Material Tokens
- **Backdrop & Surfaces**: \`radial-gradient(ellipse at 50% 0%, #FBF9F5 0%, #F1EFE8 62%, #E7E4DA 100%)\`; selector pill \`bg-black/[0.06] p-[3px] rounded-full\` (active \`bg-white text-[#181715] shadow-[0_1px_3px_rgba(0,0,0,0.12)]\`, inactive \`#6F6C65\`).
- **Toolbar & CTA**: White bar \`rounded-[18px] px-5 py-3.5 gap-5\` with \`0 0 0 0.5px rgba(0, 0, 0, 0.05), 0 8px 24px rgba(0, 0, 0, 0.05)\`; nav labels \`text-[13.5px] leading-[1.35]\` (\`#181715\` active / \`#6F6C65\` secondary); primary button \`rounded-full bg-[#181715] text-[#FAF8F4] px-3.5 py-1.5 text-[13px]\`.

## Core Motion & Layout Rules
- **N-Locale Dictionary & Width Easing**: Accept \`labels: Record<string, string>\` + \`activeKey\`. Pre-measure every locale's rendered width off-flow (\`position: absolute; visibility: hidden; white-space: nowrap\`) and transition explicit pixel \`width\` over \`180ms cubic-bezier(0.22, 1, 0.36, 1)\` (re-measuring on \`document.fonts.ready\`).
- **Locked Baseline Without Track Drift**: Use \`relative inline-flex items-baseline\` with matching \`leading-[1.35]\`. Keep **only the active locale span** \`relative inline-block\` and position every inactive span \`absolute top-0 left-0\` (avoid \`inline-grid\` overlapping tracks, which stretch shorter active strings off-center).
- **Short Blurred Dissolve (Zero Big Slide)**: Keep duration short (\`100–220ms\`), apply subtle Gaussian feathering (\`blur(2.5px)\`) plus \`opacity\`, and constrain \`translateY\` to directional \`±2px\` (\`idx < activeIdx ? "-2px" : "2px"\`).
- **Sibling Stagger & Auto-Demo**: Delay adjacent items by \`index * staggerMs\` (\`0ms → 25ms → 50ms → 75ms\`) across both \`width\` and \`opacity/filter/transform\`; cycle locales every \`max(1800, 2100 + durationMs + staggerMs * 3)ms\` in non-interactive preview until user takeover.

## Reference Component Pattern
\`\`\`tsx
<span
  className="relative inline-flex shrink-0 items-baseline whitespace-nowrap"
  style={{
    width: targetWidth ? \`\${targetWidth}px\` : undefined,
    transition: targetWidth ? \`width \${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1) \${delayMs}ms\` : undefined,
  }}
>
  {entries.map(([key, text], idx) => {
    const isActive = key === activeKey;
    const exitY = idx < activeIdx ? "-2px" : "2px";
    return (
      <span
        key={key}
        aria-hidden={!isActive}
        className={\`inline-block whitespace-nowrap \${isActive ? "relative" : "absolute top-0 left-0"}\`}
        style={{
          opacity: isActive ? 1 : 0,
          filter: isActive ? "blur(0px)" : \`blur(\${blurPx}px)\`,
          transform: isActive ? "translateY(0px)" : \`translateY(\${exitY})\`,
          transition: \`opacity \${durationMs}ms cubic-bezier(0.22,1,0.36,1) \${delayMs}ms, filter \${durationMs}ms cubic-bezier(0.22,1,0.36,1) \${delayMs}ms, transform \${durationMs}ms cubic-bezier(0.22,1,0.36,1) \${delayMs}ms\`,
        }}
      >
        {text}
      </span>
    );
  })}
</span>
\`\`\`

## Accessibility, Performance & Check
- Keep inactive text marked \`aria-hidden={true}\` and \`pointer-events: none\` so screen readers announce only the active language.
- Measure label widths once on mount / \`document.fonts.ready\` (zero continuous polling) and apply \`motion-reduce:!transition-none\` under \`prefers-reduced-motion: reduce\`.
- **Check**: verify switching across \`中文 / EN / 日本語 / FR\` holds constant toolbar row height, uniform sibling gaps with zero off-center drift, and clean alignment on compact centered toggles.`,
};
