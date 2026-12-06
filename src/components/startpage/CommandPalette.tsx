import { useEffect, useRef, useState } from "react"
import {
  ArrowUpRightIcon,
  BookmarkIcon,
  CompassIcon,
  FolderPlusIcon,
  GlobeIcon,
  MoonIcon,
  NotebookPenIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  SunIcon,
  ZapIcon,
} from "lucide-react"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { MorphSurface } from "@/components/ui/morph-surface"
import { EngineIcon } from "@/components/startpage/EngineIcon"
import {
  BookmarkPresetIconGraphic,
  GroupIconGraphic,
} from "@/components/startpage/IconGraphic"
import { PRESET_ICON_COLORS } from "@/data/icons"
import {
  BACKGROUND_PRESETS_MAP,
  BACKGROUND_STYLES,
  SEARCH_ENGINES,
} from "@/data/presets"
import { getHostname, looksLikeUrl, normalizeUrl } from "@/lib/url"
import type {
  BackgroundType,
  BookmarkGroup,
  BookmarkItem,
  ThemeMode,
} from "@/types/startpage"

interface CommandPaletteProps {
  open: boolean
  anchorEl?: HTMLElement | null
  onOpenChange: (open: boolean) => void
  bookmarks: BookmarkItem[]
  groups: BookmarkGroup[]
  activeEngineId: string
  themeMode: ThemeMode
  backgroundType: BackgroundType
  spotlightColor: string
  onSelectEngine: (engineId: string) => void
  onToggleThemeMode: () => void
  onSelectBackgroundTheme: (
    backgroundType: BackgroundType,
    presetId?: string
  ) => void
  onOpenNotesDrawer: () => void
  onCreateBookmark: () => void
  onCreateGroup: () => void
}

