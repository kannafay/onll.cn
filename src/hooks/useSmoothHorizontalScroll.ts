import { useCallback, useEffect, useRef, useState } from "react"
import type { RefObject } from "react"
import { gsap } from "@/lib/gsap"

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

/**
 * Adds silky desktop horizontal scrolling to any overflowing horizontal strip:
 * 1. Hover + vertical mouse wheel glides smoothly horizontally (no Shift key needed)
 *    using frame-rate-independent exponential momentum interpolation.
 * 2. Mouse drag-to-scroll (5px dead-zone preserves crisp clicks) with inertial coast
 *    on release and click suppression so dragging never triggers accidental tab clicks.
 * 3. Native trackpad horizontal swipes pass through untouched.
 */
export function useSmoothHorizontalScroll(
  ref?: RefObject<HTMLElement | null>,
  onScrollChange?: () => void
) {
  const [attachedEl, setAttachedEl] = useState<HTMLElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const onScrollChangeRef = useRef(onScrollChange)
  const cancelRef = useRef<() => void>(() => {})

  useEffect(() => {
    onScrollChangeRef.current = onScrollChange
  }, [onScrollChange])

  const bindRef = useCallback(
    (node: HTMLElement | null) => {
      if (ref) {
        ;(ref as { current: HTMLElement | null }).current = node
      }
      setAttachedEl(node)
    },
    [ref]
  )

  useEffect(() => {
    const el = attachedEl ?? ref?.current ?? null
    if (!el) return

    let wheelRaf = 0
    let coastRaf = 0
    let wheelCurrent = el.scrollLeft
    let wheelTarget = el.scrollLeft
    let wheelLastTime = 0
    let suppressClickUntil = 0

    let pointerActive = false
    let dragging = false
    let startX = 0
    let startScrollLeft = 0
    let lastX = 0
    let lastMoveTime = 0
    let velocity = 0 // px/ms in scrollLeft direction

    const stopWheel = () => {
      if (wheelRaf) {
        window.cancelAnimationFrame(wheelRaf)
        wheelRaf = 0
      }
    }

    const stopCoast = () => {
      if (coastRaf) {
        window.cancelAnimationFrame(coastRaf)
        coastRaf = 0
      }
    }

    const cancelAll = () => {
      stopWheel()
      stopCoast()
    }
    cancelRef.current = cancelAll

    const prefersReducedMotion = () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

    const stepWheel = (now: number) => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
      wheelTarget = clamp(wheelTarget, 0, maxScroll)
      const dt = Math.min(0.05, Math.max(0.001, (now - wheelLastTime) / 1000))
      wheelLastTime = now
      const alpha = 1 - Math.exp(-15 * dt)
      wheelCurrent += (wheelTarget - wheelCurrent) * alpha
      el.scrollLeft = wheelCurrent
      onScrollChangeRef.current?.()

      if (Math.abs(wheelTarget - wheelCurrent) > 0.35) {
        wheelRaf = window.requestAnimationFrame(stepWheel)
      } else {
        el.scrollLeft = wheelTarget
        onScrollChangeRef.current?.()
        wheelRaf = 0
      }
    }

    const onWheel = (event: WheelEvent) => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
      if (maxScroll <= 1) return

      // Native horizontal trackpad swipe: yield immediately
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        cancelAll()
        gsap.killTweensOf(el)
        return
      }

      if (event.deltaY === 0) return

      event.preventDefault()
      stopCoast()
      gsap.killTweensOf(el)

      const rawDelta =
        event.deltaMode === 1
          ? event.deltaY * 18
          : event.deltaMode === 2
            ? event.deltaY * el.clientWidth
            : event.deltaY

      if (!wheelRaf) {
        wheelCurrent = el.scrollLeft
        wheelTarget = el.scrollLeft
      }

      wheelTarget = clamp(wheelTarget + rawDelta * 0.9, 0, maxScroll)

      if (prefersReducedMotion()) {
        el.scrollLeft = wheelTarget
        onScrollChangeRef.current?.()
        return
      }

      if (!wheelRaf) {
        wheelLastTime = performance.now()
        wheelRaf = window.requestAnimationFrame(stepWheel)
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.pointerType !== "mouse") return
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
      if (maxScroll <= 1) return

      pointerActive = true
      dragging = false
      startX = event.clientX
      startScrollLeft = el.scrollLeft
      lastX = event.clientX
      lastMoveTime = performance.now()
      velocity = 0
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!pointerActive) return
      const dx = event.clientX - startX
      if (!dragging) {
        if (Math.abs(dx) < 5) return
        dragging = true
        cancelAll()
        gsap.killTweensOf(el)
        setIsDragging(true)
      }

      event.preventDefault()
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
      const nextScroll = clamp(startScrollLeft - dx, 0, maxScroll)
      el.scrollLeft = nextScroll
      onScrollChangeRef.current?.()

      const now = performance.now()
      const dtMs = Math.max(1, now - lastMoveTime)
      const instV = -(event.clientX - lastX) / dtMs
      velocity = velocity * 0.62 + instV * 0.38
      lastX = event.clientX
      lastMoveTime = now
    }

    const endDrag = () => {
      if (!pointerActive) return
      pointerActive = false
      if (!dragging) return

      dragging = false
      setIsDragging(false)
      suppressClickUntil = performance.now() + 180

      // Only coast if the user was actively moving right before release
      const idleSinceLastMove = performance.now() - lastMoveTime
      if (
        idleSinceLastMove > 90 ||
        Math.abs(velocity) < 0.08 ||
        prefersReducedMotion()
      ) {
        return
      }

      let coastPos = el.scrollLeft
      let coastV = clamp(velocity, -2.6, 2.6)
      let coastLastTime = performance.now()

      const stepCoast = (now: number) => {
        const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
        const dt = Math.min(0.05, Math.max(0.001, (now - coastLastTime) / 1000))
        coastLastTime = now
        coastPos += coastV * (dt * 1000)
        coastV *= Math.exp(-7.5 * dt)

        if (coastPos <= 0 || coastPos >= maxScroll) {
          el.scrollLeft = clamp(coastPos, 0, maxScroll)
          onScrollChangeRef.current?.()
          coastRaf = 0
          return
        }

        el.scrollLeft = coastPos
        onScrollChangeRef.current?.()

        if (Math.abs(coastV) > 0.025) {
          coastRaf = window.requestAnimationFrame(stepCoast)
        } else {
          coastRaf = 0
        }
      }

      coastRaf = window.requestAnimationFrame(stepCoast)
    }

    const onClickCapture = (event: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault()
        event.stopPropagation()
      }
    }

    el.addEventListener("wheel", onWheel, { passive: false })
    el.addEventListener("pointerdown", onPointerDown)
    el.addEventListener("click", onClickCapture, true)
    window.addEventListener("pointermove", onPointerMove)
    window.addEventListener("pointerup", endDrag)
    window.addEventListener("pointercancel", endDrag)

    return () => {
      cancelAll()
      el.removeEventListener("wheel", onWheel)
      el.removeEventListener("pointerdown", onPointerDown)
      el.removeEventListener("click", onClickCapture, true)
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", endDrag)
      window.removeEventListener("pointercancel", endDrag)
    }
  }, [attachedEl, ref])

  const cancelMotion = useCallback(() => {
    cancelRef.current()
  }, [])

  return { bindRef, isDragging, cancelMotion }
}
