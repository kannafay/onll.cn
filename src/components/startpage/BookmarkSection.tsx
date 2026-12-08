import { GlassActionButton, GlassCloseButton, GlassIconButton } from "@/components/ui/glass-action-button"
import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { AnimatePresence, LayoutGroup, motion, useIsPresent, usePresenceData } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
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
  EllipsisIcon,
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
import { SimpleTooltip } from "@/components/ui/tooltip"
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

const MANAGE_SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "leave" as const,
    autoHideDelay: 400,
  },
}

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

interface BookmarkSectionProps {
  groups: BookmarkGroup[]
  bookmarks: BookmarkItem[]
  activeGroupId: string
  themeMode: ThemeMode
  spotlightColor: string
  onIntroInterrupt?: () => void
  onSelectGroup: (groupId: string) => void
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

function TruncatedText({
  text,
  className,
  side = "top",
}: {
  text: string
  className?: string
  side?: "top" | "bottom"
}) {
  const textRef = useRef<HTMLSpanElement>(null)
  const [truncated, setTruncated] = useState(false)

  const checkTruncated = () => {
    const el = textRef.current
    if (!el) return
    const next = el.scrollWidth > el.clientWidth + 0.5
    setTruncated((prev) => (prev === next ? prev : next))
  }

  return (
    <SimpleTooltip content={text} side={side} disabled={!truncated}>
      <span
        ref={textRef}
        onPointerEnter={checkTruncated}
        onFocus={checkTruncated}
        className={cn("block min-w-0 truncate whitespace-nowrap", className)}
      >
        {text}
      </span>
    </SimpleTooltip>
  )
}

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
  // Give touch and pen users a full hit target around the smaller icon.
  const actionClass =
    "size-8 bg-transparent bg-clip-content p-1 text-muted-foreground dark:text-muted-foreground focus-visible:outline-offset-[-2px] pointer-coarse:size-11 pointer-coarse:p-2 [&>svg]:size-3.5"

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
      <div data-morph-stagger>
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
              className="inline-flex h-8 w-11 shrink-0 touch-none cursor-grab items-center justify-center gap-0.5 rounded-lg text-muted-foreground hover:bg-foreground/10 active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring pointer-coarse:h-11"
            >
              <GripVerticalIcon className="size-3.5 text-muted-foreground/65" />
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md text-foreground/85",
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
              className="flex shrink-0 items-center gap-0.5"
            >
              <SimpleTooltip content="编辑图标与标题" side="top">
                <GlassIconButton
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit(e.currentTarget)
                  }}
                  aria-label={`编辑分组 ${group.name}`}
                  className={actionClass}
                >
                  <PencilIcon className="size-3" />
                </GlassIconButton>
              </SimpleTooltip>
              {canDelete && (
                <SimpleTooltip content="删除分组" side="top">
                  <GlassIconButton
                    variant="destructive"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete()
                    }}
                    aria-label={`删除分组 ${group.name}`}
                    className={cn(actionClass, "enabled:hover:bg-rose-500/12 enabled:hover:text-rose-700 dark:enabled:hover:text-rose-300")}
                  >
                    <Trash2Icon className="size-3" />
                  </GlassIconButton>
                </SimpleTooltip>
              )}
            </div>
          </div>
        </SpotlightCard>
      </div>
    </div>
  )
}

const MotionSpotlightCard = motion.create(SpotlightCard)

const LONG_PRESS_MS = 420
const LONG_PRESS_MOVE_TOLERANCE = 8
const CARD_EXIT_HOLD_MS = 150
// Twelve bookmarks fill complete rows in all three responsive layouts.
const COLLAPSED_BOOKMARK_LIMIT = 12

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

