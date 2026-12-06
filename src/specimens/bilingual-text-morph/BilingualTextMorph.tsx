"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Check, Globe } from "lucide-react";
import { BrowserWindowFrame } from "@/components/DeviceFrames";
import { MorphLabel } from "@/components/MorphLabel";
import { useAutoDemo } from "@/hooks/usePrefersReducedMotion";
import type { SpecimenComponentProps } from "@/data/specimens";

type SpecimenLocale = "zh" | "en" | "ja" | "fr";

const LOCALES: { id: SpecimenLocale; label: string }[] = [
  { id: "zh", label: "中文" },
  { id: "en", label: "EN" },
  { id: "ja", label: "日本語" },
  { id: "fr", label: "FR" },
];

const NAV_ITEMS: Record<SpecimenLocale, string>[] = [
  { zh: "产品", en: "Product", ja: "製品", fr: "Produit" },
  { zh: "定价", en: "Pricing", ja: "料金", fr: "Tarifs" },
  { zh: "文档", en: "Docs", ja: "文書", fr: "Docs" },
];

const EYEBROW_LABELS: Record<SpecimenLocale, string> = {
  zh: "2.4 版本现已发布",
  en: "Version 2.4 live",
  ja: "v2.4 提供開始",
  fr: "Version 2.4 en ligne",
};

const HERO_LINE_1: Record<SpecimenLocale, string> = {
  zh: "让全球产品的界面切换",
  en: "Interfaces built to scale",
  ja: "世界のプロダクトに",
  fr: "Des interfaces pensées",
};

const HERO_LINE_2: Record<SpecimenLocale, string> = {
  zh: "在每一种语言下都从容优雅",
  en: "across every language.",
  ja: "滑らかな言語体験を。",
  fr: "pour chaque langue.",
};

const HERO_SUB: Record<SpecimenLocale, string> = {
  zh: "跨语言基线锁定与平滑宽度过渡",
  en: "Baseline-locked layout with zero jump",
  ja: "レイアウト崩れのない多言語トランジション",
  fr: "Transition fluide sans décalage de ligne",
};

const PRIMARY_CTA: Record<SpecimenLocale, string> = {
  zh: "免费开始",
  en: "Get started",
  ja: "無料で始める",
  fr: "Commencer",
};

const SECONDARY_CTA: Record<SpecimenLocale, string> = {
  zh: "预约演示",
  en: "Book demo",
  ja: "デモを見る",
  fr: "Voir la démo",
};

const WORKSPACE_STATUS: Record<SpecimenLocale, string> = {
  zh: "4 种语言已同步",
  en: "4 locales synced",
  ja: "4言語 同期済み",
  fr: "4 langues synchronisées",
};

const TRUST_FEATURES: Record<SpecimenLocale, string>[] = [
  { zh: "零布局抖动", en: "Zero layout shift", ja: "レイアウト崩れなし", fr: "Zéro saut visuel" },
  { zh: "基线精确锁定", en: "Baseline locked", ja: "ベースライン固定", fr: "Alignement stable" },
  { zh: "亚像素平滑缓动", en: "Fluid width easing", ja: "滑らかな幅遷移", fr: "Largeur fluide" },
];

const METRICS_CARDS: { value: string; label: Record<SpecimenLocale, string> }[] = [
  { value: "40+", label: { zh: "受支持语种", en: "Locales ready", ja: "対応言語", fr: "Langues prêtes" } },
  { value: "180ms", label: { zh: "过渡响应", en: "Dissolve curve", ja: "遷移速度", fr: "Transition douce" } },
  { value: "0px", label: { zh: "基线位移", en: "Baseline drift", ja: "基線ズレ", fr: "Décalage ligne" } },
];

const PREVIEW_ROWS: {
  token: string;
  copy: Record<SpecimenLocale, string>;
  state: Record<SpecimenLocale, string>;
}[] = [
  {
    token: "checkout.cta",
    copy: {
      zh: "确认订单并支付",
      en: "Confirm & pay now",
      ja: "注文を確定する",
      fr: "Confirmer et payer",
    },
    state: { zh: "已对齐", en: "Locked", ja: "固定済", fr: "Aligné" },
  },
  {
    token: "nav.billing",
    copy: {
      zh: "账单与用量明细",
      en: "Billing & usage",
      ja: "請求と利用状況",
      fr: "Facturation",
    },
    state: { zh: "已对齐", en: "Locked", ja: "固定済", fr: "Aligné" },
  },
];

