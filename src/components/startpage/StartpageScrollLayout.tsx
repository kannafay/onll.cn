import { useMemo, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { OverlayScrollbars } from "overlayscrollbars"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import { panelScrollOptions } from "@/lib/scrollbars"
import "./startpage-toolbar.css"

const scrollOptions = {
  ...panelScrollOptions,
  update: {
    // Icons have fixed boxes. A favicon load and a card's transform, opacity
    // or spotlight don't change the scroll range. Keep observing row changes
    // and the outer grid height, including during a fold.
    elementEvents: [["img:not([data-bookmark-grid] img)", "load"]] as [string, string][],
    ignoreMutation: ({ target, attributeName }: MutationRecord) =>
      attributeName === "style" &&
      target instanceof Element &&
      !!target.closest("[data-spotlight-layer], [data-bookmark-grid], [data-bookmark-toolbar]"),
  },
  scrollbars: {
    ...panelScrollOptions.scrollbars,
    clickScroll: true,
  },
}

export function StartpageScrollLayout({
  toolbar,
  children,
}: {
  toolbar: ReactNode
  children: ReactNode
}) {
  const glass = useRef<HTMLDivElement>(null)
  const searchHints = useRef<HTMLElement>(null)
  const lastProgress = useRef(-1)
  const events = useMemo(() => {
    const syncScrollEffects = (instance: OverlayScrollbars) => {
      const surface = glass.current
      if (!surface) return
      const distance = instance.elements().scrollOffsetElement.scrollTop
      const progress = Math.max(0, Math.min(1, distance / 96))
      if (progress === lastProgress.current) return
      lastProgress.current = progress
      surface.style.setProperty("--toolbar-scroll", String(progress))
      surface.hidden = progress === 0
      searchHints.current?.style.setProperty(
        "--search-hints-scroll-opacity",
        String(1 - progress)
      )
      searchHints.current?.toggleAttribute("data-faded", progress === 1)
    }
    return {
      initialized(instance: OverlayScrollbars) {
        const viewport = instance.elements().scrollOffsetElement
        viewport.classList.add("startpage-scroll-viewport")
        searchHints.current = viewport.querySelector<HTMLElement>(
          "[data-search-hints-scroll]"
        )
        lastProgress.current = -1
        syncScrollEffects(instance)
      },
      scroll: syncScrollEffects,
      updated(instance: OverlayScrollbars) {
        const { scrollOffsetElement } = instance.elements()
        if (
          !instance.state().hasOverflow.y &&
          scrollOffsetElement.scrollTop !== 0
        )
          scrollOffsetElement.scrollTop = 0
        syncScrollEffects(instance)
      },
    }
  }, [])

  return (
    <>
      {createPortal(
        <div
          ref={glass}
          className="startpage-toolbar-glass"
          aria-hidden="true"
          hidden
        >
          <i />
          <i />
          <i />
        </div>,
        document.getElementById("startpage")!
      )}
      {createPortal(
        <header className="startpage-toolbar">
          <nav
            aria-label="顶部工具栏"
            className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-1 px-2 min-[360px]:px-3 min-[390px]:gap-2 min-[390px]:px-5 sm:px-6"
          >
            {toolbar}
          </nav>
        </header>,
        document.getElementById("startpage-toolbar")!
      )}
      <OverlayScrollbarsComponent
        options={scrollOptions}
        events={events}
        className="relative z-10 h-svh w-full"
      >
        <div className="startpage-content flex min-h-svh flex-col overflow-x-clip">
          <div aria-hidden="true" className="startpage-toolbar-spacer" />
          {children}
        </div>
      </OverlayScrollbarsComponent>
    </>
  )
}
