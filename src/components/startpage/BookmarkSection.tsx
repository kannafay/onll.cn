import { GlassActionButton, GlassCloseButton } from "@/components/ui/glass-action-button"
import {
  cloneElement,
  memo,
  startTransition,
  useOptimistic,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { AnimatePresence, motion, spring, useIsPresent, usePresenceData } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import { panelScrollOptions } from "@/lib/scrollbars"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import type {
  DragEndEvent,
  DragStartEvent,
  DropAnimation,
  KeyboardSensorProps,
} from "@dnd-kit/core"
import {
  restrictToParentElement,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers"
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS as DndCSS } from "@dnd-kit/utilities"
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  GripVerticalIcon,
  PencilIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import {
  BookmarkPresetIconGraphic,
  GroupIconGraphic,
} from "@/components/startpage/IconGraphic"
import { SiteFaviconImage } from "@/components/startpage/SiteFaviconImage"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip, Tooltip, TooltipContent } from "@/components/ui/tooltip"
import { PRESET_ICON_COLORS } from "@/data/icons"
import {
  resolveLocalSiteIcon,
  resolveLocalSiteIconSrc,
} from "@/data/siteIcons"
import { useSmoothHorizontalScroll } from "@/hooks/useSmoothHorizontalScroll"
import { EASE_AURORA_EXPO, gsap } from "@/lib/gsap"
import { getFaviconUrl, getHostname } from "@/lib/url"
import type { BookmarkGroup, BookmarkItem, ThemeMode } from "@/types/startpage"
import { BookmarkGroupIcon, BookmarkGroupPicker, type BookmarkGroupTab } from "./BookmarkGroupPicker"
import { BookmarkToolbarButton } from "./BookmarkToolbarButton"
import { playBookmarkFoldMotion, type BookmarkFoldMotion } from "./bookmark-fold-motion"
import "./bookmark-card.css"
import "./card-actions.css"

const BOOKMARK_DROP_ANIMATION: DropAnimation = {
  duration: 210,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: "0.35",
      },
    },
  }),
}

const SORT_KEYS = new Set([
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Enter", "Tab", "Escape",
])

class SortableKeyboardSensor extends KeyboardSensor {
  constructor(props: KeyboardSensorProps) {
    super(props)
    const handle = props.activeNode.activatorNode.current
    if (!handle) return

    // dnd-kit subscribes on the next task so the pickup key cannot also drop.
    // Input from this handle can arrive before that subscription is installed.
    const pending: KeyboardEvent[] = []
    let forwarded: KeyboardEvent | null = null
    const collect = (event: KeyboardEvent) => {
      if (event === props.event || event === forwarded || !SORT_KEYS.has(event.code)) return
      event.preventDefault()
      event.stopPropagation()
      pending.push(event)
    }
    const forward = () => {
      const key = pending.shift()
      if (key && props.context.current.active?.id === props.active) {
        forwarded = new KeyboardEvent("keydown", key)
        handle.dispatchEvent(forwarded)
        if (pending.length) {
          // Let the updated drop target render before the next movement or drop.
          window.requestAnimationFrame(forward)
          return
        }
      }
      handle.removeEventListener("keydown", collect)
    }
    handle.addEventListener("keydown", collect)
    window.setTimeout(forward, 0)
  }
}

export interface BookmarkSectionHandle {
  activeGroupId: string
  selectGroup: (groupId: string) => void
  closePicker: () => void
  reveal: (id: string) => void
}

interface BookmarkSectionProps {
  ref: React.Ref<BookmarkSectionHandle>
  groups: BookmarkGroup[]
  bookmarks: BookmarkItem[]
  themeMode: ThemeMode
  spotlightColor: string
  onIntroInterrupt?: () => void
  onCreateGroup: (anchorEl?: HTMLElement | null) => void
  onEditGroup: (group: BookmarkGroup, anchorEl?: HTMLElement | null) => void
  onDeleteGroup: (group: BookmarkGroup) => void
  onReorderGroups: (nextGroups: BookmarkGroup[]) => void
  onReorderBookmarks: (activeId: string, overId: string) => void
  onCreateBookmark: (groupId?: string, anchorEl?: HTMLElement | null) => void
  onEditBookmark: (bookmark: BookmarkItem, anchorEl?: HTMLElement | null) => void
  onDeleteBookmark: (bookmark: BookmarkItem) => void
}

function SiteFavicon({
  url,
  title,
  icon,
  iconColor,
  themeMode,
}: {
  url: string
  title: string
  icon?: string
  iconColor?: string
  themeMode: ThemeMode
}) {
  const preferOnlineFavicon = icon === "favicon"
  const hasPresetIcon = Boolean(icon && icon !== "auto" && icon !== "favicon")
  const localIcon = preferOnlineFavicon ? null : resolveLocalSiteIcon(url)
  const faviconUrl = localIcon
    ? resolveLocalSiteIconSrc(localIcon, themeMode)
    : getFaviconUrl(url)
  const initial = (title.trim()[0] || "?").toUpperCase()

  if (hasPresetIcon && icon) {
    const tint = iconColor || PRESET_ICON_COLORS[0].value
    return (
      <span className="relative flex size-8 shrink-0 items-center justify-center sm:size-9">
        <BookmarkPresetIconGraphic
          iconId={icon}
          className="relative size-7 stroke-[1.75] sm:size-8"
          style={{ color: tint }}
        />
      </span>
    )
  }

  if (!faviconUrl) {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-foreground/[0.08] bg-foreground/[0.06] text-sm font-semibold text-foreground/85 sm:size-9 sm:text-base">
        {initial}
      </span>
    )
  }

  return (
    <SiteFaviconImage
      src={faviconUrl}
      initial={initial}
      invertInDark={Boolean(localIcon?.invertInDark)}
      className="size-8 sm:size-9"
      imgClassName="size-8 sm:size-9"
    />
  )
}

const TruncatedText = memo(function TruncatedText({
  text,
  className,
  side = "top",
}: {
  text: string
  className?: string
  side?: "top" | "bottom"
}) {
  const textRef = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState<boolean | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const hide = () => {
    window.clearTimeout(timer.current)
    setOpen((value) => value === null ? null : false)
  }

  // Mount no tooltip roots, triggers or floating-position subscriptions
  // until the user actually hovers clipped text. Keep the original anchor.
  return (
    <>
      <span
        ref={textRef}
        onPointerEnter={(event) => {
          const el = event.currentTarget
          if (event.pointerType === "touch" || el.scrollWidth <= el.clientWidth + 0.5) return
          timer.current = window.setTimeout(() => setOpen(true), 280)
        }}
        onPointerLeave={hide}
        onPointerDown={hide}
        className={cn("block min-w-0 truncate whitespace-nowrap", className)}
      >
        {text}
      </span>
      {open !== null && (
        <Tooltip open={open} onOpenChange={setOpen}>
          <TooltipContent anchor={textRef} side={side}>{text}</TooltipContent>
        </Tooltip>
      )}
    </>
  )
})

function GroupCount({ count, unit }: { count: number; unit: "个分组" | "个书签" }) {
  return (
    <span
      data-group-count
      className={cn(
        "inline-flex h-5 shrink-0 items-center justify-center rounded-full bg-foreground/[0.055] text-[10px] leading-none font-medium text-muted-foreground tabular-nums",
        count < 100 ? "w-5" : "min-w-6 px-1.5"
      )}
    >
      {count}<span className="sr-only">{unit}</span>
    </span>
  )
}

function SortableGroupRow({
  group,
  count,
  isCurrent,
  themeMode,
  spotlightColor,
  canDelete,
  onEdit,
  onDelete,
}: {
  group: BookmarkGroup
  count: number
  isCurrent: boolean
  themeMode: ThemeMode
  spotlightColor: string
  canDelete: boolean
  onEdit: (anchor: HTMLButtonElement) => void
  onDelete: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: group.id })
  const isDark = themeMode === "dark"

  return (
    <div
      ref={setNodeRef}
      data-sort-slot={group.id}
      style={{
        transform: DndCSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      className="relative"
    >
      <div data-group-row>
        <SpotlightCard
          theme={themeMode}
          spotlightColor={spotlightColor}
          intensity={isDark ? 0.1 : 0.28}
          borderGlow={isDark ? 0.36 : 0.48}
          spotlightSize={180}
          softness={0.85}
          proximity={36}
          className="rounded-xl p-0 motion-safe:transition-shadow motion-safe:duration-150"
          style={
            {
              "--spotlight-card-surface": isDragging
                ? "var(--glass-panel-tint)"
                : isCurrent
                  ? "color-mix(in srgb, var(--primary) 8%, transparent)"
                  : "color-mix(in srgb, var(--foreground) 3%, transparent)",
              "--spotlight-card-border": isDragging
                ? "color-mix(in srgb, var(--ring) 48%, transparent)"
                : isCurrent
                  ? "color-mix(in srgb, var(--primary) 23%, transparent)"
                  : "color-mix(in srgb, var(--foreground) 8%, transparent)",
              "--spotlight-card-shadow": isDragging
                ? "0 12px 28px -10px rgba(0, 0, 0, 0.45)"
                : "none",
            } as React.CSSProperties
          }
        >
          <div
            data-group-chip={group.id}
            className="relative z-10 flex min-h-10 items-center gap-1 rounded-xl ps-0.5 pe-1 [touch-action:pan-y_pinch-zoom] pointer-coarse:min-h-11"
          >
            <button
              ref={setActivatorNodeRef}
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`调整分组 ${group.name} 的顺序`}
              className="inline-flex h-8 w-11 shrink-0 touch-none cursor-grab items-center justify-center gap-0.5 rounded-lg text-muted-foreground active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring pointer-coarse:h-11"
            >
              <GripVerticalIcon className="size-3.5 text-muted-foreground/85" />
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md text-foreground/85 motion-safe:transition-colors",
                  isCurrent || isDragging
                    ? "bg-foreground/[0.11] text-foreground"
                    : "bg-foreground/[0.06]"
                )}
              >
                <GroupIconGraphic
                  iconId={group.icon}
                  groupId={group.id}
                  className="size-3.5"
                />
              </span>
            </button>
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              {group.name}
            </span>
            <GroupCount count={count} unit="个书签" />
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="group-row-actions flex shrink-0 items-center gap-0.5 text-muted-foreground"
            >
              <SimpleTooltip content="编辑图标与标题" side="top">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit(e.currentTarget)
                  }}
                  aria-label={`编辑分组 ${group.name}`}
                  className="card-action-button"
                >
                  <PencilIcon aria-hidden="true" size={13} />
                </button>
              </SimpleTooltip>
              {canDelete && (
                <SimpleTooltip content="删除分组" side="top">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete()
                    }}
                    aria-label={`删除分组 ${group.name}`}
                    className="card-action-button card-action-danger"
                  >
                    <Trash2Icon aria-hidden="true" size={14} />
                  </button>
                </SimpleTooltip>
              )}
            </div>
          </div>
        </SpotlightCard>
      </div>
    </div>
  )
}

