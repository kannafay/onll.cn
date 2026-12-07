import { useLayoutEffect, type RefObject } from "react"

const frameSelector = '[data-slot="morph-surface-shell"]'
const focusableSelector =
  'a[href], button, input:not([type="hidden"]), select, textarea, [contenteditable="true"], [tabindex]'
const modals = new Set<HTMLElement>()
const openers = new WeakMap<HTMLElement, HTMLElement | null>()
let previousAppInert = false

function tabStops(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(focusableSelector)
  ).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(":disabled") &&
      !el.closest('[inert], [aria-hidden="true"]') &&
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility === "visible"
  )
}

function resolveOpener(el: HTMLElement | null): HTMLElement | null {
  if (!el || el === document.body || !el.isConnected) return null
  // A command can open another surface before its own closing animation finishes.
  const parent = el.closest<HTMLElement>(frameSelector)
  if (parent) return openers.get(parent) ?? null
  return el.matches(focusableSelector) ? el : (tabStops(el)[0] ?? null)
}

function ownsPopupTarget(frame: HTMLElement, target: Element) {
  if (frame.contains(target)) return true
  // A combobox can put its popup in another portal.
  return Array.from(
    frame.querySelectorAll('[aria-expanded="true"][aria-controls]')
  ).some((el) =>
    el
      .getAttribute("aria-controls")
      ?.split(/\s+/)
      .some((id) => document.getElementById(id)?.contains(target))
  )
}

export function useMorphFocus(
  open: boolean,
  modal: boolean,
  frameRef: RefObject<HTMLDivElement | null>,
  anchor: HTMLElement | null
) {
  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!open || !frame) return
    const active =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    // Safari can leave focus on a scroll container when its button is clicked.
    // Keyboard shortcuts, on the other hand, should return to the focused field.
    const fromFocusedControl =
      active &&
      (anchor?.contains(active) ||
        active.closest(frameSelector) ||
        active.matches(":focus-visible"))
    const previous = fromFocusedControl
      ? (resolveOpener(active) ?? resolveOpener(anchor))
      : (resolveOpener(anchor) ?? resolveOpener(active))
    openers.set(frame, previous)
    const app = document.getElementById("root")

    if (modal) {
      if (!modals.size && app) previousAppInert = app.inert
      modals.add(frame)
      if (app) app.inert = true
    }

    if (
      modal ||
      (active?.matches(":focus-visible") && anchor?.contains(active))
    ) {
      // Focusing an input on a touch device can open the software keyboard and
      // immediately resize the drawer. Leave that decision to the user.
      const input = matchMedia("(pointer: fine)").matches
        ? frame.querySelector<HTMLElement>("[data-morph-autofocus]")
        : null
      const initial = input ?? frame
      initial.focus({ preventScroll: true })
    }

    const isActiveModal = () => modal && Array.from(modals).at(-1) === frame
    const onFocus = (event: FocusEvent) => {
      if (
        isActiveModal() &&
        event.target instanceof Element &&
        !ownsPopupTarget(frame, event.target)
      ) {
        frame.focus({ preventScroll: true })
      }
    }
    const onTab = (event: KeyboardEvent) => {
      if (
        !isActiveModal() ||
        event.key !== "Tab" ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return
      const target = document.activeElement
      if (target && !frame.contains(target) && ownsPopupTarget(frame, target))
        return
      const stops = tabStops(frame)
      const first = stops[0]
      const last = stops.at(-1)
      const end = event.shiftKey ? first : last
      if (
        !first ||
        target === frame ||
        target === end ||
        !frame.contains(target)
      ) {
        event.preventDefault()
        const next = (event.shiftKey ? last : first) ?? frame
        next.focus()
      }
    }
    document.addEventListener("focusin", onFocus)
    document.addEventListener("keydown", onTab)
    return () => {
      document.removeEventListener("focusin", onFocus)
      document.removeEventListener("keydown", onTab)
      if (modal && modals.delete(frame) && !modals.size && app)
        app.inert = previousAppInert
      // The close handler may explicitly focus a field or open another dialog.
      // Let that new owner keep focus.
      queueMicrotask(() => {
        if (document.querySelector(`${frameSelector}[data-state="open"]`))
          return
        const current = document.activeElement
        if (current && current !== document.body && !frame.contains(current))
          return
        const target = previous?.isConnected ? previous : resolveOpener(anchor)
        if (target && !target.closest("[inert]"))
          target.focus({ preventScroll: true })
      })
    }
  }, [anchor, frameRef, modal, open])
}
