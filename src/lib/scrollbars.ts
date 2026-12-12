import { OverlayScrollbars } from "overlayscrollbars"

export const panelScrollOptions = {
  overflow: { x: "hidden", y: "scroll" },
  scrollbars: { theme: "os-theme-onll" },
} as const

// Keep keyboard navigation and the text caret on their original scroll node.
// The surrounding element hosts only the floating track.
export function mountScrollViewport(target: HTMLDivElement | null) {
  const viewport = target?.firstElementChild
  if (!target || !(viewport instanceof HTMLElement)) return
  const instance = OverlayScrollbars(
    { target, elements: { viewport, content: viewport } },
    panelScrollOptions
  )
  // Dragging the thumb must not move focus away from the active input.
  const rail = instance.elements().scrollbarVertical.scrollbar
  const keepFocus = (event: MouseEvent) => event.preventDefault()
  rail.addEventListener("mousedown", keepFocus)
  return () => {
    rail.removeEventListener("mousedown", keepFocus)
    instance.destroy()
  }
}
