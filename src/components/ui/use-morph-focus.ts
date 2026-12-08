import { useLayoutEffect, type RefObject } from "react"

const frameSelector = '[data-slot="morph-surface-shell"]'
const focusableSelector =
  'a[href], button, input:not([type="hidden"]), select, textarea, [contenteditable="true"], [tabindex]'

interface Layer {
  frame: HTMLElement
  root: HTMLElement
  parent?: Layer
  opener: HTMLElement | null
  modal: boolean
  toolbar: HTMLElement | null
  closing: boolean
  replaced: boolean
  close: (switching?: boolean) => void
}

// Each portal is a sibling in the DOM. Keep its actual opener's branch alive
// until the last frame of the child's return animation.
const layers = new Map<HTMLElement, Layer>()
const openers = new WeakMap<HTMLElement, HTMLElement | null>()
let savedAppInert: boolean | undefined

function syncLayers() {
  const branch = [...layers.values()].filter((layer) => !layer.replaced)
  const top = branch.at(-1)
  for (const layer of layers.values()) {
    const active = layer === top && !layer.closing
    // During the return only the trigger hit areas can receive input. The
    // outgoing content, underlying app and any parent modal stay protected.
    layer.root.inert = layer !== top
    layer.root.toggleAttribute("data-morph-top", active)
    // Keep the top at the same level as other UI portals (selects, tooltips).
    layer.root.style.zIndex = String(
      layer.replaced ? 45 : 51 - branch.length + branch.indexOf(layer)
    )
  }
  const modal = branch.some((layer) => layer.modal)
  const dimmed = branch.some(
    (layer) => layer.toolbar && layer.modal && !layer.closing
  )
  document
    .getElementById("startpage-toolbar-backdrop")
    ?.toggleAttribute("data-visible", dimmed)
  const toolbar = document.getElementById("startpage-toolbar")
  if (toolbar) {
    const switching = Boolean(top?.toolbar)
    toolbar.inert = modal && !switching
    toolbar.toggleAttribute("data-morph-switching", switching)
  }
  const app = document.getElementById("root")
  if (!app) return
  if (modal) {
    savedAppInert ??= app.inert
    app.inert = true
  } else if (savedAppInert !== undefined) {
    app.inert = savedAppInert
    savedAppInert = undefined
  }
}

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
  const owner = el.closest<HTMLElement>(frameSelector)
  if (owner) return openers.get(owner) ?? null
  return el.matches(focusableSelector) ? el : (tabStops(el)[0] ?? null)
}

function activate(
  frame: HTMLElement,
  anchor: HTMLElement | null,
  modal: boolean,
  toolbar: HTMLElement | null,
  close: Layer["close"]
) {
  const active =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  const owner = anchor?.closest<HTMLElement>(frameSelector)
  const ownerLayer =
    owner?.dataset.state === "open" ? layers.get(owner) : undefined
  const parent = ownerLayer && !ownerLayer.replaced ? ownerLayer : undefined
  let opener: HTMLElement | null
  if (parent && anchor) {
    // cmdk keeps DOM focus on its combobox while the active option changes.
    opener = anchor.closest("[cmdk-item]")
      ? parent.frame.querySelector<HTMLElement>("[cmdk-input]")
      : anchor.matches(focusableSelector)
        ? anchor
        : (tabStops(anchor)[0] ?? parent.frame)
  } else {
    // Safari pointer activation may leave focus on a scroll container. Page
    // shortcuts, on the other hand, should return to their focused field.
    const focusedPanel = active?.closest(frameSelector)
    const switching = focusedPanel && toolbar?.contains(anchor)
    const fromFocus =
      active &&
      (anchor?.contains(active) ||
        (!switching && (focusedPanel || active.matches(":focus-visible"))))
    opener = fromFocus
      ? (resolveOpener(active) ?? resolveOpener(anchor))
      : (resolveOpener(anchor) ?? resolveOpener(active))
  }
  const previous = layers.get(frame)
  if (previous && !previous.replaced && previous.parent === parent) {
    // A close animation can be interrupted before its portal unmounts.
    previous.closing = false
    syncLayers()
    return previous
  }

  const ancestors = new Set<Layer>()
  for (let p = parent; p; p = p.parent) ancestors.add(p)
  const other = [...layers.values()].filter(
    (l) => l.frame !== frame && !l.replaced && !ancestors.has(l)
  )
  for (const layer of other) layer.replaced = true
  const layer: Layer = {
    frame,
    root: frame.parentElement!,
    parent,
    opener,
    modal,
    toolbar: parent ? null : toolbar,
    close,
    closing: false,
    replaced: false,
  }
  openers.set(frame, opener)
  layers.delete(frame)
  layers.set(frame, layer)
  syncLayers()
  for (const outgoing of other) {
    if (layer.toolbar && outgoing.toolbar) outgoing.close(true)
    else if (!outgoing.closing) outgoing.close()
  }
  return layer
}

