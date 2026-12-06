import {
  BookOpenIcon,
  BotIcon,
  BriefcaseIcon,
  CloudIcon,
  Code2Icon,
  CompassIcon,
  DatabaseIcon,
  FileTextIcon,
  FolderIcon,
  Gamepad2Icon,
  GlobeIcon,
  HomeIcon,
  MailIcon,
  MusicIcon,
  PaletteIcon,
  PlayCircleIcon,
  ServerIcon,
  ShieldIcon,
  ShoppingBagIcon,
  SparklesIcon,
  StarIcon,
  TerminalIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react"

export interface IconOption {
  id: string
  label: string
  Icon: LucideIcon
}

export const GROUP_ICON_OPTIONS: IconOption[] = [
  { id: "compass", label: "常用", Icon: CompassIcon },
  { id: "sparkles", label: "效率", Icon: SparklesIcon },
  { id: "code", label: "开发", Icon: Code2Icon },
  { id: "palette", label: "设计", Icon: PaletteIcon },
  { id: "book", label: "阅读", Icon: BookOpenIcon },
  { id: "briefcase", label: "工作", Icon: BriefcaseIcon },
  { id: "play", label: "影音", Icon: PlayCircleIcon },
  { id: "wrench", label: "工具", Icon: WrenchIcon },
  { id: "cloud", label: "云端", Icon: CloudIcon },
  { id: "gamepad", label: "娱乐", Icon: Gamepad2Icon },
  { id: "music", label: "音乐", Icon: MusicIcon },
  { id: "shopping", label: "购物", Icon: ShoppingBagIcon },
  { id: "globe", label: "资讯", Icon: GlobeIcon },
  { id: "star", label: "收藏", Icon: StarIcon },
]

export const BOOKMARK_PRESET_ICONS: IconOption[] = [
  { id: "globe", label: "网页", Icon: GlobeIcon },
  { id: "code", label: "代码", Icon: Code2Icon },
  { id: "terminal", label: "终端", Icon: TerminalIcon },
  { id: "server", label: "服务器", Icon: ServerIcon },
  { id: "database", label: "数据库", Icon: DatabaseIcon },
  { id: "cloud", label: "云服务", Icon: CloudIcon },
  { id: "bot", label: "AI", Icon: BotIcon },
  { id: "sparkles", label: "灵感", Icon: SparklesIcon },
  { id: "palette", label: "设计", Icon: PaletteIcon },
  { id: "book", label: "文档", Icon: BookOpenIcon },
  { id: "file", label: "笔记", Icon: FileTextIcon },
  { id: "play", label: "视频", Icon: PlayCircleIcon },
  { id: "music", label: "音乐", Icon: MusicIcon },
  { id: "mail", label: "邮箱", Icon: MailIcon },
  { id: "shield", label: "安全", Icon: ShieldIcon },
  { id: "wrench", label: "工具", Icon: WrenchIcon },
  { id: "home", label: "主页", Icon: HomeIcon },
  { id: "star", label: "收藏", Icon: StarIcon },
]

export const PRESET_ICON_COLORS = [
  { id: "sky", label: "天青", value: "#38BDF8" },
  { id: "indigo", label: "靛蓝", value: "#818CF8" },
  { id: "emerald", label: "冷翠", value: "#34D399" },
  { id: "amber", label: "琥珀", value: "#F59E0B" },
  { id: "rose", label: "绯红", value: "#FB7185" },
  { id: "violet", label: "紫晶", value: "#C084FC" },
] as const

const DEFAULT_GROUP_ICON_BY_ID: Record<string, string> = {
  "grp-daily": "compass",
  "grp-ai": "sparkles",
  "grp-dev": "code",
  "grp-design": "palette",
  "grp-read": "globe",
  "grp-media": "play",
}

export function resolveGroupIconId(group?: {
  id: string
  icon?: string
} | null): string {
  if (!group) return "compass"
  if (group.icon) return group.icon
  return DEFAULT_GROUP_ICON_BY_ID[group.id] ?? "folder"
}

export function getGroupIcon(iconId?: string, groupId?: string): LucideIcon {
  const resolved =
    iconId ?? (groupId ? DEFAULT_GROUP_ICON_BY_ID[groupId] : undefined)
  return (
    GROUP_ICON_OPTIONS.find((item) => item.id === resolved)?.Icon ?? FolderIcon
  )
}

export function getBookmarkPresetIcon(iconId?: string): LucideIcon | null {
  if (!iconId || iconId === "auto") return null
  return (
    BOOKMARK_PRESET_ICONS.find((item) => item.id === iconId)?.Icon ?? GlobeIcon
  )
}
