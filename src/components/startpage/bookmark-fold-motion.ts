// Sample a critically damped spring. The browser interpolates the samples,
// so the three surfaces share a curve without a JavaScript animation loop.
const springPosition = (t: number) => 1 - (1 + 6 * t) * Math.exp(-6 * t)
const foldSpring = `linear(${Array.from({ length: 25 }, (_, i) =>
  (springPosition(i / 24) / springPosition(1)).toFixed(5)
).join(", ")})`

export interface BookmarkFoldMotion {
  expanded: boolean
  closedHeight: number
  fullHeight: number
  layoutHeight: number
  offset: () => number
  reverseScroll?: () => void
  finish: () => void
  dispose: () => void
}

// Keep the rows currently on screen stationary when starting a long return.
// Skip only whole, offscreen batches above them, then animate the last screen
// of travel. No intermediate icons or hover effects need to mount on the way.
function compactReturn(content: HTMLElement, scroller: HTMLElement) {
  const batches = content.querySelectorAll<HTMLElement>("[data-bookmark-batch]")
  const first = batches[0]
  if (!first || batches.length < 2) return
  const limit = scroller.getBoundingClientRect().top - 48
  let keep = first
  for (const batch of batches) {
    if (batch.getBoundingClientRect().top > limit) break
    keep = batch
  }
  if (keep === first) return
  const skipped = keep.offsetTop - first.offsetTop
  const scrollTop = scroller.scrollTop
  const hidden: HTMLElement[] = []
  for (
    let row: Element | null = first;
    row && row !== keep;
    row = row.nextElementSibling
  ) {
    if (row instanceof HTMLElement) hidden.push(row)
  }
  for (const row of hidden) row.hidden = true
  scroller.scrollTop = scrollTop - skipped
  return {
    skipped,
    restore() {
      for (const row of hidden) row.hidden = false
    },
  }
}

interface FoldMotionOptions {
  viewport: HTMLElement
  clip: HTMLElement
  content: HTMLElement
  disclosure: HTMLElement
  closedHeight: number
  fullHeight: number
  from: number
  expanded: boolean
  onFinish: (expanded: boolean) => void
}

