import type {
  AuroraPreset,
  BookmarkGroup,
  BookmarkItem,
  NoteItem,
  SearchEngine,
  ThemeSettings,
  TodoItem,
  WeatherCity,
} from "@/types/startpage"

export const STORAGE_KEYS = {
  theme: "onll:theme:v1",
  engine: "onll:engine:v1",
  groups: "onll:groups:v1",
  bookmarks: "onll:bookmarks:v1",
  todos: "onll:todos:v1",
  notes: "onll:notes:v1",
  weatherCity: "onll:weather-city:v1",
  weatherCache: "onll:weather-cache:v1",
} as const

export const AURORA_PRESETS: AuroraPreset[] = [
  {
    id: "boreal",
    name: "深海极光",
    darkStops: ["#1D4ED8", "#0D9488", "#4338CA"],
    lightStops: ["#38BDF8", "#34D399", "#818CF8"],
    spotlight: "#38BDF8",
    swatch: "linear-gradient(135deg, #2563EB, #0D9488, #4F46E5)",
  },
  {
    id: "nordic-dusk",
    name: "暗夜紫晶",
    darkStops: ["#5B21B6", "#9D174D", "#1E40AF"],
    lightStops: ["#C084FC", "#F472B6", "#60A5FA"],
    spotlight: "#C084FC",
    swatch: "linear-gradient(135deg, #7C3AED, #DB2777, #2563EB)",
  },
  {
    id: "emerald-mist",
    name: "幽林冷翠",
    darkStops: ["#047857", "#0E7490", "#1E3A8A"],
    lightStops: ["#34D399", "#22D3EE", "#60A5FA"],
    spotlight: "#2DD4BF",
    swatch: "linear-gradient(135deg, #059669, #0891B2, #1D4ED8)",
  },
  {
    id: "solar-amber",
    name: "暮光流金",
    darkStops: ["#B45309", "#9F1239", "#3730A3"],
    lightStops: ["#FBBF24", "#FB7185", "#A78BFA"],
    spotlight: "#F59E0B",
    swatch: "linear-gradient(135deg, #D97706, #E11D48, #4F46E5)",
  },
]

export const DEFAULT_THEME: ThemeSettings = {
  mode: "dark",
  modePreference: "dark",
  schedule: {
    lightStart: "07:00",
    darkStart: "19:00",
  },
  auroraPresetId: "boreal",
  auroraIntensity: "soft",
  showSeconds: false,
  auroraPaused: false,
}

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: "google",
    name: "Google",
    urlTemplate: "https://www.google.com/search?q={q}",
    placeholder: "搜索网页或直接输入网址…",
    accent: "#4285F4",
    badge: "G",
  },
  {
    id: "bing",
    name: "Bing",
    urlTemplate: "https://www.bing.com/search?q={q}",
    placeholder: "使用必应搜索，或直接输入网址…",
    accent: "#008373",
    badge: "B",
  },
  {
    id: "baidu",
    name: "百度",
    urlTemplate: "https://www.baidu.com/s?wd={q}",
    placeholder: "百度一下，或直接输入网址…",
    accent: "#2932E1",
    badge: "度",
  },
  {
    id: "github",
    name: "GitHub",
    urlTemplate: "https://github.com/search?q={q}",
    placeholder: "搜索 GitHub 仓库、代码或议题…",
    accent: "#A855F7",
    badge: "GH",
  },
  {
    id: "bilibili",
    name: "Bilibili",
    urlTemplate: "https://search.bilibili.com/all?keyword={q}",
    placeholder: "搜索哔哩哔哩视频、UP 主或专栏…",
    accent: "#FB7299",
    badge: "B站",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    urlTemplate: "https://www.perplexity.ai/search?q={q}",
    placeholder: "向 Perplexity 发起 AI 联网检索…",
    accent: "#22D3EE",
    badge: "AI",
  },
]

