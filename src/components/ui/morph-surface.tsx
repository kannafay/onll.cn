import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { XIcon } from "lucide-react"
import { cn } from "cn"
import {
  EASE_AURORA_EXPO,
  EASE_AURORA_INERTIA,
  EASE_DOCK_LATCH,
  EASE_FLUID_OPEN,
  EASE_ISLAND_SUCTION,
  gsap,
} from "@/lib/gsap"
import type { ThemeMode } from "@/types/startpage"
import { useMorphFocus } from "./use-morph-focus"

export type MorphSurfacePlacement =
  | "center"
  | "top-center"
  | "right-sheet"
  | "anchor-start"
  | "anchor-end"

export interface MorphRect {
  left: number
  top: number
  width: number
  height: number
}

export interface MorphSurfaceProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  anchorEl?: HTMLElement | null
  placement?: MorphSurfacePlacement
  /** Reveal at the final size instead of expanding from the trigger. */
  transition?: "morph" | "reveal"
  /** Whether to render a dimmed blurred backdrop. Defaults to false for anchor-* popovers and true for modals/sheets. */
  backdrop?: boolean
  /** Vertical offset in px from anchor top for anchor-start / anchor-end placements (default 44). */
  offsetY?: number
  /** Target width in px (clamped to viewport). */
  maxWidth?: number
  /** Optional fixed height in px (e.g. multi-view popover like WeatherPill). */
  fixedHeight?: number
  /** Target border radius in px (defaults to 20 for popovers, 22 for modals/sheets). */
  targetRadius?: number
  /** Top offset in vh for top-center placement (default 14). */
  topVh?: number
  /** Optional theme mode so shell shadow stays synced synchronously during theme transitions. */
  themeMode?: ThemeMode
  /** Optional collapsed trigger content rendered inside the morphing shell during open/close for seamless single-object handoff. */
  collapsedContent?: ReactNode
  /** Extra classes for the collapsedContent wrapper inside the shell. */
  collapsedClassName?: string
  /** Set true when the trigger button sits embedded inside a parent glass bar (transparent resting background/border). */
  transparentAnchor?: boolean
  /** Optional override for measuring the collapsed docking rect when the anchor is simultaneously animating to a new size. */
  resolveCollapsedRect?: (anchor: HTMLElement) => MorphRect
  ariaLabel?: string
  showCloseButton?: boolean
  shellClassName?: string
  contentClassName?: string
  onClosed?: () => void
  children: ReactNode
}

type ActiveMorphController = {
  id: number
  handoffClose: () => void
}

let morphIdSeed = 0
const activeMorphControllers = new Set<ActiveMorphController>()

function getShellVisuals(isDark: boolean, isPopover: boolean) {
  if (isPopover) {
    return {
      collapsed: "0px 8px 22px -12px rgba(0, 0, 0, 0.32)",
      expanded: isDark
        ? "0px 26px 60px -14px rgba(0, 0, 0, 0.68)"
        : "0px 24px 52px -16px rgba(15, 23, 42, 0.22)",
    }
  }
  return {
    collapsed: "0px 8px 22px -12px rgba(0, 0, 0, 0.32)",
    expanded: isDark
      ? "0px 28px 70px -16px rgba(0, 0, 0, 0.72)"
      : "0px 26px 60px -18px rgba(15, 23, 42, 0.24)",
  }
}

function isUsableAnchor(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || !el.isConnected) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function createAnchorSnapshot(anchor: HTMLElement): HTMLElement {
  const clone = anchor.cloneNode(true) as HTMLElement
  const computed = window.getComputedStyle(anchor)

  const stripSurface = (node: HTMLElement) => {
    node.dataset.morphStripped = "true"
    node.style.background = "transparent"
    node.style.backgroundColor = "transparent"
    node.style.borderWidth = "0px"
    node.style.borderColor = "transparent"
    node.style.boxShadow = "none"
    node.style.backdropFilter = "none"
    node.style.setProperty("-webkit-backdrop-filter", "none")
  }

  clone.removeAttribute("id")
  clone.removeAttribute("data-intro")
  clone.removeAttribute("data-morph-anchor")
  clone.style.display =
    computed.display === "inline-flex"
      ? "flex"
      : computed.display === "inline-grid"
        ? "grid"
        : computed.display === "inline-block" || computed.display === "inline"
          ? "block"
          : computed.display
  clone.style.position = "relative"
  clone.style.margin = "0"
  clone.style.width = "100%"
  clone.style.height = "100%"
  clone.style.whiteSpace = "nowrap"
  clone.style.fontSize = computed.fontSize
  clone.style.fontWeight = computed.fontWeight
  clone.style.lineHeight = computed.lineHeight
  clone.style.letterSpacing = computed.letterSpacing
  clone.style.color = computed.color
  clone.style.opacity = "1"
  clone.style.transform = "none"
  clone.style.pointerEvents = "none"
  clone.style.transition = "none"
  stripSurface(clone)

  clone.querySelectorAll<HTMLElement>("[id]").forEach((el) => {
    el.removeAttribute("id")
  })
  clone.querySelectorAll<HTMLElement>("[data-intro]").forEach((el) => {
    el.removeAttribute("data-intro")
  })

  clone
    .querySelectorAll<HTMLElement>(
      '[style*="--spotlight-card-surface"], [class*="spotlight-card"]'
    )
    .forEach((card) => {
      stripSurface(card)
      card.style.transform = "none"
      card.style.transition = "none"
    })
  clone
    .querySelectorAll<HTMLElement>(
      'span[aria-hidden="true"].pointer-events-none.absolute.inset-0'
    )
    .forEach((overlay) => {
      overlay.remove()
    })

  const origBadges = anchor.querySelectorAll<HTMLElement>(
    "[data-morph-floating-badge]"
  )
  const cloneBadges = clone.querySelectorAll<HTMLElement>(
    "[data-morph-floating-badge]"
  )
  origBadges.forEach((origEl, index) => {
    if (window.getComputedStyle(origEl).position === "absolute") {
      cloneBadges[index]?.remove()
    }
  })

  return clone
}

