import {
  Fragment,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type Ref,
} from "react"
import { defaultFilter } from "cmdk"
import { shortcutModifier } from "@/lib/pageShortcuts"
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
  BACKGROUND_COLOR_PRESETS,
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

const actions = {
  bookmark: ["添加书签", "新增书签", "add bookmark"],
  group: ["新建分组", "新建书签分组", "add group"],
  notes: ["待办", "便签", "todo", "notes", "打开待办与便签"],
  theme: ["切换主题", "theme"],
}

function engineLabels(name: string) {
  return [`设为默认：${name}`, `搜索引擎 ${name}`]
}

// cmdk ranks items within each group. Index exact names once to move
// their group ahead of web search without traversing the rendered rows.
const localSections = new Map<string, string>()
for (const name of Object.values(actions).flat())
  localSections.set(name.toLowerCase(), "actions")
for (const { name } of SEARCH_ENGINES) {
  for (const label of engineLabels(name))
    localSections.set(label.toLowerCase(), "engines")
}
for (const { name } of [...BACKGROUND_STYLES, ...BACKGROUND_COLOR_PRESETS]) {
  localSections.set(name.toLowerCase(), "appearance")
}

// Keep free text searchable, but Enter should execute an exact local match.
function rankCommand(value: string, search: string, keywords?: string[]) {
  const query = search.trim().toLowerCase()
  if (value === "visit-url") return 1
  if (value === "web-search") return 0.9
  if (keywords?.some((keyword) => keyword.toLowerCase() === query)) return 1
  return defaultFilter(value, query, keywords) * 0.8
}

// Keep the full scroll range and both keyboard endpoints. The command list
// only needs to register options near the user, even for a broad search.
const PAGE_SIZE = 20

function BookmarkResultsPage({ rows, edge }: { rows: ReactElement[]; edge: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    const page = ref.current
    if (!page || edge) return
    const observer = new IntersectionObserver(([entry]) => {
      // Removing cmdk's selected option makes it jump to the first result.
      if (entry.isIntersecting || !page.querySelector('[aria-selected="true"]')) {
        setNearby(entry.isIntersecting)
      }
    }, { root: page.closest("[cmdk-list]"), rootMargin: "640px 0px" })
    observer.observe(page)
    return () => observer.disconnect()
  }, [edge])
  return (
    <div ref={ref} style={{ height: `${rows.length * 2.25}rem` }} className="[&>[cmdk-item]]:h-9">
      {(edge || nearby) && rows}
    </div>
  )
}

export interface CommandPaletteHandle {
  isOpen: boolean
  open: (anchor: HTMLElement | null) => void
  close: () => void
  resumeReturn: () => boolean
}

interface CommandPaletteProps {
  ref: Ref<CommandPaletteHandle>
  bookmarks: BookmarkItem[]
  groups: BookmarkGroup[]
  activeEngineId: string
  themeMode: ThemeMode
  backgroundType: BackgroundType
  activePresetId: string
  spotlightColor: string
  onSelectEngine: (engineId: string) => void
  onToggleThemeMode: () => void
  onSelectBackgroundStyle: (backgroundType: BackgroundType) => void
  onSelectColorPreset: (presetId: string) => void
  onOpenNotesDrawer: (anchor: HTMLElement | null) => void
  onCreateBookmark: (anchor: HTMLElement | null) => void
  onCreateGroup: (anchor: HTMLElement | null) => void
}

