import { useCallback, useEffect, useRef, type RefObject } from "react"
import {
  CheckIcon,
  EllipsisIcon,
  LayoutGridIcon,
  PencilIcon,
  PlusIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import SpotlightCard from "@/components/SpotlightCard"
import { GroupIconGraphic } from "@/components/startpage/IconGraphic"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SimpleTooltip } from "@/components/ui/tooltip"
import type { BookmarkGroup, ThemeMode } from "@/types/startpage"
import { BookmarkToolbarButton } from "./BookmarkToolbarButton"
import { ToolbarSpotlight } from "./ThemeControlSpotlight"

export interface BookmarkGroupTab {
  id: string
  name: string
  count: number
  group: BookmarkGroup | null
}

export function BookmarkGroupIcon({
  group,
  className,
}: {
  group: BookmarkGroup | null
  className?: string
}) {
  return group ? (
    <GroupIconGraphic iconId={group.icon} groupId={group.id} className={className} />
  ) : (
    <LayoutGridIcon aria-hidden="true" className={className} />
  )
}

export function BookmarkGroupPicker({
  tabs,
  activeId,
  editing,
  themeMode,
  spotlightColor,
  open,
  triggerRef,
  onOpenChange,
  onSelect,
  onToggleEditing,
  onManage,
  onAdd,
}: {
  tabs: BookmarkGroupTab[]
  activeId: string
  editing: boolean
  themeMode: ThemeMode
  spotlightColor: string
  open: boolean
  triggerRef: RefObject<HTMLButtonElement | null>
  onOpenChange: (open: boolean) => void
  onSelect: (id: string) => void
  onToggleEditing: () => void
  onManage: (anchor: HTMLButtonElement) => void
  onAdd: (anchor: HTMLButtonElement) => void
}) {
  const skipFocusReturn = useRef(false)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const bindGroupScroll = useCallback((viewport: HTMLDivElement | null) => {
    if (!viewport) return
    const updateEdges = () => {
      const end = viewport.scrollHeight - viewport.clientHeight
      viewport.toggleAttribute("data-scroll-overflow", end > 2)
      viewport.toggleAttribute("data-fade-top", viewport.scrollTop > 2)
      viewport.toggleAttribute("data-fade-bottom", viewport.scrollTop < end - 2)
    }
    const observer = new ResizeObserver(updateEdges)
    observer.observe(viewport)
    if (viewport.firstElementChild) observer.observe(viewport.firstElementChild)
    viewport.addEventListener("scroll", updateEdges, { passive: true })
    updateEdges()
    return () => {
      observer.disconnect()
      viewport.removeEventListener("scroll", updateEdges)
    }
  }, [])

  useEffect(() => {
    const trigger = triggerRef.current
    if (!open || !trigger) return
    const dismiss = () => {
      skipFocusReturn.current = true
      onOpenChange(false)
    }
    const width = window.innerWidth
    const closeOnWidthChange = () => {
      if (window.innerWidth !== width) dismiss()
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) dismiss()
    })
    observer.observe(trigger)
    window.addEventListener("resize", closeOnWidthChange)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", closeOnWidthChange)
    }
  }, [open, onOpenChange, triggerRef])

  const openSurface = (show: (anchor: HTMLButtonElement) => void) => {
    const anchor = triggerRef.current
    if (!anchor) return
    skipFocusReturn.current = true
    onOpenChange(false)
    anchor.focus({ preventScroll: true })
    show(anchor)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) skipFocusReturn.current = false
        onOpenChange(next)
      }}
    >
      <SimpleTooltip content="更多" disabled={open}>
        <PopoverTrigger
          ref={triggerRef}
          aria-label="全部分组与书签操作"
          data-morph-anchor="bookmark-group-picker"
          data-morph-trigger
          data-morph-transparent="true"
          className="relative isolate flex size-11 shrink-0 items-center justify-center rounded-full text-foreground/85 transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring data-popup-open:bg-foreground/8 data-popup-open:text-foreground lg:hidden"
        >
          <ToolbarSpotlight theme={themeMode} color={spotlightColor} />
          <EllipsisIcon aria-hidden="true" className="size-4.5" />
        </PopoverTrigger>
      </SimpleTooltip>
      <PopoverContent
        align="end"
        sideOffset={6}
        aria-label="全部分组与书签操作"
        initialFocus={selectedRef}
        finalFocus={() => skipFocusReturn.current ? false : triggerRef.current}
        render={
          <SpotlightCard
            material="panel"
            theme={themeMode}
            spotlightColor={spotlightColor}
            intensity={themeMode === "dark" ? 0.13 : 0.36}
            borderGlow={themeMode === "dark" ? 0.52 : 0.65}
            spotlightSize={200}
            softness={0.85}
            proximity={44}
          />
        }
        className="max-h-[min(var(--available-height),24rem)] w-[min(19.5rem,calc(100vw-2rem))] gap-0 overflow-hidden rounded-2xl p-1.5 ring-0 motion-reduce:transition-none lg:hidden"
      >
        <div
          ref={bindGroupScroll}
          data-bookmark-picker-scroll
          className="no-scrollbar min-h-0 max-h-56 scroll-py-4 overflow-y-auto overscroll-contain"
        >
          <div role="group" aria-label="书签分组" className="grid grid-cols-2 gap-0.5 pb-1">
            {tabs.map((tab) => {
              const selected = tab.id === activeId
              return (
                <button
                  key={tab.id}
                  ref={selected ? selectedRef : undefined}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onOpenChange(false)
                    onSelect(tab.id)
                  }}
                  className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-foreground/75 transition-colors hover:bg-foreground/8 hover:text-foreground aria-pressed:bg-foreground/10 aria-pressed:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  <BookmarkGroupIcon group={tab.group} className="size-3.5 shrink-0 opacity-70" />
                  <span className="min-w-0 flex-1 wrap-anywhere">{tab.name}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{tab.count}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div role="group" aria-label="书签操作" className="grid shrink-0 grid-cols-3 justify-items-center gap-1 border-t border-foreground/10 pt-1.5">
          <BookmarkToolbarButton
            label="分组管理"
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            className="size-11 [--glass-filter:none]"
            aria-haspopup="dialog"
            onClick={() => openSurface(onManage)}
          >
            <SlidersHorizontalIcon aria-hidden="true" />
          </BookmarkToolbarButton>
          <BookmarkToolbarButton
            label={editing ? "完成卡片编辑" : "标签管理"}
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            className="size-11 [--glass-filter:none]"
            aria-pressed={editing}
            onClick={() => {
              onOpenChange(false)
              onToggleEditing()
            }}
          >
            {editing ? <CheckIcon aria-hidden="true" /> : <PencilIcon aria-hidden="true" />}
          </BookmarkToolbarButton>
          <BookmarkToolbarButton
            label="新增标签"
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            className="size-11 [--glass-filter:none]"
            aria-haspopup="dialog"
            onClick={() => openSurface(onAdd)}
          >
            <PlusIcon aria-hidden="true" />
          </BookmarkToolbarButton>
        </div>
      </PopoverContent>
    </Popover>
  )
}