export function playBookmarkFoldMotion({
  viewport,
  clip,
  content,
  disclosure,
  closedHeight,
  fullHeight,
  from,
  expanded,
  onFinish,
}: FoldMotionOptions): BookmarkFoldMotion {
  const scroller = viewport.closest<HTMLElement>(".startpage-scroll-viewport")
  const compact =
    scroller &&
    !expanded &&
    from === 0 &&
    fullHeight - closedHeight > 2 * scroller.clientHeight
      ? compactReturn(content, scroller)
      : undefined
  const skipped = compact?.skipped ?? 0
  const layoutHeight = fullHeight - skipped
  const distance = layoutHeight - closedHeight
  // The rest of a very tall list is already below the fold. Its length
  // shouldn't decide how fast the first few rows are revealed.
  const to = expanded
    ? Math.min(0, from + Math.max(430, scroller?.clientHeight ?? innerHeight))
    : -distance
  const scrollStart = scroller?.scrollTop ?? 0
  const scrollEnd = scroller
    ? Math.min(
        scrollStart,
        Math.max(0, scroller.scrollHeight - scroller.clientHeight - distance)
      )
    : 0
  const scrollDistance = scrollStart - scrollEnd
  const followsScroll = !expanded && scroller && scrollDistance > 1
  const timeline =
    followsScroll &&
    typeof ScrollTimeline === "function" &&
    "rangeStart" in Animation.prototype
      ? new ScrollTimeline({ source: scroller, axis: "block" })
      : undefined
  const duration = 175 + Math.min(1, Math.abs(to - from) / 430) * 145
  const spring = CSS.supports("animation-timing-function", foldSpring)
    ? foldSpring
    : "cubic-bezier(0.22, 0.72, 0.24, 1)"
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
  let timeout: number | undefined
  let finished = false

  // Moving the clipping box and counter-moving its contents leaves the
  // visible cards at their real positions and preserves the glass backdrops.
  viewport.setAttribute(
    "data-bookmark-fold-motion",
    expanded ? "opening" : "closing"
  )
  const animations: [HTMLElement, number][] = [
    [clip, 1],
    [content, -1],
    [disclosure, 1],
  ]
  const footer = scroller?.querySelector<HTMLElement>(
    ".startpage-content > footer"
  )
  if (scroller && footer) {
    // The page's minimum height can absorb some of the grid height change.
    const overflow = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    animations.push([footer, Math.min(1, overflow / distance)])
  }
  const tracks = animations.map(([element, direction]) =>
    element.animate(
      (timeline ? [to, from] : [from, to]).map((offset) => ({
        transform: `translate3d(0, ${offset * direction}px, 0)`,
      })),
      timeline
        ? {
            timeline,
            duration: "auto",
            rangeStart: `${scrollEnd}px`,
            rangeEnd: `${scrollStart}px`,
            fill: "both",
          }
        : { duration, easing: followsScroll ? "linear" : spring, fill: "both" }
    )
  )
  const clock = tracks[0]

  function seek(progress: number) {
    for (const track of tracks) track.currentTime = progress * duration
  }

  function finish() {
    if (finished) return
    finished = true
    window.clearTimeout(timeout)
    scroller?.removeEventListener("scroll", followScroll)
    const target = expanded ? scrollStart : scrollEnd
    if (followsScroll && Math.abs(scroller.scrollTop - target) > 1) {
      scroller.scrollTo({ top: target, behavior: "instant" })
    }
    if (!timeline) seek(followsScroll && expanded ? 0 : 1)
    onFinish(expanded)
  }

  function followScroll() {
    if (!scroller || finished) return
    if (!timeline) seek(scrollProgress())
    if (
      expanded
        ? scroller.scrollTop >= scrollStart - 1
        : scroller.scrollTop <= scrollEnd + 1
    )
      finish()
  }

  function scrollProgress() {
    if (!scroller || !scrollDistance) return 0
    return Math.max(
      0,
      Math.min(1, (scrollStart - scroller.scrollTop) / scrollDistance)
    )
  }

  const onMotionPreference = () => {
    if (preference.matches) finish()
  }
  preference.addEventListener("change", onMotionPreference)

  function moveScroll() {
    if (!scroller) return
    window.clearTimeout(timeout)
    const top = expanded ? scrollStart : scrollEnd
    scroller.scrollTo({ top, behavior: "smooth" })
    timeout = window.setTimeout(
      finish,
      Math.min(1200, 560 + Math.sqrt(scrollDistance) * 8)
    )
  }

  if (followsScroll) {
    if (!timeline) {
      for (const track of tracks) track.pause()
      seek(0)
    }
    scroller.addEventListener("scroll", followScroll, { passive: true })
    moveScroll()
  } else {
    clock.onfinish = finish
  }

  return {
    get expanded() {
      return expanded
    },
    closedHeight,
    fullHeight,
    layoutHeight,
    offset: () => {
      const progress = followsScroll
        ? scrollProgress()
        : (clock.effect?.getComputedTiming().progress ?? 0)
      return from + (to - from) * progress
    },
    // Reuse the shortened list until the original tail is back in place.
    // Restoring it mid-scroll would swap the cards under the pointer.
    reverseScroll:
      compact && followsScroll
        ? () => {
            if (finished) return
            expanded = !expanded
            viewport.dataset.bookmarkFoldMotion = expanded
              ? "opening"
              : "closing"
            moveScroll()
            followScroll()
          }
        : undefined,
    finish,
    dispose: () => {
      window.clearTimeout(timeout)
      preference.removeEventListener("change", onMotionPreference)
      scroller?.removeEventListener("scroll", followScroll)
      if (followsScroll && !finished) {
        scroller.scrollTo({ top: scroller.scrollTop, behavior: "instant" })
      }
      clock.onfinish = null
      for (const track of tracks) track.cancel()
      compact?.restore()
      if (compact && scroller && finished && expanded) {
        scroller.scrollTop = scrollStart + skipped
      }
      viewport.removeAttribute("data-bookmark-fold-motion")
    },
  }
}