function release(frame: HTMLElement) {
  const layer = layers.get(frame)
  if (!layer) return
  layers.delete(frame)
  syncLayers()
  if (layer.replaced) return
  queueMicrotask(() => {
    const top = [...layers.values()].filter((l) => !l.replaced).at(-1)
    if (top !== layer.parent || top?.closing) return
    const current = document.activeElement
    // Respect explicit focus changes, e.g. choosing a search engine focuses
    // the homepage input. A browser may fall back to body while a portal exits.
    if (
      current &&
      current !== document.body &&
      !frame.contains(current) &&
      (!top || (current !== top.frame && top.frame.contains(current)))
    )
      return
    const target = layer.opener?.isConnected ? layer.opener : top?.frame
    if (target && !target.closest("[inert]"))
      target.focus({ preventScroll: true })
  })
}

export function ownsPopupTarget(frame: HTMLElement, target: Element) {
  if (frame.contains(target)) return true
  return Array.from(
    frame.querySelectorAll('[aria-expanded="true"][aria-controls]')
  ).some((el) =>
    el
      .getAttribute("aria-controls")
      ?.split(/\s+/)
      .some((id) => document.getElementById(id)?.contains(target))
  )
}

export function isTopMorph(frame: HTMLElement | null) {
  return Boolean(frame?.parentElement?.hasAttribute("data-morph-top"))
}

export function useMorphFocus(
  open: boolean,
  rendered: boolean,
  modal: boolean,
  frameRef: RefObject<HTMLDivElement | null>,
  anchor: HTMLElement | null,
  toolbar: HTMLElement | null,
  close: Layer["close"]
) {
  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!rendered || !frame) return
    return () => release(frame)
  }, [rendered, frameRef])

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!rendered || !frame) return
    if (!open) {
      // Hide the returning dialog only after it has released focus.
      const active = document.activeElement
      if (active instanceof HTMLElement && frame.contains(active)) active.blur()
      frame.setAttribute("aria-hidden", "true")
      const layer = layers.get(frame)
      if (layer) {
        layer.closing = true
        syncLayers()
        // A parent may also be closed programmatically during a reset/import.
        for (const child of layers.values()) {
          if (child.parent === layer && !child.closing && !child.replaced)
            child.close()
        }
      }
      return
    }
    frame.removeAttribute("aria-hidden")
    const active = document.activeElement
    const layer = activate(frame, anchor, modal, toolbar, close)
    if (
      modal ||
      layer.parent ||
      (active?.matches(":focus-visible") && anchor?.contains(active))
    ) {
      const input = matchMedia("(pointer: fine)").matches
        ? frame.querySelector<HTMLElement>("[data-morph-autofocus]")
        : null
      const initial = input ?? frame
      // Position the surface before focus can force its first layout.
      queueMicrotask(() => {
        if (isTopMorph(frame)) initial.focus({ preventScroll: true })
      })
    }

    // A non-modal child of a modal still owns the modal's keyboard boundary.
    let keyboardModal = modal
    for (let parent = layer.parent; parent; parent = parent.parent) {
      keyboardModal ||= parent.modal
    }
    const isActiveModal = () => keyboardModal && isTopMorph(frame)
    const onFocus = (event: FocusEvent) => {
      if (
        isActiveModal() &&
        event.target instanceof Element &&
        !layer.toolbar?.contains(event.target) &&
        !ownsPopupTarget(frame, event.target)
      )
        frame.focus({ preventScroll: true })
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
    }
  }, [anchor, close, frameRef, modal, open, rendered, toolbar])
}
