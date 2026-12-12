import { GlassActionButton } from "@/components/ui/glass-action-button"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion, useIsPresent, useReducedMotion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import { panelScrollOptions } from "@/lib/scrollbars"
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
import { MorphBody, MorphSurface } from "@/components/ui/morph-surface"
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
  looksLikeUrl,
  normalizeUrl,
} from "@/lib/url"
import type { BookmarkGroup, BookmarkItem, ThemeMode } from "@/types/startpage"
import "./bookmark-icon-panels.css"

function focusInvalid(form: Element, selector: string) {
  const field = form.querySelector<HTMLElement>(selector)
  field?.focus({ preventScroll: true })
  // Wait for the alert to participate in the dialog's scroll layout.
  requestAnimationFrame(() => field?.scrollIntoView({ block: "center", inline: "nearest" }))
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
  "h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground placeholder:text-placeholder focus:outline-none"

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

type EditConflict = "changed" | "deleted" | null

function useFormGuard(
  open: boolean,
  onOpenChange: (open: boolean) => void,
  themeMode: ThemeMode,
  spotlightColor: string
) {
  const formRef = useRef<HTMLFormElement>(null)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) return
    const warn = (event: BeforeUnloadEvent) => {
      if (!formRef.current?.hasAttribute("data-dirty")) return
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [open])
  const handleOpenChange = (nextOpen: boolean) => {
    const form = formRef.current
    if (!form?.hasAttribute("data-dirty")) return onOpenChange(nextOpen)
    // A dirty form already on its way out was submitted or discarded.
    // Don't revive it if the user presses its button during the return.
    if (!nextOpen) setAnchor(form)
    return false
  }
  const confirmation = (
    <MorphSurface
      open={open && !!anchor}
      anchorEl={anchor}
      transition="reveal"
      onOpenChange={() => setAnchor(null)}
      themeMode={themeMode}
      ariaLabel="放弃未保存的修改"
      maxWidth={320}
      showCloseButton={false}
      contentClassName="flex flex-col gap-5 py-5"
    >
      <h2 data-morph-stagger className="mx-5 shrink-0 text-sm font-semibold">放弃未保存的修改？</h2>
      <MorphBody className="px-5">
        <div data-morph-stagger className="flex flex-wrap justify-end gap-2">
          <GlassActionButton
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-morph-autofocus
            onClick={() => setAnchor(null)}
          >
            继续编辑
          </GlassActionButton>
          <GlassActionButton
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            variant="destructive"
            onClick={() => {
              setAnchor(null)
              onOpenChange(false)
            }}
          >
            放弃修改
          </GlassActionButton>
        </div>
      </MorphBody>
    </MorphSurface>
  )
  return { formRef, handleOpenChange, confirmation }
}

interface BookmarkDialogProps {
  open: boolean
  sessionKey: number
  anchorEl?: HTMLElement | null
  onOpenChange: (open: boolean) => void
  onClosed?: () => void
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
  }) => EditConflict
}

function GroupListbox({ children }: { children: React.ReactNode }) {
  const present = useIsPresent()
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      id="bm-group-list"
      data-slot={present ? "select-content" : undefined}
      inert={!present}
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
      className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-foreground/[0.12] glass-material-panel text-[13px] shadow-[var(--glass-shadow),inset_0_1px_0_var(--glass-highlight)] group-data-[side=above]/group-select:top-auto group-data-[side=above]/group-select:bottom-[calc(100%+6px)]"
    >
      {children}
    </motion.div>
  )
}

