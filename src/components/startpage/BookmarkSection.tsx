import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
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
  FolderPlusIcon,
  GripVerticalIcon,
  LayoutGridIcon,
  PencilIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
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
  onEdit: () => void
  onDelete: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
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
      <div data-morph-stagger>
        <SpotlightCard
          theme={themeMode}
          spotlightColor={spotlightColor}
          intensity={isDark ? 0.1 : 0.28}
          borderGlow={isDark ? 0.36 : 0.48}
          spotlightSize={180}
          softness={0.85}
          proximity={36}
          className={cn(
            "rounded-lg p-0 transition-shadow duration-150",
            isDragging && "backdrop-blur-2xl"
          )}
          style={
            {
              "--spotlight-card-surface": isDragging
                ? isDark
                  ? "rgba(18, 23, 36, 0.94)"
                  : "rgba(255, 255, 255, 0.96)"
                : isCurrent
                  ? isDark
                    ? "rgba(255, 255, 255, 0.085)"
                    : "rgba(255, 255, 255, 0.88)"
                  : isDark
                    ? "rgba(255, 255, 255, 0.035)"
                    : "rgba(255, 255, 255, 0.62)",
              "--spotlight-card-border": isDragging
                ? "color-mix(in srgb, var(--ring) 48%, transparent)"
                : isCurrent
                  ? isDark
                    ? "rgba(255, 255, 255, 0.2)"
                    : "rgba(15, 23, 42, 0.16)"
                  : "var(--glass-card-border)",
              "--spotlight-card-shadow": isDragging
                ? "0 12px 28px -10px rgba(0, 0, 0, 0.45)"
                : "none",
            } as React.CSSProperties
          }
        >
          <div
            data-group-chip={group.id}
            {...attributes}
            {...listeners}
            className={cn(
              "group/row relative z-10 flex h-10 touch-none items-center gap-2 rounded-lg px-2.5 select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
              isDragging ? "cursor-grabbing" : "cursor-grab"
            )}
          >
            <GripVerticalIcon
              className={cn(
                "size-3.5 shrink-0 transition-colors",
                isDragging
                  ? "text-foreground/85"
                  : "text-muted-foreground/45 group-hover/row:text-muted-foreground/90"
              )}
            />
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
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              {group.name}
            </span>
            <span className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[10.5px] text-muted-foreground tabular-nums">
              {count}
            </span>
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="flex items-center gap-0.5"
            >
              <SimpleTooltip content="编辑图标与标题" side="top">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit()
                  }}
                  aria-label={`编辑分组 ${group.name}`}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                >
                  <PencilIcon className="size-3" />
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
                    className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                  >
                    <Trash2Icon className="size-3" />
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

const MotionSpotlightCard = motion.create(SpotlightCard)

const LONG_PRESS_MS = 420
const LONG_PRESS_MOVE_TOLERANCE = 8
const CARD_EXIT_HOLD_MS = 150
// 12 is the LCM of 3-col (tablet) and 4-col (desktop/mobile) grids so the
// collapsed overview always renders complete rows and fits cleanly above the fold.
const COLLAPSED_BOOKMARK_LIMIT = 12

const BADGE_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 26,
  mass: 0.65,
}

const SWITCH_SPRING = {
  type: "spring" as const,
  stiffness: 480,
  damping: 30,
  mass: 0.72,
}

const CARD_EXIT_VARIANT = {
  opacity: 0,
  scale: 0.86,
  transition: {
    duration: 0.13,
    ease: [0.32, 0, 0.67, 0] as const,
  },
}

type CardExitMode =
  | { kind: "tab" }
  | { kind: "fold"; cols: number; exitingRows: number; duration: number }

type CardEnterMode =
  | { kind: "tab"; baseDelay: number }
  | { kind: "unfold"; cols: number; unfoldingRows: number; duration: number }

const FOLD_CARD_EXIT_DURATION = 0.085
const FOLD_COLLAPSE_LEAD_MS = 32

function getBookmarkGridCols() {
  if (typeof window === "undefined") return 4
  return window.innerWidth >= 1024 || window.innerWidth < 640 ? 4 : 3
}

function getFoldDuration(extraRows: number) {
  return Math.min(0.42, Math.max(0.26, 0.2 + extraRows * 0.032))
}

// Analytical inverse of GSAP "power2.out" (p = 1 - (1 - u)^2 -> u = 1 - sqrt(1 - p))
function inversePower2Out(p: number) {
  const clamped = Math.min(0.995, Math.max(0, p))
  return 1 - Math.sqrt(1 - clamped)
}

const CARD_LAYOUT_TRANSITION = {
  layout: {
    type: "spring" as const,
    stiffness: 330,
    damping: 22,
    mass: 0.88,
  },
}