// Build the sortable rows only while their panel is mounted.
function SortableGroupList({
  groups,
  tabs,
  activeGroupId,
  themeMode,
  spotlightColor,
  onEditGroup,
  onDeleteGroup,
}: Pick<BookmarkSectionProps, "groups" | "themeMode" | "spotlightColor" | "onEditGroup" | "onDeleteGroup"> & {
  tabs: BookmarkGroupTab[]
  activeGroupId: string
}) {
  return (
    <SortableContext
      items={groups.map((g) => g.id)}
      strategy={verticalListSortingStrategy}
    >
      {groups.map((group, index) => (
        <SortableGroupRow
          key={group.id}
          group={group}
          count={tabs[index + 1].count}
          isCurrent={activeGroupId === group.id}
          themeMode={themeMode}
          spotlightColor={spotlightColor}
          canDelete={groups.length > 1}
          onEdit={(anchor) => onEditGroup(group, anchor)}
          onDelete={() => onDeleteGroup(group)}
        />
      ))}
    </SortableContext>
  )
}

// The original two springs sampled at 10 ms intervals. The browser handles
// interpolation and staggering without a JS transform write on each frame.
const CARD_ENTER_FRAMES = (() => {
  const scale = spring({ keyframes: [0.84, 1], stiffness: 420, damping: 20, mass: 0.78 })
  const y = spring({ keyframes: [10, 0], stiffness: 380, damping: 22, mass: 0.82 })
  return Array.from({ length: 61 }, (_, i) => ({
    transform: `translateY(${y.next(i * 10).value}px) scale(${scale.next(i * 10).value})`,
  }))
})()

const LONG_PRESS_MS = 420
const LONG_PRESS_MOVE_TOLERANCE = 8
const EDIT_TOOLBAR_GAP = 6
const CARD_EXIT_HOLD_MS = 150
// Twelve bookmarks fill complete rows in all three responsive layouts.
const COLLAPSED_BOOKMARK_LIMIT = 12
const EMPTY_BOOKMARKS: BookmarkItem[] = []

const CARD_EXIT_VARIANT = {
  opacity: 0,
  scale: 0.86,
  transition: {
    duration: 0.13,
    ease: [0.32, 0, 0.67, 0] as const,
  },
}

const BOOKMARK_GRID_ID = "bookmark-section-grid"

const CARD_LAYOUT_TRANSITION = {
  layout: {
    type: "spring" as const,
    stiffness: 330,
    damping: 22,
    mass: 0.88,
  },
}

// Sample a small closed path once. The browser interpolates the resulting
// transform keyframes without a per-frame JS loop or changes to card layout.
function bookmarkWiggle(id: string, start: number) {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  }
  const unit = (shift: number) => ((hash >>> shift) & 255) / 255
  const duration = 405 + Math.round(unit(8) * 220)
  const phase = (start / duration + unit(0)) % 1
  const lean = 1.25 + unit(16) * 0.85
  const width = 0.52 + unit(24) * 0.44
  const height = 0.27 + unit(4) * 0.31
  const skew = unit(12) * 2.3 - 1.15
  const frames = Array.from({ length: 17 }, (_, i) => {
    const t = (phase + i / 16) * Math.PI * 2
    const x = width * (0.8 * Math.sin(t) + 0.2 * Math.sin(2 * t + skew))
    const y = height * Math.cos(t + skew)
    const angle = lean * (Math.sin(t + skew) + 0.13 * Math.sin(2 * t))
    return {
      transform: `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px) rotate(${angle.toFixed(3)}deg)`,
    }
  })
  return { frames, duration }
}

function useBookmarkWiggle(id: string, editing: boolean, overlay: boolean) {
  const art = useRef<HTMLSpanElement>(null)
  const animation = useRef<Animation | null>(null)
  useLayoutEffect(() => {
    const el = art.current
    if (!el || (!editing && !animation.current)) return
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
    const apply = () => {
      const from = animation.current ? getComputedStyle(el).transform : "none"
      animation.current?.cancel()
      animation.current = null
      if (preference.matches) return

      if (!editing) {
        if (from === "none") return
        const settle = el.animate(
          [{ transform: from }, { transform: "none" }],
          {
            duration: 160,
            easing: "cubic-bezier(0.22, 0.75, 0.28, 1)",
          }
        )
        animation.current = settle
        settle.onfinish = () => {
          if (animation.current === settle) animation.current = null
        }
        return
      }

      // Anchor the loop to the document clock. Reordering preserves the
      // animation, and a drag preview samples the same phase as its source.
      const entry = overlay ? 0 : 165
      const start =
        Number(document.timeline.currentTime ?? performance.now()) + entry
      const { frames, duration } = bookmarkWiggle(id, start)
      const loop = () => {
        animation.current?.cancel()
        const next = el.animate(frames, { duration, iterations: Infinity })
        next.startTime = start
        animation.current = next
      }
      if (!entry) return loop()
      const enter = el.animate([{ transform: from }, frames[0]], {
        duration: entry,
        easing: "ease-in-out",
        fill: "both",
      })
      animation.current = enter
      enter.onfinish = () => {
        if (animation.current === enter) loop()
      }
    }
    apply()
    if (!editing) return
    preference.addEventListener("change", apply)
    return () => preference.removeEventListener("change", apply)
  }, [editing, id, overlay])
  useLayoutEffect(
    () => () => {
      animation.current?.cancel()
      animation.current = null
    },
    []
  )
  return art
}

const LINK_LAYOUT = "flex h-full items-center gap-2 px-2.5 py-3 text-left select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:gap-3.5 sm:px-3.5 sm:py-3.5"

function BookmarkLinkContent({
  item,
  themeMode,
  groupLabel,
  art,
}: {
  item: BookmarkItem
  themeMode: ThemeMode
  groupLabel?: string
  art?: React.Ref<HTMLSpanElement>
}) {
  return (
    <>
      <span className="bookmark-card-logo">
        <span ref={art} className="bookmark-card-logo-art">
          <SiteFavicon
            url={item.url}
            title={item.title}
            icon={item.icon}
            iconColor={item.iconColor}
            themeMode={themeMode}
          />
        </span>
      </span>
      <span className="bookmark-card-copy flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="bookmark-card-title flex min-w-0 items-center gap-1">
          <TruncatedText text={item.title} className="text-xs leading-4 font-medium sm:text-[13.5px] sm:leading-[18px]" />
          <ArrowUpRightIcon className="bookmark-card-outbound hidden size-3.5 shrink-0 text-muted-foreground opacity-0 transition-all duration-150 group-hover/card:translate-x-0.5 group-hover/card:-translate-y-0.5 group-hover/card:opacity-80 sm:block" />
        </span>
        <TruncatedText
          text={item.description?.trim() || getHostname(item.url)}
          side="bottom"
          className="text-[11px] leading-[14px] text-muted-foreground sm:text-xs sm:leading-4"
        />
      </span>
      {groupLabel && <span className="sr-only">{groupLabel}</span>}
    </>
  )
}

function findBookmarkLink(grid: HTMLElement | null, id: string) {
  const card = grid?.querySelector<HTMLElement>(`[data-bm-card-id="${CSS.escape(id)}"]`)
  return card instanceof HTMLAnchorElement ? card : card?.querySelector<HTMLAnchorElement>("a[href]")
}

type BatchEditor = Pick<BookmarkSectionProps, "onEditBookmark" | "onDeleteBookmark"> & {
  dragging: string | null
}