function GroupSelectField({
  groups,
  value,
  invalid,
  themeMode,
  spotlightColor,
  onChange,
}: {
  groups: BookmarkGroup[]
  value: string
  invalid: boolean
  themeMode: ThemeMode
  spotlightColor: string
  onChange: (nextId: string) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selected = groups.find((g) => g.id === value)
  const openMenu = () => {
    triggerRef.current?.focus({ preventScroll: true })
    setHighlight(Math.max(0, groups.findIndex((group) => group.id === selected?.id)))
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
    const scrollArea = host.closest("[data-overlayscrollbars-viewport]")
    const viewport = window.visualViewport
    const place = () => {
      const field = host.getBoundingClientRect()
      const frame = scrollArea?.getBoundingClientRect()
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
    place()
    scrollArea?.addEventListener("scroll", place)
    window.addEventListener("resize", place)
    viewport?.addEventListener("resize", place)
    return () => {
      scrollArea?.removeEventListener("scroll", place)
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

  useLayoutEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing && event.keyCode !== 229) {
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
          id="bm-group"
          type="button"
          role="combobox"
          aria-labelledby="bm-group-label bm-group-value"
          aria-required="true"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "bm-group-error" : undefined}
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
            <span id="bm-group-value" className={cn("truncate motion-safe:transition-colors", !selected && "text-muted-foreground")}>
              {selected?.name ?? "选择分组"}
            </span>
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
          <GroupListbox>
            <OverlayScrollbarsComponent
              options={panelScrollOptions}
              className="max-h-[min(15rem,var(--group-menu-space,15rem))]"
            >
              <div data-option-flow="list" className="group-select-options flex flex-col gap-1 px-2 py-1.5">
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
          </GroupListbox>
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
  const valid = looksLikeUrl(url)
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
  formRef,
  themeMode,
  spotlightColor,
  groups,
  initialBookmark,
  defaultGroupId,
  onSave,
  onClose,
}: Omit<BookmarkDialogProps, "open" | "sessionKey" | "onOpenChange"> & {
  formRef: React.Ref<HTMLFormElement>
  onClose: () => void
}) {
  const isDark = themeMode === "dark"
  const [url, setUrl] = useState(initialBookmark?.url ?? "")
  const [title, setTitle] = useState(initialBookmark?.title ?? "")
  const [description, setDescription] = useState(
    initialBookmark?.description ?? ""
  )
  const [groupId, setGroupId] = useState(
    initialBookmark?.groupId ?? defaultGroupId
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
  const [groupError, setGroupError] = useState(false)
  const [conflict, setConflict] = useState<EditConflict>(null)
  const iconChanged =
    (iconMode === "preset") !== hasPresetInit ||
    (iconMode === "preset"
      ? presetIcon !== initialBookmark?.icon ||
        iconColor !== (initialBookmark?.iconColor ?? PRESET_ICON_COLORS[0].value)
      : preferSiteFavicon !== (initialBookmark?.icon === "favicon"))
  const dirty =
    url !== (initialBookmark?.url ?? "") ||
    title !== (initialBookmark?.title ?? "") ||
    description !== (initialBookmark?.description ?? "") ||
    groupId !== (initialBookmark?.groupId ?? defaultGroupId) ||
    iconChanged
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

  const selectedGroup = groups.find((g) => g.id === groupId)

  const validUrl = looksLikeUrl(url)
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
    if (!validUrl) {
      setUrlError(true)
      focusInvalid(event.currentTarget, "#bm-url")
      return
    }
    if (!selectedGroup) {
      setGroupError(true)
      focusInvalid(event.currentTarget, "#bm-group")
      return
    }
    const normalized = normalizeUrl(url)
    const finalTitle = title.trim() || inferTitleFromUrl(normalized)
    const icon = iconMode === "preset" ? presetIcon : preferSiteFavicon ? "favicon" : undefined
    const issue = onSave({
      id: conflict ? undefined : initialBookmark?.id,
      title: finalTitle,
      url: normalized,
      description: description.trim(),
      groupId: selectedGroup.id,
      icon: iconChanged ? icon : initialBookmark?.icon,
      iconColor: !iconChanged
        ? initialBookmark?.iconColor
        : iconMode === "preset" ? iconColor : undefined,
    })
    if (!issue) onClose()
    else {
      setConflict(issue)
      focusInvalid(event.currentTarget, '[type="submit"]')
    }
  }

  return (
    <form ref={formRef} data-dirty={dirty || undefined} onSubmit={handleSubmit} className="flex flex-col gap-4">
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
              <ArrowUpRightIcon className="size-3.5 shrink-0 text-muted-foreground/80" />
            </div>
            <span className="truncate text-xs leading-[16px] text-muted-foreground">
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
            <Link2Icon className="size-3.5 shrink-0 text-muted-foreground/85 transition-colors group-focus-within/input:text-foreground/80" />
            <input
              id="bm-url"
              type="text"
              name="url"
              inputMode="url"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value)
                if (urlError) setUrlError(false)
              }}
              placeholder="例如 github.com 或 https://reactbits.dev"
              aria-invalid={urlError || undefined}
              aria-describedby={urlError ? "bm-url-error" : undefined}
              className={GLASS_INPUT_INNER}
              data-morph-autofocus
            />
          </GlassFieldCard>
          {urlError && (
            <p id="bm-url-error" role="alert" className="text-[11.5px] text-destructive">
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
              <TypeIcon className="size-3.5 shrink-0 text-muted-foreground/85 transition-colors group-focus-within/input:text-foreground/80" />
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
              value={groupId}
              invalid={groupError}
              themeMode={themeMode}
              spotlightColor={spotlightColor}
              onChange={(nextId) => {
                setGroupId(nextId)
                setGroupError(false)
              }}
            />
            {groupError && (
              <p id="bm-group-error" role="alert" className="text-[11.5px] text-destructive">
                请选择所属分组
              </p>
            )}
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
            <AlignLeftIcon className="size-3.5 shrink-0 text-muted-foreground/85 transition-colors group-focus-within/input:text-foreground/80" />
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

      {conflict && (
        <p role="alert" className="text-xs text-destructive">此书签已在其他标签页{conflict === "deleted" ? "删除" : "修改"}，可另存为新书签。</p>
      )}
      <div
        data-morph-stagger
        className="flex flex-col-reverse gap-2 border-t border-foreground/[0.07] pt-4 sm:flex-row sm:justify-end"
      >
        <GlassActionButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="secondary"
          onClick={onClose}
        >
          取消
        </GlassActionButton>
        <GlassActionButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="primary"
          type="submit"
        >
          {conflict ? "另存为新书签" : initialBookmark ? "保存修改" : "添加书签"}
        </GlassActionButton>
      </div>
    </form>
  )
}

export function BookmarkDialog({
  open,
  sessionKey,
  anchorEl = null,
  onOpenChange,
  onClosed,
  themeMode,
  spotlightColor,
  groups,
  initialBookmark,
  defaultGroupId,
  onSave,
}: BookmarkDialogProps) {
  const guard = useFormGuard(open, onOpenChange, themeMode, spotlightColor)
  return (
    <MorphSurface
      open={open}
      onOpenChange={guard.handleOpenChange}
      onClosed={onClosed}
      anchorEl={anchorEl}
      placement="center"
      maxWidth={440}
      targetRadius={20}
      themeMode={themeMode}
      ariaLabel={initialBookmark ? "编辑书签" : "添加书签"}
      contentClassName="flex flex-col gap-4.5 py-5 text-sm"
    >
      <span
        aria-hidden="true"
        data-morph-fade
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-20"
        style={{
          background: `radial-gradient(ellipse 80% 100% at 28% 0%, ${spotlightColor}24 0%, transparent 72%)`,
        }}
      />
      <div data-morph-stagger className="mx-5 flex shrink-0 items-center gap-3 pr-9">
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
          <p className="text-[11.5px] text-muted-foreground">
            默认自动匹配站点图标，也可自由挑选预设图标与配色
          </p>
        </div>
      </div>

      <MorphBody className="px-5">
        <BookmarkForm
          key={sessionKey}
          formRef={guard.formRef}
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          groups={groups}
          initialBookmark={initialBookmark}
          defaultGroupId={defaultGroupId}
          onSave={onSave}
          onClose={() => onOpenChange(false)}
        />
      </MorphBody>
      {guard.confirmation}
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
  onSave: (payload: { id?: string; name: string; icon?: string }) => EditConflict
}

function GroupForm({
  formRef,
  themeMode,
  spotlightColor,
  initialGroup,
  onSave,
  onClose,
}: Omit<GroupDialogProps, "open" | "sessionKey" | "onOpenChange"> & {
  formRef: React.Ref<HTMLFormElement>
  onClose: () => void
}) {
  const isDark = themeMode === "dark"
  const [name, setName] = useState(initialGroup?.name ?? "")
  const initialIcon = initialGroup ? resolveGroupIconId(initialGroup) : "compass"
  const [icon, setIcon] = useState<string>(initialIcon)
  const [invalid, setInvalid] = useState(false)
  const [conflict, setConflict] = useState<EditConflict>(null)
  const dirty = name !== (initialGroup?.name ?? "") || icon !== initialIcon

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setInvalid(true)
      focusInvalid(event.currentTarget, "#group-name")
      return
    }
    const issue = onSave({
      id: conflict ? undefined : initialGroup?.id,
      name: trimmed,
      icon: initialGroup && icon === initialIcon ? initialGroup.icon : icon,
    })
    if (!issue) onClose()
    else {
      setConflict(issue)
      focusInvalid(event.currentTarget, '[type="submit"]')
    }
  }

  return (
    <form ref={formRef} data-dirty={dirty || undefined} onSubmit={handleSubmit} className="flex flex-col gap-4">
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
            <FolderPenIcon className="size-3.5 shrink-0 text-muted-foreground/85 transition-colors group-focus-within/input:text-foreground/80" />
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
              aria-describedby={invalid ? "group-name-error" : undefined}
              className={GLASS_INPUT_INNER}
              data-morph-autofocus
            />
          </GlassFieldCard>
          {invalid && (
            <p id="group-name-error" role="alert" className="text-[11.5px] text-destructive">分组标题不能为空</p>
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

      {conflict && (
        <p role="alert" className="text-xs text-destructive">此分组已在其他标签页{conflict === "deleted" ? "删除" : "修改"}，可另存为新分组。</p>
      )}
      <div
        data-morph-stagger
        className="flex flex-col-reverse gap-2 border-t border-foreground/[0.07] pt-4 sm:flex-row sm:justify-end"
      >
        <GlassActionButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="secondary"
          onClick={onClose}
        >
          取消
        </GlassActionButton>
        <GlassActionButton
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          variant="primary"
          type="submit"
        >
          {conflict ? "另存为新分组" : initialGroup ? "保存分组" : "创建分组"}
        </GlassActionButton>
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
  const guard = useFormGuard(open, onOpenChange, themeMode, spotlightColor)
  return (
    <MorphSurface
      open={open}
      onOpenChange={guard.handleOpenChange}
      anchorEl={anchorEl}
      placement="center"
      maxWidth={392}
      targetRadius={20}
      themeMode={themeMode}
      ariaLabel={initialGroup ? "编辑书签分组" : "新建书签分组"}
      contentClassName="flex flex-col gap-4.5 py-5 text-sm"
    >
      <span
        aria-hidden="true"
        data-morph-fade
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-20"
        style={{
          background: `radial-gradient(ellipse 80% 100% at 28% 0%, ${spotlightColor}24 0%, transparent 72%)`,
        }}
      />
      <div data-morph-stagger className="mx-5 flex shrink-0 items-center gap-3 pr-9">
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
          <p className="text-[11.5px] text-muted-foreground">
            可在分组管理中拖动调整顺序
          </p>
        </div>
      </div>

      <MorphBody className="px-5">
        <GroupForm
          key={sessionKey}
          formRef={guard.formRef}
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          initialGroup={initialGroup}
          onSave={onSave}
          onClose={() => onOpenChange(false)}
        />
      </MorphBody>
      {guard.confirmation}
    </MorphSurface>
  )
}