const BookmarkCardFace = memo(function BookmarkCardFace({
  item,
  groupLabel,
  themeMode,
  editing,
  overlay = false,
  handleProps,
  onEdit,
  onDelete,
}: {
  item: BookmarkItem
  groupLabel?: string
  themeMode: ThemeMode
  editing: boolean
  overlay?: boolean
  handleProps?: React.ComponentPropsWithRef<"button">
  onEdit?: (anchor: HTMLButtonElement) => void
  onDelete?: () => void
}) {
  const art = useBookmarkWiggle(item.id, editing, overlay)
  return (
    <div className="bookmark-card-face" inert={overlay || undefined}>
      <a
        href={editing ? undefined : item.url}
        tabIndex={editing ? -1 : 0}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        className="bookmark-card-link flex h-full items-center gap-2 px-2.5 py-3 text-left select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:gap-3.5 sm:px-3.5 sm:py-3.5"
      >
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
            className="text-[11px] leading-[14px] text-muted-foreground/85 sm:text-xs sm:leading-4"
          />
        </span>
        {groupLabel && <span className="sr-only">{groupLabel}</span>}
      </a>
      <div
        className="bookmark-card-tools"
        inert={!editing || undefined}
        aria-hidden={!editing || undefined}
      >
        <SimpleTooltip content={editing && !overlay ? "拖动排序，也可按空格后用方向键移动" : undefined} side="top">
          <button
            {...handleProps}
            type="button"
            aria-label={`调整 ${item.title} 的顺序`}
            className="bookmark-card-handle"
          >
            <GripVerticalIcon aria-hidden="true" size={14} />
          </button>
        </SimpleTooltip>
        <div className="bookmark-card-actions">
          <SimpleTooltip content={editing && !overlay ? "编辑书签" : undefined} side="top">
            <button
              type="button"
              aria-label={`编辑 ${item.title}`}
              onClick={(e) => onEdit?.(e.currentTarget)}
              className="card-action-button"
            >
              <PencilIcon aria-hidden="true" size={13} />
            </button>
          </SimpleTooltip>
          <SimpleTooltip content={editing && !overlay ? "删除书签" : undefined} side="top">
            <button
              type="button"
              aria-label={`删除 ${item.title}`}
              onClick={onDelete}
              className="card-action-button card-action-danger"
            >
              <Trash2Icon aria-hidden="true" size={14} />
            </button>
          </SimpleTooltip>
        </div>
      </div>
    </div>
  )
})

function SortableBookmarkCard({
  ref,
  item,
  index,
  entryDelay,
  revealedByFold,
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
  revealedByFold: boolean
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
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: !cardEditMode })

  const isPresent = useIsPresent()
  const skipFoldExit = usePresenceData() === true
  const isDark = themeMode === "dark"
  const [mountMotion] = useState(() => ({
    mountedDuringIntro: !cardMotionArmed || revealedByFold,
    enterDelay: entryDelay + Math.min(index, 11) * 0.018,
    opacityDelay: entryDelay + Math.min(index, 11) * 0.015,
  }))
  const skipEnterDelay =
    mountMotion.mountedDuringIntro || isDragging || disableLayoutAnim

  // Disclosure removes the rows in this commit while retaining the normal
  // exit for a group change or deletion.
  if (!isPresent && skipFoldExit) return null

  return (
    <motion.div
      ref={ref}
      layout={disableLayoutAnim || cardEditMode ? false : "position"}
      data-bookmark-fold-extra={index >= COLLAPSED_BOOKMARK_LIMIT ? "" : undefined}
      exit={CARD_EXIT_VARIANT}
      transition={CARD_LAYOUT_TRANSITION}
    >
      <div
        ref={setNodeRef}
        style={{
          transform: DndCSS.Transform.toString(transform),
          transition,
        }}
        className="relative h-full [touch-action:pan-y_pinch-zoom]"
      >
        <div
          className={cn(
            "h-full transition-transform duration-200 ease-out",
            !cardEditMode &&
              !isDragging &&
              "hover:-translate-y-0.5 active:scale-[0.988]"
          )}
        >
          <MotionSpotlightCard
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
            initial={
              cardMotionArmed && !revealedByFold ? { opacity: 0, scale: 0.84, y: 10 } : false
            }
            animate={
              cardMotionArmed
                ? {
                    opacity: isDragging ? 0.3 : 1,
                    scale: 1,
                    y: 0,
                    transition: skipEnterDelay
                      ? {
                          scale: { duration: 0.14, ease: [0.22, 1, 0.36, 1] },
                          y: { duration: 0.14, ease: [0.22, 1, 0.36, 1] },
                          opacity: {
                            duration: isDragging ? 0.12 : 0.14,
                            ease: [0.22, 1, 0.36, 1],
                          },
                        }
                      : {
                          scale: {
                            type: "spring",
                            stiffness: 420,
                            damping: 20,
                            mass: 0.78,
                            delay: mountMotion.enterDelay,
                          },
                          y: {
                            type: "spring",
                            stiffness: 380,
                            damping: 22,
                            mass: 0.82,
                            delay: mountMotion.enterDelay,
                          },
                          opacity: {
                            duration: 0.18,
                            ease: [0.22, 1, 0.36, 1],
                            delay: mountMotion.opacityDelay,
                          },
                        },
                  }
                : undefined
            }
            className={cn(
              "group/card h-full rounded-2xl p-0 sm:rounded-xl",
              isDragging && "cursor-grabbing"
            )}
            style={
              {
                "--spotlight-card-border": cardEditMode ? "transparent" : "var(--glass-card-border)",
                "--spotlight-card-rim": cardEditMode ? "none" : "var(--glass-rim-diagonal)",
                "--spotlight-card-shadow": "var(--glass-card-shadow)",
              } as React.CSSProperties
            }
          >
            <BookmarkCardFace
              item={item}
              groupLabel={activeGroupId === "all" ? groupLabel : undefined}
              themeMode={themeMode}
              editing={cardEditMode}
              handleProps={cardEditMode ? { ...attributes, ...listeners, ref: setActivatorNodeRef } : undefined}
              onEdit={cardEditMode ? (anchor) => onEditBookmark(item, anchor) : undefined}
              onDelete={cardEditMode ? () => onDeleteBookmark(item) : undefined}
            />
          </MotionSpotlightCard>
        </div>
      </div>
    </motion.div>
  )
}