// Extra rows keep their slots and tab order. Only mount the artwork, tooltips
// and sortable controls near the viewport. A batch spans whole rows at every
// breakpoint, so switching modes never changes the grid's height.
const BookmarkBatch = memo(function BookmarkBatch({
  items,
  start,
  groupNames,
  themeMode,
  spotlightColor,
  editor,
}: {
  items: BookmarkItem[]
  start: number
  groupNames?: Map<string, string>
  themeMode: ThemeMode
  spotlightColor: string
  editor?: BatchEditor
}) {
  const first = useRef<HTMLDivElement>(null)
  const last = useRef<HTMLDivElement>(null)
  const eager = start === COLLAPSED_BOOKMARK_LIMIT
  const [nearby, setNearby] = useState(eager)
  const [focused, setFocused] = useState(false)
  const pendingFocus = useRef<{ slot: HTMLElement; backwards: boolean } | null>(null)
  useLayoutEffect(() => {
    const pending = pendingFocus.current
    if (!pending) return
    pendingFocus.current = null
    const controls = pending.slot.querySelectorAll("button")
    const target = controls[pending.backwards ? controls.length - 1 : 0]
    if (document.activeElement === pending.slot) target?.focus()
  }, [focused])
  useEffect(() => {
    const node = first.current
    if (!node || eager) return
    // The sticky edit toolbar clips cells above it, even inside the observer's
    // root margin. A batch can still have visible rows below its first cell.
    const visible = new Set<Element>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target)
          else visible.delete(entry.target)
        }
        const show = visible.size > 0
        startTransition(() => setNearby(show))
      },
      {
        root: node.closest(".startpage-scroll-viewport"),
        rootMargin: "420px 0px",
      }
    )
    observer.observe(node)
    if (last.current) observer.observe(last.current)
    return () => observer.disconnect()
  }, [eager, items, start])

  const batch = items.slice(start, start + COLLAPSED_BOOKMARK_LIMIT)
  const editing = editor && (
    nearby || focused || (editor.dragging && batch.some((item) => item.id === editor.dragging))
  )
  return batch.map((item, i) => {
    const groupLabel = groupNames?.get(item.groupId)
    const edge = i === 0 ? first : i === batch.length - 1 ? last : undefined
    if (editor) {
      return (
        <div
          key={item.id}
          ref={edge}
          data-bookmark-batch={i === 0 ? start : undefined}
          data-bookmark-fold-extra=""
          className="h-14 sm:h-16"
          data-bm-card-id={editing ? undefined : item.id}
          tabIndex={editing ? -1 : 0}
          aria-label={editing ? undefined : item.title}
          onFocus={({ currentTarget: slot, target, relatedTarget }) => {
            // Tab can reach a remote row before the intersection callback.
            if (!editing && slot === target) {
              const backwards = relatedTarget instanceof Node &&
                !!(slot.compareDocumentPosition(relatedTarget) & Node.DOCUMENT_POSITION_FOLLOWING)
              pendingFocus.current = { slot, backwards }
            }
            setFocused(true)
          }}
          onBlur={() => setFocused(false)}
        >
          {editing && (
            <SortableBookmarkCard
              item={item}
              index={start + i}
              entryDelay={0}
              activeGroupId={groupNames ? "all" : item.groupId}
              groupLabel={groupLabel}
              themeMode={themeMode}
              spotlightColor={spotlightColor}
              cardEditMode
              cardMotionArmed={false}
              disableLayoutAnim
              onEditBookmark={editor.onEditBookmark}
              onDeleteBookmark={editor.onDeleteBookmark}
            />
          )}
        </div>
      )
    }
    return (
      <div
        key={item.id}
        ref={edge}
        data-bookmark-batch={i === 0 ? start : undefined}
        data-bookmark-fold-extra=""
        className="bookmark-card-face"
      >
        <a
          data-bm-card-id={item.id}
          aria-label={nearby ? undefined : [item.title, item.description?.trim() || getHostname(item.url), groupLabel].filter(Boolean).join(" ")}
          href={item.url}
          tabIndex={0}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="bookmark-card-link group/card block h-14 rounded-2xl text-left transition-transform duration-200 ease-out select-none [-webkit-touch-callout:none] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring active:scale-[0.988] sm:h-16 sm:rounded-xl"
        >
          {nearby && (
            <SpotlightCard
              material="glass"
              theme={themeMode}
              spotlightColor={spotlightColor}
              intensity={themeMode === "dark" ? 0.14 : 0.42}
              borderGlow={themeMode === "dark" ? 0.48 : 0.68}
              spotlightSize={220}
              softness={0.85}
              proximity={56}
              className={cn(LINK_LAYOUT, "rounded-2xl sm:rounded-xl")}
              style={BOOKMARK_GLASS_STYLE}
            >
              <BookmarkLinkContent item={item} themeMode={themeMode} groupLabel={groupLabel} />
            </SpotlightCard>
          )}
        </a>
      </div>
    )
  })
})

// Returning to an expanded tab should cost about as much as selecting a
// collapsed one. Reserve the offscreen rows while React prepares their links
// at transition priority. A new selection can interrupt that work.
const BookmarkOverflow = memo(function BookmarkOverflow({
  items,
  returning,
  editor,
  ...props
}: Omit<React.ComponentProps<typeof BookmarkBatch>, "start"> & {
  returning: boolean
}) {
  const editing = !!editor
  const size = COLLAPSED_BOOKMARK_LIMIT
  const [limit, setLimit] = useState(() => returning && !editing ? 2 * size : Infinity)
  const count = Math.min(items.length, limit)
  const remaining = items.length - count
  // Bound the synchronous DOM insertion of each commit as well as the
  // interruptible render. A full-size spacer preserves the scroll range.
  useEffect(() => {
    if (!remaining || editing || !returning) return
    const frame = requestAnimationFrame(() => {
      startTransition(() => setLimit(count + 8 * size))
    })
    return () => cancelAnimationFrame(frame)
  }, [remaining, editing, returning, count, size])
  if (limit !== Infinity && (editing || !returning || !remaining)) setLimit(Infinity)
  return (
    <>
      {Array.from({ length: Math.ceil(count / size) - 1 }, (_, i) => (
        <BookmarkBatch key={i} items={items} start={(i + 1) * size} editor={editor} {...props} />
      ))}
      {remaining > 0 && (
        <div
          aria-hidden="true"
          className="bookmark-pending-rows col-span-full"
          style={{ "--remaining": remaining } as React.CSSProperties}
        />
      )}
    </>
  )
})

const BOOKMARK_GLASS_STYLE = {
  "--spotlight-card-border": "var(--glass-card-border)",
  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
  "--spotlight-card-shadow": "var(--glass-card-shadow)",
} as React.CSSProperties

// Editing exposes three actions per card. Keep the actual button (and its
// drag/focus ref) mounted and create the floating UI only on interaction.
function BookmarkActionButton({
  hint,
  "aria-describedby": description,
  ...props
}: React.ComponentProps<"button"> & { hint?: string }) {
  const id = useId()
  const anchor = useRef<HTMLButtonElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState<boolean | null>(null)
  if (!hint && open !== null) setOpen(null)
  useEffect(() => () => window.clearTimeout(timer.current), [hint])
  useEffect(() => {
    if (!open || !anchor.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setOpen(false)
    })
    observer.observe(anchor.current)
    return () => observer.disconnect()
  }, [open])
  const hide = () => {
    window.clearTimeout(timer.current)
    if (open) setOpen(false)
  }
  return (
    <>
      <button
        type="button"
        {...props}
        aria-describedby={open ? [description, id].filter(Boolean).join(" ") : description}
        onPointerEnter={(event) => {
          if (!hint || event.pointerType === "touch") return
          anchor.current = event.currentTarget
          timer.current = window.setTimeout(() => setOpen(true), 280)
        }}
        onFocus={(event) => {
          if (!hint || !event.currentTarget.matches(":focus-visible")) return
          anchor.current = event.currentTarget
          setOpen(true)
        }}
        onBlur={hide}
        onPointerLeave={hide}
        onPointerDownCapture={hide}
      />
      {hint && open !== null && (
        <Tooltip open={open} onOpenChange={setOpen}>
          <TooltipContent anchor={anchor} id={id}>{hint}</TooltipContent>
        </Tooltip>
      )}
    </>
  )
}

// Only register a sortable node when its handle is actually in use.
function SortHandle({ item }: { item: BookmarkItem }) {
  const root = useRef<HTMLElement | null>(null)
  const {
    attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging,
  } = useSortable({ id: item.id })
  const bind = useCallback((handle: HTMLButtonElement | null) => {
    if (!handle && root.current) {
      root.current.style.removeProperty("transition")
      root.current.style.removeProperty("transform")
      delete root.current.dataset.dragging
    }
    root.current = handle?.closest<HTMLElement>("[data-bookmark-sort-root]") ?? null
    setActivatorNodeRef(handle)
    setNodeRef(root.current)
  }, [setNodeRef, setActivatorNodeRef])
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    el.style.transition = transition ?? ""
    el.style.transform = DndCSS.Transform.toString(transform) ?? ""
    el.toggleAttribute("data-dragging", isDragging)
  }, [transform, transition, isDragging])
  return (
    <BookmarkActionButton
      {...attributes}
      {...listeners}
      ref={bind}
      hint="拖动排序，也可按空格后用方向键移动"
      aria-label={`调整 ${item.title} 的顺序`}
      className="bookmark-card-handle"
    >
      <GripVerticalIcon aria-hidden="true" size={14} />
    </BookmarkActionButton>
  )
}

const BookmarkCardFace = memo(function BookmarkCardFace({
  item,
  groupLabel,
  themeMode,
  editing,
  overlay = false,
  onEdit,
  onDelete,
}: {
  item: BookmarkItem
  groupLabel?: string
  themeMode: ThemeMode
  editing: boolean
  overlay?: boolean
  onEdit?: (anchor: HTMLButtonElement) => void
  onDelete?: () => void
}) {
  const art = useBookmarkWiggle(item.id, editing, overlay)
  const [toolsMounted, setToolsMounted] = useState(editing)
  if (editing && !toolsMounted) setToolsMounted(true)
  return (
    <div className="bookmark-card-face" inert={overlay || undefined}>
      <a
        href={editing ? undefined : item.url}
        tabIndex={editing ? -1 : 0}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        className={cn("bookmark-card-link", LINK_LAYOUT)}
      >
        <BookmarkLinkContent item={item} groupLabel={groupLabel} themeMode={themeMode} art={art} />
      </a>
      {toolsMounted && (
        <div
          className="bookmark-card-tools"
          inert={!editing || undefined}
          aria-hidden={!editing || undefined}
        >
          {editing && !overlay ? <SortHandle item={item} /> : (
            <span className="bookmark-card-handle" aria-hidden="true">
              <GripVerticalIcon size={14} />
            </span>
          )}
          <div className="bookmark-card-actions">
            <BookmarkActionButton
              hint={editing && !overlay ? "编辑书签" : undefined}
              aria-label={`编辑 ${item.title}`}
              onClick={(e) => onEdit?.(e.currentTarget)}
              className="card-action-button"
            >
              <PencilIcon aria-hidden="true" size={13} />
            </BookmarkActionButton>
            <BookmarkActionButton
              hint={editing && !overlay ? "删除书签" : undefined}
              aria-label={`删除 ${item.title}`}
              onClick={onDelete}
              className="card-action-button card-action-danger"
            >
              <Trash2Icon aria-hidden="true" size={14} />
            </BookmarkActionButton>
          </div>
        </div>
      )}
    </div>
  )
})

