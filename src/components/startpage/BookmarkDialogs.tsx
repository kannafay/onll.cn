import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  AlignLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
  BookmarkPlusIcon,
  CheckIcon,
  ChevronDownIcon,
  FolderPenIcon,
  FolderPlusIcon,
  GlobeIcon,
  Link2Icon,
  PaletteIcon,
  PencilIcon,
  SparklesIcon,
  TypeIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import {
  BookmarkPresetIconGraphic,
  GroupIconGraphic,
} from "@/components/startpage/IconGraphic"
import { SiteFaviconImage } from "@/components/startpage/SiteFaviconImage"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  BOOKMARK_PRESET_ICONS,
  GROUP_ICON_OPTIONS,
  PRESET_ICON_COLORS,
  resolveGroupIconId,
} from "@/data/icons"
import {
  resolveLocalSiteIcon,
  resolveLocalSiteIconSrc,
} from "@/data/siteIcons"
import {
  getFaviconUrl,
  getHostname,
  inferTitleFromUrl,
  normalizeUrl,
} from "@/lib/url"
import type { BookmarkGroup, BookmarkItem, ThemeMode } from "@/types/startpage"
import "./bookmark-icon-panels.css"

function isValidBookmarkUrl(raw: string): boolean {
  const normalized = normalizeUrl(raw)
  if (!normalized) return false
  try {
    const parsed = new URL(normalized)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false
    }
    const host = parsed.hostname
    return host === "localhost" || host.includes(".")
  } catch {
    return false
  }
}

const TAB_PILL_SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 28,
  mass: 0.78,
} as const

const PICKER_SPRING = {
  type: "spring",
  stiffness: 460,
  damping: 32,
  mass: 0.72,
} as const

const SELECT_SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden", y: "scroll" },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "leave",
    autoHideDelay: 400,
  },
} as const

const FIELD_LABEL_CLASS =
  "text-[11.5px] font-medium tracking-wide text-muted-foreground/90"

const GLASS_CARD_STYLE = {
  "--spotlight-card-surface": "var(--glass-card-surface)",
  "--spotlight-card-border": "var(--glass-card-border)",
  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
  "--spotlight-card-shadow": "none",
} as React.CSSProperties

const GLASS_INPUT_INNER =
  "h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground placeholder:text-muted-foreground/50 focus:outline-none"

function GlassFieldCard({
  themeMode,
  spotlightColor,
  invalid,
  open,
  className,
  children,
}: {
  themeMode: ThemeMode
  spotlightColor: string
  invalid?: boolean
  open?: boolean
  className?: string
  children: React.ReactNode
}) {
  const isDark = themeMode === "dark"
  return (
    <SpotlightCard
      theme={themeMode}
      spotlightColor={spotlightColor}
      intensity={isDark ? 0.1 : 0.28}
      borderGlow={isDark ? 0.36 : 0.48}
      spotlightSize={200}
      softness={0.85}
      proximity={44}
      data-invalid={invalid ? "true" : undefined}
      data-open={open ? "true" : undefined}
      className={cn(
        "glass-input-field group/input flex h-10 items-center gap-2.5 rounded-lg p-0 px-3",
        className
      )}
      style={GLASS_CARD_STYLE}
    >
      {children}
    </SpotlightCard>
  )
}

export function GlassDialogButton({
  themeMode,
  spotlightColor,
  variant = "secondary",
  type = "button",
  className,
  onClick,
  children,
}: {
  themeMode: ThemeMode
  spotlightColor: string
  variant?: "secondary" | "primary" | "destructive"
  type?: "button" | "submit"
  className?: string
  onClick?: () => void
  children: React.ReactNode
}) {
  const isDark = themeMode === "dark"
  const isPrimary = variant === "primary"
  const isDestructive = variant === "destructive"
  const accentColor = isDestructive ? "#F43F5E" : spotlightColor
  const isTinted = isPrimary || isDestructive

  return (
    <SpotlightCard
      theme={themeMode}
      spotlightColor={accentColor}
      intensity={isTinted ? (isDark ? 0.24 : 0.36) : isDark ? 0.14 : 0.32}
      borderGlow={isTinted ? (isDark ? 0.68 : 0.72) : isDark ? 0.46 : 0.56}
      spotlightSize={150}
      softness={0.85}
      proximity={44}
      className="rounded-full p-0 transition-transform duration-150 active:scale-[0.96]"
      style={
        (isTinted
          ? {
              "--spotlight-card-surface": isDark
                ? `color-mix(in srgb, ${accentColor} ${isDestructive ? 22 : 20}%, rgba(255, 255, 255, 0.07))`
                : `color-mix(in srgb, ${accentColor} ${isDestructive ? 16 : 18}%, rgba(255, 255, 255, 0.86))`,
              "--spotlight-card-border": isDark
                ? `color-mix(in srgb, ${accentColor} 52%, rgba(255, 255, 255, 0.18))`
                : `color-mix(in srgb, ${accentColor} 46%, rgba(15, 23, 42, 0.14))`,
              "--spotlight-card-rim": "var(--glass-rim-diagonal)",
              "--spotlight-card-sheen": "var(--glass-surface-sheen)",
              "--spotlight-card-shadow": isDark
                ? `0 8px 22px -10px color-mix(in srgb, ${accentColor} 48%, transparent)`
                : `0 8px 20px -10px color-mix(in srgb, ${accentColor} 36%, rgba(15, 23, 42, 0.1))`,
            }
          : GLASS_CARD_STYLE) as React.CSSProperties
      }
    >
      <button
        type={type}
        onClick={onClick}
        className={cn(
          "relative z-10 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full px-4.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring",
          isDestructive
            ? isDark
              ? "text-rose-200 hover:text-rose-100"
              : "text-rose-700 hover:text-rose-800"
            : isPrimary
              ? "text-foreground"
              : "text-foreground/78 hover:text-foreground",
          className
        )}
      >
        {children}
      </button>
    </SpotlightCard>
  )
}

