export type Locale = "zh-CN" | "en-US";

export type FilterCategory = "all" | "component" | "motion";

export function formatCompactCount(value: number, locale: Locale): string {
  if (locale === "zh-CN") {
    if (value < 10000) {
      return String(value);
    }
    const wan = Math.round((value / 10000) * 10) / 10;
    const formatted = Number.isInteger(wan) ? String(wan) : wan.toFixed(1);
    return `${formatted}万`;
  }

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export const MESSAGES = {
  "zh-CN": {
    collections: "收藏夹",
    signIn: "登录",
    comingSoon: "即将上线",
    filterAll: "全部",
    filterComponent: "组件",
    filterMotion: "交互动效",
    copySkill: "复制 SKILL.md",
    copiedSkill: "已复制 SKILL.md",
    flipToSkill: "背面 Skill",
    flipToSkillFull: "翻面查看 SKILL.md",
    flipToNotes: "背面说明",
    flipToFront: "返回正面",
    resetParams: "重置",
    detailNotes: "设计要点",
    save: "收藏",
    saved: "已收藏",
    share: "分享",
    copiedLink: "已复制链接",
    close: "关闭",
    emptyCategoryTitle: (label: string) => `「${label}」分类下暂无样本`,
    viewAllSpecimens: "查看全部样本",
    remove: "移出",
    emptyCollectionsHint: "还没有收藏任何样本 — 点击卡片或详情页的书签图标即可收藏",
    viewsLabel: "浏览",
    likesLabel: "点赞",
  },
  "en-US": {
    collections: "Collections",
    signIn: "Sign in",
    comingSoon: "Coming soon",
    filterAll: "All",
    filterComponent: "Components",
    filterMotion: "Motion",
    copySkill: "Copy SKILL.md",
    copiedSkill: "Copied SKILL.md",
    flipToSkill: "SKILL.md",
    flipToSkillFull: "Flip for SKILL.md",
    flipToNotes: "Notes",
    flipToFront: "Front",
    resetParams: "Reset",
    detailNotes: "Design Notes",
    save: "Save",
    saved: "Saved",
    share: "Share",
    copiedLink: "Link Copied",
    close: "Close",
    emptyCategoryTitle: (label: string) => `No specimens in "${label}" yet`,
    viewAllSpecimens: "View all specimens",
    remove: "Remove",
    emptyCollectionsHint: "No saved specimens yet — click the bookmark icon on any card to save.",
    viewsLabel: "Views",
    likesLabel: "Likes",
  },
} as const;