export function CommandPalette({
  ref,
  bookmarks,
  groups,
  activeEngineId,
  themeMode,
  backgroundType,
  activePresetId,
  spotlightColor,
  onSelectEngine,
  onToggleThemeMode,
  onSelectBackgroundStyle,
  onSelectColorPreset,
  onOpenNotesDrawer,
  onCreateBookmark,
  onCreateGroup,
}: CommandPaletteProps) {
  const [open, setOpen] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const [search, setSearch] = useState("")
  const contentRef = useRef<HTMLDivElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const createBookmarkRef = useRef<HTMLDivElement>(null)
  const createGroupRef = useRef<HTMLDivElement>(null)
  const openNotesRef = useRef<HTMLDivElement>(null)
  const returningFrame =
    '[data-slot="morph-surface-shell"][data-state="closed"]'

  useLayoutEffect(() => {
    const list = resultsRef.current
    if (!list) return
    // cmdk may still scroll to the previous match while reordering results.
    const frame = requestAnimationFrame(() => {
      if (list.scrollTop && list.querySelector("[cmdk-item]")?.ariaSelected === "true") {
        list.scrollTop = 0
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [search])

  // Opening a command should only render the palette, including for toolbar
  // and keyboard triggers that live elsewhere on the page.
  useImperativeHandle(
    ref,
    () => ({
      isOpen: open,
      open(anchor) {
        const frame = contentRef.current?.closest(returningFrame)
        if (anchor !== anchorEl || !frame?.isConnected) {
          setSearch("")
        }
        setAnchorEl(anchor)
        setOpen(true)
      },
      close() {
        setOpen(false)
      },
      resumeReturn() {
        // During its return the dialog still owns focus. Reverse the same
        // surface, retaining its original button, input and search results.
        const frame = contentRef.current?.closest(returningFrame)
        if (!frame?.isConnected || frame.closest("[inert]")) return false
        setOpen(true)
        return true
      },
    }),
    [anchorEl, open]
  )

  const bookmarkTitles = useMemo(
    () => new Set(bookmarks.map((item) => item.title.toLowerCase())),
    [bookmarks]
  )
  const bookmarkIndex = useMemo(() => {
    const groupMap = new Map(groups.map((g) => [g.id, g]))
    return bookmarks.map((bm) => {
      const group = groupMap.get(bm.groupId)
      const value = `${bm.title} ${bm.url} ${bm.description ?? ""} ${group?.name ?? ""}`.trim()
      const keywords = [bm.title]
      const row = (
        <CommandItem
          key={bm.id}
          keywords={keywords}
          value={value}
          onSelect={() => {
            setOpen(false)
            window.open(bm.url, "_blank", "noopener,noreferrer")
          }}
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
          <span
            className="max-w-[42%] shrink-0 truncate font-medium"
            title={bm.title}
          >
            {bm.title}
          </span>
          <span className="max-w-[32%] shrink-2 truncate text-xs text-muted-foreground">
            {getHostname(bm.url)}
          </span>
          {group && (
            <CommandShortcut className="inline-flex max-w-[32%] min-w-0 shrink-0 items-center gap-1">
              <GroupIconGraphic
                iconId={group.icon}
                groupId={group.id}
                className="size-3! opacity-75"
              />
              <span className="truncate" title={group.name}>
                {group.name}
              </span>
            </CommandShortcut>
          )}
        </CommandItem>
      )
      return { value, keywords, row }
    })
  }, [bookmarks, groups])

  const bookmarkCommands = useMemo(() => {
    if (bookmarkIndex.length <= PAGE_SIZE * 4) return bookmarkIndex.map(({ row }) => row)
    // Rank the whole index before paging so an exact offscreen match wins.
    const rows = search.trim()
      ? bookmarkIndex
          .map(({ value, keywords, row }) => ({ score: rankCommand(value, search, keywords), row }))
          .filter(({ score }) => score > 0)
          .sort((a, b) => b.score - a.score)
          .map(({ row }) => row)
      : bookmarkIndex.map(({ row }) => row)
    const count = Math.ceil(rows.length / PAGE_SIZE)
    return (
      <div>
        {Array.from({ length: count }, (_, page) => (
          <BookmarkResultsPage
            key={page}
            edge={page === 0 || page === count - 1}
            rows={rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)}
          />
        ))}
      </div>
    )
  }, [bookmarkIndex, search])

  const activeEngine =
    SEARCH_ENGINES.find((e) => e.id === activeEngineId) ?? SEARCH_ENGINES[0]

  const runAndClose = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  const trimmed = search.trim()
  const isUrl = looksLikeUrl(trimmed)
  const themeAction =
    themeMode === "dark" ? "切换为浅色玻璃模式" : "切换为深色极光模式"
  const sections = [
    <CommandGroup
      key="direct"
      heading={
        <span className="inline-flex items-center gap-1.5">
          <CompassIcon className="size-3 opacity-80" />
          <span>直达与搜索</span>
        </span>
      }
    >
      {isUrl && (
        <CommandItem
          value="visit-url"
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
        value="web-search"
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
      </CommandItem>
    </CommandGroup>,
    <CommandGroup
      key="bookmarks"
      heading={
        <span className="inline-flex items-center gap-1.5">
          <BookmarkIcon className="size-3 opacity-80" />
          <span>书签</span>
        </span>
      }
    >
      {bookmarkCommands}
    </CommandGroup>,
    <CommandGroup
      key="actions"
      heading={
        <span className="inline-flex items-center gap-1.5">
          <ZapIcon className="size-3 opacity-80" />
          <span>快捷操作</span>
        </span>
      }
    >
      <CommandItem
        value="添加书签 新增书签 add bookmark"
        keywords={actions.bookmark}
        ref={createBookmarkRef}
        onSelect={() => onCreateBookmark(createBookmarkRef.current)}
      >
        <PlusIcon />
        <span>添加书签</span>
      </CommandItem>
      <CommandItem
        value="新建分组 add group"
        keywords={actions.group}
        ref={createGroupRef}
        onSelect={() => onCreateGroup(createGroupRef.current)}
      >
        <FolderPlusIcon />
        <span>新建书签分组</span>
      </CommandItem>
      <CommandItem
        value="待办 便签 todo notes"
        keywords={actions.notes}
        ref={openNotesRef}
        onSelect={() => onOpenNotesDrawer(openNotesRef.current)}
      >
        <NotebookPenIcon />
        <span>打开待办与便签</span>
        <CommandShortcut>{shortcutModifier} .</CommandShortcut>
      </CommandItem>
      <CommandItem
        value="切换主题 深色 浅色 theme dark light"
        keywords={[...actions.theme, themeAction]}
        onSelect={() => runAndClose(onToggleThemeMode)}
      >
        {themeMode === "dark" ? <SunIcon /> : <MoonIcon />}
        <span>{themeAction}</span>
      </CommandItem>
    </CommandGroup>,
    <CommandGroup
      key="engines"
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
          keywords={engineLabels(engine.name)}
          onSelect={() => runAndClose(() => onSelectEngine(engine.id))}
        >
          <EngineIcon engineId={engine.id} className="size-4" />
          <span>设为默认：{engine.name}</span>
          {engine.id === activeEngineId && (
            <CommandShortcut>当前</CommandShortcut>
          )}
        </CommandItem>
      ))}
    </CommandGroup>,
    <CommandGroup
      key="appearance"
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
          keywords={[styleOption.name]}
          onSelect={() =>
            runAndClose(() => onSelectBackgroundStyle(styleOption.id))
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
      {BACKGROUND_COLOR_PRESETS.map((preset) => (
        <CommandItem
          key={`color-${preset.id}`}
          value={`色彩 配色 主题 ${preset.name}`}
          keywords={[preset.name]}
          onSelect={() => runAndClose(() => onSelectColorPreset(preset.id))}
        >
          <span
            className="size-3.5 shrink-0 rounded-full shadow-xs"
            style={{ background: preset.swatch }}
          />
          <span>切换配色：{preset.name}</span>
          {preset.id === activePresetId && (
            <CommandShortcut>当前</CommandShortcut>
          )}
        </CommandItem>
      ))}
    </CommandGroup>,
  ]
  if (!trimmed) sections.shift()
  else if (!isUrl) {
    const query = trimmed.toLowerCase()
    const group = bookmarkTitles.has(query)
      ? "bookmarks"
      : query === themeAction
        ? "actions"
        : localSections.get(query)
    const exact = sections.findIndex((section) => section.key === group)
    if (exact > 0) sections.unshift(...sections.splice(exact, 1))
  }

  return (
    <MorphSurface
      open={open}
      anchorEl={anchorEl}
      onOpenChange={setOpen}
      onClosed={() => setSearch("")}
      placement="top-center"
      allowToolbarSwitch
      prepareWhileIdle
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
      <div ref={contentRef}>
        <Command
          label="搜索书签或执行命令"
          filter={rankCommand}
          vimBindings={false}
          className="max-h-(--morph-content-limit) bg-transparent"
        >
          <div data-morph-stagger className="shrink-0">
            <CommandInput
              data-morph-autofocus
              value={search}
              onValueChange={setSearch}
              placeholder="搜索书签、输入网址或执行指令…"
            />
          </div>
          <div
            data-morph-rows="[cmdk-group-heading], [cmdk-item], [cmdk-separator]"
            className="flex min-h-0 flex-col"
          >
            <CommandList ref={resultsRef} className="min-h-0 max-h-[min(52vh,460px)] sm:max-h-[min(58vh,480px)]">
              <CommandEmpty>
                没有匹配的书签或命令，按上方搜索项可直接检索。
              </CommandEmpty>

              {sections.map((section, index) => (
                <Fragment key={section.key}>
                  {index > 0 && <CommandSeparator />}
                  {section}
                </Fragment>
              ))}
            </CommandList>
          </div>
          <div
            data-morph-stagger
            className="hidden shrink-0 items-center justify-between border-t border-border/45 px-4 py-2 text-[11px] text-muted-foreground sm:flex"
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