interface BookmarkDialogProps {
  open: boolean
  sessionKey: number
  anchorEl?: HTMLElement | null
  onOpenChange: (open: boolean) => void
  themeMode: ThemeMode
  spotlightColor: string
  groups: BookmarkGroup[]
  initialBookmark: BookmarkItem | null
  defaultGroupId: string
  onSave: (payload: {
    id?: string
    title: string
    url: string
    description: string
    groupId: string
    icon?: string
    iconColor?: string
  }) => void
}

function GroupSelectField({
  groups,
  value,
  themeMode,
  spotlightColor,
  onChange,
}: {
  groups: BookmarkGroup[]
  value: string
  themeMode: ThemeMode
  spotlightColor: string
  onChange: (nextId: string) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const reduceMotion = useReducedMotion()
  const [highlight, setHighlight] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selected = groups.find((g) => g.id === value) ?? groups[0] ?? null
  const openMenu = () => {
    triggerRef.current?.focus({ preventScroll: true })
    setHighlight(groups.findIndex((group) => group.id === selected?.id))
    setMenuOpen(true)
  }
  const choose = (group: BookmarkGroup) => {
    onChange(group.id)
    setMenuOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const host = containerRef.current
    if (!menuOpen || !host) return
    const dialog = host.closest('[role="dialog"]')
    const viewport = window.visualViewport
    const place = () => {
      const field = host.getBoundingClientRect()
      const frame = dialog?.getBoundingClientRect()
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      const below = Math.min(bottom, frame?.bottom ?? bottom) - field.bottom
      const above = field.top - Math.max(top, frame?.top ?? top)
      const items = host.querySelector<HTMLElement>(".group-select-options")
      const desired = Math.min(items?.offsetHeight ?? 240, 240) + 16
      const upward = below < desired && above > below
      host.dataset.side = upward ? "above" : "below"
      // Leave space for the trigger gap and the dialog's rounded edge.
      host.style.setProperty(
        "--group-menu-space",
        `${Math.max(0, (upward ? above : below) - 16)}px`
      )
    }
    const onScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.contains(host)) place()
    }
    place()
    dialog?.addEventListener("scroll", onScroll, true)
    window.addEventListener("resize", place)
    viewport?.addEventListener("resize", place)
    return () => {
      dialog?.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("resize", place)
      viewport?.removeEventListener("resize", place)
    }
  }, [menuOpen])

  useLayoutEffect(() => {
    if (!menuOpen || highlight < 0) return
    const option = containerRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${highlight}"]`
    )
    const viewport = option?.closest<HTMLElement>("[data-overlayscrollbars-viewport]")
    if (!option || !viewport) return
    const row = option.getBoundingClientRect()
    const view = viewport.getBoundingClientRect()
    if (row.bottom > view.bottom) viewport.scrollTop += row.bottom - view.bottom + 6
    else if (row.top < view.top) viewport.scrollTop -= view.top - row.top + 6
  }, [highlight, menuOpen])

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault()
        event.stopPropagation()
        setMenuOpen(false)
      }
    }
    document.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [menuOpen])

  return (
    <div ref={containerRef} className="group/group-select relative">
      <GlassFieldCard
        themeMode={themeMode}
        spotlightColor={spotlightColor}
        open={menuOpen}
        className="px-0"
      >
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-labelledby="bm-group-label bm-group-value"
          aria-controls={menuOpen ? "bm-group-list" : undefined}
          aria-activedescendant={
            menuOpen && highlight >= 0 ? `bm-group-option-${highlight}` : undefined
          }
          aria-expanded={menuOpen}
          aria-haspopup="listbox"
          onClick={() => menuOpen ? setMenuOpen(false) : openMenu()}
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              setMenuOpen(false)
              return
            }
            if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
              event.preventDefault()
              if (!menuOpen) openMenu()
              if (event.key === "Home") setHighlight(0)
              else if (event.key === "End") setHighlight(groups.length - 1)
              else if (menuOpen) {
                const next = highlight + (event.key === "ArrowDown" ? 1 : -1)
                setHighlight(Math.max(0, Math.min(groups.length - 1, next)))
              }
            } else if (menuOpen && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault()
              if (groups[highlight]) choose(groups[highlight])
            }
          }}
          className="flex size-full items-center justify-between gap-2 rounded-lg px-3 text-[13.5px] text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected && (
              <GroupIconGraphic
                iconId={selected.icon}
                groupId={selected.id}
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            )}
            <span id="bm-group-value" className="truncate">{selected?.name ?? "选择分组"}</span>
          </span>
          <ChevronDownIcon
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
              menuOpen && "rotate-180"
            )}
          />
        </button>
      </GlassFieldCard>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="bm-group-list"
            data-slot="select-content"
            role="listbox"
            aria-labelledby="bm-group-label"
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 480, damping: 30, mass: 0.65 }
            }
            className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-foreground/[0.12] glass-material-panel text-[13px] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.58),inset_0_1px_0_var(--glass-highlight)] group-data-[side=above]/group-select:top-auto group-data-[side=above]/group-select:bottom-[calc(100%+6px)]"
          >
            <OverlayScrollbarsComponent
              options={SELECT_SCROLLBAR_OPTIONS}
              className="group-select-scroll max-h-[min(15rem,var(--group-menu-space,15rem))]"
            >
              <div className="group-select-options flex flex-col gap-1 p-1.5">
                {groups.map((group, index) => {
                  const active = group.id === value
                  return (
                    <button
                      key={group.id}
                      id={`bm-group-option-${index}`}
                      data-option-index={index}
                      type="button"
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(group)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors pointer-coarse:min-h-11",
                        index === highlight && !active && "bg-foreground/[0.06]",
                        active
                          ? "bg-foreground/[0.09] font-medium text-foreground"
                          : "text-foreground/80 hover:bg-foreground/[0.06] hover:text-foreground"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <GroupIconGraphic
                          iconId={group.icon}
                          groupId={group.id}
                          className="size-3.5 shrink-0 text-muted-foreground"
                        />
                        <span className="truncate">{group.name}</span>
                      </span>
                      {active && (
                        <CheckIcon className="size-3.5 shrink-0 text-foreground/80" />
                      )}
                    </button>
                  )
                })}
              </div>
            </OverlayScrollbarsComponent>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function AutoIconPreview({
  url,
  title,
  themeMode,
  preferSiteFavicon,
}: {
  url: string
  title: string
  themeMode: ThemeMode
  preferSiteFavicon: boolean
}) {
  const valid = isValidBookmarkUrl(url)
  const normalized = valid ? normalizeUrl(url) : ""
  const localIcon =
    !preferSiteFavicon && normalized ? resolveLocalSiteIcon(normalized) : null
  const faviconUrl = localIcon
    ? resolveLocalSiteIconSrc(localIcon, themeMode)
    : normalized
      ? getFaviconUrl(normalized)
      : ""
  const initial = (
    title.trim()[0] ||
    (valid ? inferTitleFromUrl(normalized)[0] : "") ||
    "?"
  ).toUpperCase()

  if (!valid) {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground/70">
        <GlobeIcon className="size-7 stroke-[1.6]" />
      </span>
    )
  }

  if (!faviconUrl) {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-foreground/[0.08] bg-foreground/[0.06] text-sm font-semibold text-foreground/85">
        {initial}
      </span>
    )
  }

  return (
    <SiteFaviconImage
      src={faviconUrl}
      initial={initial}
      invertInDark={Boolean(localIcon?.invertInDark)}
      className="size-9"
      imgClassName="size-9"
    />
  )
}