const SortableBookmarkCard = memo(function SortableBookmarkCard({
  ref,
  item,
  index,
  entryDelay,
  activeGroupId,
  groupLabel,
  themeMode,
  spotlightColor,
  cardEditMode,
  cardMotionArmed,
  disableLayoutAnim,
  onEditBookmark,
  onDeleteBookmark,
}: {
  ref?: React.Ref<HTMLDivElement>
  item: BookmarkItem
  index: number
  entryDelay: number
  activeGroupId: string
  groupLabel?: string
  themeMode: ThemeMode
  spotlightColor: string
  cardEditMode: boolean
  cardMotionArmed: boolean
  disableLayoutAnim: boolean
  onEditBookmark: (bookmark: BookmarkItem, anchorEl?: HTMLElement | null) => void
  onDeleteBookmark: (bookmark: BookmarkItem) => void
}) {
  const surface = useRef<HTMLDivElement>(null)
  const isPresent = useIsPresent()
  const skipFoldExit = usePresenceData() === true
  const isDark = themeMode === "dark"
  const [entrance] = useState(() =>
    cardMotionArmed && !disableLayoutAnim
      ? { delay: entryDelay * 1000, index: Math.min(index, 11) }
      : null
  )
  useLayoutEffect(() => {
    const element = surface.current
    if (!element || !entrance || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const move = element.animate(CARD_ENTER_FRAMES, {
      duration: 600, delay: entrance.delay + entrance.index * 18, fill: "backwards",
    })
    const fade = element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 180, delay: entrance.delay + entrance.index * 15,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards",
    })
    return () => {
      move.cancel()
      fade.cancel()
    }
  }, [entrance])

  // Disclosure removes the rows in this commit while retaining the normal
  // exit for a group change or deletion.
  if (!isPresent && skipFoldExit) return null

  return (
    <motion.div
      ref={ref}
      layout={disableLayoutAnim || cardEditMode ? false : "position"}
      inert={!isPresent || undefined}
      exit={CARD_EXIT_VARIANT}
      transition={CARD_LAYOUT_TRANSITION}
    >
      <div data-bookmark-sort-root className="relative h-full [touch-action:pan-y_pinch-zoom]">
        <div
          className={cn(
            "h-full transition-transform duration-200 ease-out",
            !cardEditMode && "hover:-translate-y-0.5 active:scale-[0.988]"
          )}
        >
          <SpotlightCard
            ref={surface}
            material="glass"
            data-intro="bm-card"
            data-bm-card-id={item.id}
            data-editing={cardEditMode ? "true" : undefined}
            theme={themeMode}
            spotlightColor={spotlightColor}
            intensity={isDark ? 0.14 : 0.42}
            borderGlow={cardEditMode ? 0 : isDark ? 0.52 : 0.65}
            spotlightSize={220}
            softness={0.85}
            proximity={56}
            className="group/card h-full rounded-2xl p-0 sm:rounded-xl"
            style={cardEditMode ? {
              ...BOOKMARK_GLASS_STYLE,
              "--spotlight-card-border": "transparent",
              "--spotlight-card-rim": "none",
            } as React.CSSProperties : BOOKMARK_GLASS_STYLE}
          >
            <BookmarkCardFace
              item={item}
              groupLabel={activeGroupId === "all" ? groupLabel : undefined}
              themeMode={themeMode}
              editing={cardEditMode}
              onEdit={cardEditMode ? (anchor) => onEditBookmark(item, anchor) : undefined}
              onDelete={cardEditMode ? () => onDeleteBookmark(item) : undefined}
            />
          </SpotlightCard>
        </div>
      </div>
    </motion.div>
  )
})

const BookmarkTabButton = memo(function BookmarkTabButton({
  tab,
  active,
  groupOrderKey,
}: {
  tab: BookmarkGroupTab
  active: boolean
  groupOrderKey: string
}) {
  return (
    <motion.div
      layout="position"
      layoutDependency={groupOrderKey}
      transition={{ type: "spring", stiffness: 460, damping: 36 }}
      className="relative flex h-full shrink-0 items-center"
    >
      <button
        id={`bookmark-tab-${tab.id}`}
        type="button"
        role="tab"
        tabIndex={active ? 0 : -1}
        data-tab-id={tab.id}
        aria-selected={active}
        aria-controls={BOOKMARK_GRID_ID}
        aria-label={`${tab.name} ${tab.count}`}
        className={cn(
          "relative z-10 inline-flex h-full min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ring max-[360px]:px-1.5 sm:px-2 sm:text-xs",
          active ? "text-foreground" : "text-foreground/80 hover:text-foreground"
        )}
      >
        {active && (
          <motion.span
            layoutId="bookmark-group-pill"
            layoutDependency={tab.id}
            transition={{
              type: "spring",
              stiffness: 420,
              damping: 28,
              mass: 0.78,
            }}
            className="glass-active-pill absolute inset-x-0 inset-y-1 -z-10 rounded-full"
          />
        )}
        <BookmarkGroupIcon
          group={tab.group}
          className={cn("size-3.5 shrink-0 motion-safe:transition-[color,opacity]", active ? "text-ring" : "opacity-80")}
        />
        <TruncatedText text={tab.name} className="max-w-40" />
        <span className="hidden text-[11px] text-foreground/80 tabular-nums sm:inline">
          {tab.count}
        </span>
      </button>
    </motion.div>
  )
})

