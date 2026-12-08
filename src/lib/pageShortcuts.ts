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