export const DEFAULT_GROUPS: BookmarkGroup[] = [
  { id: "grp-daily", name: "常用", icon: "compass" },
  { id: "grp-ai", name: "AI 与效率", icon: "sparkles" },
  { id: "grp-dev", name: "开发工具", icon: "code" },
  { id: "grp-design", name: "设计灵感", icon: "palette" },
]

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: "bm-github",
    groupId: "grp-daily",
    title: "GitHub",
    url: "https://github.com",
    description: "代码托管与开源协作",
  },
  {
    id: "bm-vercel",
    groupId: "grp-daily",
    title: "Vercel",
    url: "https://vercel.com",
    description: "前端部署与边缘托管",
  },
  {
    id: "bm-bilibili",
    groupId: "grp-daily",
    title: "哔哩哔哩",
    url: "https://www.bilibili.com",
    description: "视频与学习社区",
  },
  {
    id: "bm-youtube",
    groupId: "grp-daily",
    title: "YouTube",
    url: "https://www.youtube.com",
    description: "全球视频平台",
  },
  {
    id: "bm-chatgpt",
    groupId: "grp-ai",
    title: "ChatGPT",
    url: "https://chatgpt.com",
    description: "AI 对话与写作助手",
  },
  {
    id: "bm-claude",
    groupId: "grp-ai",
    title: "Claude",
    url: "https://claude.ai",
    description: "长文本与编程助手",
  },
  {
    id: "bm-perplexity",
    groupId: "grp-ai",
    title: "Perplexity",
    url: "https://www.perplexity.ai",
    description: "AI 联网问答搜索",
  },
  {
    id: "bm-notion",
    groupId: "grp-ai",
    title: "Notion",
    url: "https://www.notion.so",
    description: "知识库与文档协作",
  },
  {
    id: "bm-reactbits",
    groupId: "grp-dev",
    title: "React Bits",
    url: "https://reactbits.dev",
    description: "React 动效组件库",
  },
  {
    id: "bm-shadcn",
    groupId: "grp-dev",
    title: "shadcn/ui",
    url: "https://ui.shadcn.com",
    description: "现代 React 组件体系",
  },
  {
    id: "bm-tailwind",
    groupId: "grp-dev",
    title: "Tailwind CSS",
    url: "https://tailwindcss.com",
    description: "原子化 CSS 文档",
  },
  {
    id: "bm-mdn",
    groupId: "grp-dev",
    title: "MDN Web Docs",
    url: "https://developer.mozilla.org",
    description: "Web 标准技术文档",
  },
  {
    id: "bm-figma",
    groupId: "grp-design",
    title: "Figma",
    url: "https://www.figma.com",
    description: "在线界面设计协作",
  },
  {
    id: "bm-lucide",
    groupId: "grp-design",
    title: "Lucide Icons",
    url: "https://lucide.dev",
    description: "极简矢量图标库",
  },
  {
    id: "bm-excalidraw",
    groupId: "grp-design",
    title: "Excalidraw",
    url: "https://excalidraw.com",
    description: "手绘风格白板草图",
  },
  {
    id: "bm-unsplash",
    groupId: "grp-design",
    title: "Unsplash",
    url: "https://unsplash.com",
    description: "高质摄影图库",
  },
]

export const DEFAULT_TODOS: TodoItem[] = [
  {
    id: "todo-1",
    text: "整理常用书签分组，按自己的习惯增删卡片",
    done: false,
    createdAt: Date.now() - 3600_000,
  },
  {
    id: "todo-2",
    text: "按 Ctrl + K 体验全局命令面板",
    done: false,
    createdAt: Date.now() - 1800_000,
  },
]

export const DEFAULT_NOTES: NoteItem[] = [
  {
    id: "note-welcome",
    title: "快捷提示",
    content:
      "• 搜索框聚焦时按 Tab 可快速切换搜索引擎，直接输入网址可回车访问。\n• 按 Ctrl + K（macOS 为 ⌘ + K）随时唤起命令面板。\n• 所有书签、待办、便签与主题均自动保存在本地浏览器，可在右上角设置中一键导入/导出备份。",
    updatedAt: Date.now(),
  },
]

export const DEFAULT_WEATHER_CITY: WeatherCity = {
  name: "上海",
  admin1: "上海市",
  country: "中国",
  latitude: 31.2304,
  longitude: 121.4737,
}