function SortableBookmarkCard({
  ref,
  item,
  index,
  enterMode,
  activeGroupId,
  groupLabel,
  themeMode,
  spotlightColor,
  cardEditMode,
  cardMotionArmed,
  disableLayoutAnim,
  shouldBlockLinkClick,
  onEditBookmark,
  onDeleteBookmark,
}: {
  ref?: React.Ref<HTMLDivElement>
  item: BookmarkItem
  index: number
  enterMode: CardEnterMode
  activeGroupId: string
  groupLabel?: string
  themeMode: ThemeMode
  spotlightColor: string
  cardEditMode: boolean
  cardMotionArmed: boolean
  disableLayoutAnim: boolean
  shouldBlockLinkClick: () => boolean
  onEditBookmark: (bookmark: BookmarkItem, anchorEl?: HTMLElement | null) => void
  onDeleteBookmark: (bookmark: BookmarkItem) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id })

  const isDark = themeMode === "dark"
  const hostname = getHostname(item.url)
  const [mountMotion] = useState(() => {
    if (enterMode.kind === "unfold" && index >= COLLAPSED_BOOKMARK_LIMIT) {
      const rel = index - COLLAPSED_BOOKMARK_LIMIT
      const row = Math.floor(rel / enterMode.cols)
      const col = rel % enterMode.cols
      const rowProgress = (row + 0.42) / Math.max(1, enterMode.unfoldingRows)
      const rowDelay = inversePower2Out(rowProgress) * enterMode.duration
      const delay = Math.max(0, rowDelay + col * 0.006)
      return {
        mountedDuringIntro: !cardMotionArmed,
        enterDelay: delay,
        opacityDelay: delay,
      }
    }
    const baseDelay = enterMode.kind === "tab" ? enterMode.baseDelay : 0
    return {
      mountedDuringIntro: !cardMotionArmed,
      enterDelay: baseDelay + Math.min(index, 11) * 0.018,
      opacityDelay: baseDelay + Math.min(index, 11) * 0.015,
    }
  })
  const exitVariants = useMemo(
    () => ({
      exit: (mode?: CardExitMode) => {
        if (mode?.kind === "fold" && index >= COLLAPSED_BOOKMARK_LIMIT) {
          const rel = index - COLLAPSED_BOOKMARK_LIMIT
          const rowFromTop = Math.floor(rel / mode.cols)
          const col = rel % mode.cols
          const rowFromBottom = Math.max(0, mode.exitingRows - 1 - rowFromTop)
          // Schedule each row's fade-out to complete right before the rising
          // power2.out toggle button reaches its bottom edge — same snappy
          // speed as expand, with zero clipping and zero overlap.
          const rowProgress =
            (rowFromBottom + 0.15) / Math.max(1, mode.exitingRows)
          const finishAt =
            FOLD_COLLAPSE_LEAD_MS / 1000 +
            inversePower2Out(rowProgress) * mode.duration
          const baseDelay = Math.max(0, finishAt - FOLD_CARD_EXIT_DURATION)
          const colRipple = (mode.cols - 1 - col) * 0.004
          const delay = Math.max(0, baseDelay - colRipple)
          return {
            opacity: 0,
            scale: 0.88,
            y: -10,
            transition: {
              duration: FOLD_CARD_EXIT_DURATION,
              delay,
              ease: [0.22, 1, 0.36, 1] as const,
            },
          }
        }
        return CARD_EXIT_VARIANT
      },
    }),
    [index]
  )
  const skipEnterDelay =
    mountMotion.mountedDuringIntro || isDragging || disableLayoutAnim
  const jiggleClass =
    cardEditMode && !isDragging
      ? index % 2 === 0
        ? "onll-card-jiggle-a"
        : "onll-card-jiggle-b"
      : undefined
  const jiggleDelayMs = -((index * 73) % 270)

  return (
    <motion.div
      ref={ref}
      layout={disableLayoutAnim ? false : "position"}
      variants={exitVariants}
      exit="exit"
      transition={CARD_LAYOUT_TRANSITION}
    >
      <div
        ref={setNodeRef}
        style={{
          transform: DndCSS.Transform.toString(transform),
          transition,
        }}
        className={cn(
          "relative h-full",
          cardEditMode ? "touch-none" : "touch-pan-y"
        )}
        {...attributes}
        {...listeners}
      >
        <div
          data-bm-card-wrap
          className={cn("relative h-full", jiggleClass)}
          style={
            jiggleClass
              ? { animationDelay: `${jiggleDelayMs}ms` }
              : undefined
          }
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
              data-intro="bm-card"
              data-bm-card-id={item.id}
              data-editing={cardEditMode ? "true" : undefined}
              theme={themeMode}
              spotlightColor={spotlightColor}
              intensity={isDark ? 0.14 : 0.42}
              borderGlow={isDark ? 0.52 : 0.65}
              spotlightSize={220}
              softness={0.85}
              proximity={56}
              initial={
                cardMotionArmed ? { opacity: 0, scale: 0.84, y: 10 } : false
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
                "group/card h-full rounded-2xl p-0 backdrop-blur-[24px] backdrop-saturate-[168%] sm:rounded-xl",
                cardEditMode && (isDragging ? "cursor-grabbing" : "cursor-grab")
              )}
              style={
                {
                  "--spotlight-card-surface": "var(--glass-card-surface)",
                  "--spotlight-card-border": cardEditMode
                    ? isDark
                      ? "color-mix(in srgb, var(--ring) 32%, var(--glass-card-border))"
                      : "color-mix(in srgb, var(--ring) 28%, var(--glass-card-border))"
                    : "var(--glass-card-border)",
                  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                  "--spotlight-card-shadow": "var(--glass-card-shadow)",
                } as React.CSSProperties
              }
            >
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                draggable={false}
                onClick={(e) => {
                  if (cardEditMode || shouldBlockLinkClick()) {
                    e.preventDefault()
                  }
                }}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 text-center select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:flex-row sm:justify-start sm:gap-3.5 sm:px-3.5 sm:py-3.5 sm:text-left",
                  cardEditMode && "cursor-grab active:cursor-grabbing"
                )}
              >
                <SiteFavicon
                  url={item.url}
                  title={item.title}
                  icon={item.icon}
                  iconColor={item.iconColor}
                  themeMode={themeMode}
                />
                <div className="flex w-full min-w-0 flex-col items-center sm:h-9 sm:w-auto sm:flex-1 sm:items-stretch sm:justify-between">
                  <div className="flex max-w-full min-w-0 items-center justify-center gap-1 sm:justify-start">
                    <TruncatedText
                      text={item.title}
                      side="top"
                      className="text-[11px] leading-[15px] font-medium text-foreground sm:text-[13.5px] sm:leading-[18px]"
                    />
                    {!cardEditMode && (
                      <ArrowUpRightIcon className="hidden size-3.5 shrink-0 text-muted-foreground opacity-0 transition-all duration-150 group-hover/card:translate-x-0.5 group-hover/card:-translate-y-0.5 group-hover/card:opacity-80 sm:block" />
                    )}
                  </div>
                  <TruncatedText
                    text={item.description?.trim() || hostname}
                    side="bottom"
                    className="hidden text-xs leading-[16px] text-muted-foreground/85 sm:block"
                  />
                </div>
                {activeGroupId === "all" && groupLabel && (
                  <span className="sr-only">{groupLabel}</span>
                )}
              </a>
            </MotionSpotlightCard>
          </div>

          <AnimatePresence>
            {cardEditMode && !isDragging && (
              <div
                key="edit-badges"
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute -top-1.5 -right-1 z-20 flex items-center gap-0.5 sm:-top-2 sm:-right-1.5 sm:gap-1"
              >
                <SimpleTooltip content="编辑书签" side="top">
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.45 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.45 }}
                    transition={BADGE_SPRING}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      const cardEl =
                        e.currentTarget
                          .closest<HTMLElement>("[data-bm-card-wrap]")
                          ?.querySelector<HTMLElement>("[data-bm-card-id]") ??
                        e.currentTarget
                      onEditBookmark(item, cardEl)
                    }}
                    aria-label={`编辑 ${item.title}`}
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full border shadow-md backdrop-blur-xl transition-transform duration-150 hover:scale-110 active:scale-92 focus-visible:outline-2 focus-visible:outline-ring sm:size-6",
                      isDark
                        ? "border-white/18 bg-[rgba(18,24,38,0.92)] text-foreground/90 hover:border-white/30 hover:text-white"
                        : "border-slate-900/12 bg-white/95 text-slate-700 hover:border-slate-900/22 hover:text-slate-950"
                    )}
                  >
                    <PencilIcon className="size-2.5 sm:size-3" />
                  </motion.button>
                </SimpleTooltip>
                <SimpleTooltip content="删除书签" side="top">
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.45 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.45 }}
                    transition={BADGE_SPRING}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      onDeleteBookmark(item)
                    }}
                    aria-label={`删除 ${item.title}`}
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full border shadow-md backdrop-blur-xl transition-all duration-150 hover:scale-110 active:scale-92 focus-visible:outline-2 focus-visible:outline-ring sm:size-6",
                      isDark
                        ? "border-rose-400/32 bg-[rgba(48,16,26,0.92)] text-rose-300 hover:border-rose-400/55 hover:bg-rose-500/85 hover:text-white"
                        : "border-rose-500/24 bg-rose-50/96 text-rose-600 hover:border-rose-500/45 hover:bg-rose-500 hover:text-white"
                    )}
                  >
                    <Trash2Icon className="size-2.5 sm:size-3" />
                  </motion.button>
                </SimpleTooltip>
              </div>
            )}
          </AnimatePresence>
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
  const [cardEditMode, setCardEditMode] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [userInteracted, setUserInteracted] = useState(false)
  const [initialBookmarks] = useState(bookmarks)
  const [cardEnterMode, setCardEnterMode] = useState<CardEnterMode>({
    kind: "tab",
    baseDelay: 0,
  })
  const [cardExitMode, setCardExitMode] = useState<CardExitMode>({
    kind: "tab",
  })
  const cardMotionArmed =
    userInteracted || cardEditMode || bookmarks !== initialBookmarks
  const [activeDragBookmarkId, setActiveDragBookmarkId] = useState<
    string | null
  >(null)
  const [suppressCardLayout, setSuppressCardLayout] = useState(false)
  const [tabScrollEdges, setTabScrollEdges] = useState({
    left: false,
    right: false,
  })
  const tabScrollRef = useRef<HTMLDivElement>(null)
  const gridOuterRef = useRef<HTMLDivElement>(null)
  const gridInnerRef = useRef<HTMLDivElement>(null)
  const hasTabScrolledInitRef = useRef(false)
  const lastGridHeightRef = useRef<number>(0)
  const gridHeightLockRef = useRef<number | null>(null)
  const gridTransitionKindRef = useRef<"tab" | "fold">("tab")
  const gridFoldDurationRef = useRef<number>(0.52)
  const gridTransitionTimerRef = useRef<number | null>(null)
  const gridTransitionTweenRef = useRef<gsap.core.Tween | null>(null)
  const gridScrollCleanupRef = useRef<(() => void) | null>(null)
  const gridRafClampRef = useRef<number>(0)
  const lastCardDragEndAtRef = useRef<number>(0)
  const lastLongPressEnterAtRef = useRef<number>(0)
  const suppressLayoutTimerRef = useRef<number | null>(null)

  const dndSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const idleCardDndSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        delay: LONG_PRESS_MS,
        tolerance: LONG_PRESS_MOVE_TOLERANCE,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const editCardDndSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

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
    if (!cardEditMode) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      if (document.querySelector('[data-slot="morph-surface-shell"]')) return
      event.preventDefault()
      setCardEditMode(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [cardEditMode])

  const handleBookmarkDragStart = useCallback((event: DragStartEvent) => {
    if (suppressLayoutTimerRef.current !== null) {
      window.clearTimeout(suppressLayoutTimerRef.current)
      suppressLayoutTimerRef.current = null
    }
    onIntroInterrupt?.()
    setUserInteracted(true)
    lastLongPressEnterAtRef.current = performance.now()
    setCardEditMode(true)
    setActiveDragBookmarkId(String(event.active.id))
    setSuppressCardLayout(true)
  }, [onIntroInterrupt])

  const finishBookmarkDrag = useCallback(() => {
    lastCardDragEndAtRef.current = performance.now()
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

  const shouldBlockCardLinkClick = useCallback(
    () =>
      performance.now() - lastCardDragEndAtRef.current < 180 ||
      performance.now() - lastLongPressEnterAtRef.current < 500,
    []
  )

  const updateTabScrollEdges = useCallback(() => {
    const el = tabScrollRef.current
    if (!el) return
    const left = el.scrollLeft > 4
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setTabScrollEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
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
    updateTabScrollEdges()
    const observer = new ResizeObserver(updateTabScrollEdges)
    observer.observe(el)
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

  const tabMaskImage =
    tabScrollEdges.left && tabScrollEdges.right
      ? "linear-gradient(to right, transparent 0%, black 22px, black calc(100% - 22px), transparent 100%)"
      : tabScrollEdges.left
        ? "linear-gradient(to right, transparent 0%, black 22px, black 100%)"
        : tabScrollEdges.right
          ? "linear-gradient(to right, black 0%, black calc(100% - 22px), transparent 100%)"
          : undefined

  const filteredBookmarks =
    activeGroupId === "all"
      ? bookmarks
      : bookmarks.filter((item) => item.groupId === activeGroupId)

  const canCollapse = filteredBookmarks.length > COLLAPSED_BOOKMARK_LIMIT
  const effectiveExpanded = canCollapse && isExpanded
  const visibleBookmarks =
    canCollapse && !effectiveExpanded
      ? filteredBookmarks.slice(0, COLLAPSED_BOOKMARK_LIMIT)
      : filteredBookmarks
  const hiddenCount = Math.max(0, filteredBookmarks.length - visibleBookmarks.length)

  const groupNameMap = new Map(groups.map((g) => [g.id, g.name]))
  const groupOrderKey = groups.map((g) => g.id).join("|")

  const tabs = [
    {
      id: "all",
      name: "全部",
      count: bookmarks.length,
      group: null as BookmarkGroup | null,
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
    gridTransitionKindRef.current = "tab"
    lockGridHeightBeforeChange()
    setUserInteracted(true)
    const currentIds = new Set(visibleBookmarks.map((b) => b.id))
    const nextFiltered =
      nextId === "all"
        ? bookmarks
        : bookmarks.filter((item) => item.groupId === nextId)
    const nextVisible =
      nextFiltered.length > COLLAPSED_BOOKMARK_LIMIT
        ? nextFiltered.slice(0, COLLAPSED_BOOKMARK_LIMIT)
        : nextFiltered
    const hasOverlap = nextVisible.some((item) => currentIds.has(item.id))
    setIsExpanded(false)
    setCardExitMode({ kind: "tab" })
    setCardEnterMode({ kind: "tab", baseDelay: hasOverlap ? 0 : 0.145 })
    onSelectGroup(nextId)
  }

  const handleToggleExpand = () => {
    onIntroInterrupt?.()
    gridTransitionKindRef.current = "fold"
    lockGridHeightBeforeChange()
    setUserInteracted(true)
    const cols = getBookmarkGridCols()
    const extraCount = Math.max(
      0,
      filteredBookmarks.length - COLLAPSED_BOOKMARK_LIMIT
    )
    const extraRows = Math.max(1, Math.ceil(extraCount / cols))
    const duration = getFoldDuration(extraRows)
    gridFoldDurationRef.current = duration
    if (effectiveExpanded) {
      setCardExitMode({ kind: "fold", cols, exitingRows: extraRows, duration })
      setCardEnterMode({ kind: "tab", baseDelay: 0 })
    } else {
      setCardExitMode({ kind: "tab" })
      setCardEnterMode({
        kind: "unfold",
        cols,
        unfoldingRows: extraRows,
        duration,
      })
    }
    setIsExpanded((prev) => !prev)
  }

  const handleDeleteBookmarkCard = useCallback(
    (bookmark: BookmarkItem) => {
      gridTransitionKindRef.current = "tab"
      lockGridHeightBeforeChange()
      setCardExitMode({ kind: "tab" })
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
    const outer = gridOuterRef.current
    const inner = gridInnerRef.current
    if (!outer || !inner) return
    const syncBaseline = () => {
      if (gridHeightLockRef.current !== null) return
      const cs = window.getComputedStyle(outer)
      const padY =
        (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0)
      const nextHeight = Math.ceil(inner.getBoundingClientRect().height + padY)
      if (nextHeight > 0) {
        lastGridHeightRef.current = nextHeight
      }
    }
    syncBaseline()
    const observer = new ResizeObserver(syncBaseline)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [])

  // Coordinate grid height & scrollTop smoothly across tab switches and bookmark
  // list changes so OverlayScrollbars never clamps scrollTop mid-FLIP and popped
  // exiting cards never collide with the footer or tab bar.
  useLayoutEffect(() => {
    const outer = gridOuterRef.current
    const inner = gridInnerRef.current
    if (!outer || !inner) return

    const cs = window.getComputedStyle(outer)
    const padY =
      (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0)
    const nextHeight = Math.ceil(inner.getBoundingClientRect().height + padY)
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

    const isFoldTransition = gridTransitionKindRef.current === "fold"
    cancelGridHeightTransition()
    lastGridHeightRef.current = nextHeight

    const scrollEl = outer.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]"
    )

    const finishLayout = () => {
      gridHeightLockRef.current = null
      gridTransitionKindRef.current = "tab"
      outer.style.height = ""
      outer.style.overflow = ""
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

      const foldDuration = gridFoldDurationRef.current
      const state = { p: 0 }
      gridTransitionTweenRef.current = gsap.to(state, {
        p: 1,
        duration: isFoldTransition
          ? foldDuration
          : isShrinking
            ? 0.44
            : 0.42,
        ease: isFoldTransition ? "power2.out" : "power3.out",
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

    if (isFoldTransition) {
      // Never clip cards with overflow:clip — every row's enter/exit timing is
      // analytically synced to the inverse of power2.out so expand & collapse
      // share the exact same snappy pace with zero clipping and zero overlap.
      outer.style.overflow = ""
      if (isShrinking) {
        gridTransitionTimerRef.current = window.setTimeout(() => {
          gridTransitionTimerRef.current = null
          animateHeightAndScroll()
        }, FOLD_COLLAPSE_LEAD_MS)
      } else {
        animateHeightAndScroll()
      }
    } else if (isShrinking) {
      // Wait for CARD_EXIT_VARIANT (130ms) to finish unmounting popped absolute
      // cards before collapsing outer height & gliding scrollTop upward.
      outer.style.overflow = ""
      gridTransitionTimerRef.current = window.setTimeout(() => {
        gridTransitionTimerRef.current = null
        animateHeightAndScroll()
      }, CARD_EXIT_HOLD_MS)
    } else {
      outer.style.overflow = ""
      animateHeightAndScroll()
    }
  }, [activeGroupId, visibleBookmarks.length, canCollapse, cancelGridHeightTransition])

  return (
    <section
      aria-label="书签分组与快捷卡片"
      className="mx-auto flex w-full max-w-[60rem] flex-col gap-3.5 sm:gap-5"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
          <LayoutGroup id="bookmark-group-tabs">
            <SpotlightCard
              data-intro="bm-toolbar"
              theme={themeMode}
              spotlightColor={spotlightColor}
              intensity={themeMode === "dark" ? 0.12 : 0.36}
              borderGlow={themeMode === "dark" ? 0.52 : 0.65}
              spotlightSize={200}
              softness={0.85}
              proximity={48}
              className="flex min-w-0 flex-1 overflow-hidden rounded-full p-1 backdrop-blur-xl sm:flex-initial"
              style={
                {
                  "--spotlight-card-surface": "var(--glass-bg)",
                  "--spotlight-card-border": "var(--glass-border-outer)",
                  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                  "--spotlight-card-shadow": "var(--glass-shadow)",
                } as React.CSSProperties
              }
            >
              <motion.div
                ref={bindTabScrollRef}
                layoutScroll
                onScroll={updateTabScrollEdges}
                style={
                  tabMaskImage
                    ? {
                        maskImage: tabMaskImage,
                        WebkitMaskImage: tabMaskImage,
                      }
                    : undefined
                }
                className={cn(
                  "no-scrollbar relative flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto rounded-full select-none",
                  isDraggingTabs && "cursor-grabbing"
                )}
                role="tablist"
                aria-label="书签分组"
              >
              <div className="flex w-max shrink-0 items-center gap-0.5 overflow-x-clip rounded-full">
              {tabs.map((tab) => {
                const active = activeGroupId === tab.id
                return (
                  <motion.div
                    key={tab.id}
                    layout="position"
                    layoutDependency={groupOrderKey}
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="relative flex shrink-0 items-center"
                  >
                    <button
                      type="button"
                      role="tab"
                      data-tab-id={tab.id}
                      aria-selected={active}
                      onClick={() => handleTabSelect(tab.id)}
                      className={cn(
                        "relative z-10 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors duration-200",
                        active
                          ? "text-foreground"
                          : "text-foreground/65 hover:text-foreground"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="bookmark-group-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 28,
                            mass: 0.78,
                          }}
                          className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                        />
                      )}
                      {tab.group ? (
                        <GroupIconGraphic
                          iconId={tab.group.icon}
                          groupId={tab.group.id}
                          className={cn(
                            "size-3.5 shrink-0 transition-opacity",
                            active ? "opacity-100" : "opacity-65"
                          )}
                        />
                      ) : (
                        <LayoutGridIcon
                          className={cn(
                            "size-3.5 shrink-0 transition-opacity",
                            active ? "opacity-100" : "opacity-65"
                          )}
                        />
                      )}
                      <span>{tab.name}</span>
                      <span
                        className={cn(
                          "text-[11px] tabular-nums",
                          active
                            ? "text-foreground/75"
                            : "text-muted-foreground/75"
                        )}
                      >
                        {tab.count}
                      </span>
                    </button>
                  </motion.div>
                )
              })}
              </div>
              </motion.div>
            </SpotlightCard>
          </LayoutGroup>

          <SpotlightCard
            data-intro="bm-toolbar"
            data-morph-anchor="add-group"
            theme={themeMode}
            spotlightColor={spotlightColor}
            intensity={themeMode === "dark" ? 0.14 : 0.38}
            borderGlow={themeMode === "dark" ? 0.55 : 0.65}
            spotlightSize={140}
            softness={0.85}
            proximity={44}
            className="hidden shrink-0 rounded-full p-0 backdrop-blur-[24px] backdrop-saturate-[168%] sm:block"
            style={
              {
                "--spotlight-card-surface": "var(--glass-bg)",
                "--spotlight-card-border": "var(--glass-border-outer)",
                "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                "--spotlight-card-shadow":
                  "0 8px 22px -12px rgba(0, 0, 0, 0.32)",
              } as React.CSSProperties
            }
          >
            <SimpleTooltip content="新建分组" side="top">
              <button
                type="button"
                data-morph-trigger
                onClick={(e) => onCreateGroup(e.currentTarget.parentElement)}
                aria-label="新建分组"
                className="group inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <FolderPlusIcon className="size-3.5 transition-transform duration-150 group-active:scale-90" />
              </button>
            </SimpleTooltip>
          </SpotlightCard>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          <SpotlightCard
            data-intro="bm-toolbar"
            data-manage-pill
            theme={themeMode}
            spotlightColor={spotlightColor}
            intensity={themeMode === "dark" ? 0.14 : 0.38}
            borderGlow={themeMode === "dark" ? 0.55 : 0.65}
            spotlightSize={160}
            softness={0.85}
            proximity={44}
            className="rounded-full p-0 backdrop-blur-[24px] backdrop-saturate-[168%]"
            style={
              {
                "--spotlight-card-surface": "var(--glass-bg)",
                "--spotlight-card-border": cardEditMode
                  ? "color-mix(in srgb, var(--ring) 38%, var(--glass-border-outer))"
                  : "var(--glass-border-outer)",
                "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                "--spotlight-card-shadow":
                  "0 8px 22px -12px rgba(0, 0, 0, 0.32)",
              } as React.CSSProperties
            }
          >
            <div className="inline-flex h-9 items-center">
              <button
                type="button"
                data-morph-trigger
                aria-expanded={manageOpen}
                aria-label="分组与书签管理"
                onClick={(e) => {
                  setManageAnchorEl(
                    e.currentTarget.closest<HTMLElement>("[data-manage-pill]") ??
                      e.currentTarget
                  )
                  setManageOpen(true)
                }}
                className={cn(
                  "group relative inline-flex h-9 items-center justify-center gap-1.5 text-xs font-medium text-foreground/85 transition-colors duration-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                  cardEditMode
                    ? "rounded-l-full pr-2.5 pl-3"
                    : "size-9 rounded-full sm:w-auto sm:px-3"
                )}
              >
                <SlidersHorizontalIcon className="size-3.5 transition-transform duration-150 group-active:scale-90" />
                <span className="hidden sm:inline">管理</span>
              </button>

              <AnimatePresence initial={false}>
                {cardEditMode && (
                  <motion.div
                    key="manage-done-action"
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: "auto", opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex h-9 items-center overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCardEditMode(false)
                        setManageOpen(false)
                      }}
                      aria-label="完成书签编辑"
                      className="group/done inline-flex h-9 items-center gap-1 rounded-r-full pr-3 pl-2.5 text-xs font-medium whitespace-nowrap text-foreground transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring"
                      style={{
                        backgroundColor:
                          themeMode === "dark"
                            ? "color-mix(in srgb, var(--ring) 16%, transparent)"
                            : "color-mix(in srgb, var(--ring) 12%, transparent)",
                        color:
                          themeMode === "dark" ? spotlightColor : undefined,
                      }}
                    >
                      <CheckIcon
                        className="size-3.5 shrink-0 stroke-[2.4] transition-transform duration-150 group-active/done:scale-90"
                        style={
                          themeMode === "light"
                            ? { color: spotlightColor }
                            : undefined
                        }
                      />
                      <span>完成</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </SpotlightCard>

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
            collapsedContent={
              <span className="inline-flex h-9 items-center text-xs font-medium whitespace-nowrap text-foreground/85">
                <span
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5",
                    cardEditMode
                      ? "pr-2.5 pl-3"
                      : "size-9 sm:w-auto sm:px-3"
                  )}
                >
                  <SlidersHorizontalIcon className="size-3.5" />
                  <span className="hidden sm:inline">管理</span>
                </span>
                {cardEditMode && (
                  <span
                    className="inline-flex h-full items-center gap-1 rounded-r-full pr-3 pl-2.5 font-medium text-foreground"
                    style={{
                      backgroundColor:
                        themeMode === "dark"
                          ? "color-mix(in srgb, var(--ring) 16%, transparent)"
                          : "color-mix(in srgb, var(--ring) 12%, transparent)",
                      color:
                        themeMode === "dark" ? spotlightColor : undefined,
                    }}
                  >
                    <CheckIcon
                      className="size-3.5 shrink-0 stroke-[2.4]"
                      style={
                        themeMode === "light"
                          ? { color: spotlightColor }
                          : undefined
                      }
                    />
                    <span>完成</span>
                  </span>
                )}
              </span>
            }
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
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <SlidersHorizontalIcon className="size-3.5 text-muted-foreground" />
                <span>分组管理</span>
                <span className="rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[10.5px] font-normal text-muted-foreground tabular-nums">
                  {groups.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <SpotlightCard
                  theme={themeMode}
                  spotlightColor={spotlightColor}
                  intensity={themeMode === "dark" ? 0.1 : 0.28}
                  borderGlow={themeMode === "dark" ? 0.36 : 0.48}
                  spotlightSize={110}
                  softness={0.85}
                  proximity={30}
                  className="rounded-full p-0 transition-transform duration-150 active:scale-[0.95]"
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
                  <button
                    type="button"
                    onClick={() => {
                      setManageOpen(false)
                      const addGroupBtn = document.querySelector<HTMLElement>(
                        '[data-morph-anchor="add-group"]'
                      )
                      onCreateGroup(addGroupBtn)
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-foreground/85 transition-colors hover:text-foreground"
                  >
                    <PlusIcon className="size-3" />
                    <span>新建</span>
                  </button>
                </SpotlightCard>
                <SimpleTooltip content="收起" side="top">
                  <button
                    type="button"
                    onClick={() => setManageOpen(false)}
                    aria-label="收起分组管理"
                    className="flex size-7 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </SimpleTooltip>
              </div>
            </div>

            <OverlayScrollbarsComponent
              defer
              options={MANAGE_SCROLLBAR_OPTIONS}
              className="max-h-[min(42vh,296px)]"
            >
              <div className="relative flex flex-col gap-1.5 py-0.5 pr-1">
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
                        onEdit={() => {
                          setManageOpen(false)
                          const tabEl = document.querySelector<HTMLElement>(
                            `[data-tab-id="${CSS.escape(group.id)}"]`
                          )
                          onEditGroup(group, tabEl)
                        }}
                        onDelete={() => onDeleteGroup(group)}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              </div>
            </OverlayScrollbarsComponent>

            <div
              data-morph-stagger
              className="flex items-center justify-between gap-2 border-t border-border/45 pt-2.5"
            >
              <button
                type="button"
                role="switch"
                aria-checked={cardEditMode}
                onClick={() => setCardEditMode((prev) => !prev)}
                className="inline-flex items-center gap-2 text-[11.5px] font-medium text-foreground/85 transition-colors hover:text-foreground"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200",
                    cardEditMode
                      ? "border-transparent"
                      : "border-foreground/[0.12] bg-foreground/[0.08]"
                  )}
                  style={
                    cardEditMode
                      ? {
                          backgroundColor:
                            themeMode === "dark"
                              ? "color-mix(in srgb, var(--ring) 72%, rgba(255, 255, 255, 0.14))"
                              : "color-mix(in srgb, var(--ring) 84%, #0f172a 10%)",
                        }
                      : undefined
                  }
                >
                  <motion.span
                    layout
                    transition={SWITCH_SPRING}
                    className={cn(
                      "block size-3.5 rounded-full bg-white shadow-xs",
                      cardEditMode ? "ml-auto" : "mr-auto"
                    )}
                  />
                </span>
                <span>编辑卡片布局</span>
              </button>
              <span className="text-[10.5px] text-muted-foreground/75">
                {cardEditMode ? "拖拽排序 · 点击完成" : "长按卡片亦可进入"}
              </span>
            </div>
          </MorphSurface>

          <SpotlightCard
            data-intro="bm-toolbar"
            data-morph-anchor="add-bookmark"
            theme={themeMode}
            spotlightColor={spotlightColor}
            intensity={themeMode === "dark" ? 0.14 : 0.38}
            borderGlow={themeMode === "dark" ? 0.55 : 0.65}
            spotlightSize={160}
            softness={0.85}
            proximity={44}
            className="rounded-full p-0 backdrop-blur-[24px] backdrop-saturate-[168%]"
            style={
              {
                "--spotlight-card-surface": "var(--glass-bg)",
                "--spotlight-card-border": "var(--glass-border-outer)",
                "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                "--spotlight-card-shadow":
                  "0 8px 22px -12px rgba(0, 0, 0, 0.32)",
              } as React.CSSProperties
            }
          >
            <button
              type="button"
              data-morph-trigger
              aria-label="添加书签"
              onClick={(e) =>
                onCreateBookmark(
                  activeGroupId === "all" ? undefined : activeGroupId,
                  e.currentTarget.parentElement
                )
              }
              className="group inline-flex size-9 items-center justify-center gap-1.5 rounded-full text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:w-auto sm:px-3.5"
            >
              <PlusIcon className="size-3.5 transition-transform duration-150 group-active:scale-90" />
              <span className="hidden sm:inline">添加书签</span>
            </button>
          </SpotlightCard>
        </div>
      </div>

      <div className="flex flex-col">
      <div ref={gridOuterRef} className="relative">
        <div ref={gridInnerRef} className="relative">
          <DndContext
            sensors={cardEditMode ? editCardDndSensors : idleCardDndSensors}
            collisionDetection={closestCenter}
            onDragStart={handleBookmarkDragStart}
            onDragEnd={handleBookmarkDragEnd}
            onDragCancel={finishBookmarkDrag}
          >
            <SortableContext
              items={visibleBookmarks.map((b) => b.id)}
              strategy={rectSortingStrategy}
            >
              <div className="relative grid grid-cols-4 gap-x-2.5 gap-y-3 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
                <AnimatePresence
                  mode="popLayout"
                  initial={false}
                  custom={cardExitMode}
                >
                  {visibleBookmarks.map((item, index) => (
                    <SortableBookmarkCard
                      key={item.id}
                      item={item}
                      index={index}
                      enterMode={cardEnterMode}
                      activeGroupId={activeGroupId}
                      groupLabel={groupNameMap.get(item.groupId)}
                      themeMode={themeMode}
                      spotlightColor={spotlightColor}
                      cardEditMode={cardEditMode}
                      cardMotionArmed={cardMotionArmed}
                      disableLayoutAnim={
                        suppressCardLayout || activeDragBookmarkId !== null
                      }
                      shouldBlockLinkClick={shouldBlockCardLinkClick}
                      onEditBookmark={onEditBookmark}
                      onDeleteBookmark={handleDeleteBookmarkCard}
                    />
                  ))}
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
                    const activeHostname = getHostname(activeItem.url)
                    return (
                      <SpotlightCard
                        theme={themeMode}
                        spotlightColor={spotlightColor}
                        intensity={themeMode === "dark" ? 0.18 : 0.44}
                        borderGlow={themeMode === "dark" ? 0.6 : 0.7}
                        spotlightSize={220}
                        softness={0.85}
                        proximity={56}
                        className="h-full scale-[1.03] cursor-grabbing rounded-2xl p-0 backdrop-blur-[24px] backdrop-saturate-[168%] sm:rounded-xl"
                        style={
                          {
                            "--spotlight-card-surface":
                              themeMode === "dark"
                                ? "rgba(18, 24, 38, 0.88)"
                                : "rgba(255, 255, 255, 0.92)",
                            "--spotlight-card-border":
                              "color-mix(in srgb, var(--ring) 50%, var(--glass-card-border))",
                            "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                            "--spotlight-card-sheen":
                              "var(--glass-surface-sheen)",
                            "--spotlight-card-shadow":
                              themeMode === "dark"
                                ? "0 22px 46px -16px rgba(0, 0, 0, 0.78), 0 0 0 2px color-mix(in srgb, var(--ring) 20%, transparent)"
                                : "0 20px 40px -14px rgba(15, 23, 42, 0.22), 0 0 0 2px color-mix(in srgb, var(--ring) 20%, transparent)",
                          } as React.CSSProperties
                        }
                      >
                        <div className="flex h-full flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 text-center select-none sm:flex-row sm:justify-start sm:gap-3.5 sm:px-3.5 sm:py-3.5 sm:text-left">
                          <SiteFavicon
                            url={activeItem.url}
                            title={activeItem.title}
                            icon={activeItem.icon}
                            iconColor={activeItem.iconColor}
                            themeMode={themeMode}
                          />
                          <div className="flex w-full min-w-0 flex-col items-center sm:h-9 sm:w-auto sm:flex-1 sm:items-stretch sm:justify-between">
                            <span className="block max-w-full truncate text-[11px] leading-[15px] font-medium text-foreground sm:text-[13.5px] sm:leading-[18px]">
                              {activeItem.title}
                            </span>
                            <span className="hidden truncate text-xs leading-[16px] text-muted-foreground/85 sm:block">
                              {activeItem.description?.trim() || activeHostname}
                            </span>
                          </div>
                        </div>
                      </SpotlightCard>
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
                      "--spotlight-card-surface": "var(--glass-bg)",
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

      <div className="relative">
        <AnimatePresence mode="popLayout" initial={false}>
          {canCollapse && (
            <motion.div
              key="bookmark-expand-toggle"
              data-intro="footer"
              initial={
                cardMotionArmed ? { opacity: 0, y: 8, scale: 0.94 } : false
              }
              animate={
                cardMotionArmed ? { opacity: 1, y: 0, scale: 1 } : undefined
              }
              exit={{
                opacity: 0,
                y: -6,
                scale: 0.94,
                transition: { duration: 0.14, ease: [0.32, 0, 0.67, 0] },
              }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3.5 flex w-full justify-center sm:mt-4.5"
            >
              <SpotlightCard
                theme={themeMode}
                spotlightColor={spotlightColor}
                intensity={themeMode === "dark" ? 0.12 : 0.34}
                borderGlow={themeMode === "dark" ? 0.48 : 0.6}
                spotlightSize={160}
                softness={0.85}
                proximity={44}
                className="rounded-full p-0 backdrop-blur-[24px] backdrop-saturate-[168%] transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.95]"
                style={
                  {
                    "--spotlight-card-surface": "var(--glass-bg)",
                    "--spotlight-card-border": "var(--glass-border-outer)",
                    "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                    "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                    "--spotlight-card-shadow":
                      "0 8px 22px -12px rgba(0, 0, 0, 0.28)",
                  } as React.CSSProperties
                }
              >
                <button
                  type="button"
                  data-bookmark-expand-toggle
                  aria-expanded={effectiveExpanded}
                  onClick={handleToggleExpand}
                  className="group inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium text-foreground/80 transition-colors duration-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:h-8.5 sm:px-4"
                >
                  <span className="relative inline-flex h-4 items-center overflow-hidden">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={effectiveExpanded ? "collapse" : "expand"}
                        initial={{
                          y: effectiveExpanded ? 10 : -10,
                          opacity: 0,
                          filter: "blur(2px)",
                        }}
                        animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                        exit={{
                          y: effectiveExpanded ? -10 : 10,
                          opacity: 0,
                          filter: "blur(2px)",
                        }}
                        transition={{
                          duration: 0.24,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="inline-block whitespace-nowrap"
                      >
                        {effectiveExpanded ? "收起书签" : "展开全部"}
                      </motion.span>
                    </AnimatePresence>
                  </span>

                  <AnimatePresence initial={false}>
                    {!effectiveExpanded && (
                      <motion.span
                        key="hidden-count"
                        initial={{ width: 0, opacity: 0, scale: 0.8 }}
                        animate={{ width: "auto", opacity: 1, scale: 1 }}
                        exit={{ width: 0, opacity: 0, scale: 0.8 }}
                        transition={{
                          duration: 0.26,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="inline-flex overflow-hidden"
                      >
                        <span className="pl-1.5 text-[11px] font-normal whitespace-nowrap text-muted-foreground/80 tabular-nums">
                          +{hiddenCount}
                        </span>
                      </motion.span>
                    )}
                  </AnimatePresence>

                  <motion.span
                    aria-hidden="true"
                    animate={{ rotate: effectiveExpanded ? 180 : 0 }}
                    transition={{
                      type: "spring",
                      stiffness: 380,
                      damping: 24,
                      mass: 0.72,
                    }}
                    className="ml-1.5 inline-flex shrink-0 items-center justify-center text-muted-foreground/80 transition-colors duration-200 group-hover:text-foreground"
                  >
                    <ChevronDownIcon className="size-3.5" />
                  </motion.span>
                </button>
              </SpotlightCard>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </div>
    </section>
  )
}