function BookmarkForm({
  themeMode,
  spotlightColor,
  groups,
  initialBookmark,
  defaultGroupId,
  onSave,
  onClose,
}: Omit<BookmarkDialogProps, "open" | "sessionKey" | "onOpenChange"> & {
  onClose: () => void
}) {
  const isDark = themeMode === "dark"
  const [url, setUrl] = useState(initialBookmark?.url ?? "")
  const [title, setTitle] = useState(initialBookmark?.title ?? "")
  const [description, setDescription] = useState(
    initialBookmark?.description ?? ""
  )
  const [groupId, setGroupId] = useState(
    initialBookmark?.groupId ?? (defaultGroupId || groups[0]?.id || "")
  )
  const hasPresetInit = Boolean(
    initialBookmark?.icon &&
      initialBookmark.icon !== "auto" &&
      initialBookmark.icon !== "favicon"
  )
  const [preferSiteFavicon, setPreferSiteFavicon] = useState(
    initialBookmark?.icon === "favicon"
  )
  const [iconMode, setIconMode] = useState<"auto" | "preset">(
    hasPresetInit ? "preset" : "auto"
  )
  const [presetIcon, setPresetIcon] = useState<string>(
    hasPresetInit ? (initialBookmark?.icon ?? "globe") : "globe"
  )
  const [iconColor, setIconColor] = useState<string>(
    initialBookmark?.iconColor ?? PRESET_ICON_COLORS[0].value
  )
  const [urlError, setUrlError] = useState(false)
  const [autoPanelHeight, setAutoPanelHeight] = useState<number>(40)
  const [presetPanelHeight, setPresetPanelHeight] = useState<number>(140)
  const [hasSwitchedIconMode, setHasSwitchedIconMode] = useState(false)
  const autoPanelRef = useRef<HTMLDivElement>(null)
  const presetPanelRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const autoEl = autoPanelRef.current
    const presetEl = presetPanelRef.current
    const update = () => {
      if (autoEl) {
        const h = autoEl.offsetHeight
        if (h > 0) setAutoPanelHeight(h)
      }
      if (presetEl) {
        const h = presetEl.offsetHeight
        if (h > 0) setPresetPanelHeight(h)
      }
    }
    update()
    const observer = new ResizeObserver(update)
    if (autoEl) observer.observe(autoEl)
    if (presetEl) observer.observe(presetEl)
    return () => observer.disconnect()
  }, [])

  const selectIconMode = (next: typeof iconMode) => {
    if (next === iconMode) return
    setHasSwitchedIconMode(true)
    setIconMode(next)
  }

  const onIconTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    let next: typeof iconMode
    switch (event.key) {
      case "ArrowRight":
      case "ArrowLeft":
        next = iconMode === "auto" ? "preset" : "auto"
        break
      case "Home":
        next = "auto"
        break
      case "End":
        next = "preset"
        break
      default:
        return
    }
    event.preventDefault()
    event.currentTarget.querySelector<HTMLButtonElement>(`#bm-icon-tab-${next}`)?.focus()
    selectIconMode(next)
  }

  const iconPanelHeight =
    iconMode === "auto" ? autoPanelHeight : presetPanelHeight

  const resolvedGroupId = groups.some((g) => g.id === groupId)
    ? groupId
    : (groups[0]?.id ?? "")
  const selectedGroup = groups.find((g) => g.id === resolvedGroupId)

  const validUrl = isValidBookmarkUrl(url)
  const normalizedPreview = validUrl ? normalizeUrl(url) : ""
  const previewHostname = normalizedPreview
    ? getHostname(normalizedPreview)
    : ""
  const hasLocalHdIcon = Boolean(
    normalizedPreview && resolveLocalSiteIcon(normalizedPreview)
  )
  const previewTitle =
    title.trim() ||
    (normalizedPreview ? inferTitleFromUrl(normalizedPreview) : "快捷书签卡片")
  const previewDesc =
    description.trim() || (previewHostname || "example.com")

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!isValidBookmarkUrl(url)) {
      setUrlError(true)
      return
    }
    const normalized = normalizeUrl(url)
    const finalTitle = title.trim() || inferTitleFromUrl(normalized)
    onSave({
      id: initialBookmark?.id,
      title: finalTitle,
      url: normalized,
      description: description.trim(),
      groupId: resolvedGroupId,
      icon:
        iconMode === "preset"
          ? presetIcon
          : preferSiteFavicon
            ? "favicon"
            : undefined,
      iconColor: iconMode === "preset" ? iconColor : undefined,
    })
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div data-morph-stagger>
        <SpotlightCard
          theme={themeMode}
          spotlightColor={iconMode === "preset" ? iconColor : spotlightColor}
          intensity={isDark ? 0.1 : 0.28}
          borderGlow={isDark ? 0.36 : 0.48}
          spotlightSize={220}
          softness={0.85}
          proximity={52}
          className="relative flex items-center gap-3.5 rounded-xl px-3.5 py-3"
          style={
            {
              "--spotlight-card-surface": "var(--glass-card-surface)",
              "--spotlight-card-border": "var(--glass-card-border)",
              "--spotlight-card-rim": "var(--glass-rim-diagonal)",
              "--spotlight-card-sheen": "var(--glass-surface-sheen)",
              "--spotlight-card-shadow": "none",
            } as React.CSSProperties
          }
        >
          <div className="relative flex size-9 shrink-0 items-center justify-center">
            <AnimatePresence mode="popLayout" initial={false}>
              {iconMode === "preset" ? (
                <motion.span
                  key={`preview-preset-${presetIcon}`}
                  initial={{ opacity: 0, scale: 0.72 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.72 }}
                  transition={PICKER_SPRING}
                  className="relative flex size-9 shrink-0 items-center justify-center"
                >
                  <BookmarkPresetIconGraphic
                    iconId={presetIcon}
                    className="relative size-8 stroke-[1.75] transition-colors duration-200"
                    style={{ color: iconColor }}
                  />
                </motion.span>
              ) : (
                <motion.span
                  key={`preview-auto-${preferSiteFavicon ? "favicon" : "brand"}`}
                  initial={{ opacity: 0, scale: 0.72 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.72 }}
                  transition={PICKER_SPRING}
                  className="flex size-9 shrink-0 items-center justify-center"
                >
                  <AutoIconPreview
                    url={url}
                    title={title}
                    themeMode={themeMode}
                    preferSiteFavicon={preferSiteFavicon}
                  />
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="flex h-9 min-w-0 flex-1 flex-col justify-between">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate text-[13.5px] leading-[18px] font-medium text-foreground">
                {previewTitle}
              </span>
              <ArrowUpRightIcon className="size-3.5 shrink-0 text-muted-foreground/60" />
            </div>
            <span className="truncate text-xs leading-[16px] text-muted-foreground/85">
              {previewDesc}
            </span>
          </div>

          {selectedGroup && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-foreground/[0.1] bg-foreground/[0.05] px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              <GroupIconGraphic
                iconId={selectedGroup.icon}
                groupId={selectedGroup.id}
                className="size-3"
              />
              <span>{selectedGroup.name}</span>
            </span>
          )}
        </SpotlightCard>
      </div>

      <div className="flex flex-col gap-3.5">
        <div data-morph-stagger className="flex flex-col gap-1.5">
          <label htmlFor="bm-url" className={FIELD_LABEL_CLASS}>
            网址
          </label>
          <GlassFieldCard
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            invalid={urlError}
          >
            <Link2Icon className="size-3.5 shrink-0 text-muted-foreground/65 transition-colors group-focus-within/input:text-foreground/80" />
            <input
              id="bm-url"
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value)
                if (urlError) setUrlError(false)
              }}
              placeholder="例如 github.com 或 https://reactbits.dev"
              aria-invalid={urlError || undefined}
              className={GLASS_INPUT_INNER}
              data-morph-autofocus
            />
          </GlassFieldCard>
          {urlError && (
            <p className="text-[11.5px] text-destructive">
              请输入有效的网站地址（如 github.com）
            </p>
          )}
        </div>

        <div
          data-morph-stagger
          className="relative z-30 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bm-title" className={FIELD_LABEL_CLASS}>
              名称
            </label>
            <GlassFieldCard
              themeMode={themeMode}
              spotlightColor={spotlightColor}
            >
              <TypeIcon className="size-3.5 shrink-0 text-muted-foreground/65 transition-colors group-focus-within/input:text-foreground/80" />
              <input
                id="bm-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="留空自动提取"
                className={GLASS_INPUT_INNER}
              />
            </GlassFieldCard>
          </div>

          <div className="flex flex-col gap-1.5">
            <span id="bm-group-label" className={FIELD_LABEL_CLASS}>所属分组</span>
            <GroupSelectField
              groups={groups}
              value={resolvedGroupId}
              themeMode={themeMode}
              spotlightColor={spotlightColor}
              onChange={setGroupId}
            />
          </div>
        </div>

        <div data-morph-stagger className="relative z-0 flex flex-col gap-1.5">
          <label htmlFor="bm-desc" className={FIELD_LABEL_CLASS}>
            简介（可选）
          </label>
          <GlassFieldCard
            themeMode={themeMode}
            spotlightColor={spotlightColor}
          >
            <AlignLeftIcon className="size-3.5 shrink-0 text-muted-foreground/65 transition-colors group-focus-within/input:text-foreground/80" />
            <input
              id="bm-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="一句话备注，留空则显示域名"
              className={GLASS_INPUT_INNER}
            />
          </GlassFieldCard>
        </div>

        <div data-morph-stagger className="relative z-0 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className={FIELD_LABEL_CLASS}>卡片图标</span>
            <LayoutGroup id="bookmark-icon-mode-group">
              <SpotlightCard
                theme={themeMode}
                spotlightColor={spotlightColor}
                intensity={isDark ? 0.12 : 0.34}
                borderGlow={isDark ? 0.48 : 0.6}
                spotlightSize={180}
                softness={0.85}
                proximity={40}
                role="tablist"
                aria-label="卡片图标来源"
                onKeyDown={onIconTabKeyDown}
                className="inline-flex items-center gap-0.5 rounded-full p-1"
                style={
                  {
                    "--spotlight-card-surface": "var(--glass-bg)",
                    "--spotlight-card-border": "var(--glass-border-outer)",
                    "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                    "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                    "--spotlight-card-shadow": "none",
                  } as React.CSSProperties
                }
              >
                {(
                  [
                    { id: "auto", label: "自动获取", Icon: SparklesIcon },
                    { id: "preset", label: "预设图标", Icon: PaletteIcon },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = iconMode === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      id={`bm-icon-tab-${id}`}
                      aria-controls={`bm-icon-panel-${id}`}
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      onClick={(event) => {
                        event.currentTarget.focus({ preventScroll: true })
                        selectIconMode(id)
                      }}
                      className={cn(
                        "relative z-10 inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors duration-200",
                        active
                          ? "text-foreground"
                          : "text-foreground/65 hover:text-foreground"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="bookmark-icon-mode-pill"
                          transition={TAB_PILL_SPRING}
                          className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                        />
                      )}
                      <Icon
                        className={cn(
                          "size-3 shrink-0 transition-opacity",
                          active ? "opacity-100" : "opacity-65"
                        )}
                      />
                      <span>{label}</span>
                    </button>
                  )
                })}
              </SpotlightCard>
            </LayoutGroup>
          </div>

          <div
            className="bookmark-icon-panels relative overflow-hidden"
            data-switched={hasSwitchedIconMode || undefined}
            style={{ height: iconPanelHeight }}
          >
            <div
              ref={autoPanelRef}
              role="tabpanel"
              id="bm-icon-panel-auto"
              aria-labelledby="bm-icon-tab-auto"
              aria-hidden={iconMode !== "auto"}
              inert={iconMode !== "auto"}
              tabIndex={iconMode === "auto" && !hasLocalHdIcon ? 0 : undefined}
              className="absolute inset-x-0 top-0 flex min-h-10 items-center justify-between gap-2 rounded-lg border border-[var(--glass-card-border)] bg-[var(--glass-card-surface)] px-3 py-2 text-xs text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex min-w-0 items-center gap-2">
                <SparklesIcon className="size-3.5 shrink-0 text-muted-foreground/80" />
                <span className="truncate">
                  {hasLocalHdIcon
                    ? preferSiteFavicon
                      ? "当前使用在线实时抓取图标"
                      : "已匹配本地高清官方图标"
                    : "优先匹配本地高清官方图标，其次在线抓取"}
                </span>
              </span>
              {hasLocalHdIcon && (
                <button
                  type="button"
                  onClick={() => setPreferSiteFavicon((prev) => !prev)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-foreground/[0.1] bg-foreground/[0.06] px-2 py-0.5 text-[11px] font-medium text-foreground/90 transition-colors hover:bg-foreground/12 hover:text-foreground"
                >
                  <ArrowLeftRightIcon className="size-3" />
                  <span>{preferSiteFavicon ? "用本地高清" : "换在线图标"}</span>
                </button>
              )}
            </div>

            <div
              ref={presetPanelRef}
              role="tabpanel"
              id="bm-icon-panel-preset"
              aria-labelledby="bm-icon-tab-preset"
              aria-hidden={iconMode !== "preset"}
              inert={iconMode !== "preset"}
              className="absolute inset-x-0 top-0 flex flex-col gap-2.5 rounded-xl border border-[var(--glass-card-border)] bg-[var(--glass-card-surface)] p-2"
            >
              <LayoutGroup id="bookmark-preset-icon-grid">
                <div className="grid grid-cols-9 gap-1">
                  {BOOKMARK_PRESET_ICONS.map(({ id, label, Icon }) => {
                    const active = presetIcon === id
                    return (
                      <SimpleTooltip key={id} content={label} side="top">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => setPresetIcon(id)}
                          aria-label={label}
                          aria-pressed={active}
                          className={cn(
                            "relative z-10 flex aspect-square items-center justify-center rounded-md transition-colors",
                            active
                              ? "text-foreground"
                              : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                          )}
                        >
                          {active && (
                            <motion.span
                              layoutId="bookmark-preset-icon-active"
                              transition={PICKER_SPRING}
                              className="absolute inset-0 -z-10 rounded-md border border-foreground/22 bg-foreground/[0.09] shadow-[inset_0_1px_0_var(--glass-highlight)]"
                            />
                          )}
                          <Icon
                            className="size-4 stroke-[1.75]"
                            style={active ? { color: iconColor } : undefined}
                          />
                        </motion.button>
                      </SimpleTooltip>
                    )
                  })}
                </div>
              </LayoutGroup>

              <div className="flex items-center justify-between gap-2 border-t border-foreground/[0.07] px-1 pt-2 pb-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  图标配色
                </span>
                <div className="flex items-center gap-2">
                  {PRESET_ICON_COLORS.map((swatch) => {
                    const active = iconColor === swatch.value
                    return (
                      <SimpleTooltip key={swatch.id} content={swatch.label} side="top">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.14 }}
                          whileTap={{ scale: 0.88 }}
                          onClick={() => setIconColor(swatch.value)}
                          aria-label={`颜色 ${swatch.label}`}
                          aria-pressed={active}
                          className={cn(
                            "relative flex size-5.5 items-center justify-center rounded-full transition-shadow",
                            active &&
                              "ring-2 ring-foreground/85 ring-offset-2 ring-offset-background"
                          )}
                          style={{ backgroundColor: swatch.value }}
                        >
                          {active && (
                            <CheckIcon className="size-3 text-slate-950 stroke-[2.8]" />
                          )}
                        </motion.button>
                      </SimpleTooltip>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        data-morph-stagger
        className="flex flex-col-reverse gap-2 border-t border-foreground/[0.07] pt-4 sm:flex-row sm:justify-end"
      >
        <GlassDialogButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="secondary"
          onClick={onClose}
        >
          取消
        </GlassDialogButton>
        <GlassDialogButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="primary"
          type="submit"
        >
          {initialBookmark ? "保存修改" : "添加书签"}
        </GlassDialogButton>
      </div>
    </form>
  )
}

