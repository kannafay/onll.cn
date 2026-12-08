import { useMemo, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"
import type { OverlayScrollbars } from "overlayscrollbars"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import "./startpage-toolbar.css"

const scrollOptions = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "scroll" as const,
    autoHideDelay: 650,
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
  const lastProgress = useRef(-1)
  const events = useMemo(() => {
    const syncGlass = (instance: OverlayScrollbars) => {
      const surface = glass.current
      if (!surface) return
      const distance = instance.elements().scrollOffsetElement.scrollTop
      const progress = Math.max(0, Math.min(1, distance / 96))
      if (progress === lastProgress.current) return
      lastProgress.current = progress
      surface.style.setProperty("--toolbar-scroll", String(progress))
      surface.hidden = progress === 0
    }
    return {
      initialized(instance: OverlayScrollbars) {
        instance
          .elements()
          .scrollOffsetElement.classList.add("startpage-scroll-viewport")
        syncGlass(instance)
      },
      scroll: syncGlass,
      updated(instance: OverlayScrollbars) {
        const { scrollOffsetElement } = instance.elements()
        if (
          !instance.state().hasOverflow.y &&
          scrollOffsetElement.scrollTop !== 0
        )
          scrollOffsetElement.scrollTop = 0
        syncGlass(instance)
      },
    }
  }, [])

  return (
    <>
      {createPortal(
        <header className="startpage-toolbar">
          <div
            ref={glass}
            className="startpage-toolbar-glass"
            aria-hidden="true"
            hidden
          >
            <i />
            <i />
            <i />
          </div>
          <nav
            aria-label="顶部工具栏"
            className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-5 sm:px-6"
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
