import { useEffect, useState, type RefObject } from "react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import type { OverlayScrollbars } from "overlayscrollbars"
import {
  CheckIcon,
  EllipsisIcon,
  LayoutGridIcon,
  PencilIcon,
  PlusIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import { cn } from "cn"
import { GroupIconGraphic } from "@/components/startpage/IconGraphic"
import { GlassCloseButton } from "@/components/ui/glass-action-button"
import { MorphSurface } from "@/components/ui/morph-surface"
import type { BookmarkGroup, ThemeMode } from "@/types/startpage"
import { BookmarkToolbarButton } from "./BookmarkToolbarButton"

const PICKER_SCROLL_OPTIONS = {
  overflow: { x: "hidden", y: "scroll" },
  scrollbars: { theme: "os-theme-onll" },
} as const

const PICKER_SCROLL_EVENTS = {
  initialized(instance: OverlayScrollbars) {
    const viewport = instance.elements().scrollOffsetElement
    const selected = viewport.querySelector<HTMLElement>('button[aria-pressed="true"]')
    if (selected) {
      viewport.scrollTop = Math.max(0, selected.offsetTop + selected.offsetHeight - viewport.clientHeight)
    }
  },
}

const actionClassName =
  "flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-[11px] leading-none font-medium text-foreground/75 transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-safe:active:scale-[0.97] [&>svg]:size-4"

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
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open || !anchor) return
    const app = anchor.closest<HTMLElement>("#root")
    let inView = true
    const dismissOutOfView = () => {
      // A child dialog can temporarily move the compact toolbar out of view.
      if (!inView && !app?.inert) onOpenChange(false)
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      dismissOutOfView()
    })
    const modalChanges = new MutationObserver(dismissOutOfView)
    observer.observe(anchor)
    if (app) modalChanges.observe(app, { attributeFilter: ["inert"] })
    return () => {
      observer.disconnect()
      modalChanges.disconnect()
    }
  }, [anchor, open, onOpenChange])

  return (
    <>
      <BookmarkToolbarButton
        ref={triggerRef}
        label="全部分组与书签操作"
        tooltip="更多"
        tooltipDisabled={open}
        themeMode={themeMode}
        spotlightColor={spotlightColor}
        data-intro="bm-toolbar"
        data-morph-anchor="bookmark-group-picker"
        data-morph-trigger
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={(event) => {
          const button = event.currentTarget
          button.focus({ preventScroll: true })
          setAnchor(button)
          onOpenChange(true)
        }}
        className="size-9 lg:hidden"
      >
        <EllipsisIcon aria-hidden="true" />
      </BookmarkToolbarButton>

      <MorphSurface
        open={open}
        onOpenChange={onOpenChange}
        anchorEl={anchor}
        placement="anchor-end"
        offsetY={44}
        maxWidth={288}
        targetRadius={18}
        backdrop={false}
        showCloseButton={false}
        themeMode={themeMode}
        collapsedContent={<EllipsisIcon aria-hidden="true" className="size-4 text-foreground/85" />}
        collapsedClassName="justify-center"
        ariaLabel="全部分组与书签操作"
        contentClassName="flex max-h-[inherit] flex-col gap-2 p-2.5"
      >
        <div data-morph-stagger className="flex shrink-0 items-center justify-between gap-2 ps-1">
          <h2 className="text-sm font-semibold text-foreground">书签分组</h2>
          <GlassCloseButton aria-label="收起书签操作" onClick={() => onOpenChange(false)} />
        </div>
        <OverlayScrollbarsComponent
          data-bookmark-picker-scroll
          data-morph-stagger
          options={PICKER_SCROLL_OPTIONS}
          events={PICKER_SCROLL_EVENTS}
          className="group/picker-list min-h-0 max-h-[16.5rem]"
        >
          <div role="group" aria-label="书签分组" className="relative grid gap-0.5 group-has-[>.os-scrollbar-vertical.os-scrollbar-visible:not(.os-scrollbar-unusable)]/picker-list:pe-2.5">
            {tabs.map((tab) => {
              const selected = tab.id === activeId
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-morph-autofocus={selected || undefined}
                  aria-pressed={selected}
                  onClick={() => {
                    onOpenChange(false)
                    onSelect(tab.id)
                  }}
                  className="grid min-h-9 w-full grid-cols-[1.5rem_minmax(0,1fr)_auto_0.875rem] items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-medium text-foreground/80 transition-colors hover:bg-foreground/6 hover:text-foreground aria-pressed:bg-foreground/9 aria-pressed:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  <span className={cn(
                    "grid size-6 place-items-center rounded-md bg-foreground/5 text-muted-foreground",
                    selected && "bg-ring/15 text-foreground"
                  )}>
                    <BookmarkGroupIcon group={tab.group} className="size-3.5" />
                  </span>
                  <span className="min-w-0 wrap-anywhere">{tab.name}</span>
                  <span className="min-w-4 text-right text-[11px] tabular-nums text-muted-foreground">{tab.count}</span>
                  {selected && <CheckIcon aria-hidden="true" className="size-3.5 text-ring" />}
                </button>
              )
            })}
          </div>
        </OverlayScrollbarsComponent>
        <div role="group" aria-label="书签操作" data-morph-stagger className="grid shrink-0 grid-cols-3 gap-1 border-t border-foreground/10 pt-2">
          <button
            type="button"
            className={actionClassName}
            aria-haspopup="dialog"
            onClick={(event) => onManage(event.currentTarget)}
          >
            <SlidersHorizontalIcon aria-hidden="true" />
            <span>分组管理</span>
          </button>
          <button
            type="button"
            aria-label={editing ? "完成卡片编辑" : undefined}
            className={actionClassName}
            aria-pressed={editing}
            onClick={() => {
              onOpenChange(false)
              onToggleEditing()
            }}
          >
            {editing ? <CheckIcon aria-hidden="true" /> : <PencilIcon aria-hidden="true" />}
            <span>{editing ? "完成编辑" : "标签管理"}</span>
          </button>
          <button
            type="button"
            className={cn(actionClassName, "bg-foreground/8 text-foreground hover:bg-foreground/13")}
            aria-haspopup="dialog"
            onClick={(event) => onAdd(event.currentTarget)}
          >
            <PlusIcon aria-hidden="true" />
            <span>新增标签</span>
          </button>
        </div>
      </MorphSurface>
    </>
  )
}