export function BookmarkDialog({
  open,
  sessionKey,
  anchorEl = null,
  onOpenChange,
  themeMode,
  spotlightColor,
  groups,
  initialBookmark,
  defaultGroupId,
  onSave,
}: BookmarkDialogProps) {
  return (
    <MorphSurface
      open={open}
      onOpenChange={onOpenChange}
      anchorEl={anchorEl}
      placement="center"
      maxWidth={440}
      targetRadius={20}
      themeMode={themeMode}
      ariaLabel={initialBookmark ? "编辑书签" : "添加书签"}
      contentClassName="flex flex-col gap-4.5 p-5 text-sm"
    >
      <span
        aria-hidden="true"
        data-morph-fade
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-20"
        style={{
          background: `radial-gradient(ellipse 80% 100% at 28% 0%, ${spotlightColor}24 0%, transparent 72%)`,
        }}
      />
      <div data-morph-stagger className="flex items-center gap-3 pr-9">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-foreground/[0.09] bg-foreground/[0.05] text-foreground/80 shadow-[inset_0_1px_0_var(--glass-highlight)]">
          {initialBookmark ? (
            <PencilIcon className="size-4" />
          ) : (
            <BookmarkPlusIcon className="size-4" />
          )}
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[15px] leading-none font-semibold tracking-tight text-foreground">
            {initialBookmark ? "编辑书签" : "添加书签"}
          </h2>
          <p className="text-[11.5px] text-muted-foreground/85">
            默认自动匹配站点图标，也可自由挑选预设图标与配色
          </p>
        </div>
      </div>

      <BookmarkForm
        key={sessionKey}
        themeMode={themeMode}
        spotlightColor={spotlightColor}
        groups={groups}
        initialBookmark={initialBookmark}
        defaultGroupId={defaultGroupId}
        onSave={onSave}
        onClose={() => onOpenChange(false)}
      />
    </MorphSurface>
  )
}

