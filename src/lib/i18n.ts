export type Locale = "zh-CN" | "en-US";

export type FilterCategory = "motion" | "component" | "layout" | "typography";

export type ViewCategory = FilterCategory | "all";

export const MESSAGES = {
  "zh-CN": {
    filterAll: "全部",
    filterMotion: "动效",
    filterComponent: "组件",
    filterLayout: "布局",
    filterTypography: "排版",
    copyCode: "复制 Code",
    copiedCode: "已复制 Code",
    copyPrompt: "复制 Prompt",
    copiedPrompt: "已复制 Prompt",
    emptyArchiveTitle: "暂无示例",
    emptyCategoryTitle: (label: string) => `${label} 分类暂未收录`,
    backToDefault: "返回全部",
    categoryFilterLabel: "样本分类筛选",
    benchLabel: "交互示例列表",
    skipToContent: "跳至主内容",
    pageHeading: "LookDesign 交互 UI 示例库",
    specimenCount: (n: number) => `${n} 个示例`,
    likeSpecimen: (title: string) => `点赞「${title}」`,
  },
  "en-US": {
    filterAll: "All",
    filterMotion: "Motion",
    filterComponent: "Component",
    filterLayout: "Layout",
    filterTypography: "Typography",
    copyCode: "Copy Code",
    copiedCode: "Copied Code",
    copyPrompt: "Copy Prompt",
    copiedPrompt: "Copied Prompt",
    emptyArchiveTitle: "Nothing here yet",
    emptyCategoryTitle: (label: string) => `Nothing in ${label} yet`,
    backToDefault: "Back to All",
    categoryFilterLabel: "Category filter",
    benchLabel: "Interactive UI demos",
    skipToContent: "Skip to main content",
    pageHeading: "LookDesign Interactive UI Demos",
    specimenCount: (n: number) => `${n} ${n === 1 ? "demo" : "demos"}`,
    likeSpecimen: (title: string) => `Like ${title}`,
  },
} as const;
