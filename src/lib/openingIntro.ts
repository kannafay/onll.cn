const introAnimationId = "startpage-entrance"
const released = "data-intro-released"

export function animateOpeningIntro(
  element: Element | null,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
) {
  // The trigger may already have been used while the intro waited for fonts.
  if (!element?.animate || element.hasAttribute(released)) return
  return element.animate(keyframes, {
    ...options,
    id: introAnimationId,
    fill: "both",
  })
}

export function releaseOpeningIntroAnchor(anchor?: HTMLElement | null) {
  const root = anchor?.closest('[data-intro-phase="pending"]')
  if (!anchor || !root) return
  // A search engine or toolbar button can be inside the element that moves.
  for (
    let node: HTMLElement | null = anchor;
    node && node !== root;
    node = node.parentElement
  ) {
    if (!node.hasAttribute("data-intro")) continue
    node.setAttribute(released, "")
    for (const animation of node.getAnimations?.() ?? []) {
      if (animation.id === introAnimationId) animation.cancel()
    }
  }
}

export function completeOpeningIntro(root: HTMLElement) {
  root.dataset.introPhase = "done"
  for (const node of root.querySelectorAll(`[${released}]`))
    node.removeAttribute(released)
}