interface GroupDialogProps {
  open: boolean
  sessionKey: number
  anchorEl?: HTMLElement | null
  onOpenChange: (open: boolean) => void
  themeMode: ThemeMode
  spotlightColor: string
  initialGroup: BookmarkGroup | null
  onSave: (payload: { id?: string; name: string; icon: string }) => void
}

function GroupForm({
  themeMode,
  spotlightColor,
  initialGroup,
  onSave,
  onClose,
}: Omit<GroupDialogProps, "open" | "sessionKey" | "onOpenChange"> & {
  onClose: () => void
}) {
  const isDark = themeMode === "dark"
  const [name, setName] = useState(initialGroup?.name ?? "")
  const [icon, setIcon] = useState<string>(
    initialGroup ? resolveGroupIconId(initialGroup) : "compass"
  )
  const [invalid, setInvalid] = useState(false)

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setInvalid(true)
      return
    }
    onSave({ id: initialGroup?.id, name: trimmed, icon })
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div data-morph-stagger>
        <SpotlightCard
          theme={themeMode}
          spotlightColor={spotlightColor}
          intensity={isDark ? 0.1 : 0.28}
          borderGlow={isDark ? 0.36 : 0.48}
          spotlightSize={200}
          softness={0.85}
          proximity={48}
          className="relative flex items-center justify-center rounded-xl py-4.5"
          style={
            {
              "--spotlight-card-surface": "var(--glass-card-surface)",
              "--spotlight-card-border": "var(--glass-card-border)",
              "--spotlight-card-rim": "var(--glass-rim-diagonal)",
              "--spotlight-card-sheen": "var(--glass-surface-sheen)",
              "--spotlight-card-shadow": "none",
            } as React.CSSProperties
          }
        >
          <div className="glass-active-pill relative inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium text-foreground">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={icon}
                initial={{ opacity: 0, scale: 0.55, rotate: -20 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.55, rotate: 20 }}
                transition={PICKER_SPRING}
                className="flex items-center justify-center text-foreground/85"
              >
                <GroupIconGraphic iconId={icon} className="size-3.5" />
              </motion.span>
            </AnimatePresence>
            <span>{name.trim() || "分组标题"}</span>
          </div>
        </SpotlightCard>
      </div>

      <div className="flex flex-col gap-3.5">
        <div data-morph-stagger className="flex flex-col gap-1.5">
          <label htmlFor="group-name" className={FIELD_LABEL_CLASS}>
            分组标题
          </label>
          <GlassFieldCard
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            invalid={invalid}
          >
            <FolderPenIcon className="size-3.5 shrink-0 text-muted-foreground/65 transition-colors group-focus-within/input:text-foreground/80" />
            <input
              id="group-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (invalid) setInvalid(false)
              }}
              placeholder="例如：工作、阅读、影音"
              aria-invalid={invalid || undefined}
              className={GLASS_INPUT_INNER}
              data-morph-autofocus
            />
          </GlassFieldCard>
          {invalid && (
            <p className="text-[11.5px] text-destructive">分组标题不能为空</p>
          )}
        </div>

        <div data-morph-stagger className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL_CLASS}>分组图标</span>
          <LayoutGroup id="group-icon-picker-grid">
            <div className="grid grid-cols-7 gap-1 rounded-xl border border-[var(--glass-card-border)] bg-[var(--glass-card-surface)] p-2">
              {GROUP_ICON_OPTIONS.map(({ id, label, Icon }) => {
                const active = icon === id
                return (
                  <SimpleTooltip key={id} content={label} side="top">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setIcon(id)}
                      aria-label={label}
                      aria-pressed={active}
                      className={cn(
                        "relative z-10 flex aspect-square items-center justify-center rounded-md transition-colors",
                        active
                          ? "text-foreground"
                          : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="group-icon-picker-active"
                          transition={PICKER_SPRING}
                          className="absolute inset-0 -z-10 rounded-md border border-foreground/22 bg-foreground/[0.1] shadow-[inset_0_1px_0_var(--glass-highlight)]"
                        />
                      )}
                      <Icon className="size-4" />
                    </motion.button>
                  </SimpleTooltip>
                )
              })}
            </div>
          </LayoutGroup>
        </div>
      </div>

      <div
        data-morph-stagger
        className="flex flex-col-reverse gap-2 border-t border-foreground/[0.07] pt-4 sm:flex-row sm:justify-end"
      >
        <GlassDialogButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="secondary"
          onClick={onClose}
        >
          取消
        </GlassDialogButton>
        <GlassDialogButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="primary"
          type="submit"
        >
          {initialGroup ? "保存分组" : "创建分组"}
        </GlassDialogButton>
      </div>
    </form>
  )
}