function mountFloatingBadges(
  anchor: HTMLElement,
  host: HTMLElement,
  referenceRect?: MorphRect
): HTMLElement[] {
  host.replaceChildren()
  const origBadges = anchor.querySelectorAll<HTMLElement>(
    "[data-morph-floating-badge]"
  )
  if (origBadges.length === 0) return []

  const anchorRect = referenceRect ?? anchor.getBoundingClientRect()
  const anchorRight = anchorRect.left + anchorRect.width
  const anchorBottom = anchorRect.top + anchorRect.height
  const anchorCenterX = anchorRect.left + anchorRect.width / 2
  const anchorCenterY = anchorRect.top + anchorRect.height / 2
  const mounted: HTMLElement[] = []

  origBadges.forEach((origEl) => {
    if (window.getComputedStyle(origEl).position !== "absolute") return
    const badgeRect = origEl.getBoundingClientRect()
    if (badgeRect.width <= 0 || badgeRect.height <= 0) return

    const badgeClone = origEl.cloneNode(true) as HTMLElement
    badgeClone.removeAttribute("id")
    badgeClone.querySelectorAll<HTMLElement>("[id]").forEach((el) => {
      el.removeAttribute("id")
    })
    badgeClone
      .querySelectorAll<HTMLElement>("[data-motion-pop-id]")
      .forEach((el) => {
        el.remove()
      })
    badgeClone.style.opacity = ""
    badgeClone.style.transform = ""
    badgeClone.querySelectorAll<HTMLElement>("*").forEach((el) => {
      el.style.opacity = ""
      el.style.transform = ""
    })

    const badgeCenterX = badgeRect.left + badgeRect.width / 2
    const badgeCenterY = badgeRect.top + badgeRect.height / 2
    const attachRight = badgeCenterX >= anchorCenterX
    const attachTop = badgeCenterY <= anchorCenterY

    badgeClone.style.position = "absolute"
    badgeClone.style.margin = "0"
    badgeClone.style.pointerEvents = "none"
    badgeClone.style.width = `${badgeRect.width}px`
    badgeClone.style.height = `${badgeRect.height}px`
    badgeClone.style.transformOrigin = "center center"
    if (attachRight) {
      badgeClone.style.right = `${anchorRight - badgeRect.right}px`
      badgeClone.style.left = "auto"
    } else {
      badgeClone.style.left = `${badgeRect.left - anchorRect.left}px`
      badgeClone.style.right = "auto"
    }
    if (attachTop) {
      badgeClone.style.top = `${badgeRect.top - anchorRect.top}px`
      badgeClone.style.bottom = "auto"
    } else {
      badgeClone.style.bottom = `${anchorBottom - badgeRect.bottom}px`
      badgeClone.style.top = "auto"
    }

    host.appendChild(badgeClone)
    mounted.push(badgeClone)
  })

  return mounted
}

function applyCollapsedGeometry(
  collapsedEl: HTMLElement,
  anchor: HTMLElement,
  rect: MorphRect,
  placement: MorphSurfacePlacement
) {
  const cs = window.getComputedStyle(anchor)
  const bTop = parseFloat(cs.borderTopWidth) || 0
  const bRight = parseFloat(cs.borderRightWidth) || 0
  const bBottom = parseFloat(cs.borderBottomWidth) || 0
  const bLeft = parseFloat(cs.borderLeftWidth) || 0
  const width = Math.max(1, rect.width - bLeft - bRight)
  const height = Math.max(1, rect.height - bTop - bBottom)

  if (placement === "anchor-end") {
    gsap.set(collapsedEl, {
      top: bTop - 1,
      right: bRight - 1,
      left: "auto",
      bottom: "auto",
      marginTop: 0,
      marginRight: 0,
      marginBottom: 0,
      marginLeft: 0,
      width,
      height,
    })
  } else if (placement === "anchor-start") {
    gsap.set(collapsedEl, {
      top: bTop - 1,
      left: bLeft - 1,
      right: "auto",
      bottom: "auto",
      marginTop: 0,
      marginRight: 0,
      marginBottom: 0,
      marginLeft: 0,
      width,
      height,
    })
  } else {
    gsap.set(collapsedEl, {
      top: "50%",
      left: "50%",
      right: "auto",
      bottom: "auto",
      marginTop: -height / 2,
      marginRight: 0,
      marginBottom: 0,
      marginLeft: -width / 2,
      width,
      height,
    })
  }
}

