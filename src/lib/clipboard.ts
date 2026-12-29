const LIGHT_PROMPT_OVERRIDE = [
  "THEME OVERRIDE — LIGHT MODE (use Tailwind `dark:` pairs to keep dual-theme support; keep all geometry, springs & timings unchanged):",
  "- Canvas: #FFFFFF card on #F5F5F5 page (R=G=B). Ink (AA >= 4.5:1): #141414 primary, #333 body, #575757 secondary, #6E6E6E muted, black/35 focus.",
  "- Elevation: L0 wells/controls flat #F4F4F4/#EBEBEB/#E2E2E2; L1 inputs `ring-1 ring-inset ring-black/[0.08]` (`/[0.16]` focused); L2 thumbs `#FFF ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)]`; L3 popovers/sheets `#FFF ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]`.",
  "- Inverted fill: #141414 bg / #FFF ink. Accents: green #16A34A/#166534, red #DC2626/#B91C1C, rose #F43F6B, blue #2563EB. Drive dynamic rAF colors via CSS vars + `color-mix()`.",
].join("\n");

const LIGHT_PROMPT_SPECIAL: Readonly<Partial<Record<string, string>>> = {
  "ambient-weather-card":
    "  - Specimen-specific Light Mode sky: keep white typography and luminous particles over crisp daytime sky backdrops (Clear #2E7AD1, Cloudy #566F8A, Rain #405670, Snow #4E6C8C, Fog #5E6C7A, Storm #2E3852) with sunlit light clouds and frosted controls (`bg-black/20`, active pill `bg-white/[0.24]`).",
  "theme-eclipse-toggle":
    "  - Specimen-specific Light Mode preview: rest in the light state (sun icon on soft #EFEFEF circular button over #FFFFFF stage) and launch a #141414 dark eclipse wave outward on toggle.",
};

export function formatPromptForCurrentTheme(prompt: string, slug: string): string {
  if (typeof document === "undefined" || document.documentElement.classList.contains("dark")) {
    return prompt;
  }
  const extra = LIGHT_PROMPT_SPECIAL[slug];
  const header = extra ? `${LIGHT_PROMPT_OVERRIDE}\n${extra}` : LIGHT_PROMPT_OVERRIDE;
  return `${header}\n\n---\n\n${prompt}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.readOnly = true;
    ta.style.cssText = "position:fixed;inset:0;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
