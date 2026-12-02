export type Locale = "zh-CN" | "en-US";

export type FilterCategory = "all" | "component" | "typography" | "motion";

export const MESSAGES = {
  "zh-CN": {
    filterAll: "全部",
    filterComponent: "组件",
    filterTypography: "排版",
    filterMotion: "交互动效",
    /** Authored document names — same label in both site locales. */
    flipToDocs: "Prompt / SKILL.md",
    flipBack: "翻回",
    copy: "复制",
    copied: "已复制",
    resetParams: "重置",
    close: "关闭",
    emptyArchiveTitle: "暂无样本",
    emptyCategoryTitle: (label: string) => `「${label}」分类下暂无样本`,
    viewAllSpecimens: "查看全部样本",
    guidesOn: "标尺 ON",
    guidesOff: "标尺 OFF",
    resizeWidthHint: "左右拖拽调整容器宽度（双击重置）",
  },
  "en-US": {
    filterAll: "All",
    filterComponent: "Components",
    filterTypography: "Typography",
    filterMotion: "Motion",
    flipToDocs: "Prompt / SKILL.md",
    flipBack: "Back",
    copy: "Copy",
    copied: "Copied",
    resetParams: "Reset",
    close: "Close",
    emptyArchiveTitle: "No specimens yet",
    emptyCategoryTitle: (label: string) => `No specimens in "${label}" yet`,
    viewAllSpecimens: "View all specimens",
    guidesOn: "Guides ON",
    guidesOff: "Guides OFF",
    resizeWidthHint: "Drag horizontally to resize (double-click to reset)",
  },
} as const;
