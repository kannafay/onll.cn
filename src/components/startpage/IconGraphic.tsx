import type { CSSProperties } from "react"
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
} from "lucide-react"
import { resolveGroupIconId } from "@/data/icons"

export function GroupIconGraphic({
  iconId,
  groupId,
  className,
}: {
  iconId?: string
  groupId?: string
  className?: string
}) {
  const resolved = iconId ?? resolveGroupIconId(groupId ? { id: groupId } : null)
  switch (resolved) {
    case "compass":
      return <CompassIcon className={className} />
    case "sparkles":
      return <SparklesIcon className={className} />
    case "code":
      return <Code2Icon className={className} />
    case "palette":
      return <PaletteIcon className={className} />
    case "book":
      return <BookOpenIcon className={className} />
    case "briefcase":
      return <BriefcaseIcon className={className} />
    case "play":
      return <PlayCircleIcon className={className} />
    case "wrench":
      return <WrenchIcon className={className} />
    case "cloud":
      return <CloudIcon className={className} />
    case "gamepad":
      return <Gamepad2Icon className={className} />
    case "music":
      return <MusicIcon className={className} />
    case "shopping":
      return <ShoppingBagIcon className={className} />
    case "globe":
      return <GlobeIcon className={className} />
    case "star":
      return <StarIcon className={className} />
    default:
      return <FolderIcon className={className} />
  }
}

export function BookmarkPresetIconGraphic({
  iconId,
  className,
  style,
}: {
  iconId: string
  className?: string
  style?: CSSProperties
}) {
  switch (iconId) {
    case "code":
      return <Code2Icon className={className} style={style} />
    case "terminal":
      return <TerminalIcon className={className} style={style} />
    case "server":
      return <ServerIcon className={className} style={style} />
    case "database":
      return <DatabaseIcon className={className} style={style} />
    case "cloud":
      return <CloudIcon className={className} style={style} />
    case "bot":
      return <BotIcon className={className} style={style} />
    case "sparkles":
      return <SparklesIcon className={className} style={style} />
    case "palette":
      return <PaletteIcon className={className} style={style} />
    case "book":
      return <BookOpenIcon className={className} style={style} />
    case "file":
      return <FileTextIcon className={className} style={style} />
    case "play":
      return <PlayCircleIcon className={className} style={style} />
    case "music":
      return <MusicIcon className={className} style={style} />
    case "mail":
      return <MailIcon className={className} style={style} />
    case "shield":
      return <ShieldIcon className={className} style={style} />
    case "wrench":
      return <WrenchIcon className={className} style={style} />
    case "home":
      return <HomeIcon className={className} style={style} />
    case "star":
      return <StarIcon className={className} style={style} />
    case "globe":
    default:
      return <GlobeIcon className={className} style={style} />
  }
}