export function BookmarkSection({
  groups,
  bookmarks,
  activeGroupId,
  themeMode,
  spotlightColor,
  onIntroInterrupt,
  onSelectGroup,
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
  const [groupPickerOpen, setGroupPickerOpen] = useState(false)
  const [cardEditMode, setCardEditMode] = useState(false)
  const [disclosureState, setDisclosureState] = useState<{
    groupId: string
    expandedGroupIds: ReadonlySet<string>
    toggledBookmarks: BookmarkItem[] | null
  }>(() => ({
    groupId: activeGroupId,
    expandedGroupIds: new Set<string>(),
    toggledBookmarks: null,
  }))
  const [userInteracted, setUserInteracted] = useState(false)
  const [initialBookmarks] = useState(bookmarks)
  const [entryDelay, setEntryDelay] = useState(0)
  if (disclosureState.groupId !== activeGroupId) {
    setDisclosureState({
      ...disclosureState,
      groupId: activeGroupId,
      toggledBookmarks: null,
    })
  }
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
  const [tabScrollEdges, setTabScrollEdges] = useState({
    overflow: false,
    left: false,
    right: false,
  })
  const tabScrollRef = useRef<HTMLDivElement>(null)
  const gridOuterRef = useRef<HTMLDivElement>(null)
  const gridInnerRef = useRef<HTMLDivElement>(null)
  const hasTabScrolledInitRef = useRef(false)
  const lastGridHeightRef = useRef<number>(0)
  const gridHeightLockRef = useRef<number | null>(null)
  const lastGridDisclosureRef = useRef(disclosureState)
  const gridTransitionTimerRef = useRef<number | null>(null)
  const gridTransitionTweenRef = useRef<gsap.core.Tween | null>(null)
  const gridScrollCleanupRef = useRef<(() => void) | null>(null)
  const gridRafClampRef = useRef<number>(0)
  const gridRef = useRef<HTMLDivElement>(null)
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
    setUserInteracted(true)
    setEntryDelay(0)
    setDisclosureState((previous) => {
      if (previous.groupId !== activeGroupId) return previous
      const expandedGroupIds = new Set(previous.expandedGroupIds)
      if (expanded) expandedGroupIds.add(activeGroupId)
      else expandedGroupIds.delete(activeGroupId)
      return { ...previous, expandedGroupIds, toggledBookmarks: bookmarks }
    })
  }, [activeGroupId, bookmarks])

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
      onFinish: () => {
        if (expanded) clearFoldMotion()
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

  // Preserve the long-pressed card’s screen position when the toolbar becomes sticky.
  useLayoutEffect(() => {
    const pressed = pressedCardRef.current
    pressedCardRef.current = null
    if (!pressed || !cardEditMode) return
    const grid = gridRef.current
    const card = grid?.querySelector<HTMLElement>(`[data-bm-card-id="${CSS.escape(pressed.id)}"]`)
    const viewport = grid?.closest<HTMLElement>("[data-overlayscrollbars-viewport]")
    if (card && viewport) viewport.scrollTop += card.getBoundingClientRect().top - pressed.top
  }, [cardEditMode])

  const leaveCardEditMode = useCallback(() => {
    const activeId = document.activeElement?.closest<HTMLElement>("[data-bm-card-id]")?.dataset.bmCardId
    setCardEditMode(false)
    window.requestAnimationFrame(() => {
      const link = activeId && gridRef.current?.querySelector<HTMLElement>(`[data-bm-card-id="${CSS.escape(activeId)}"] a`)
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
  }, [groups, updateTabScrollEdges])

  useEffect(() => {
    const container = tabScrollRef.current
    if (!container) return
    const activeBtn = container.querySelector<HTMLElement>(
      `[data-tab-id="${CSS.escape(activeGroupId)}"]`
    )
    if (!activeBtn) return

    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth)
    if (maxScroll <= 2) return

    const btnOffsetParent = activeBtn.offsetParent as HTMLElement | null
    const btnLeftInContainer =
      btnOffsetParent === container
        ? activeBtn.offsetLeft
        : activeBtn.getBoundingClientRect().left -
          container.getBoundingClientRect().left +
          container.scrollLeft
    const currentCenterOffset = btnLeftInContainer + activeBtn.offsetWidth / 2
    const targetLeft = Math.max(
      0,
      Math.min(maxScroll, currentCenterOffset - container.clientWidth / 2)
    )

    if (!hasTabScrolledInitRef.current) {
      hasTabScrolledInitRef.current = true
      container.scrollLeft = targetLeft
      updateTabScrollEdges()
      return
    }

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    if (reduceMotion) {
      container.scrollLeft = targetLeft
      updateTabScrollEdges()
      return
    }

    cancelTabScrollMotion()
    gsap.to(container, {
      scrollLeft: targetLeft,
      duration: 0.4,
      ease: EASE_AURORA_EXPO,
      overwrite: "auto",
      onUpdate: updateTabScrollEdges,
      onComplete: updateTabScrollEdges,
    })
  }, [activeGroupId, groups, updateTabScrollEdges, cancelTabScrollMotion])

  const filteredBookmarks =
    activeGroupId === "all"
      ? bookmarks
      : bookmarks.filter((item) => item.groupId === activeGroupId)

  const canCollapse = filteredBookmarks.length > COLLAPSED_BOOKMARK_LIMIT
  const effectiveExpanded = canCollapse && disclosureState.expandedGroupIds.has(activeGroupId)
  const visibleBookmarks =
    canCollapse && !effectiveExpanded
      ? filteredBookmarks.slice(0, COLLAPSED_BOOKMARK_LIMIT)
      : filteredBookmarks
  const hiddenCount = Math.max(0, filteredBookmarks.length - COLLAPSED_BOOKMARK_LIMIT)

  const groupNameMap = new Map(groups.map((g) => [g.id, g.name]))
  const groupOrderKey = groups.map((g) => g.id).join("|")

  const tabs: BookmarkGroupTab[] = [
    {
      id: "all",
      name: "全部",
      count: bookmarks.length,
      group: null,
    },
    ...groups.map((group) => ({
      id: group.id,
      name: group.name,
      count: bookmarks.filter((b) => b.groupId === group.id).length,
      group,
    })),
  ]

  const handleTabSelect = (nextId: string) => {
    if (nextId === activeGroupId) return
    // Save the destination of a fold before leaving the tab cancels its motion.
    const pendingExpansion = foldMotionRef.current?.expanded ??
      (foldOpenHeightRef.current !== null ? true : undefined)
    if (pendingExpansion !== undefined) setFoldExpanded(pendingExpansion)
    lockGridHeightBeforeChange()
    setUserInteracted(true)
    const currentIds = new Set(visibleBookmarks.map((b) => b.id))
    const nextFiltered =
      nextId === "all"
        ? bookmarks
        : bookmarks.filter((item) => item.groupId === nextId)
    const nextVisible =
      nextFiltered.length > COLLAPSED_BOOKMARK_LIMIT && !disclosureState.expandedGroupIds.has(nextId)
        ? nextFiltered.slice(0, COLLAPSED_BOOKMARK_LIMIT)
        : nextFiltered
    const hasOverlap = nextVisible.some((item) => currentIds.has(item.id))
    setEntryDelay(hasOverlap ? 0 : 0.145)
    onSelectGroup(nextId)
  }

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
      if (motion && Math.abs(motion.fullHeight - height) > 1) motion.finish()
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

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

    if (reduceMotion) {
      finishLayout()
      return
    }

    const isShrinking = nextHeight < prevHeight - 1

    // Same height (e.g. switching between two 8-card groups): keep height locked
    // briefly while popped exiting cards fade out, then release cleanly to auto.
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
      const fromHeight = prevHeight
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
  }, [activeGroupId, visibleBookmarks.length, effectiveExpanded, disclosureState, foldOnly, cancelGridHeightTransition, animateFold, clearFoldMotion])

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
          className="inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-full px-4 text-xs font-medium text-foreground/80 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring lg:min-h-9"
        >
          <span aria-hidden="true" data-bookmark-fold-labels className="grid overflow-hidden text-center">
            <span className={cn(
              "[grid-area:1/1] motion-safe:transition-[translate,opacity] motion-safe:duration-180 motion-safe:ease-out",
              effectiveExpanded && "-translate-y-1.5 opacity-0"
            )}>
              展开全部 <span className="ml-0.5 text-muted-foreground tabular-nums">+{hiddenCount}</span>
            </span>
            <span className={cn(
              "[grid-area:1/1] motion-safe:transition-[translate,opacity] motion-safe:duration-180 motion-safe:ease-out",
              !effectiveExpanded && "translate-y-1.5 opacity-0"
            )}>收起书签</span>
          </span>
          <ChevronDownIcon aria-hidden="true" className={cn("size-3.5 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150", effectiveExpanded && "rotate-180")} />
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
        data-bookmark-toolbar
        className={cn(
          "flex items-center gap-1.5 lg:justify-between lg:gap-3",
          cardEditMode && "sticky top-[max(0.5rem,env(safe-area-inset-top))] z-20"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center lg:flex-initial lg:gap-3">
          <LayoutGroup id="bookmark-group-tabs">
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
              className="flex h-11 min-w-0 flex-1 items-center overflow-hidden rounded-full p-0 lg:h-9"
            >
              <motion.div
                ref={bindTabScrollRef}
                layoutScroll
                onScroll={updateTabScrollEdges}
                onKeyDown={handleTabKeys}
                data-bookmark-tabs-overflow={tabScrollEdges.overflow || undefined}
                data-bookmark-tabs-fade-left={tabScrollEdges.left || undefined}
                data-bookmark-tabs-fade-right={tabScrollEdges.right || undefined}
                className={cn(
                  "no-scrollbar relative flex h-full min-w-0 flex-1 items-center overflow-x-auto [overscroll-behavior-x:contain] select-none",
                  isDraggingTabs && "cursor-grabbing"
                )}
                role="tablist"
                aria-label="书签分组"
              >
                <div className="flex h-full w-max shrink-0 items-center gap-0.5 overflow-x-clip px-1">
                  {tabs.map((tab) => {
                    const active = activeGroupId === tab.id
                    return (
                      <motion.div
                        key={tab.id}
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
                          onClick={() => handleTabSelect(tab.id)}
                          className={cn(
                            "relative z-10 inline-flex h-full min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ring max-[360px]:px-1.5 sm:px-2 sm:text-xs",
                            active ? "text-foreground" : "text-foreground/70 hover:text-foreground"
                          )}
                        >
                          {active && (
                            <motion.span
                              layoutId="bookmark-group-pill"
                              layoutDependency={activeGroupId}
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
                            className={cn("hidden size-3.5 shrink-0 sm:block", active ? "opacity-100" : "opacity-65")}
                          />
                          <span className="max-w-40 truncate" title={tab.name}>{tab.name}</span>
                          <span className="hidden text-[11px] text-foreground/60 tabular-nums sm:inline">
                            {tab.count}
                          </span>
                        </button>
                      </motion.div>
                    )
                  })}
                </div>
              </motion.div>
              <span aria-hidden="true" className="h-4 w-px shrink-0 bg-foreground/15 lg:hidden" />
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
                onAdd={(anchor) => onCreateBookmark(activeGroupId === "all" ? undefined : activeGroupId, anchor)}
              />
            </SpotlightCard>
          </LayoutGroup>

          <BookmarkToolbarButton
            label="分组管理"
            tooltipDisabled={manageOpen}
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-intro="bm-toolbar"
            data-morph-anchor="manage-groups"
            data-morph-trigger
            aria-expanded={manageOpen && manageAnchorEl?.dataset.morphAnchor === "manage-groups"}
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
            offsetY={44}
            maxWidth={316}
            targetRadius={18}
            backdrop={false}
            showCloseButton={false}
            themeMode={themeMode}
            collapsedContent={manageAnchorEl?.dataset.morphAnchor === "bookmark-group-picker" ? (
              <EllipsisIcon aria-hidden="true" className="size-4 text-foreground/85" />
            ) : (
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
              className="flex items-center justify-between gap-2 px-0.5"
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
              defer
              options={MANAGE_SCROLLBAR_OPTIONS}
              className="group/manage-list max-h-[min(42vh,296px)]"
            >
              <div className="relative flex flex-col gap-1.5 p-0.5 group-has-[>.os-scrollbar-vertical.os-scrollbar-visible:not(.os-scrollbar-unusable)]/manage-list:pe-4">
                <DndContext
                  sensors={dndSensors}
                  collisionDetection={closestCenter}
                  modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                  onDragEnd={handleGroupDragEnd}
                >
                  <SortableContext
                    items={groups.map((g) => g.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {groups.map((group) => (
                      <SortableGroupRow
                        key={group.id}
                        group={group}
                        count={
                          bookmarks.filter((b) => b.groupId === group.id).length
                        }
                        isCurrent={activeGroupId === group.id}
                        themeMode={themeMode}
                        spotlightColor={spotlightColor}
                        canDelete={groups.length > 1}
                        onEdit={(anchor) => onEditGroup(group, anchor)}
                        onDelete={() => onDeleteGroup(group)}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              </div>
            </OverlayScrollbarsComponent>

          </MorphSurface>
        </div>

        <div className={cn("shrink-0 items-center gap-1.5 lg:flex", cardEditMode ? "flex" : "hidden")}>
          <BookmarkToolbarButton
            ref={editCardsButtonRef}
            label={cardEditMode ? "完成卡片编辑" : "标签管理"}
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-intro="bm-toolbar"
            aria-pressed={cardEditMode}
            aria-controls={BOOKMARK_GRID_ID}
            onClick={toggleCardEditMode}
            className="size-11 lg:size-9"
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
            label="新增标签"
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            data-intro="bm-toolbar"
            data-morph-anchor="add-bookmark"
            data-morph-trigger
            aria-haspopup="dialog"
            onClick={(event) => onCreateBookmark(
              activeGroupId === "all" ? undefined : activeGroupId,
              event.currentTarget
            )}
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
              items={visibleBookmarks.map((b) => b.id)}
              strategy={rectSortingStrategy}
            >
              <div
                ref={gridRef}
                data-bookmark-grid
                onFocusCapture={(event) => {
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
                  mode={foldOnly ? "sync" : "popLayout"}
                  presenceAffectsLayout={!foldOnly}
                  initial={false}
                  custom={foldOnly}
                >
                  {visibleBookmarks.map((item, index) => {
                    const isExtra = index >= COLLAPSED_BOOKMARK_LIMIT
                    return (
                      <SortableBookmarkCard
                        key={item.id}
                        item={item}
                        index={index}
                        entryDelay={entryDelay}
                        revealedByFold={foldOnly && isExtra}
                        activeGroupId={activeGroupId}
                        groupLabel={groupNameMap.get(item.groupId)}
                        themeMode={themeMode}
                        spotlightColor={spotlightColor}
                        cardEditMode={cardEditMode}
                        cardMotionArmed={cardMotionArmed}
                        disableLayoutAnim={
                          foldOnly || suppressCardLayout || activeDragBookmarkId !== null
                        }
                        onEditBookmark={onEditBookmark}
                        onDeleteBookmark={handleDeleteBookmarkCard}
                      />
                    )
                  })}
                </AnimatePresence>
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
                    onClick={(e) =>
                      onCreateBookmark(
                        activeGroupId === "all" ? undefined : activeGroupId,
                        e.currentTarget.parentElement
                      )
                    }
                    className="group inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <PlusIcon className="size-3.5 transition-transform duration-150 group-active:scale-90" />
                    <span>添加快捷卡片</span>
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