// Selection and scrolling stay responsive while React prepares the next grid.
// Unchanged tab buttons keep their element identity, even during a fast scrub.
function BookmarkTabs({ tabs, activeId, onSelect }: {
  tabs: BookmarkGroupTab[]
  activeId: string
  onSelect: (id: string, highlight: (id: string) => void) => void
}) {
  const [activeGroupId, highlight] = useOptimistic(activeId)
  const handleTabSelect = (id: string) => {
    if (activeGroupId !== id) onSelect(id, highlight)
  }
  const inactive = useMemo(() => {
    const groupOrderKey = tabs.map((tab) => tab.id).join("|")
    return tabs.map((tab) => (
      <BookmarkTabButton key={tab.id} tab={tab} active={false} groupOrderKey={groupOrderKey} />
    ))
  }, [tabs])
  const buttons = useMemo(() => {
    const index = tabs.findIndex((tab) => tab.id === activeGroupId)
    const next = inactive.slice()
    if (index >= 0) next[index] = cloneElement(next[index], { active: true })
    return next
  }, [activeGroupId, inactive, tabs])

  const [tabScrollEdges, setTabScrollEdges] = useState({
    overflow: false,
    left: false,
    right: false,
  })
  const tabScrollRef = useRef<HTMLDivElement>(null)
  const updateTabScrollEdges = useCallback(() => {
    const el = tabScrollRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    const overflow = maxScroll > 4
    const left = overflow && el.scrollLeft > 4
    const right = overflow && el.scrollLeft < maxScroll - 4
    setTabScrollEdges((prev) =>
      prev.overflow === overflow && prev.left === left && prev.right === right
        ? prev
        : { overflow, left, right }
    )
  }, [])

  const {
    bindRef: bindTabScrollRef,
    isDragging: isDraggingTabs,
    cancelMotion: cancelTabScrollMotion,
  } = useSmoothHorizontalScroll(tabScrollRef, updateTabScrollEdges)

  useLayoutEffect(() => {
    const el = tabScrollRef.current
    if (!el) return
    let previousWidth = el.clientWidth
    updateTabScrollEdges()
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth
      if (width < previousWidth) {
        const selected = el.querySelector('[data-tab-id][aria-selected="true"]')
        if (selected) {
          const rail = el.getBoundingClientRect()
          const tab = selected.getBoundingClientRect()
          if (tab.left < rail.left || tab.right > rail.right) {
            el.scrollLeft += (tab.left + tab.right - rail.left - rail.right) / 2
          }
        }
      }
      previousWidth = width
      updateTabScrollEdges()
    })
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [tabs, updateTabScrollEdges])

  useLayoutEffect(() => {
    const rail = tabScrollRef.current
    if (!rail || rail.scrollWidth <= rail.clientWidth + 2) return
    const selected = rail.querySelector<HTMLElement>('[data-tab-id][aria-selected="true"]')
    if (!selected) return
    cancelTabScrollMotion()

    const bounds = rail.getBoundingClientRect()
    const tab = selected.getBoundingClientRect()

    const target = Math.max(0, Math.min(
      rail.scrollWidth - rail.clientWidth,
      rail.scrollLeft + (tab.left + tab.right - bounds.left - bounds.right) / 2
    ))
    const distance = Math.abs(target - rail.scrollLeft)
    if (distance < 1) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      rail.scrollLeft = target
      updateTabScrollEdges()
      return
    }
    const tween = gsap.to(rail, {
      scrollLeft: target,
      duration: 0.4,
      ease: EASE_AURORA_EXPO,
      overwrite: "auto",
    })
    return () => { tween.kill() }
  }, [activeGroupId, tabs, updateTabScrollEdges, cancelTabScrollMotion])

  const handleTabKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-tab-id]")
    if (!current) return
    const index = tabs.findIndex((tab) => tab.id === current.dataset.tabId)
    const last = tabs.length - 1
    let next: number
    switch (event.key) {
      case "ArrowLeft":
        next = (index + last) % tabs.length
        break
      case "ArrowRight":
        next = (index + 1) % tabs.length
        break
      case "Home":
        next = 0
        break
      case "End":
        next = last
        break
      default:
        return
    }
    event.preventDefault()
    const { id } = tabs[next]
    event.currentTarget
      .querySelector<HTMLButtonElement>(`[data-tab-id="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true })
    handleTabSelect(id)
  }

  return (
    <motion.div
      ref={bindTabScrollRef}
      layoutScroll
      onScroll={updateTabScrollEdges}
      onKeyDown={handleTabKeys}
      onClick={(event) => {
        const tab = (event.target as Element).closest<HTMLElement>("[data-tab-id]")
        if (tab?.dataset.tabId) handleTabSelect(tab.dataset.tabId)
      }}
      data-bookmark-tabs-overflow={tabScrollEdges.overflow || undefined}
      data-bookmark-tabs-fade-left={tabScrollEdges.left || undefined}
      data-bookmark-tabs-fade-right={tabScrollEdges.right || undefined}
      className={cn(
        "pointer-fine:no-scrollbar relative flex h-full min-w-0 flex-1 items-center overflow-x-auto [overscroll-behavior-x:contain] select-none",
        isDraggingTabs && "cursor-grabbing"
      )}
      role="tablist"
      aria-label="书签分组"
    >
      <div className="flex h-full w-max shrink-0 items-center gap-0.5 overflow-x-clip px-1">
        {buttons}
      </div>
    </motion.div>
  )
}

export function BookmarkSection({
  ref,
  groups,
  bookmarks,
  themeMode,
  spotlightColor,
  onIntroInterrupt,
  onCreateGroup,
  onEditGroup,
  onDeleteGroup,
  onReorderGroups,
  onReorderBookmarks,
  onCreateBookmark,
  onEditBookmark,
  onDeleteBookmark,
}: BookmarkSectionProps) {
  const [manageOpen, setManageOpen] = useState(false)
  const [manageAnchorEl, setManageAnchorEl] = useState<HTMLElement | null>(null)
  const manageFromToolbar = manageAnchorEl?.dataset.morphAnchor === "manage-groups"
  const [groupPickerOpen, setGroupPickerOpen] = useState(false)
  const [cardEditMode, setCardEditMode] = useState(false)
  const [disclosureState, setDisclosureState] = useState<{
    groupId: string
    expandedGroupIds: ReadonlySet<string>
    toggledBookmarks: BookmarkItem[] | null
    returning?: boolean
    entryDelay?: number
  }>(() => ({
    groupId: "all",
    expandedGroupIds: new Set<string>(),
    toggledBookmarks: null,
  }))
  const [userInteracted, setUserInteracted] = useState(false)
  const [initialBookmarks] = useState(bookmarks)
  const groupNameMap = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups])
  const activeGroupId = groupNameMap.has(disclosureState.groupId) ? disclosureState.groupId : "all"
  // A second click can start an action before the grid transition commits.
  // Read the user's latest selection in event handlers, even from an open menu.
  const selectedGroupRef = useRef("all")
  const getSelectedGroup = useCallback(() => {
    const id = selectedGroupRef.current
    return groupNameMap.has(id) ? id : "all"
  }, [groupNameMap])
  const createBookmark = (anchor: HTMLElement | null) => {
    const id = getSelectedGroup()
    onCreateBookmark(id === "all" ? undefined : id, anchor)
  }
  const selectGroup = useCallback((groupId: string, entryDelay = 0) => {
    selectedGroupRef.current = groupId
    setDisclosureState((prev) => prev.groupId === groupId
      ? prev
      : { groupId, expandedGroupIds: prev.expandedGroupIds, toggledBookmarks: null, returning: true, entryDelay })
  }, [])
  const foldOnly = disclosureState.toggledBookmarks === bookmarks
  const foldButtonRef = useRef<HTMLButtonElement>(null)
  const foldDisclosureRef = useRef<HTMLDivElement>(null)
  const foldClipRef = useRef<HTMLDivElement>(null)
  const foldMotionRef = useRef<BookmarkFoldMotion | null>(null)
  const foldOpenHeightRef = useRef<number | null>(null)
  const afterFoldLayoutRef = useRef<((height: number) => void) | null>(null)
  const foldPressRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const cardMotionArmed =
    userInteracted || cardEditMode || bookmarks !== initialBookmarks
  const [activeDragBookmarkId, setActiveDragBookmarkId] = useState<
    string | null
  >(null)
  const [suppressCardLayout, setSuppressCardLayout] = useState(false)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const gridOuterRef = useRef<HTMLDivElement>(null)
  const gridInnerRef = useRef<HTMLDivElement>(null)
  const lastGridHeightRef = useRef<number>(0)
  const gridHeightLockRef = useRef<number | null>(null)
  const lastGridDisclosureRef = useRef(disclosureState)
  const lastGridGroupRef = useRef(activeGroupId)
  const gridTransitionTimerRef = useRef<number | null>(null)
  const gridTransitionTweenRef = useRef<gsap.core.Tween | null>(null)
  const gridScrollCleanupRef = useRef<(() => void) | null>(null)
  const gridRafClampRef = useRef<number>(0)
  const gridRef = useRef<HTMLDivElement>(null)
  const revealRef = useRef<string | null>(null)
  const longPressRef = useRef<{ timer: number; x: number; y: number } | null>(null)
  const suppressPressClickRef = useRef(false)
  const pressedCardRef = useRef<{ id: string; top: number } | null>(null)
  const editCardsButtonRef = useRef<HTMLButtonElement>(null)
  const groupPickerTriggerRef = useRef<HTMLButtonElement>(null)
  const suppressLayoutTimerRef = useRef<number | null>(null)

  const clearFoldMotion = useCallback(() => {
    foldMotionRef.current?.dispose()
    foldMotionRef.current = null
    foldOpenHeightRef.current = null
    afterFoldLayoutRef.current = null
  }, [])

  useLayoutEffect(() => clearFoldMotion, [activeGroupId, bookmarks, clearFoldMotion])

  const setFoldExpanded = useCallback((expanded: boolean) => {
    setDisclosureState((previous) => {
      if (previous.groupId !== disclosureState.groupId) return previous
      const expandedGroupIds = new Set(previous.expandedGroupIds)
      if (expanded) expandedGroupIds.add(activeGroupId)
      else expandedGroupIds.delete(activeGroupId)
      return { groupId: activeGroupId, expandedGroupIds, toggledBookmarks: bookmarks }
    })
  }, [activeGroupId, bookmarks, disclosureState.groupId])

  const animateFold = useCallback((
    expanded: boolean,
    closedHeight: number,
    fullHeight: number,
    from: number
  ) => {
    clearFoldMotion()
    const viewport = gridOuterRef.current
    const clip = foldClipRef.current
    const content = gridInnerRef.current
    const disclosure = foldDisclosureRef.current
    if (
      !viewport || !clip || !content || !disclosure
      || fullHeight <= closedHeight + 1
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      if (!expanded) setFoldExpanded(false)
      return
    }
    foldMotionRef.current = playBookmarkFoldMotion({
      viewport,
      clip,
      content,
      disclosure,
      closedHeight,
      fullHeight,
      from,
      expanded,
      onFinish: (isExpanded) => {
        if (isExpanded) clearFoldMotion()
        else setFoldExpanded(false)
      },
    })
  }, [clearFoldMotion, setFoldExpanded])

  const dndSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(SortableKeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer)
      longPressRef.current = null
    }
  }, [])

  useEffect(() => cancelLongPress, [cancelLongPress, activeGroupId, cardEditMode])

  const beginLongPress = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelLongPress()
    suppressPressClickRef.current = false
    if (cardEditMode || !e.isPrimary || e.button !== 0 || !(e.target instanceof Element)) return
    const card = e.target.closest("a")?.closest<HTMLElement>("[data-bm-card-id]")
    const id = card?.dataset.bmCardId
    if (!id || !card) return
    const timer = window.setTimeout(() => {
      longPressRef.current = null
      suppressPressClickRef.current = true
      pressedCardRef.current = { id, top: card.getBoundingClientRect().top }
      onIntroInterrupt?.()
      setUserInteracted(true)
      setCardEditMode(true)
    }, LONG_PRESS_MS)
    longPressRef.current = { timer, x: e.clientX, y: e.clientY }
  }

  // Preserve the long-pressed card's position unless the sticky row would hide it.
  useLayoutEffect(() => {
    const pressed = pressedCardRef.current
    pressedCardRef.current = null
    if (!pressed || !cardEditMode) return
    const grid = gridRef.current
    const card = grid?.querySelector<HTMLElement>(`[data-bm-card-id="${CSS.escape(pressed.id)}"]`)
    const viewport = grid?.closest<HTMLElement>("[data-overlayscrollbars-viewport]")
    if (card && viewport) {
      const toolbarBottom = toolbarRef.current?.getBoundingClientRect().bottom ?? 0
      const top = Math.max(pressed.top, toolbarBottom + EDIT_TOOLBAR_GAP)
      viewport.scrollTop += card.getBoundingClientRect().top - top
    }
  }, [cardEditMode])

  // Clip the scrolling cards, not the drag preview or the translucent controls.
  useLayoutEffect(() => {
    const toolbar = toolbarRef.current
    const grid = gridRef.current
    const viewport = grid?.closest(".startpage-scroll-viewport")
    if (!cardEditMode || !toolbar || !grid || !viewport) return
    const sync = () => {
      const overlap = toolbar.getBoundingClientRect().bottom + EDIT_TOOLBAR_GAP - grid.getBoundingClientRect().top
      grid.style.clipPath = overlap > 0 ? `inset(${overlap}px -2rem -2rem)` : ""
    }
    sync()
    viewport.addEventListener("scroll", sync, { passive: true })
    const resize = new ResizeObserver(sync)
    resize.observe(viewport)
    return () => {
      resize.disconnect()
      viewport.removeEventListener("scroll", sync)
      grid.style.clipPath = ""
    }
  }, [cardEditMode])

  const leaveCardEditMode = useCallback(() => {
    const activeId = document.activeElement?.closest<HTMLElement>("[data-bm-card-id]")?.dataset.bmCardId
    setCardEditMode(false)
    window.requestAnimationFrame(() => {
      const link = activeId && findBookmarkLink(gridRef.current, activeId)
      if (link) {
        link.focus()
      } else {
        const editButton = editCardsButtonRef.current
        const target = editButton?.getClientRects().length ? editButton : groupPickerTriggerRef.current
        target?.focus({ preventScroll: true })
      }
    })
  }, [])

  const toggleCardEditMode = () => {
    if (cardEditMode) {
      leaveCardEditMode()
      return
    }
    onIntroInterrupt?.()
    setUserInteracted(true)
    setCardEditMode(true)
  }

  const openGroupManager = (anchor: HTMLButtonElement) => {
    // WebKit can leave pointer focus on the surrounding scroll viewport.
    anchor.focus({ preventScroll: true })
    setManageAnchorEl(anchor)
    setManageOpen(true)
  }

  const cancelGridHeightTransition = useCallback(() => {
    if (gridTransitionTimerRef.current !== null) {
      window.clearTimeout(gridTransitionTimerRef.current)
      gridTransitionTimerRef.current = null
    }
    if (gridTransitionTweenRef.current) {
      gridTransitionTweenRef.current.kill()
      gridTransitionTweenRef.current = null
    }
    if (gridScrollCleanupRef.current) {
      gridScrollCleanupRef.current()
      gridScrollCleanupRef.current = null
    }
    if (gridRafClampRef.current) {
      window.cancelAnimationFrame(gridRafClampRef.current)
      gridRafClampRef.current = 0
    }
  }, [])

  const lockGridHeightBeforeChange = useCallback(() => {
    const outer = gridOuterRef.current
    if (!outer) return
    cancelGridHeightTransition()
    const currentHeight = Math.ceil(outer.getBoundingClientRect().height)
    if (currentHeight > 0) {
      outer.style.height = `${currentHeight}px`
      gridHeightLockRef.current = currentHeight
    }
  }, [cancelGridHeightTransition])

  useEffect(() => {
    return () => {
      cancelGridHeightTransition()
      if (suppressLayoutTimerRef.current !== null) {
        window.clearTimeout(suppressLayoutTimerRef.current)
      }
    }
  }, [cancelGridHeightTransition])

  useEffect(() => {
    if (!cardEditMode || activeDragBookmarkId || groupPickerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      if (document.querySelector('[data-slot="morph-surface-shell"]')) return
      event.preventDefault()
      leaveCardEditMode()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [cardEditMode, activeDragBookmarkId, groupPickerOpen, leaveCardEditMode])

  const handleBookmarkDragStart = useCallback((event: DragStartEvent) => {
    if (suppressLayoutTimerRef.current !== null) {
      window.clearTimeout(suppressLayoutTimerRef.current)
      suppressLayoutTimerRef.current = null
    }
    onIntroInterrupt?.()
    setUserInteracted(true)
    setActiveDragBookmarkId(String(event.active.id))
    setSuppressCardLayout(true)
  }, [onIntroInterrupt])

  const finishBookmarkDrag = useCallback(() => {
    setActiveDragBookmarkId(null)
    if (suppressLayoutTimerRef.current !== null) {
      window.clearTimeout(suppressLayoutTimerRef.current)
    }
    suppressLayoutTimerRef.current = window.setTimeout(() => {
      setSuppressCardLayout(false)
      suppressLayoutTimerRef.current = null
    }, 240)
  }, [])

  const handleBookmarkDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (over && active.id !== over.id) {
        onReorderBookmarks(String(active.id), String(over.id))
      }
      finishBookmarkDrag()
    },
    [onReorderBookmarks, finishBookmarkDrag]
  )

  const bookmarksByGroup = useMemo(() => {
    const byGroup = new Map<string, BookmarkItem[]>()
    for (const item of bookmarks) {
      const list = byGroup.get(item.groupId)
      if (list) list.push(item)
      else byGroup.set(item.groupId, [item])
    }
    return byGroup
  }, [bookmarks])
  const filteredBookmarks = activeGroupId === "all"
    ? bookmarks
    : bookmarksByGroup.get(activeGroupId) ?? EMPTY_BOOKMARKS
  const canCollapse = filteredBookmarks.length > COLLAPSED_BOOKMARK_LIMIT
  const effectiveExpanded = canCollapse && disclosureState.expandedGroupIds.has(activeGroupId)
  const firstPage = useMemo(
    () => filteredBookmarks.slice(0, COLLAPSED_BOOKMARK_LIMIT),
    [filteredBookmarks]
  )
  const visibleBookmarks = effectiveExpanded ? filteredBookmarks : firstPage
  const sortableBookmarks = cardEditMode ? visibleBookmarks : firstPage
  const sortableIds = useMemo(() => sortableBookmarks.map((b) => b.id), [sortableBookmarks])
  const hiddenCount = Math.max(0, filteredBookmarks.length - COLLAPSED_BOOKMARK_LIMIT)

  const tabs = useMemo<BookmarkGroupTab[]>(() => {
    return [
      { id: "all", name: "全部", count: bookmarks.length, group: null },
      ...groups.map((group) => ({
        id: group.id,
        name: group.name,
        count: bookmarksByGroup.get(group.id)?.length ?? 0,
        group,
      })),
    ]
  }, [groups, bookmarksByGroup, bookmarks.length])

  const handleTabSelect = (nextId: string, highlight?: (id: string) => void) => {
    if (!highlight && nextId === getSelectedGroup()) return
    // Save the destination of a fold before leaving the tab cancels its motion.
    const pendingExpansion = foldMotionRef.current?.expanded ??
      (foldOpenHeightRef.current !== null ? true : undefined)
    const next = nextId === "all" ? bookmarks : bookmarksByGroup.get(nextId) ?? EMPTY_BOOKMARKS
    const nextExpanded = disclosureState.expandedGroupIds.has(nextId)
    const nextCount = nextExpanded ? next.length : Math.min(next.length, COLLAPSED_BOOKMARK_LIMIT)
    const hasOverlap = activeGroupId === "all"
      ? visibleBookmarks.some((item) => item.groupId === nextId)
      : nextId === "all" && (nextExpanded
          ? filteredBookmarks.length > 0
          : next.slice(0, nextCount).some((item) => item.groupId === activeGroupId))
    if (nextCount !== visibleBookmarks.length || gridHeightLockRef.current !== null) {
      lockGridHeightBeforeChange()
    }
    onIntroInterrupt?.()
    const switchGroup = () => {
      if (pendingExpansion !== undefined) setFoldExpanded(pendingExpansion)
      setUserInteracted(true)
      selectGroup(nextId, hasOverlap ? 0 : 0.145)
    }
    if (cardEditMode || pendingExpansion !== undefined || groupPickerOpen) switchGroup()
    else startTransition(() => {
      highlight?.(nextId)
      switchGroup()
    })
  }

  useImperativeHandle(ref, () => ({
    get activeGroupId() { return getSelectedGroup() },
    selectGroup,
    closePicker: () => setGroupPickerOpen(false),
    reveal(id) {
      const item = bookmarks.find((bookmark) => bookmark.id === id)
      if (!item) return
      const index = bookmarksByGroup.get(item.groupId)?.indexOf(item) ?? -1
      clearFoldMotion()
      setGroupPickerOpen(false)
      setCardEditMode(false)
      setUserInteracted(true)
      revealRef.current = id
      selectedGroupRef.current = item.groupId
      setDisclosureState((previous) => {
        const expandedGroupIds = new Set(previous.expandedGroupIds)
        if (index >= COLLAPSED_BOOKMARK_LIMIT) expandedGroupIds.add(item.groupId)
        return { groupId: item.groupId, expandedGroupIds, toggledBookmarks: null }
      })
      onIntroInterrupt?.()
    },
  }), [getSelectedGroup, bookmarks, bookmarksByGroup, clearFoldMotion, onIntroInterrupt, selectGroup])

  const handleToggleExpand = () => {
    onIntroInterrupt?.()
    foldButtonRef.current?.focus({ preventScroll: true })
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      clearFoldMotion()
      setFoldExpanded(!effectiveExpanded)
      return
    }

    const motion = foldMotionRef.current
    if (motion) {
      if (motion.reverseScroll) return motion.reverseScroll()
      animateFold(!motion.expanded, motion.closedHeight, motion.fullHeight, motion.offset())
      return
    }

    if (!effectiveExpanded) {
      // A second tap can arrive while React is still preparing the extra rows.
      if (foldOpenHeightRef.current !== null) {
        foldOpenHeightRef.current = null
        startTransition(() => setFoldExpanded(false))
      } else {
        foldOpenHeightRef.current = gridOuterRef.current?.offsetHeight ?? 0
        startTransition(() => setFoldExpanded(true))
      }
      return
    }

    const retained = gridRef.current?.children[COLLAPSED_BOOKMARK_LIMIT - 1]
    const fullHeight = gridInnerRef.current?.offsetHeight ?? 0
    if (!(retained instanceof HTMLElement) || !fullHeight || afterFoldLayoutRef.current) {
      clearFoldMotion()
      setFoldExpanded(false)
      return
    }
    animateFold(false, retained.offsetTop + retained.offsetHeight, fullHeight, 0)
  }

  const trackFoldPress = (event: React.PointerEvent<HTMLButtonElement>) => {
    const press = foldPressRef.current
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) {
      press.moved = true
    }
  }

  const handleDeleteBookmarkCard = useCallback(
    (bookmark: BookmarkItem) => {
      lockGridHeightBeforeChange()
      onDeleteBookmark(bookmark)
    },
    [lockGridHeightBeforeChange, onDeleteBookmark]
  )

  const batchEditor = useMemo(() => cardEditMode ? {
    onEditBookmark,
    onDeleteBookmark: handleDeleteBookmarkCard,
    dragging: activeDragBookmarkId,
  } : undefined, [cardEditMode, onEditBookmark, handleDeleteBookmarkCard, activeDragBookmarkId])

  const handleGroupDragEnd = useCallback(
    ({ active, over }: DragEndEvent) => {
      if (!over || active.id === over.id) return
      const oldIndex = groups.findIndex((g) => g.id === active.id)
      const newIndex = groups.findIndex((g) => g.id === over.id)
      if (oldIndex === -1 || newIndex === -1) return
      onReorderGroups(arrayMove(groups, oldIndex, newIndex))
    },
    [groups, onReorderGroups]
  )

  // Keep baseline grid height synchronized on responsive viewport resizes
  // whenever no tab/bookmark height transition is actively running.
  useLayoutEffect(() => {
    const inner = gridInnerRef.current
    if (!inner) return
    const observer = new ResizeObserver(([entry]) => {
      if (gridHeightLockRef.current !== null) return
      const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height
      if (height > 0) lastGridHeightRef.current = Math.ceil(height)
      const motion = foldMotionRef.current
      if (motion && Math.abs(motion.layoutHeight - height) > 1) motion.finish()
      const resume = afterFoldLayoutRef.current
      afterFoldLayoutRef.current = null
      resume?.(height)
    })
    observer.observe(inner, { box: "border-box" })
    return () => observer.disconnect()
  }, [])

  // Coordinate grid height & scrollTop smoothly across tab switches and bookmark
  // list changes so OverlayScrollbars never clamps scrollTop mid-FLIP and popped
  // exiting cards never collide with the footer or tab bar.
  useLayoutEffect(() => {
    const outer = gridOuterRef.current
    const inner = gridInnerRef.current
    if (!outer || !inner) return

    const groupChanged = lastGridGroupRef.current !== activeGroupId
    lastGridGroupRef.current = activeGroupId
    const foldToggled = foldOnly && lastGridDisclosureRef.current !== disclosureState
    lastGridDisclosureRef.current = disclosureState

    if (foldToggled) {
      cancelGridHeightTransition()
      gridHeightLockRef.current = null
      if (outer.style.height) outer.style.height = ""
      lastGridHeightRef.current = 0
      const closedHeight = foldOpenHeightRef.current
      foldOpenHeightRef.current = null
      if (effectiveExpanded && closedHeight) {
        // Start before the first paint of the full grid, after native layout.
        afterFoldLayoutRef.current = (fullHeight) => {
          animateFold(true, closedHeight, fullHeight, closedHeight - fullHeight)
        }
      } else {
        clearFoldMotion()
      }
      return
    }
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches
    const nextHeight = Math.ceil(inner.getBoundingClientRect().height)
    const prevLockedHeight = gridHeightLockRef.current
    const prevHeight = prevLockedHeight ?? lastGridHeightRef.current
    if (nextHeight <= 0) return
    if (prevHeight <= 0) {
      lastGridHeightRef.current = nextHeight
      return
    }

    const hadLock = prevLockedHeight !== null
    const heightChanged = Math.abs(nextHeight - prevHeight) > 1
    if (!hadLock && !heightChanged) return

    cancelGridHeightTransition()
    lastGridHeightRef.current = nextHeight

    const scrollEl = outer.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]"
    )

    const finishLayout = () => {
      gridHeightLockRef.current = null
      outer.style.height = ""
      if (scrollEl) {
        const clampScroll = () => {
          const maxScroll = Math.max(
            0,
            scrollEl.scrollHeight - scrollEl.clientHeight
          )
          if (scrollEl.scrollTop > maxScroll) {
            scrollEl.scrollTop = maxScroll
          }
        }
        clampScroll()
        gridRafClampRef.current = window.requestAnimationFrame(() => {
          gridRafClampRef.current = 0
          clampScroll()
        })
      }
    }

    if (reduceMotion || revealRef.current || (groupChanged && (
      !heightChanged || (scrollEl && nextHeight - prevHeight > scrollEl.clientHeight)
    ))) {
      finishLayout()
      return
    }

    const isShrinking = nextHeight < prevHeight - 1

    // A deletion within one group can leave its row count unchanged.
    if (!heightChanged) {
      outer.style.height = `${prevHeight}px`
      gridHeightLockRef.current = prevHeight
      gridTransitionTimerRef.current = window.setTimeout(() => {
        gridTransitionTimerRef.current = null
        finishLayout()
      }, CARD_EXIT_HOLD_MS)
      return
    }

    const animateHeightAndScroll = () => {
      // Don't interpolate thousands of offscreen pixels when returning from
      // an expanded group. The footer only travels through the visible area.
      const fromHeight = groupChanged && scrollEl && isShrinking
        ? Math.min(prevHeight, nextHeight + scrollEl.clientHeight + scrollEl.scrollTop)
        : prevHeight
      if (fromHeight !== prevHeight) outer.style.height = `${fromHeight}px`
      const toHeight = nextHeight
      const fromScroll = scrollEl ? scrollEl.scrollTop : 0
      let toScroll = fromScroll
      let nonGridHeight = 0
      let clientHeight = 0
      let hasScrollTrack = false
      let userInterruptedScroll = false

      if (scrollEl && isShrinking) {
        const currentScrollHeight = scrollEl.scrollHeight
        clientHeight = scrollEl.clientHeight
        if (currentScrollHeight > clientHeight + 1) {
          // Since scrollHeight > clientHeight, min-h-svh is not binding and
          // nonGridHeight is exact to the pixel.
          nonGridHeight = Math.max(0, currentScrollHeight - fromHeight)
          const projectedScrollHeight = Math.max(
            clientHeight,
            nonGridHeight + toHeight
          )
          const targetMaxScroll = Math.max(
            0,
            projectedScrollHeight - clientHeight
          )
          toScroll = Math.min(fromScroll, targetMaxScroll)
          hasScrollTrack = Math.abs(fromScroll - toScroll) > 0.5
        }

        if (hasScrollTrack) {
          const onUserScrollIntent = () => {
            userInterruptedScroll = true
          }
          scrollEl.addEventListener("wheel", onUserScrollIntent, {
            passive: true,
          })
          scrollEl.addEventListener("touchstart", onUserScrollIntent, {
            passive: true,
          })
          scrollEl.addEventListener("pointerdown", onUserScrollIntent, {
            passive: true,
          })
          gridScrollCleanupRef.current = () => {
            scrollEl.removeEventListener("wheel", onUserScrollIntent)
            scrollEl.removeEventListener("touchstart", onUserScrollIntent)
            scrollEl.removeEventListener("pointerdown", onUserScrollIntent)
          }
        }
      }

      const state = { p: 0 }
      gridTransitionTweenRef.current = gsap.to(state, {
        p: 1,
        duration: isShrinking ? 0.44 : 0.42,
        ease: "power3.out",
        onUpdate: () => {
          const p = state.p
          const h = fromHeight + (toHeight - fromHeight) * p
          if (scrollEl && hasScrollTrack && !userInterruptedScroll) {
            const lerpScroll = fromScroll + (toScroll - fromScroll) * p
            const maxScrollAtH = Math.max(0, nonGridHeight + h - clientHeight)
            scrollEl.scrollTop = Math.min(lerpScroll, maxScrollAtH)
          }
          outer.style.height = `${h}px`
          gridHeightLockRef.current = h
        },
        onComplete: () => {
          gridTransitionTweenRef.current = null
          if (gridScrollCleanupRef.current) {
            gridScrollCleanupRef.current()
            gridScrollCleanupRef.current = null
          }
          if (scrollEl && hasScrollTrack && !userInterruptedScroll) {
            scrollEl.scrollTop = toScroll
          }
          finishLayout()
        },
      })
    }

    outer.style.height = `${prevHeight}px`
    gridHeightLockRef.current = prevHeight

    if (isShrinking) {
      // Wait for CARD_EXIT_VARIANT (130ms) to finish unmounting popped absolute
      // cards before collapsing outer height & gliding scrollTop upward.
      gridTransitionTimerRef.current = window.setTimeout(() => {
        gridTransitionTimerRef.current = null
        animateHeightAndScroll()
      }, CARD_EXIT_HOLD_MS)
    } else {
      animateHeightAndScroll()
    }
  }, [activeGroupId, visibleBookmarks.length, effectiveExpanded, disclosureState, foldOnly, cardEditMode, cancelGridHeightTransition, animateFold, clearFoldMotion])

  useLayoutEffect(() => {
    const id = revealRef.current
    if (!id) return
    const frame = requestAnimationFrame(() => {
      revealRef.current = null
      const link = findBookmarkLink(gridRef.current, id)
      if (!link) return
      link.focus({ preventScroll: true })
      link.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      })
      link.dataset.revealed = ""
      link.addEventListener("blur", () => delete link.dataset.revealed, { once: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [disclosureState])

  const disclosure = (
    <div
      ref={foldDisclosureRef}
      data-bookmark-fold-disclosure
      className="pointer-events-none mt-3 flex justify-center py-1 [overflow-anchor:none]"
    >
      <SpotlightCard
        material="glass"
        data-intro="footer"
        theme={themeMode}
        spotlightColor={spotlightColor}
        intensity={themeMode === "dark" ? 0.12 : 0.34}
        borderGlow={themeMode === "dark" ? 0.48 : 0.6}
        spotlightSize={160}
        softness={0.85}
        proximity={44}
        className="pointer-events-auto rounded-full p-0 motion-safe:transition-transform motion-safe:active:scale-[0.98]"
      >
        <button
          ref={foldButtonRef}
          type="button"
          data-bookmark-expand-toggle
          aria-expanded={effectiveExpanded}
          aria-controls={BOOKMARK_GRID_ID}
          aria-label={effectiveExpanded ? "收起书签" : `展开全部书签，另有 ${hiddenCount} 个`}
          onPointerDown={(event) => {
            foldPressRef.current = null
            if (!foldMotionRef.current || !event.isPrimary || event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            foldPressRef.current = {
              id: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              moved: false,
            }
          }}
          onPointerMove={trackFoldPress}
          onPointerUp={trackFoldPress}
          onPointerCancel={() => { foldPressRef.current = null }}
          onClick={(event) => {
            const press = foldPressRef.current
            foldPressRef.current = null
            if (!event.detail || !press?.moved) handleToggleExpand()
          }}
          className="inline-flex min-h-9 touch-manipulation items-center gap-1.5 rounded-full px-4 text-xs font-medium text-foreground/80 motion-safe:transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        >
          <span aria-hidden="true" data-bookmark-fold-labels className="grid overflow-hidden text-center">
            <span>
              展开全部 <span className="ml-0.5 text-muted-foreground tabular-nums">+{hiddenCount}</span>
            </span>
            <span>收起书签</span>
          </span>
          <ChevronDownIcon aria-hidden="true" className="size-3.5 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150" />
        </button>
      </SpotlightCard>
    </div>
  )

  return (
    <section
      aria-label="书签分组与快捷卡片"
      className="mx-auto flex w-full max-w-[60rem] flex-col gap-3.5 sm:gap-5"
    >
      <div
        ref={toolbarRef}
        data-bookmark-toolbar
        className={cn(
          "flex items-center gap-1.5 lg:justify-between lg:gap-3",
          cardEditMode && "sticky top-[var(--toolbar-height)] z-20"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 lg:flex-initial lg:gap-3">
          <SpotlightCard
            material="glass"
            data-intro="bm-toolbar"
            theme={themeMode}
            spotlightColor={spotlightColor}
            intensity={themeMode === "dark" ? 0.12 : 0.36}
            borderGlow={themeMode === "dark" ? 0.52 : 0.65}
            spotlightSize={200}
            softness={0.85}
            proximity={48}
            className="flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-full p-0"
          >
            <BookmarkTabs tabs={tabs} activeId={activeGroupId} onSelect={handleTabSelect} />
          </SpotlightCard>

          <BookmarkGroupPicker
            tabs={tabs}
            activeId={activeGroupId}
            editing={cardEditMode}
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            open={groupPickerOpen}
            triggerRef={groupPickerTriggerRef}
            onOpenChange={setGroupPickerOpen}
            onSelect={handleTabSelect}
            onToggleEditing={toggleCardEditMode}
            onManage={openGroupManager}
            onAdd={createBookmark}
          />

          <BookmarkToolbarButton
            label="分组管理"
            tooltipDisabled={manageOpen}
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-intro="bm-toolbar"
            data-morph-anchor="manage-groups"
            data-morph-trigger
            aria-expanded={manageOpen && manageFromToolbar}
            aria-haspopup="dialog"
            onClick={(event) => openGroupManager(event.currentTarget)}
            className="hidden lg:inline-flex lg:size-9"
          >
            <SlidersHorizontalIcon aria-hidden="true" />
          </BookmarkToolbarButton>

          <MorphSurface
            open={manageOpen}
            onOpenChange={setManageOpen}
            anchorEl={manageAnchorEl}
            placement="anchor-end"
            popoverSide="top"
            offsetY={44}
            maxWidth={316}
            targetRadius={18}
            backdrop={false}
            showCloseButton={false}
            themeMode={themeMode}
            transparentAnchor={!manageFromToolbar}
            collapsedContent={manageFromToolbar && (
              <SlidersHorizontalIcon aria-hidden="true" className="size-4 text-foreground/85" />
            )}
            collapsedClassName="justify-center"
            ariaLabel="分组排序与管理"
            contentClassName="flex flex-col gap-3 p-3.5"
          >
            <span
              aria-hidden="true"
              data-morph-fade
              className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-20 opacity-20"
              style={{
                background: `radial-gradient(ellipse 80% 100% at 76% 0%, ${spotlightColor}24 0%, transparent 72%)`,
              }}
            />

            <div
              data-morph-stagger
              className="flex shrink-0 items-center justify-between gap-2 px-0.5"
            >
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-[15px] leading-5 font-semibold text-foreground">分组管理</h2>
                <GroupCount count={groups.length} unit="个分组" />
              </div>
              <div className="flex items-center gap-1.5">
                <GlassActionButton
                  themeMode={themeMode}
                  spotlightColor={spotlightColor}
                  density="compact"
                  onAnchorClick={onCreateGroup}
                >
                  <PlusIcon className="size-3.5" />
                  <span>新建</span>
                </GlassActionButton>
                <SimpleTooltip content="收起" side="top">
                  <GlassCloseButton
                    onClick={() => setManageOpen(false)}
                    aria-label="收起分组管理"
                  />
                </SimpleTooltip>
              </div>
            </div>

            <OverlayScrollbarsComponent
              data-morph-rows="[data-group-row]"
              options={panelScrollOptions}
              className="-mx-3.5 min-h-0 max-h-[min(42vh,296px)]"
            >
              <div className="relative flex flex-col gap-1.5 overflow-clip px-4 py-0.5">
                <DndContext
                  sensors={dndSensors}
                  collisionDetection={closestCenter}
                  modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                  onDragEnd={handleGroupDragEnd}
                >
                  <SortableGroupList
                    groups={groups}
                    tabs={tabs}
                    activeGroupId={activeGroupId}
                    themeMode={themeMode}
                    spotlightColor={spotlightColor}
                    onEditGroup={onEditGroup}
                    onDeleteGroup={onDeleteGroup}
                  />
                </DndContext>
              </div>
            </OverlayScrollbarsComponent>

          </MorphSurface>
        </div>

        <div className={cn("shrink-0 items-center gap-1.5 lg:flex", cardEditMode ? "flex" : "hidden")}>
          <BookmarkToolbarButton
            ref={editCardsButtonRef}
            label={cardEditMode ? "完成卡片编辑" : "编辑书签"}
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-intro="bm-toolbar"
            aria-pressed={cardEditMode}
            aria-controls={BOOKMARK_GRID_ID}
            onClick={toggleCardEditMode}
            className="size-9"
          >
            <span aria-hidden="true" className="grid">
              <PencilIcon className={cn(
                "size-4 [grid-area:1/1] motion-safe:transition-[opacity,translate] motion-safe:duration-200",
                cardEditMode && "-translate-y-1 opacity-0"
              )} />
              <CheckIcon className={cn(
                "size-4 [grid-area:1/1] motion-safe:transition-[opacity,translate] motion-safe:duration-200",
                !cardEditMode && "translate-y-1 opacity-0"
              )} />
            </span>
          </BookmarkToolbarButton>
          <BookmarkToolbarButton
            label="添加书签"
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-intro="bm-toolbar"
            data-morph-anchor="add-bookmark"
            data-morph-trigger
            aria-haspopup="dialog"
            onClick={(event) => createBookmark(event.currentTarget)}
            className="hidden lg:inline-flex lg:size-9"
          >
            <PlusIcon aria-hidden="true" />
          </BookmarkToolbarButton>
        </div>
      </div>

      <div className="flex flex-col">
      <div
        ref={gridOuterRef}
        id={BOOKMARK_GRID_ID}
        role="tabpanel"
        aria-labelledby={`bookmark-tab-${activeGroupId}`}
        data-bookmark-fold-viewport
        className="relative"
      >
        <div ref={foldClipRef} data-bookmark-fold-clip>
        <div ref={gridInnerRef} className="relative">
          <DndContext
            sensors={dndSensors}
            collisionDetection={closestCenter}
            onDragStart={handleBookmarkDragStart}
            onDragEnd={handleBookmarkDragEnd}
            onDragCancel={finishBookmarkDrag}
          >
            <SortableContext
              items={sortableIds}
              strategy={rectSortingStrategy}
            >
              <div
                ref={gridRef}
                data-bookmark-grid
                onFocusCapture={(event) => {
                  if (cardEditMode && toolbarRef.current &&
                    event.target.getBoundingClientRect().top < toolbarRef.current.getBoundingClientRect().bottom + EDIT_TOOLBAR_GAP) {
                    event.target.scrollIntoView({ block: "nearest" })
                  }
                  if (foldMotionRef.current && event.target.closest("[data-bookmark-fold-extra]")) {
                    clearFoldMotion()
                  }
                }}
                onPointerDown={beginLongPress}
                onPointerMove={(e) => {
                  const press = longPressRef.current
                  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_MOVE_TOLERANCE) cancelLongPress()
                }}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onPointerLeave={cancelLongPress}
                onClickCapture={(e) => {
                  if (suppressPressClickRef.current && e.detail !== 0) {
                    e.preventDefault()
                    e.stopPropagation()
                    suppressPressClickRef.current = false
                  }
                }}
                className="relative grid grid-cols-2 gap-x-2.5 gap-y-3 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4"
              >
                <AnimatePresence
                  mode={foldOnly && cardEditMode ? "sync" : "popLayout"}
                  presenceAffectsLayout={!foldOnly || !cardEditMode}
                  initial={false}
                  custom={foldOnly || (effectiveExpanded && !cardEditMode)}
                >
                  {firstPage.map((item, index) => (
                    <SortableBookmarkCard
                      key={item.id}
                      item={item}
                      index={index}
                      entryDelay={disclosureState.entryDelay ?? 0}
                      activeGroupId={activeGroupId}
                      groupLabel={groupNameMap.get(item.groupId)}
                      themeMode={themeMode}
                      spotlightColor={spotlightColor}
                      cardEditMode={cardEditMode}
                      cardMotionArmed={cardMotionArmed}
                      disableLayoutAnim={
                        (foldOnly && cardEditMode) || suppressCardLayout || activeDragBookmarkId !== null
                      }
                      onEditBookmark={onEditBookmark}
                      onDeleteBookmark={handleDeleteBookmarkCard}
                    />
                  ))}
                </AnimatePresence>
                {effectiveExpanded && (
                  <BookmarkOverflow
                    key={`overflow-${activeGroupId}`}
                    items={filteredBookmarks}
                    editor={batchEditor}
                    returning={!!disclosureState.returning && hiddenCount > COLLAPSED_BOOKMARK_LIMIT}
                    groupNames={activeGroupId === "all" ? groupNameMap : undefined}
                    themeMode={themeMode}
                    spotlightColor={spotlightColor}
                  />
                )}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={BOOKMARK_DROP_ANIMATION}>
              {activeDragBookmarkId
                ? (() => {
                    const activeItem = visibleBookmarks.find(
                      (b) => b.id === activeDragBookmarkId
                    )
                    if (!activeItem) return null
                    return (
                      // dnd-kit measures this first child. Scale only the visual inside it.
                      <div className="h-full">
                        <SpotlightCard
                          material="panel"
                          enabled={false}
                          data-editing="true"
                          aria-hidden="true"
                          theme={themeMode}
                          className="bookmark-card-drag-preview h-full cursor-grabbing rounded-2xl p-0 motion-safe:scale-[1.03] sm:rounded-xl"
                          style={
                            {
                              "--spotlight-card-border": "transparent",
                              "--spotlight-card-rim": "none",
                              "--spotlight-card-shadow":
                                themeMode === "dark"
                                  ? "0 22px 46px -16px rgba(0, 0, 0, 0.78)"
                                  : "0 20px 40px -14px rgba(15, 23, 42, 0.22)",
                            } as React.CSSProperties
                          }
                        >
                          <BookmarkCardFace
                            item={activeItem}
                            themeMode={themeMode}
                            editing
                            overlay
                          />
                        </SpotlightCard>
                      </div>
                    )
                  })()
                : null}
            </DragOverlay>
          </DndContext>

          <AnimatePresence mode="popLayout" initial={false}>
            {visibleBookmarks.length === 0 && (
              <motion.div
                key={`empty-${activeGroupId}`}
                initial={{ opacity: 0, scale: 0.96, y: 6 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  y: 0,
                  transition: {
                    duration: 0.2,
                    ease: [0.22, 1, 0.36, 1],
                  },
                }}
                exit={{
                  opacity: 0,
                  scale: 0.96,
                  transition: { duration: 0.12, ease: [0.32, 0, 0.67, 0] },
                }}
                className="glass-surface w-full flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-14 text-center"
              >
                <p className="text-sm font-medium text-foreground">
                  当前分组还没有书签
                </p>
                <p className="text-xs text-muted-foreground">
                  添加常用网站后，卡片会自动抓取站点图标或使用你挑选的预设图标。
                </p>
                <SpotlightCard
                  data-morph-anchor="empty-add-bookmark"
                  theme={themeMode}
                  spotlightColor={spotlightColor}
                  intensity={themeMode === "dark" ? 0.16 : 0.42}
                  borderGlow={themeMode === "dark" ? 0.58 : 0.68}
                  spotlightSize={180}
                  softness={0.85}
                  proximity={48}
                  className="mt-1 rounded-full p-0"
                  style={
                    {
                      "--spotlight-card-surface": "var(--accent)",
                      "--spotlight-card-border": "var(--glass-border-outer)",
                      "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                      "--spotlight-card-shadow":
                        "0 8px 22px -12px rgba(0, 0, 0, 0.32)",
                    } as React.CSSProperties
                  }
                >
                  <button
                    type="button"
                    data-morph-trigger
                    onClick={(e) => createBookmark(e.currentTarget.parentElement)}
                    className="group inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <PlusIcon className="size-3.5 transition-transform duration-150 group-active:scale-90" />
                    <span>添加书签</span>
                  </button>
                </SpotlightCard>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        </div>
      </div>

      {canCollapse && disclosure}
      </div>
    </section>
  )
}
