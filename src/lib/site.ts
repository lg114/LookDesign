const DEFAULT_SITE_URL = "https://lookdesign.dev";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, "");
}

export const SITE_NAME = "LookDesign";
export const SITE_TITLE = "LookDesign — Live UI Craft";
export const SITE_DESCRIPTION = "Live UI & spring motion gallery.";
