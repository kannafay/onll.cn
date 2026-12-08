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
  offset: () => number
  finish: () => void
  dispose: () => void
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
  onFinish: () => void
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
  const distance = fullHeight - closedHeight
  const to = expanded ? 0 : -distance
  const scroller = viewport.closest<HTMLElement>(".startpage-scroll-viewport")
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
  const animations = [
    [clip, 1],
    [content, -1],
    [disclosure, 1],
  ] as const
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
    if (followsScroll && Math.abs(scroller.scrollTop - scrollEnd) > 1) {
      scroller.scrollTo({ top: scrollEnd, behavior: "instant" })
    }
    if (!timeline) seek(1)
    onFinish()
  }

  function followScroll() {
    if (!scroller || finished) return
    if (!timeline) seek(scrollProgress())
    if (scroller.scrollTop <= scrollEnd + 1) finish()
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

  if (followsScroll) {
    if (!timeline) {
      for (const track of tracks) track.pause()
      seek(0)
    }
    scroller.addEventListener("scroll", followScroll, { passive: true })
    scroller.scrollTo({ top: scrollEnd, behavior: "smooth" })
    timeout = window.setTimeout(
      finish,
      Math.min(1200, 560 + Math.sqrt(scrollDistance) * 8)
    )
  } else {
    clock.onfinish = finish
  }

  return {
    expanded,
    closedHeight,
    fullHeight,
    offset: () => {
      const progress = followsScroll
        ? scrollProgress()
        : (clock.effect?.getComputedTiming().progress ?? 0)
      return from + (to - from) * progress
    },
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
      viewport.removeAttribute("data-bookmark-fold-motion")
    },
  }
}