export function BilingualTextMorph({
  interactive = false,
  large = false,
  playing = false,
  compact = false,
  params,
}: SpecimenComponentProps) {
  const durationMs = params?.duration ?? 180;
  const blurPx = params?.blur ?? 2.5;
  const staggerMs = params?.stagger ?? 25;
  const [lang, setLang] = useState<SpecimenLocale>("zh");
  const { runAutoDemo, stopAutoDemo } = useAutoDemo(playing, interactive);

  useEffect(() => {
    if (!runAutoDemo) {
      if (!interactive) setLang("zh");
      return;
    }
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setLang((p) => LOCALES[(LOCALES.findIndex((o) => o.id === p) + 1) % LOCALES.length].id);
      }
    }, Math.max(1800, 2100 + durationMs + staggerMs * 3));
    return () => window.clearInterval(id);
  }, [runAutoDemo, interactive, durationMs, staggerMs]);

  const localeSwitcher = (
    <div
      role="group"
      aria-label="Select specimen language"
      data-testid="bilingual-specimen-toggle"
      className={`inline-flex shrink-0 items-center rounded-full bg-black/[0.055] ${compact ? "p-[2px]" : "p-[2.5px]"}`}
    >
      {LOCALES.map((opt) => {
        const active = lang === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={!interactive}
            aria-pressed={active}
            data-locale-option={opt.id}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              stopAutoDemo();
              setLang(opt.id);
            }}
            className={`rounded-full font-medium transition-[color,background-color,box-shadow,transform] duration-150 ease-out ${
              compact
                ? "px-1.5 py-0.5 text-[7px]"
                : "bilingual-card-toggle"
            } ${interactive ? "cursor-pointer enabled:active:scale-[0.96]" : "pointer-events-none"} ${
              active
                ? "bg-white text-[#0B1220] shadow-[0_1px_2px_rgba(15,23,42,0.12)]"
                : "text-[#64748B] hover:text-[#0B1220]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  if (compact) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#FCFDFF] p-3 select-none">
        <div className="flex flex-col items-center gap-1.5 text-center">
          {localeSwitcher}
          <div className="text-[11px] font-semibold text-[#0B1220]">
            <MorphLabel labels={HERO_LINE_1} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={0} align="center" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden select-none ${
        large ? "p-3 sm:p-5" : "p-0"
      }`}
    >
      <BrowserWindowFrame
        url="kinetix.app/locales"
        large={large}
        className={
          large
            ? "h-full max-h-[670px] w-full max-w-[960px] rounded-[16px] shadow-[0_28px_80px_rgba(0,0,0,0.58)] ring-1 ring-white/[0.12]"
            : "h-full w-full"
        }
        toolbarRight={
          <span className="browser-live-pill inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] font-medium text-[#1D4ED8] ring-1 ring-[#2563EB]/15">
            <Globe className="h-[0.95em] w-[0.95em]" strokeWidth={2} aria-hidden="true" />
            <span className="uppercase tabular-nums">{lang}</span>
          </span>
        }
        onClick={(e) => interactive && e.stopPropagation()}
        onPointerDown={(e) => interactive && e.stopPropagation()}
      >
        {/* Top App Navbar */}
        <header className="bilingual-card-header flex shrink-0 flex-wrap items-center justify-between border-b border-black/[0.06] bg-white">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className="bilingual-card-dot inline-flex items-center justify-center rounded-[4px] bg-[#0F172A]"
              >
                <span className="h-[42%] w-[42%] rounded-full bg-[#3B82F6]" />
              </span>
              <span className="bilingual-card-meta font-semibold tracking-[-0.02em] text-[#0B1220]">
                Kinetix
              </span>
            </span>
            <nav aria-label="Landing sections" className="browser-nav-wide bilingual-card-nav items-baseline text-[#526075]">
              {NAV_ITEMS.map((labels, idx) => (
                <span key={idx} className="inline-flex items-baseline font-medium">
                  <MorphLabel
                    labels={labels}
                    lang={lang}
                    durationMs={durationMs}
                    blurPx={blurPx}
                    delayMs={idx * staggerMs}
                    className="bilingual-card-meta"
                  />
                </span>
              ))}
            </nav>
          </div>
          {localeSwitcher}
        </header>

        {/* Full-Height Real Product Operating Body */}
        <div
          className="bilingual-body-stack flex min-h-0 flex-1 flex-col justify-between overflow-hidden"
          style={{
            background:
              "radial-gradient(ellipse at 50% -10%, rgba(37, 99, 235, 0.075) 0%, rgba(252, 253, 255, 0) 56%)",
          }}
        >
          {/* Editorial Hero Section */}
          <div className="bilingual-card-hero flex flex-col items-center text-center">
            <span className="bilingual-card-eyebrow inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/20 bg-[#EFF6FF] font-medium text-[#1D4ED8]">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
              <MorphLabel
                labels={EYEBROW_LABELS}
                lang={lang}
                durationMs={durationMs}
                blurPx={blurPx}
                delayMs={0}
                align="center"
              />
            </span>

            <div className="bilingual-card-h1 flex flex-col items-center font-semibold tracking-[-0.03em] text-[#0B1220]">
              <MorphLabel labels={HERO_LINE_1} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={0} align="center" />
              <MorphLabel labels={HERO_LINE_2} lang={lang} durationMs={durationMs} blurPx={blurPx} delayMs={staggerMs} align="center" />
            </div>

            <p className="bilingual-card-sub text-[#526075]">
              <MorphLabel
                labels={HERO_SUB}
                lang={lang}
                durationMs={durationMs}
                blurPx={blurPx}
                delayMs={staggerMs * 1.5}
                align="center"
              />
            </p>

            <div
              data-testid="bilingual-toolbar-preview"
              className="bilingual-card-nav mt-1 flex flex-wrap items-baseline justify-center"
            >
              <span className="bilingual-card-pill inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#0F172A] font-medium text-white shadow-[0_2px_8px_rgba(15,23,42,0.18)]">
                <MorphLabel
                  labels={PRIMARY_CTA}
                  lang={lang}
                  durationMs={durationMs}
                  blurPx={blurPx}
                  delayMs={staggerMs * 2}
                  className="bilingual-card-label"
                />
                <ArrowRight className="h-[0.95em] w-[0.95em]" strokeWidth={2} aria-hidden="true" />
              </span>

              <span className="bilingual-card-pill inline-flex shrink-0 items-baseline rounded-full border border-black/[0.11] bg-white font-medium text-[#0F172A]">
                <MorphLabel
                  labels={SECONDARY_CTA}
                  lang={lang}
                  durationMs={durationMs}
                  blurPx={blurPx}
                  delayMs={staggerMs * 3}
                  className="bilingual-card-label"
                />
              </span>
            </div>
          </div>

          {/* Live Localization Workspace Preview Panel */}
          <div className="bilingual-workspace-wrap flex min-h-0 flex-1 flex-col justify-end">
            <div className="bilingual-workspace-card flex flex-col overflow-hidden rounded-[14px] border border-slate-200/90 bg-[#F8FAFC] shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              {/* Mini Workspace Top Bar */}
              <div className="bilingual-ws-header flex items-center justify-between border-b border-slate-200/80 bg-white/80">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[#0F172A] font-medium">checkout.locales.json</span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2 py-0.5 font-medium text-[#15803D]">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  <MorphLabel
                    labels={WORKSPACE_STATUS}
                    lang={lang}
                    durationMs={durationMs}
                    blurPx={blurPx}
                    delayMs={staggerMs}
                  />
                </span>
              </div>

              {/* 3-Column Metrics */}
              <div className="bilingual-metrics-grid grid grid-cols-3 border-b border-slate-200/75 bg-white">
                {METRICS_CARDS.map((card, idx) => (
                  <div
                    key={card.value}
                    className={`bilingual-metric-cell flex flex-col ${idx > 0 ? "border-l border-slate-200/70" : ""}`}
                  >
                    <div className="bilingual-metric-val font-semibold tracking-[-0.02em] text-[#0B1220] tabular-nums">
                      {card.value}
                    </div>
                    <div className="bilingual-metric-label font-medium text-[#64748B]">
                      <MorphLabel
                        labels={card.label}
                        lang={lang}
                        durationMs={durationMs}
                        blurPx={blurPx}
                        delayMs={(idx + 1) * staggerMs}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Copy Sync Rows */}
              <div className="bilingual-rows flex flex-col divide-y divide-slate-200/70">
                {PREVIEW_ROWS.map((row, idx) => (
                  <div
                    key={row.token}
                    className="bilingual-row flex items-center justify-between gap-2 bg-[#F8FAFC]/80"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="bilingual-row-key shrink-0 rounded-[5px] bg-slate-200/70 font-mono text-[#475569]">
                        {row.token}
                      </span>
                      <span className="bilingual-row-val truncate font-medium text-[#0F172A]">
                        <MorphLabel
                          labels={row.copy}
                          lang={lang}
                          durationMs={durationMs}
                          blurPx={blurPx}
                          delayMs={(idx + 2) * staggerMs}
                        />
                      </span>
                    </div>
                    <span className="bilingual-row-badge shrink-0 rounded-full border border-slate-200 bg-white font-medium text-[#475569]">
                      <MorphLabel
                        labels={row.state}
                        lang={lang}
                        durationMs={durationMs}
                        blurPx={blurPx}
                        delayMs={(idx + 3) * staggerMs}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Trust / Status Strip */}
        <footer className="bilingual-card-footer flex shrink-0 flex-wrap items-center justify-center border-t border-black/[0.06] bg-[#F5F8FC] text-[#526075]">
          {TRUST_FEATURES.map((labels, idx) => (
            <span key={idx} className="inline-flex items-center gap-1 font-medium">
              <Check className="h-[0.95em] w-[0.95em] text-[#16A34A]" strokeWidth={2.2} aria-hidden="true" />
              <MorphLabel
                labels={labels}
                lang={lang}
                durationMs={durationMs}
                blurPx={blurPx}
                delayMs={idx * staggerMs}
              />
            </span>
          ))}
        </footer>
      </BrowserWindowFrame>
    </div>
  );
}