export function GroupDialog({
  open,
  sessionKey,
  anchorEl = null,
  onOpenChange,
  themeMode,
  spotlightColor,
  initialGroup,
  onSave,
}: GroupDialogProps) {
  return (
    <MorphSurface
      open={open}
      onOpenChange={onOpenChange}
      anchorEl={anchorEl}
      placement="center"
      maxWidth={392}
      targetRadius={20}
      themeMode={themeMode}
      ariaLabel={initialGroup ? "编辑书签分组" : "新建书签分组"}
      contentClassName="flex flex-col gap-4.5 p-5 text-sm"
    >
      <span
        aria-hidden="true"
        data-morph-fade
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-20"
        style={{
          background: `radial-gradient(ellipse 80% 100% at 28% 0%, ${spotlightColor}24 0%, transparent 72%)`,
        }}
      />
      <div data-morph-stagger className="flex items-center gap-3 pr-9">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-foreground/[0.09] bg-foreground/[0.05] text-foreground/80 shadow-[inset_0_1px_0_var(--glass-highlight)]">
          {initialGroup ? (
            <PencilIcon className="size-4" />
          ) : (
            <FolderPlusIcon className="size-4" />
          )}
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[15px] leading-none font-semibold tracking-tight text-foreground">
            {initialGroup ? "编辑书签分组" : "新建书签分组"}
          </h2>
          <p className="text-[11.5px] text-muted-foreground/85">
            在“管理”面板中可随时拖拽调整顺序
          </p>
        </div>
      </div>

      <GroupForm
        key={sessionKey}
        themeMode={themeMode}
        spotlightColor={spotlightColor}
        initialGroup={initialGroup}
        onSave={onSave}
        onClose={() => onOpenChange(false)}
      />
    </MorphSurface>
  )
}
