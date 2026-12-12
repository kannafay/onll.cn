import type { KeyboardEvent as ReactKeyboardEvent } from "react"

export const isApplePlatform =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/.test(navigator.platform)
export const shortcutModifier = isApplePlatform ? "⌘" : "Ctrl"

export function navigateTabs(event: ReactKeyboardEvent<HTMLElement>) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.nativeEvent.isComposing
  )
    return
  if (!["Home", "End", "ArrowLeft", "ArrowRight"].includes(event.key)) return
  const tabs = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>(
      'button[role="tab"]:not(:disabled)'
    )
  )
  const index = tabs.findIndex((tab) => tab === event.target)
  if (index < 0) return
  event.preventDefault()
  const delta = event.key === "ArrowLeft" ? -1 : 1
  const next =
    event.key === "Home"
      ? tabs[0]
      : event.key === "End"
        ? tabs.at(-1)
        : tabs[(index + delta + tabs.length) % tabs.length]
  next?.focus()
  next?.click()
}

/** A modal owns the keyboard until it closes, even if focus is between elements. */
export function isPageShortcutBlocked(event: KeyboardEvent) {
  return (
    event.defaultPrevented ||
    event.isComposing ||
    Boolean(document.getElementById("root")?.inert) ||
    Boolean(
      document.querySelector(
        '[role="dialog"][aria-modal="true"][data-state="open"]'
      )
    ) ||
    (event.target instanceof Element &&
      Boolean(event.target.closest('[role="dialog"]')))
  )
}