export function CommandPalette({
  open,
  anchorEl = null,
  onOpenChange,
  bookmarks,
  groups,
  activeEngineId,
  themeMode,
  backgroundType,
  spotlightColor,
  onSelectEngine,
  onToggleThemeMode,
  onSelectBackgroundTheme,
  onOpenNotesDrawer,
  onCreateBookmark,
  onCreateGroup,
}: CommandPaletteProps) {
  const [search, setSearch] = useState("")
  const commandWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      const input = commandWrapRef.current?.querySelector<HTMLInputElement>(
        'input[data-slot="command-input"]'
      )
      input?.focus({ preventScroll: true })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [open])

  const groupMap = new Map(groups.map((g) => [g.id, g]))
  const activeEngine =
    SEARCH_ENGINES.find((e) => e.id === activeEngineId) ?? SEARCH_ENGINES[0]

  const runAndClose = (fn: () => void) => {
    onOpenChange(false)
    setSearch("")
    fn()
  }

  const trimmed = search.trim()

  return (
    <MorphSurface
      open={open}
      anchorEl={anchorEl}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setSearch("")
      }}
      placement="top-center"
      maxWidth={528}
      topVh={14}
      targetRadius={20}
      showCloseButton={false}
      themeMode={themeMode}
      ariaLabel="全局命令面板"
    >
      <span
        aria-hidden="true"
        data-morph-fade
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-20 opacity-20"
        style={{
          background: `radial-gradient(ellipse 80% 100% at 50% 0%, ${spotlightColor}22 0%, transparent 72%)`,
        }}
      />
      <div ref={commandWrapRef}>
      <Command className="bg-transparent">
        <div data-morph-stagger>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="搜索书签、输入网址或执行指令…"
          />
        </div>
        <div data-morph-stagger>
          <CommandList className="max-h-[min(52vh,460px)] sm:max-h-[min(58vh,480px)]">
          <CommandEmpty>没有匹配的书签或命令，按上方搜索项可直接检索。</CommandEmpty>

          {trimmed && (
            <CommandGroup
              heading={
                <span className="inline-flex items-center gap-1.5">
                  <CompassIcon className="size-3 opacity-80" />
                  <span>直达与搜索</span>
                </span>
              }
            >
              {looksLikeUrl(trimmed) && (
                <CommandItem
                  value={`visit-url-${trimmed}`}
                  onSelect={() =>
                    runAndClose(() =>
                      window.open(
                        normalizeUrl(trimmed),
                        "_blank",
                        "noopener,noreferrer"
                      )
                    )
                  }
                >
                  <GlobeIcon />
                  <span className="truncate">直接访问 {trimmed}</span>
                  <CommandShortcut>URL</CommandShortcut>
                </CommandItem>
              )}
              <CommandItem
                value={`web-search-${trimmed}`}
                onSelect={() =>
                  runAndClose(() =>
                    window.open(
                      activeEngine.urlTemplate.replace(
                        "{q}",
                        encodeURIComponent(trimmed)
                      ),
                      "_blank",
                      "noopener,noreferrer"
                    )
                  )
                }
              >
                <SearchIcon />
                <span className="truncate">
                  使用 {activeEngine.name} 搜索 “{trimmed}”
                </span>
                <CommandShortcut>Enter</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          )}

          <CommandGroup
            heading={
              <span className="inline-flex items-center gap-1.5">
                <BookmarkIcon className="size-3 opacity-80" />
                <span>书签</span>
              </span>
            }
          >
            {bookmarks.map((bm) => {
              const group = groupMap.get(bm.groupId)
              return (
                <CommandItem
                  key={bm.id}
                  value={`${bm.title} ${bm.url} ${bm.description ?? ""} ${group?.name ?? ""}`}
                  onSelect={() =>
                    runAndClose(() =>
                      window.open(bm.url, "_blank", "noopener,noreferrer")
                    )
                  }
                >
                  {bm.icon && bm.icon !== "auto" && bm.icon !== "favicon" ? (
                    <BookmarkPresetIconGraphic
                      iconId={bm.icon}
                      className="size-4"
                      style={{
                        color: bm.iconColor || PRESET_ICON_COLORS[0].value,
                      }}
                    />
                  ) : (
                    <ArrowUpRightIcon className="text-muted-foreground" />
                  )}
                  <span className="truncate font-medium">{bm.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {getHostname(bm.url)}
                  </span>
                  {group && (
                    <CommandShortcut className="inline-flex items-center gap-1">
                      <GroupIconGraphic
                        iconId={group.icon}
                        groupId={group.id}
                        className="size-3! opacity-75"
                      />
                      <span>{group.name}</span>
                    </CommandShortcut>
                  )}
                </CommandItem>
              )
            })}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup
            heading={
              <span className="inline-flex items-center gap-1.5">
                <ZapIcon className="size-3 opacity-80" />
                <span>快捷操作</span>
              </span>
            }
          >
            <CommandItem
              value="新增书签 add bookmark"
              onSelect={() => runAndClose(onCreateBookmark)}
            >
              <PlusIcon />
              <span>新增书签卡片</span>
            </CommandItem>
            <CommandItem
              value="新建分组 add group"
              onSelect={() => runAndClose(onCreateGroup)}
            >
              <FolderPlusIcon />
              <span>新建书签分组</span>
            </CommandItem>
            <CommandItem
              value="待办 便签 todo notes"
              onSelect={() => runAndClose(onOpenNotesDrawer)}
            >
              <NotebookPenIcon />
              <span>打开待办与便签</span>
              <CommandShortcut>⌘.</CommandShortcut>
            </CommandItem>
            <CommandItem
              value="切换主题 深色 浅色 theme dark light"
              onSelect={() => runAndClose(onToggleThemeMode)}
            >
              {themeMode === "dark" ? <SunIcon /> : <MoonIcon />}
              <span>
                切换为{themeMode === "dark" ? "浅色玻璃" : "深色极光"}模式
              </span>
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup
            heading={
              <span className="inline-flex items-center gap-1.5">
                <SearchIcon className="size-3 opacity-80" />
                <span>切换搜索引擎</span>
              </span>
            }
          >
            {SEARCH_ENGINES.map((engine) => (
              <CommandItem
                key={engine.id}
                value={`搜索引擎 ${engine.name}`}
                onSelect={() => runAndClose(() => onSelectEngine(engine.id))}
              >
                <EngineIcon engineId={engine.id} className="size-4" />
                <span>设为默认：{engine.name}</span>
                {engine.id === activeEngineId && (
                  <CommandShortcut>当前</CommandShortcut>
                )}
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup
            heading={
              <span className="inline-flex items-center gap-1.5">
                <SparklesIcon className="size-3 opacity-80" />
                <span>背景与色彩</span>
              </span>
            }
          >
            {BACKGROUND_STYLES.map((styleOption) => (
              <CommandItem
                key={`bg-${styleOption.id}`}
                value={`背景风格 主题 ${styleOption.name} ${styleOption.subtitle}`}
                onSelect={() =>
                  runAndClose(() => onSelectBackgroundTheme(styleOption.id))
                }
              >
                <SparklesIcon className="size-3.5 text-muted-foreground" />
                <span>
                  切换背景：{styleOption.name} · {styleOption.subtitle}
                </span>
                {styleOption.id === backgroundType && (
                  <CommandShortcut>当前</CommandShortcut>
                )}
              </CommandItem>
            ))}
            {BACKGROUND_STYLES.map((styleOption) =>
              BACKGROUND_PRESETS_MAP[styleOption.id].map((preset) => (
                <CommandItem
                  key={`${styleOption.id}-${preset.id}`}
                  value={`背景 配色 主题 ${styleOption.name} ${styleOption.subtitle} ${preset.name}`}
                  onSelect={() =>
                    runAndClose(() =>
                      onSelectBackgroundTheme(styleOption.id, preset.id)
                    )
                  }
                >
                  <span
                    className="size-3.5 shrink-0 rounded-full shadow-xs"
                    style={{ background: preset.swatch }}
                  />
                  <span>
                    {styleOption.name} · {preset.name}
                  </span>
                </CommandItem>
              ))
            )}
          </CommandGroup>
        </CommandList>
        </div>
        <div
          data-morph-stagger
          className="hidden items-center justify-between border-t border-border/45 px-4 py-2 text-[11px] text-muted-foreground/75 sm:flex"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[10px]">
                ↑↓
              </kbd>
              选择
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded bg-foreground/[0.06] px-1.5 py-0.5 text-[10px]">
                ↵
              </kbd>
              执行
            </span>
          </div>
          <span>ONLL 命令面板</span>
        </div>
      </Command>
      </div>
    </MorphSurface>
  )
}