export function MorphSurface({
  open,
  onOpenChange,
  anchorEl = null,
  placement = "center",
  transition = "morph",
  backdrop,
  offsetY = 44,
  maxWidth = 420,
  fixedHeight,
  targetRadius,
  topVh = 14,
  themeMode,
  collapsedContent,
  collapsedClassName,
  transparentAnchor = false,
  resolveCollapsedRect,
  ariaLabel,
  showCloseButton,
  shellClassName,
  contentClassName,
  onClosed,
  children,
}: MorphSurfaceProps) {
  const isPopover = placement === "anchor-start" || placement === "anchor-end"
  const isTransparentAnchor =
    transparentAnchor || anchorEl?.dataset.morphTransparent === "true"
  const hasBackdrop = backdrop ?? !isPopover
  const resolvedRadius = targetRadius ?? (isPopover ? 20 : 22)
  const resolvedShowClose = showCloseButton ?? !isPopover
  const hasCustomCollapsed = Boolean(collapsedContent)
  const contentTransformOrigin =
    placement === "anchor-start"
      ? "left top"
      : placement === "anchor-end" || placement === "right-sheet"
        ? "right top"
        : placement === "top-center"
          ? "center top"
          : "center center"

  const [rendered, setRendered] = useState(open)
  if (open && !rendered) {
    setRendered(true)
  }

  const rootRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const shadowCollapsedRef = useRef<HTMLDivElement>(null)
  const shadowExpandedRef = useRef<HTMLDivElement>(null)
  const glassSurfaceRef = useRef<HTMLDivElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const collapsedRef = useRef<HTMLDivElement>(null)
  const cloneHostRef = useRef<HTMLDivElement>(null)
  const floatingBadgeHostRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const tlRef = useRef<gsap.core.Timeline | null>(null)
  const prevOpenRef = useRef(false)
  const isClosingRef = useRef(false)
  const morphIdRef = useRef<number | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  const activeAnchorRef = useRef<HTMLElement | null>(null)
  const anchorOriginalStyleRef = useRef<{
    opacity: string
    pointerEvents: string
  } | null>(null)
  const suppressAnchorClickCleanupRef = useRef<(() => void) | null>(null)
  const lastThemeModeRef = useRef(themeMode)
  const onClosedRef = useRef(onClosed)
  const resolveCollapsedRectRef = useRef(resolveCollapsedRect)

  useMorphFocus(open && rendered, hasBackdrop, frameRef, anchorEl)

  useEffect(() => {
    onClosedRef.current = onClosed
  }, [onClosed])

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])

  useLayoutEffect(() => {
    resolveCollapsedRectRef.current = resolveCollapsedRect
  }, [resolveCollapsedRect])

  const hideAnchor = useCallback((el: HTMLElement) => {
    activeAnchorRef.current = el
    anchorOriginalStyleRef.current = {
      opacity: el.style.opacity,
      pointerEvents: el.style.pointerEvents,
    }
    gsap.set(el, { opacity: 0, pointerEvents: "none" })
  }, [])

  const restoreAnchor = useCallback((immediate = true) => {
    const anchor = activeAnchorRef.current
    if (!anchor) return
    gsap.killTweensOf(anchor)
    const saved = anchorOriginalStyleRef.current
    if (immediate) {
      gsap.set(anchor, {
        opacity: saved?.opacity || 1,
        pointerEvents: saved?.pointerEvents || "",
      })
      if (!saved?.opacity) {
        gsap.set(anchor, { clearProps: "opacity" })
      }
      if (!saved?.pointerEvents) {
        gsap.set(anchor, { clearProps: "pointerEvents" })
      }
      gsap.set(anchor, { clearProps: "transform" })
    }
    activeAnchorRef.current = null
    anchorOriginalStyleRef.current = null
  }, [])

  const suppressNextClickOnAnchor = useCallback((anchor: HTMLElement | null) => {
    suppressAnchorClickCleanupRef.current?.()
    suppressAnchorClickCleanupRef.current = null
    if (!anchor) return

    let cleaned = false
    let timer = 0
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      window.clearTimeout(timer)
      document.removeEventListener("click", onClickCapture, true)
      document.removeEventListener("pointerdown", onNextPointerDownCapture, true)
      if (suppressAnchorClickCleanupRef.current === cleanup) {
        suppressAnchorClickCleanupRef.current = null
      }
    }
    const onClickCapture = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (target && anchor.contains(target)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      cleanup()
    }
    const onNextPointerDownCapture = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && anchor.contains(target)) {
        cleanup()
      }
    }

    document.addEventListener("click", onClickCapture, true)
    document.addEventListener("pointerdown", onNextPointerDownCapture, true)
    timer = window.setTimeout(cleanup, 450)
    suppressAnchorClickCleanupRef.current = cleanup
  }, [])

  useEffect(() => {
    return () => {
      tlRef.current?.kill()
      suppressAnchorClickCleanupRef.current?.()
      suppressAnchorClickCleanupRef.current = null
      restoreAnchor(true)
    }
  }, [restoreAnchor])

  const computeTargetRect = useCallback(
    (contentEl: HTMLElement, anchor: HTMLElement | null) => {
      const viewport = window.visualViewport
      const atPageScale = viewport && Math.abs(viewport.scale - 1) < 0.01
      const bounds = rootRef.current && window.getComputedStyle(rootRef.current)
      const insetLeft = parseFloat(bounds?.paddingLeft || "0")
      const insetRight = parseFloat(bounds?.paddingRight || "0")
      const insetTop = parseFloat(bounds?.paddingTop || "0")
      const insetBottom = parseFloat(bounds?.paddingBottom || "0")
      const originX = insetLeft + (atPageScale ? viewport.offsetLeft : 0)
      const originY = insetTop + (atPageScale ? viewport.offsetTop : 0)
      const vw = window.innerWidth - insetLeft - insetRight
      const vh =
        (atPageScale ? viewport.height : window.innerHeight) - insetTop - insetBottom

      if (placement === "right-sheet") {
        const w = Math.min(maxWidth, Math.max(1, vw - 24))
        const h = Math.max(1, vh - 24)
        return {
          left: Math.round(originX + vw - w - 12),
          top: Math.round(originY + 12),
          width: Math.round(w),
          height: Math.round(h),
          maxHeight: Math.round(h),
        }
      }

      const horizontalPad = isPopover ? 32 : vw < 640 ? 24 : 32
      const w = Math.round(Math.min(maxWidth, Math.max(1, vw - horizontalPad)))
      const frameEl = frameRef.current
      const prevFrameWidth = frameEl?.style.width ?? ""
      const prevContentWidth = contentEl.style.width
      const prevContentTransform = contentEl.style.transform
      if (frameEl) frameEl.style.width = `${w}px`
      contentEl.style.transform = "none"
      contentEl.style.width = "100%"
      const measuredH = fixedHeight
        ? fixedHeight
        : Math.ceil(
            contentEl.offsetHeight ||
              contentEl.scrollHeight ||
              320
          ) + 2
      contentEl.style.width = prevContentWidth
      contentEl.style.transform = prevContentTransform
      if (frameEl) frameEl.style.width = prevFrameWidth

      if (isPopover && anchor) {
        const rect = anchor.getBoundingClientRect()
        const rawLeft =
          placement === "anchor-end" ? rect.right - w : rect.left
        const left = Math.round(
          Math.max(originX + 16, Math.min(originX + vw - w - 16, rawLeft))
        )
        // Allow short landscape viewports (and the on-screen keyboard) to
        // take space from the panel instead of hiding its bottom actions.
        const top = Math.round(
          Math.max(
            originY + 16,
            Math.min(
              rect.top + offsetY,
              originY + vh - Math.min(200, measuredH) - 16
            )
          )
        )
        const maxH = Math.max(1, originY + vh - top - 16)
        const h = Math.min(maxH, measuredH)
        return {
          left,
          top,
          width: w,
          height: Math.round(h),
          maxHeight: Math.round(maxH),
        }
      }

      if (placement === "top-center") {
        const top = Math.round(originY + Math.max(24, (vh * topVh) / 100))
        const maxH = Math.max(1, originY + vh - top - 24)
        const h = Math.min(maxH, measuredH)
        return {
          left: Math.round(originX + (vw - w) / 2),
          top,
          width: w,
          height: Math.round(h),
          maxHeight: Math.round(maxH),
        }
      }

      const maxH = Math.max(1, vh - 32)
      const h = Math.min(maxH, measuredH)
      return {
        left: Math.round(originX + (vw - w) / 2),
        top: Math.round(originY + Math.max(16, (vh - h) / 2)),
        width: w,
        height: Math.round(h),
        maxHeight: Math.round(maxH),
      }
    },
    [fixedHeight, isPopover, maxWidth, offsetY, placement, topVh]
  )

  const dismissOnEscape = useCallback((event: KeyboardEvent | ReactKeyboardEvent) => {
    if (!open || event.key !== "Escape" || event.defaultPrevented) return
    const native = "nativeEvent" in event ? event.nativeEvent : event
    if (native.isComposing || native.keyCode === 229) return
    if (document.querySelector('[data-slot="select-content"]')) return
    event.preventDefault()
    event.stopPropagation()
    onOpenChangeRef.current(false)
  }, [open])

  useEffect(() => {
    // A non-modal popover can also be dismissed from its trigger.
    if (!open || hasBackdrop) return
    window.addEventListener("keydown", dismissOnEscape)
    return () => window.removeEventListener("keydown", dismissOnEscape)
  }, [open, hasBackdrop, dismissOnEscape])

  useEffect(() => {
    if (!open || hasBackdrop) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (
        target === document.documentElement &&
        document.documentElement.classList.contains("theme-switching")
      ) {
        return
      }
      if (frameRef.current?.contains(target)) return
      if (
        target instanceof Element &&
        target.closest("[data-morph-ignore-outside], [data-morph-trigger]")
      ) {
        return
      }
      const selectPopup = document.querySelector('[data-slot="select-content"]')
      if (selectPopup?.contains(target)) return
      suppressNextClickOnAnchor(activeAnchorRef.current)
      onOpenChangeRef.current(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [open, hasBackdrop, suppressNextClickOnAnchor])

  useEffect(() => {
    const material = glassSurfaceRef.current
    const changed = lastThemeModeRef.current !== themeMode
    lastThemeModeRef.current = themeMode
    if (changed && open && rendered && material) {
      gsap.killTweensOf(material, "backgroundColor")
      gsap.set(material, { clearProps: "backgroundColor" })
    }
  }, [themeMode, rendered, open])

  useEffect(() => {
    if (!open || !rendered) return
    let pendingFrame = 0
    const updateGeometry = () => {
      pendingFrame = 0
      // iOS may finish resizing its visual viewport before the opening tween ends.
      if (tlRef.current?.isActive()) {
        pendingFrame = window.requestAnimationFrame(updateGeometry)
        return
      }
      const frame = frameRef.current
      const shell = shellRef.current
      const content = contentRef.current
      if (!frame || !shell || !content) return
      const anchor = isUsableAnchor(activeAnchorRef.current)
        ? activeAnchorRef.current
        : isUsableAnchor(anchorEl)
          ? anchorEl
          : null
      const target = computeTargetRect(content, anchor)
      gsap.set(frame, {
        x: Math.round(target.left),
        y: Math.round(target.top),
        width: target.width,
        height: placement === "right-sheet" || fixedHeight ? target.height : "auto",
        maxHeight: `${target.maxHeight}px`,
        scale: 1,
        force3D: true,
      })
      gsap.set(shell, { maxHeight: `${target.maxHeight}px` })
    }
    const onResize = () => {
      if (!pendingFrame) pendingFrame = window.requestAnimationFrame(updateGeometry)
    }
    const viewport = window.visualViewport
    window.addEventListener("resize", onResize)
    viewport?.addEventListener("resize", onResize)
    viewport?.addEventListener("scroll", onResize)
    return () => {
      window.removeEventListener("resize", onResize)
      viewport?.removeEventListener("resize", onResize)
      viewport?.removeEventListener("scroll", onResize)
      if (pendingFrame) window.cancelAnimationFrame(pendingFrame)
    }
  }, [open, rendered, anchorEl, computeTargetRect, placement, fixedHeight])

  useLayoutEffect(() => {
    if (!rendered) return
    if (morphIdRef.current === null) {
      morphIdRef.current = ++morphIdSeed
    }
    const id = morphIdRef.current
    const controller: ActiveMorphController = {
      id,
      handoffClose: () => {
        const rootEl = rootRef.current
        if (rootEl) {
          rootEl.style.zIndex = "45"
          rootEl.style.pointerEvents = "none"
        }
        onOpenChangeRef.current(false)
      },
    }
    activeMorphControllers.add(controller)
    return () => {
      activeMorphControllers.delete(controller)
    }
  }, [rendered])

  useLayoutEffect(() => {
    if (!rendered) return
    const backdropEl = backdropRef.current
    const frame = frameRef.current
    const shadowCollapsed = shadowCollapsedRef.current
    const shadowExpanded = shadowExpandedRef.current
    const material = glassSurfaceRef.current
    const glassSurface = isTransparentAnchor ? material : null
    const shell = shellRef.current
    const content = contentRef.current
    if (!frame || !shell || !material || !content) return

    const wasOpen = prevOpenRef.current
    if (open === wasOpen) return
    prevOpenRef.current = open

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    // Resolve the current theme and transparency preference only when a morph starts.
    const glass = window.getComputedStyle(document.documentElement)
    const collapsedBg = glass.getPropertyValue("--glass-tint").trim()
    const expandedBg = glass.getPropertyValue("--glass-panel-tint").trim()

    tlRef.current?.kill()

    if (open) {
      const wasInterrupted = isClosingRef.current
      const liveRect = wasInterrupted ? frame.getBoundingClientRect() : null
      const liveComputed = wasInterrupted ? window.getComputedStyle(frame) : null
      const liveOpacity = liveComputed ? Number(liveComputed.opacity) : 1
      const liveRadius = liveComputed
        ? parseFloat(liveComputed.borderRadius) || resolvedRadius
        : resolvedRadius

      isClosingRef.current = false
      if (morphIdRef.current === null) {
        morphIdRef.current = ++morphIdSeed
      }
      const myId = morphIdRef.current
      activeMorphControllers.forEach((ctrl) => {
        if (ctrl.id !== myId) {
          ctrl.handoffClose()
        }
      })
      if (rootRef.current) {
        rootRef.current.style.zIndex = ""
        rootRef.current.style.pointerEvents = ""
      }
      frame.style.pointerEvents = ""
      restoreAnchor(true)
      const anchor = transition === "morph" && isUsableAnchor(anchorEl) ? anchorEl : null
      const target = computeTargetRect(content, anchor)
      const staggerItems = Array.from(
        content.querySelectorAll<HTMLElement>("[data-morph-stagger]")
      )
      const fadeItems = Array.from(
        content.querySelectorAll<HTMLElement>("[data-morph-fade]")
      )
      if (anchor) {
        hideAnchor(anchor)
      }

      if (reduceMotion || transition === "reveal") {
        floatingBadgeHostRef.current?.replaceChildren()
        const animate = !reduceMotion
        if (backdropEl && (!animate || !wasInterrupted))
          gsap.set(backdropEl, { opacity: animate ? 0 : 1 })
        if (collapsedRef.current) gsap.set(collapsedRef.current, { opacity: 0 })
        if (shadowCollapsed) gsap.set(shadowCollapsed, { opacity: 0 })
        if (shadowExpanded) gsap.set(shadowExpanded, { opacity: 1 })
        if (glassSurface) gsap.set(glassSurface, { opacity: 1 })
        gsap.set(frame, {
          x: Math.round(target.left),
          y: animate ? (liveRect?.top ?? target.top - 6) : target.top,
          width: target.width,
          height:
            placement === "right-sheet" || fixedHeight ? target.height : "auto",
          maxHeight: `${target.maxHeight}px`,
          borderRadius: resolvedRadius,
          opacity: animate ? (wasInterrupted ? liveOpacity : 0) : 1,
          scale: 1,
          force3D: true,
        })
        gsap.set(shell, {
          maxHeight: `${target.maxHeight}px`,
          overflowX: "clip",
          overflowY: placement === "right-sheet" ? "clip" : "auto",
        })
        gsap.set(content, { opacity: 1, scale: 1, y: 0, width: "100%" })
        if (staggerItems.length > 0) {
          gsap.set(staggerItems, { opacity: 1, y: 0 })
        }
        if (fadeItems.length > 0) {
          gsap.set(fadeItems, { clearProps: "opacity" })
        }
        if (animate) {
          const tl = gsap.timeline({ defaults: { duration: 0.17, ease: "power3.out" } })
          tlRef.current = tl
          tl.to(frame, { y: target.top, opacity: 1 }, 0)
          if (backdropEl) tl.to(backdropEl, { opacity: 1 }, 0)
        }
        return
      }

      gsap.set(frame, { width: target.width, scale: 1 })
      gsap.set(content, { width: "100%", scale: 1 })
      const measuredInner = content.getBoundingClientRect().width
      const innerWidth =
        measuredInner > 1 ? measuredInner : Math.max(1, target.width - 2)

      const tl = gsap.timeline({
        onComplete: () => {
          if (placement === "right-sheet" || fixedHeight) {
            gsap.set(frame, {
              x: Math.round(target.left),
              y: Math.round(target.top),
              height: target.height,
              scale: 1,
              force3D: true,
            })
            gsap.set(shell, {
              overflowX: "clip",
              overflowY: placement === "right-sheet" ? "clip" : "auto",
            })
          } else {
            gsap.set(frame, {
              x: Math.round(target.left),
              y: Math.round(target.top),
              height: "auto",
              maxHeight: `${target.maxHeight}px`,
              scale: 1,
              force3D: true,
            })
            gsap.set(shell, {
              maxHeight: `${target.maxHeight}px`,
              overflowX: "clip",
              overflowY: "auto",
            })
          }
          gsap.set(material, { clearProps: "backgroundColor" })
          gsap.set(content, { width: "100%" })
          floatingBadgeHostRef.current?.replaceChildren()
        },
      })
      tlRef.current = tl

      if (anchor) {
        const useInterruptedRect =
          wasInterrupted &&
          liveRect !== null &&
          liveRect.width > 12 &&
          liveRect.height > 12 &&
          liveOpacity > 0.08
        const startRect = useInterruptedRect
          ? {
              left: liveRect.left,
              top: liveRect.top,
              width: liveRect.width,
              height: liveRect.height,
            }
          : anchor.getBoundingClientRect()
        const computedRadius =
          parseFloat(window.getComputedStyle(anchor).borderRadius) || 18
        const startRadius = useInterruptedRect
          ? liveRadius
          : Math.min(
              computedRadius,
              Math.min(startRect.width, startRect.height) / 2
            )
        const startOpacity = useInterruptedRect ? liveOpacity : 1
        const dy = target.top - startRect.top
        // Ride the exact travel direction: downward open (and right-sheet) -> unfurl downward (-14 -> 0), upward open -> unfurl upward (+14 -> 0)
        const flowOffsetY =
          placement === "right-sheet" || dy >= 0 ? -14 : 14

        const collapsedEl = collapsedRef.current
        const cloneHost = cloneHostRef.current
        const badgeHost = floatingBadgeHostRef.current
        if (!hasCustomCollapsed && cloneHost) {
          cloneHost.replaceChildren(createAnchorSnapshot(anchor))
        }
        const floatingBadges = badgeHost
          ? useInterruptedRect
            ? Array.from(badgeHost.children) as HTMLElement[]
            : mountFloatingBadges(anchor, badgeHost, startRect)
          : []

        if (backdropEl) gsap.set(backdropEl, { opacity: 0 })
        if (shadowCollapsed) {
          gsap.set(shadowCollapsed, {
            opacity: isTransparentAnchor || useInterruptedRect ? 0 : 1,
          })
        }
        if (shadowExpanded) gsap.set(shadowExpanded, { opacity: 0 })
        if (glassSurface) gsap.set(glassSurface, { opacity: 0 })

        gsap.set(frame, {
          x: startRect.left,
          y: startRect.top,
          width: startRect.width,
          height: startRect.height,
          maxHeight: "none",
          borderRadius: startRadius,
          opacity: startOpacity,
          scale: 1,
          force3D: true,
        })
        gsap.set(shell, { maxHeight: "none", overflow: "clip" })
        if (!isTransparentAnchor && !useInterruptedRect) {
          gsap.set(material, { backgroundColor: collapsedBg })
        }

        if (collapsedEl) {
          if (useInterruptedRect) {
            tl.to(
              collapsedEl,
              { opacity: 0, duration: 0.1, ease: "power2.out" },
              0
            )
          } else {
            applyCollapsedGeometry(collapsedEl, anchor, startRect, placement)
            gsap.set(collapsedEl, {
              opacity: 1,
              scale: 1,
              x: 0,
              y: 0,
            })
            tl.to(
              collapsedEl,
              {
                opacity: 0,
                scale: 0.93,
                y: dy >= 0 ? -4 : 4,
                duration: 0.13,
                ease: "power2.out",
                force3D: true,
              },
              0
            )
          }
        }

        if (floatingBadges.length > 0) {
          if (useInterruptedRect) {
            tl.to(
              floatingBadges,
              {
                opacity: 0,
                scale: 0.42,
                duration: 0.11,
                ease: "power2.out",
                force3D: true,
              },
              0
            )
          } else {
            gsap.set(floatingBadges, {
              opacity: 1,
              scale: 1,
              x: 0,
              y: 0,
              force3D: true,
            })
            tl.to(
              floatingBadges,
              {
                opacity: 0,
                scale: 0.42,
                y: dy >= 0 ? -3 : 3,
                duration: 0.16,
                ease: "power2.out",
                force3D: true,
              },
              0
            )
          }
        }

        gsap.set(content, {
          opacity: staggerItems.length > 0 ? 1 : 0,
          scale: isPopover ? 0.88 : 0.91,
          y: placement === "right-sheet" || dy >= 0 ? -10 : 10,
          transformOrigin: contentTransformOrigin,
          width: innerWidth,
        })

        if (startOpacity < 1) {
          tl.to(
            frame,
            { opacity: 1, duration: 0.16, ease: "power2.out" },
            0
          )
        }
        if (backdropEl) {
          tl.to(
            backdropEl,
            {
              opacity: 1,
              duration: 0.32,
              ease: "power2.out",
            },
            0
          )
        }

        if (shadowCollapsed && !isTransparentAnchor) {
          tl.to(
            shadowCollapsed,
            { opacity: 0, duration: 0.24, ease: "power2.out" },
            0
          )
        }
        if (shadowExpanded) {
          tl.to(
            shadowExpanded,
            { opacity: 1, duration: 0.38, ease: EASE_AURORA_EXPO },
            0.02
          )
        }
        if (glassSurface) {
          tl.to(
            glassSurface,
            { opacity: 1, duration: 0.3, ease: EASE_AURORA_EXPO },
            0
          )
        }

        tl.to(
          frame,
          {
            width: target.width,
            height: target.height,
            borderRadius: resolvedRadius,
            duration: isPopover ? 0.42 : 0.4,
            ease: EASE_AURORA_EXPO,
          },
          0
        )

        if (isPopover) {
          tl.to(
            frame,
            {
              x: target.left,
              duration: 0.42,
              ease: EASE_AURORA_EXPO,
              force3D: true,
            },
            0
          ).to(
            frame,
            {
              y: target.top,
              duration: 0.56,
              ease: EASE_FLUID_OPEN,
              force3D: true,
            },
            0
          )
        } else {
          const dx = target.left - startRect.left
          const dist = Math.hypot(dx, dy)
          const rawOvershootPx =
            placement === "right-sheet"
              ? 13
              : Math.min(18, Math.max(11, dist * 0.045))
          const ux = dist > 1 ? dx / dist : 0
          const uy = dist > 1 ? dy / dist : 1
          const vw = window.innerWidth
          const vh = window.innerHeight
          const maxSafeX =
            ux < -0.01
              ? Math.max(6, target.left - 6)
              : ux > 0.01
                ? Math.max(6, vw - target.left - target.width - 6)
                : rawOvershootPx
          const maxSafeY =
            uy < -0.01
              ? Math.max(6, target.top - 6)
              : uy > 0.01
                ? Math.max(6, vh - target.top - target.height - 6)
                : rawOvershootPx
          const overshootPx = Math.min(
            rawOvershootPx,
            Math.abs(ux) > 0.01 ? maxSafeX / Math.abs(ux) : rawOvershootPx,
            Math.abs(uy) > 0.01 ? maxSafeY / Math.abs(uy) : rawOvershootPx
          )
          const useScaleBreath = placement !== "right-sheet"
          const flight = { p: 0 }
          tl.to(
            flight,
            {
              p: 1,
              duration: 0.56,
              ease: "none",
              onUpdate: () => {
                const base = EASE_AURORA_EXPO(Math.min(1, flight.p / 0.65))
                const bounce = (EASE_FLUID_OPEN(flight.p) - base) / 0.15
                gsap.set(frame, {
                  x: startRect.left + dx * base + ux * overshootPx * bounce,
                  y: startRect.top + dy * base + uy * overshootPx * bounce,
                  scale: useScaleBreath ? 1 + 0.018 * bounce : 1,
                  force3D: true,
                })
              },
            },
            0
          )
        }

        if (!isTransparentAnchor) {
          tl.to(
            material,
            {
              backgroundColor: expandedBg,
              duration: 0.36,
              ease: EASE_AURORA_EXPO,
            },
            0
          )
        }

        if (fadeItems.length > 0) {
          gsap.set(fadeItems, { clearProps: "opacity" })
          tl.from(
            fadeItems,
            {
              opacity: 0,
              duration: 0.28,
              ease: "power2.out",
              clearProps: "opacity",
            },
            0.04
          )
        }

        if (staggerItems.length > 0) {
          tl.to(
            content,
            {
              scale: 1,
              y: 0,
              duration: 0.46,
              ease: EASE_AURORA_EXPO,
              force3D: true,
            },
            0.015
          ).fromTo(
            staggerItems,
            { opacity: 0, y: flowOffsetY },
            {
              opacity: 1,
              y: 0,
              duration: 0.46,
              stagger: 0.026,
              ease: "back.out(1.45)",
              force3D: true,
            },
            0.025
          )
        } else {
          tl.to(
            content,
            {
              opacity: 1,
              duration: 0.24,
              ease: "power2.out",
            },
            0.025
          ).to(
            content,
            {
              scale: 1,
              y: 0,
              duration: 0.42,
              ease: EASE_AURORA_EXPO,
              force3D: true,
            },
            0.015
          )
        }
      } else {
        floatingBadgeHostRef.current?.replaceChildren()
        if (backdropEl) gsap.set(backdropEl, { opacity: 0 })
        if (shadowCollapsed) gsap.set(shadowCollapsed, { opacity: 0 })
        if (shadowExpanded) gsap.set(shadowExpanded, { opacity: 0 })
        if (glassSurface) gsap.set(glassSurface, { opacity: 1 })
        gsap.set(frame, {
          x: Math.round(target.left),
          y: Math.round(target.top),
          width: target.width,
          height: target.height,
          maxHeight: "none",
          borderRadius: resolvedRadius,
          opacity: 0,
          scale: 0.94,
          force3D: true,
        })
        gsap.set(shell, { overflow: "clip" })
        gsap.set(content, {
          opacity: 0,
          scale: 0.96,
          y: 10,
          width: innerWidth,
        })

        if (backdropEl) {
          tl.to(backdropEl, { opacity: 1, duration: 0.28, ease: "power2.out" }, 0)
        }
        if (shadowExpanded) {
          tl.to(shadowExpanded, { opacity: 1, duration: 0.34, ease: "power2.out" }, 0)
        }
        tl.to(
          frame,
          {
            opacity: 1,
            scale: 1,
            duration: 0.4,
            ease: EASE_FLUID_OPEN,
            force3D: true,
          },
          0
        ).to(
          content,
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.32,
            ease: EASE_AURORA_INERTIA,
            force3D: true,
          },
          0.04
        )
      }
    } else {
      isClosingRef.current = true
      if (transition === "reveal" && !reduceMotion) {
        const tl = gsap.timeline({
          defaults: { duration: 0.12, ease: "power2.in" },
          onComplete: () => {
            isClosingRef.current = false
            setRendered(false)
            onClosedRef.current?.()
          },
        })
        tlRef.current = tl
        tl.to(frame, { opacity: 0, y: "-=4" }, 0)
        if (backdropEl) tl.to(backdropEl, { opacity: 0 }, 0)
        return
      }
      const prevAnchor = activeAnchorRef.current
      const retargeted = Boolean(anchorEl && anchorEl !== prevAnchor)
      if (retargeted) {
        const oldAnchor = prevAnchor
        activeAnchorRef.current = null
        anchorOriginalStyleRef.current = null
        if (oldAnchor) {
          gsap.killTweensOf(oldAnchor)
          window.setTimeout(() => {
            if (oldAnchor.isConnected) {
              gsap.to(oldAnchor, {
                opacity: 1,
                duration: 0.2,
                ease: "power2.out",
                onComplete: () => {
                  gsap.set(oldAnchor, {
                    clearProps: "opacity,pointerEvents,transform",
                  })
                },
              })
            }
          }, 160)
        }
      }
      const candidate = retargeted ? anchorEl : prevAnchor ?? anchorEl
      const anchor = isUsableAnchor(candidate) ? candidate : null

      if (reduceMotion) {
        floatingBadgeHostRef.current?.replaceChildren()
        restoreAnchor(true)
        tlRef.current = gsap.timeline({
          onComplete: () => {
            isClosingRef.current = false
            setRendered(false)
            onClosedRef.current?.()
          },
        })
        tlRef.current.to({}, { duration: 0.001 })
        return
      }

      const currentRect = frame.getBoundingClientRect()
      const currentContentWidth = content.getBoundingClientRect().width
      const staggerItems = Array.from(
        content.querySelectorAll<HTMLElement>("[data-morph-stagger]")
      )
      gsap.set(frame, {
        x: currentRect.left,
        y: currentRect.top,
        width: currentRect.width,
        height: currentRect.height,
        maxHeight: "none",
        scale: 1,
        force3D: true,
      })
      gsap.set(shell, { maxHeight: "none", overflow: "clip" })
      gsap.set(content, {
        width:
          currentContentWidth > 1
            ? currentContentWidth
            : Math.max(1, currentRect.width - 2),
      })

      const tl = gsap.timeline({
        onComplete: () => {
          isClosingRef.current = false
          floatingBadgeHostRef.current?.replaceChildren()
          restoreAnchor(true)
          if (retargeted && anchor) {
            gsap.set(anchor, { clearProps: "transform" })
          }
          setRendered(false)
          onClosedRef.current?.()
        },
      })
      tlRef.current = tl

      if (anchor) {
        const endRect = resolveCollapsedRectRef.current
          ? resolveCollapsedRectRef.current(anchor)
          : anchor.getBoundingClientRect()
        const computedRadius =
          parseFloat(window.getComputedStyle(anchor).borderRadius) || 18
        const endRadius = Math.min(
          computedRadius,
          Math.min(endRect.width, endRect.height) / 2
        )
        const collapsedEl = collapsedRef.current
        const dy = endRect.top - currentRect.top
        const tuckOffsetY =
          placement === "right-sheet" || dy <= 0 ? -10 : 10

        if (staggerItems.length > 0) {
          tl.to(
            staggerItems,
            {
              opacity: 0,
              y: tuckOffsetY,
              duration: 0.13,
              stagger: { each: 0.012, from: "end" },
              ease: "power2.in",
              force3D: true,
            },
            0
          ).to(
            content,
            {
              opacity: 0,
              scale: isPopover ? 0.88 : 0.91,
              y: dy <= 0 ? -6 : 6,
              transformOrigin: contentTransformOrigin,
              duration: 0.17,
              ease: "power2.in",
              force3D: true,
            },
            0.02
          )
        } else {
          tl.to(
            content,
            {
              opacity: 0,
              scale: isPopover ? 0.88 : 0.91,
              y: tuckOffsetY,
              transformOrigin: contentTransformOrigin,
              duration: 0.15,
              ease: "power2.in",
              force3D: true,
            },
            0
          )
        }

        if (backdropEl) {
          tl.to(
            backdropEl,
            { opacity: 0, duration: 0.26, ease: "power2.out" },
            0.02
          )
        }
        if (shadowExpanded) {
          tl.to(
            shadowExpanded,
            { opacity: 0, duration: 0.26, ease: "power2.out" },
            0.02
          )
        }
        if (shadowCollapsed && !isTransparentAnchor && !retargeted) {
          tl.to(
            shadowCollapsed,
            { opacity: 1, duration: 0.28, ease: "power2.out" },
            0.08
          )
        }

        if (isPopover && !retargeted) {
          if (!hasCustomCollapsed && cloneHostRef.current) {
            cloneHostRef.current.replaceChildren(createAnchorSnapshot(anchor))
          }
          const badgeHost = floatingBadgeHostRef.current
          const floatingBadges = badgeHost
            ? mountFloatingBadges(anchor, badgeHost, endRect)
            : []
          tl.to(
            frame,
            {
              x: endRect.left,
              width: endRect.width,
              height: endRect.height,
              borderRadius: endRadius,
              duration: 0.38,
              ease: EASE_ISLAND_SUCTION,
              force3D: true,
            },
            0.02
          ).to(
            frame,
            {
              y: endRect.top,
              duration: 0.52,
              ease: EASE_DOCK_LATCH,
              force3D: true,
            },
            0.02
          )

          if (glassSurface) {
            tl.to(
              glassSurface,
              {
                opacity: 0,
                duration: 0.28,
                ease: EASE_ISLAND_SUCTION,
              },
              0.02
            )
          } else {
            tl.to(
              material,
              {
                backgroundColor: collapsedBg,
                duration: 0.36,
                ease: EASE_ISLAND_SUCTION,
              },
              0.02
            )
          }

          if (collapsedEl) {
            applyCollapsedGeometry(collapsedEl, anchor, endRect, placement)
            tl.fromTo(
              collapsedEl,
              { opacity: 0, scale: 0.93, y: 6 },
              {
                opacity: 1,
                scale: 1,
                y: 0,
                duration: 0.34,
                ease: "back.out(1.55)",
                force3D: true,
              },
              0.12
            )
          }

          if (floatingBadges.length > 0) {
            tl.fromTo(
              floatingBadges,
              { opacity: 0, scale: 0.35, y: 4 },
              {
                opacity: 1,
                scale: 1,
                y: 0,
                duration: 0.3,
                ease: "back.out(2.0)",
                force3D: true,
              },
              0.24
            )
          }
        } else if (retargeted) {
          floatingBadgeHostRef.current?.replaceChildren()
          if (cloneHostRef.current) {
            cloneHostRef.current.replaceChildren()
          }
          tl.to(
            frame,
            {
              x: endRect.left,
              y: endRect.top,
              width: endRect.width,
              height: endRect.height,
              borderRadius: endRadius,
              duration: 0.34,
              ease: EASE_ISLAND_SUCTION,
              force3D: true,
            },
            0.02
          )
            .to(
              material,
              {
                backgroundColor: collapsedBg,
                duration: 0.32,
                ease: EASE_ISLAND_SUCTION,
              },
              0.02
            )
            .to(
              frame,
              { opacity: 0, duration: 0.09, ease: "power1.out" },
              0.29
            )
            .fromTo(
              anchor,
              { scale: 0.92 },
              {
                scale: 1,
                duration: 0.36,
                ease: "elastic.out(1.05, 0.52)",
                clearProps: "transform",
              },
              0.29
            )
        } else {
          if (!hasCustomCollapsed && cloneHostRef.current) {
            cloneHostRef.current.replaceChildren(createAnchorSnapshot(anchor))
          }
          const badgeHost = floatingBadgeHostRef.current
          const floatingBadges = badgeHost
            ? mountFloatingBadges(anchor, badgeHost, endRect)
            : []
          const dx = endRect.left - currentRect.left
          const dist = Math.hypot(dx, dy)
          const overshootPx = Math.min(11, Math.max(8, dist * 0.03))
          const ux = dist > 1 ? dx / dist : 0
          const uy = dist > 1 ? dy / dist : -1
          const flight = { p: 0 }

          tl.to(
            frame,
            {
              width: endRect.width,
              height: endRect.height,
              borderRadius: endRadius,
              duration: 0.36,
              ease: EASE_ISLAND_SUCTION,
            },
            0.02
          ).to(
            flight,
            {
              p: 1,
              duration: 0.52,
              ease: "none",
              onUpdate: () => {
                const base = EASE_ISLAND_SUCTION(Math.min(1, flight.p / 0.72))
                const bounce = (EASE_DOCK_LATCH(flight.p) - base) / 0.15
                gsap.set(frame, {
                  x: currentRect.left + dx * base + ux * overshootPx * bounce,
                  y: currentRect.top + dy * base + uy * overshootPx * bounce,
                  force3D: true,
                })
              },
            },
            0.02
          )

          if (glassSurface) {
            tl.to(
              glassSurface,
              {
                opacity: 0,
                duration: 0.28,
                ease: EASE_ISLAND_SUCTION,
              },
              0.02
            )
          } else {
            tl.to(
              material,
              {
                backgroundColor: collapsedBg,
                duration: 0.36,
                ease: EASE_ISLAND_SUCTION,
              },
              0.02
            )
          }

          if (collapsedEl) {
            applyCollapsedGeometry(collapsedEl, anchor, endRect, placement)
            tl.fromTo(
              collapsedEl,
              { opacity: 0, scale: 0.93, x: -ux * 6, y: -uy * 6 },
              {
                opacity: 1,
                scale: 1,
                x: 0,
                y: 0,
                duration: 0.34,
                ease: "back.out(1.55)",
                force3D: true,
              },
              0.12
            )
          }

          if (floatingBadges.length > 0) {
            tl.fromTo(
              floatingBadges,
              { opacity: 0, scale: 0.35, x: -ux * 3, y: -uy * 3 },
              {
                opacity: 1,
                scale: 1,
                x: 0,
                y: 0,
                duration: 0.3,
                ease: "back.out(2.0)",
                force3D: true,
              },
              0.24
            )
          }
        }
      } else {
        floatingBadgeHostRef.current?.replaceChildren()
        tl.to(
          content,
          {
            opacity: 0,
            y: -6,
            duration: 0.13,
            ease: "power2.in",
            force3D: true,
          },
          0
        )
          .to(
            frame,
            {
              opacity: 0,
              scale: 0.94,
              duration: 0.2,
              ease: "power2.in",
              force3D: true,
            },
            0.02
          )
        if (backdropEl) {
          tl.to(
            backdropEl,
            { opacity: 0, duration: 0.2, ease: "power2.out" },
            0.02
          )
        }
      }
    }
  }, [
    open,
    rendered,
    anchorEl,
    computeTargetRect,
    placement,
    fixedHeight,
    isPopover,
    hasCustomCollapsed,
    isTransparentAnchor,
    transition,
    contentTransformOrigin,
    resolvedRadius,
    themeMode,
    hideAnchor,
    restoreAnchor,
  ])

  if (!rendered || typeof document === "undefined") return null

  const isDarkNow =
    themeMode !== undefined
      ? themeMode === "dark"
      : document.documentElement.classList.contains("dark")
  const liveVisuals = getShellVisuals(isDarkNow, isPopover)

  return createPortal(
    <div
      ref={rootRef}
      data-slot="morph-surface-root"
      inert={!open}
      style={{
        padding: "env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)",
      }}
      className={cn(
        "fixed inset-0 z-50",
        (!open || !hasBackdrop) && "pointer-events-none"
      )}
      role="presentation"
    >
      {hasBackdrop && (
        <div
          ref={backdropRef}
          data-slot="morph-surface-backdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              suppressNextClickOnAnchor(activeAnchorRef.current)
              onOpenChange(false)
            }
          }}
          className="fixed inset-0 glass-scrim bg-black/38 dark:bg-black/58"
        />
      )}
      <div
        ref={frameRef}
        role="dialog"
        tabIndex={-1}
        data-state={open ? "open" : "closed"}
        aria-modal={hasBackdrop || undefined}
        aria-label={ariaLabel}
        data-slot="morph-surface-shell"
        onKeyDownCapture={dismissOnEscape}
        className={cn(
          "pointer-events-auto fixed top-0 left-0 z-10 outline-none",
          !open && "pointer-events-none"
        )}
      >
        <div
          ref={shadowCollapsedRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{ boxShadow: liveVisuals.collapsed }}
        />
        <div
          ref={shadowExpandedRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0"
          style={{ boxShadow: liveVisuals.expanded }}
        />
        {/* Keep the filter outside the scrolling / transformed content. WebKit
            can sample through this layer throughout the morph and while scrolling. */}
        <div
          ref={glassSurfaceRef}
          data-slot="morph-surface-material"
          aria-hidden="true"
          className={cn(
            "glass-material-panel pointer-events-none absolute inset-0 rounded-[inherit] border border-[var(--glass-border-outer)]",
            isTransparentAnchor && "opacity-0"
          )}
        >
          {isTransparentAnchor && (
            <span className="glass-rim-overlay pointer-events-none absolute -inset-px rounded-[inherit]" />
          )}
        </div>
        <div
          ref={shellRef}
          className={cn(
            "no-scrollbar relative size-full overflow-clip overscroll-contain rounded-[inherit] border border-transparent text-popover-foreground",
            shellClassName
          )}
        >
          <div
            ref={contentRef}
            className={cn("relative w-full", contentClassName)}
          >
            {children}
            {resolvedShowClose && (
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="关闭弹窗"
                className="absolute top-4 right-4 z-20 flex size-8 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <XIcon className="size-4" />
              </button>
            )}
          </div>
          <div
            ref={collapsedRef}
            aria-hidden="true"
            inert
            className={cn(
              "pointer-events-none absolute flex items-center",
              placement === "anchor-end"
                ? "top-0 right-0"
                : placement === "anchor-start"
                  ? "top-0 left-0"
                  : "inset-0 m-auto",
              collapsedClassName
            )}
          >
            {collapsedContent ? (
              collapsedContent
            ) : (
              <div ref={cloneHostRef} className="flex size-full" />
            )}
          </div>
        </div>
        {!isTransparentAnchor && (
          <span
            aria-hidden="true"
            className="glass-rim-overlay pointer-events-none absolute inset-0 z-20 rounded-[inherit]"
          />
        )}
        <div
          ref={floatingBadgeHostRef}
          aria-hidden="true"
          inert
          className="pointer-events-none absolute inset-0 z-30"
        />
      </div>
    </div>,
    document.body
  )
}
