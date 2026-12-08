import { GlassCloseButton } from "@/components/ui/glass-action-button"
import { TooltipScope } from "@/components/ui/tooltip"
import {
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { cn } from "cn"
import { releaseOpeningIntroAnchor } from "@/lib/openingIntro"
import {
  EASE_AURORA_EXPO,
  EASE_AURORA_INERTIA,
  EASE_DOCK_LATCH,
  EASE_FLUID_OPEN,
  EASE_ISLAND_SUCTION,
  gsap,
} from "@/lib/gsap"
import type { ThemeMode } from "@/types/startpage"
import { isTopMorph, ownsPopupTarget, useMorphFocus } from "./use-morph-focus"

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
  /** Defaults to a blurred backdrop for modals and no backdrop for popovers. Use `dim` for tint only. */
  backdrop?: boolean | "dim"
  /** Keep the toolbar available when opening this surface from another page control. */
  allowToolbarSwitch?: boolean
  /** Prepare fresh content in a detached portal while the browser is idle. */
  prepareWhileIdle?: boolean
  /** Vertical offset in px from anchor top for anchor-start / anchor-end placements (default 44). */
  offsetY?: number
  /** Preferred side for an anchored popover. */
  popoverSide?: "top" | "bottom"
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

function getPanelShadow(isDark: boolean, isPopover: boolean) {
  if (isPopover) {
    return isDark
      ? "0px 26px 60px -14px rgba(0, 0, 0, 0.68)"
      : "0px 24px 52px -16px rgba(15, 23, 42, 0.22)"
  }
  return isDark
    ? "0px 28px 70px -16px rgba(0, 0, 0, 0.72)"
    : "0px 26px 60px -18px rgba(15, 23, 42, 0.24)"
}

function isUsableAnchor(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || !el.isConnected) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function settledFrameY(target: { top: number; bottom?: number }) {
  if (target.bottom === undefined) return { y: Math.round(target.top), yPercent: 0 }
  // Keep the lower edge at the anchor even as the content changes height.
  return { y: target.bottom, yPercent: -100 }
}

function samplesBackdrop(el: HTMLElement) {
  const css = getComputedStyle(el)
  const filter = css.backdropFilter || css.getPropertyValue("-webkit-backdrop-filter")
  return Boolean(filter && filter !== "none")
}

function createAnchorSnapshot(
  anchor: HTMLElement,
  keepSurface = false
): HTMLElement {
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
  if (keepSurface && parseFloat(computed.borderRadius) > 0) {
    clone.style.borderRadius = "inherit"
  }

  clone.querySelectorAll<HTMLElement>("[id]").forEach((el) => {
    el.removeAttribute("id")
  })
  clone.querySelectorAll<HTMLElement>("[data-intro]").forEach((el) => {
    el.removeAttribute("data-intro")
  })

  if (!keepSurface) {
    stripSurface(clone)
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
      .forEach((overlay) => overlay.remove())
  }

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
  allowToolbarSwitch = false,
  prepareWhileIdle = false,
  offsetY = 44,
  popoverSide = "bottom",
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
  const hasBackdrop = (backdrop ?? !isPopover) !== false
  const toolbar =
    anchorEl?.closest<HTMLElement>("#startpage-toolbar") ??
    (allowToolbarSwitch && typeof document !== "undefined"
      ? document.getElementById("startpage-toolbar")
      : null)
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
  const [prepared, setPrepared] = useState(false)
  const [portalHost] = useState(() =>
    prepareWhileIdle && typeof document !== "undefined"
      ? document.createElement("div")
      : null
  )
  if (open && !rendered) {
    setRendered(true)
  }

  useEffect(() => {
    if (!portalHost || rendered || prepared) return
    const prepare = () => startTransition(() => setPrepared(true))
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(prepare)
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(prepare, 150)
    return () => window.clearTimeout(id)
  }, [portalHost, prepared, rendered])

  useLayoutEffect(() => {
    if (!portalHost || !rendered) return
    document.body.appendChild(portalHost)
    return () => portalHost.remove()
  }, [portalHost, rendered])

  const rootRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const glassRef = useRef<HTMLDivElement>(null)
  const shadowExpandedRef = useRef<HTMLDivElement>(null)
  const glassSurfaceRef = useRef<HTMLDivElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const collapsedRef = useRef<HTMLDivElement>(null)
  const cloneHostRef = useRef<HTMLDivElement>(null)
  const triggerFaceRef = useRef<HTMLDivElement>(null)
  const dockHitRef = useRef<HTMLDivElement>(null)
  const movingHitRef = useRef<HTMLDivElement>(null)
  const returnDestinationRef = useRef<HTMLElement | null>(null)
  const returnPress = useRef<{
    id: number
    x: number
    y: number
    finish?: () => void
  } | null>(null)
  const floatingBadgeHostRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const tlRef = useRef<gsap.core.Timeline | null>(null)
  const prevOpenRef = useRef(false)
  const isClosingRef = useRef(false)
  const onOpenChangeRef = useRef(onOpenChange)
  const activeAnchorRef = useRef<HTMLElement | null>(null)
  const anchorOriginalStyleRef = useRef<{
    opacity: string
    pointerEvents: string
    restingOpacity: number
  } | null>(null)
  const suppressAnchorClickCleanupRef = useRef<(() => void) | null>(null)
  const onClosedRef = useRef(onClosed)
  const resolveCollapsedRectRef = useRef(resolveCollapsedRect)

  const finishClose = useCallback(() => {
    isClosingRef.current = false
    setRendered(false)
    setPrepared(false)
    onClosedRef.current?.()
  }, [])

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
      restingOpacity: Number(getComputedStyle(el).opacity),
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

  const closeLayer = useCallback(
    (switching = false) => {
      if (switching) {
        suppressAnchorClickCleanupRef.current?.()
        const anchor = activeAnchorRef.current
        // The returning portal is inert once a sibling opens. Its real
        // toolbar button can still reverse the return from the current frame.
        if (anchor && toolbar?.contains(anchor)) {
          anchor.style.pointerEvents = anchorOriginalStyleRef.current?.pointerEvents ?? ""
        }
      }
      if (!isClosingRef.current) onOpenChangeRef.current(false)
    },
    [toolbar]
  )

  useMorphFocus(
    open,
    rendered,
    hasBackdrop,
    frameRef,
    anchorEl,
    toolbar,
    closeLayer
  )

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
      const toolbarClearance = toolbar
        ? toolbar.getBoundingClientRect().bottom + 8
        : 0

      if (placement === "right-sheet") {
        const w = Math.min(maxWidth, Math.max(1, vw - 24))
        const top = Math.max(originY + 12, toolbarClearance)
        const h = Math.max(1, originY + vh - top - 12)
        return {
          left: Math.round(originX + vw - w - 12),
          top: Math.round(top),
          width: Math.round(w),
          contentWidth: Math.round(w),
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
      const prevContentMaxHeight = contentEl.style.maxHeight
      const measureWithoutHeightLimit = isPopover && popoverSide === "top"
      if (frameEl) frameEl.style.width = `${w}px`
      contentEl.style.transform = "none"
      contentEl.style.width = "100%"
      // The previous viewport's height limit must not affect upward placement.
      if (measureWithoutHeightLimit) contentEl.style.maxHeight = "none"
      const measuredH = fixedHeight
        ? fixedHeight
        : Math.ceil(
            contentEl.offsetHeight ||
              contentEl.scrollHeight ||
              320
          ) + 2
      const contentWidth = fixedHeight ? w : contentEl.offsetWidth || w
      if (measureWithoutHeightLimit) contentEl.style.maxHeight = prevContentMaxHeight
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
        const topLimit = Math.max(originY + 16, toolbarClearance)
        const minHeight = Math.min(200, measuredH)
        if (popoverSide === "top") {
          const bottom = Math.floor(rect.top - 8)
          const maxHeight = bottom - Math.ceil(topLimit)
          if (maxHeight >= minHeight) {
            const height = Math.min(maxHeight, measuredH)
            return { left, top: bottom - height, bottom, width: w, contentWidth, height, maxHeight }
          }
        }
        // Allow short landscape viewports (and the on-screen keyboard) to
        // take space from the panel instead of hiding its bottom actions.
        const top = Math.round(
          Math.max(
            topLimit,
            Math.min(
              rect.top + offsetY,
              originY + vh - minHeight - 16
            )
          )
        )
        const maxH = Math.max(1, originY + vh - top - 16)
        const h = Math.min(maxH, measuredH)
        return {
          left,
          top,
          width: w,
          contentWidth,
          height: Math.round(h),
          maxHeight: Math.round(maxH),
        }
      }

      if (placement === "top-center") {
        const top = Math.round(
          Math.max(toolbarClearance, originY + Math.max(24, (vh * topVh) / 100))
        )
        const maxH = Math.max(1, originY + vh - top - 24)
        const h = Math.min(maxH, measuredH)
        return {
          left: Math.round(originX + (vw - w) / 2),
          top,
          width: w,
          contentWidth,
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
        contentWidth,
        height: Math.round(h),
        maxHeight: Math.round(maxH),
      }
    },
    [fixedHeight, isPopover, maxWidth, offsetY, placement, popoverSide, toolbar, topVh]
  )

  const dismissOnEscape = useCallback((event: KeyboardEvent | ReactKeyboardEvent) => {
    const frame = frameRef.current
    if (!open || !frame || !isTopMorph(frame) || event.key !== "Escape" || event.defaultPrevented) return
    const native = "nativeEvent" in event ? event.nativeEvent : event
    if (native.isComposing || native.keyCode === 229) return
    const menus = document.querySelectorAll('[data-slot="select-content"]')
    if (Array.from(menus).some((popup) => ownsPopupTarget(frame, popup))) return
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
      if (!target || !isTopMorph(frameRef.current)) return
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
        ...settledFrameY(target),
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
    const backdropEl = backdropRef.current
    const frame = frameRef.current
    const shadowExpanded = shadowExpandedRef.current
    const glass = glassRef.current
    const material = glassSurfaceRef.current
    const shell = shellRef.current
    const content = contentRef.current
    const triggerFace = triggerFaceRef.current
    if (!frame || !shell || !glass || !material || !content || !triggerFace) return
    // Fading a parent of a backdrop filter cuts off its access to the page.
    // Only fade the individual painted layers, never the moving frame.
    const layers = [material, shell, ...(shadowExpanded ? [shadowExpanded] : [])]

    const wasOpen = prevOpenRef.current
    if (open === wasOpen) return
    prevOpenRef.current = open

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    tlRef.current?.kill()

    if (open) {
      releaseOpeningIntroAnchor(anchorEl)
      const wasInterrupted = isClosingRef.current
      const liveRect = wasInterrupted ? frame.getBoundingClientRect() : null
      const liveComputed = wasInterrupted ? window.getComputedStyle(frame) : null
      const liveRadius = liveComputed
        ? parseFloat(liveComputed.borderRadius) || resolvedRadius
        : resolvedRadius

      isClosingRef.current = false
      returnPress.current = null
      returnDestinationRef.current = null
      if (dockHitRef.current) dockHitRef.current.hidden = true
      if (movingHitRef.current) movingHitRef.current.hidden = true
      frame.style.pointerEvents = ""
      restoreAnchor(true)
      const anchor = transition === "morph" && isUsableAnchor(anchorEl) ? anchorEl : null
      const target = computeTargetRect(content, anchor)
      const finalY = settledFrameY(target)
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
        triggerFace.replaceChildren()
        gsap.set(triggerFace, { opacity: 0 })
        floatingBadgeHostRef.current?.replaceChildren()
        const animate = !reduceMotion
        if (backdropEl && (!animate || !wasInterrupted))
          gsap.set(backdropEl, { opacity: animate ? 0 : 1 })
        if (collapsedRef.current) gsap.set(collapsedRef.current, { opacity: 0 })
        if (!animate || !wasInterrupted) {
          gsap.set(layers, { opacity: animate ? 0 : 1 })
          gsap.set(glass, { "--morph-optics": animate ? 0 : 1 })
        }
        gsap.set(frame, {
          x: Math.round(target.left),
          y: animate ? (liveRect?.top ?? target.top - 6) : finalY.y,
          yPercent: animate ? 0 : finalY.yPercent,
          width: target.width,
          height:
            placement === "right-sheet" || fixedHeight ? target.height : "auto",
          maxHeight: `${target.maxHeight}px`,
          borderRadius: resolvedRadius,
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
          tl.to(frame, { y: target.top }, 0)
            .to(layers, { opacity: 1 }, 0)
            .to(glass, { "--morph-optics": 1 }, 0)
          if (backdropEl) tl.to(backdropEl, { opacity: 1 }, 0)
        }
        return
      }

      const tl = gsap.timeline({
        onComplete: () => {
          if (placement === "right-sheet" || fixedHeight) {
            gsap.set(frame, {
              x: Math.round(target.left),
              ...finalY,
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
              ...finalY,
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
          gsap.set(content, { width: "100%" })
          floatingBadgeHostRef.current?.replaceChildren()
          triggerFace.replaceChildren()
        },
      })
      tlRef.current = tl

      const materialIn = { duration: 0.26, ease: EASE_AURORA_EXPO }
      if (wasInterrupted && triggerFace.firstChild) {
        tl.to(triggerFace, { opacity: 0, ...materialIn }, 0)
        tl.to(shell, { opacity: 1, duration: 0.13 }, 0)
      }

      if (anchor) {
        const useInterruptedRect =
          wasInterrupted &&
          liveRect !== null &&
          liveRect.width > 12 &&
          liveRect.height > 12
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

        if (!useInterruptedRect) {
          if (backdropEl) gsap.set(backdropEl, { opacity: 0 })
          if (shadowExpanded) gsap.set(shadowExpanded, { opacity: 0 })
          const sourceCss = getComputedStyle(anchor)
          // The actual button is hidden before the first paint. Its icon and
          // surface start together at the exact same location on this frame.
          gsap.set(glass, { "--morph-optics": samplesBackdrop(anchor) ? 1 : 0 })
          gsap.set(material, {
            opacity: isTransparentAnchor ? 0 : 1,
            "--morph-anchor-tint": sourceCss.backgroundColor,
            "--morph-anchor-mix": "100%",
          })
        }
        gsap.set(frame, {
          x: startRect.left,
          y: startRect.top,
          yPercent: 0,
          width: startRect.width,
          height: startRect.height,
          maxHeight: "none",
          borderRadius: startRadius,
          scale: 1,
          force3D: true,
        })
        gsap.set(shell, { maxHeight: "none", overflow: "clip" })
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
          width: target.contentWidth,
          transformOrigin: contentTransformOrigin,
        })
        if (!useInterruptedRect) {
          gsap.set(content, {
            opacity: staggerItems.length > 0 ? 1 : 0,
            scale: isPopover ? 0.88 : 0.91,
            y: placement === "right-sheet" || dy >= 0 ? -10 : 10,
          })
          if (staggerItems.length > 0) {
            gsap.set(staggerItems, { opacity: 0, y: flowOffsetY })
          }
        }

        tl.to(glass, { "--morph-optics": 1, duration: 0.1, ease: EASE_AURORA_EXPO }, 0)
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

        if (shadowExpanded) {
          tl.to(
            shadowExpanded,
            { opacity: 1, duration: 0.38, ease: EASE_AURORA_EXPO },
            0.02
          )
        }
        tl.to(
          material,
          { opacity: 1, "--morph-anchor-mix": "0%", ...materialIn },
          0
        )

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
          const base = (progress: number) =>
            EASE_AURORA_EXPO(Math.min(1, progress / 0.65))
          const bounce = (progress: number) =>
            (EASE_FLUID_OPEN(progress) - base(progress)) / 0.15
          const overshoot = dist > 1 ? overshootPx / dist : 0
          tl.to(
            frame,
            {
              x: target.left,
              y: target.top,
              duration: 0.56,
              ease: (progress: number) => base(progress) + overshoot * bounce(progress),
              force3D: true,
            },
            0
          )
          if (placement !== "right-sheet") {
            tl.to(frame, { scale: 1.018, duration: 0.56, ease: bounce, force3D: true }, 0)
          }
        }

        if (fadeItems.length > 0) {
          // Each decorative layer has its own resting opacity in CSS.
          const fromOpacity = useInterruptedRect
            ? fadeItems.map((el) => Number(getComputedStyle(el).opacity))
            : null
          gsap.set(fadeItems, { clearProps: "opacity" })
          tl.from(
            fadeItems,
            {
              opacity: fromOpacity ? (index: number) => fromOpacity[index] : 0,
              duration: 0.28,
              ease: "power2.out",
              clearProps: "opacity",
            },
            useInterruptedRect ? 0 : 0.04
          )
        }

        if (staggerItems.length > 0) {
          tl.to(
            content,
            {
              opacity: 1,
              scale: 1,
              y: 0,
              duration: 0.46,
              ease: EASE_AURORA_EXPO,
              force3D: true,
            },
            useInterruptedRect ? 0 : 0.015
          ).to(
            staggerItems,
            {
              opacity: 1,
              y: 0,
              duration: 0.46,
              stagger: 0.026,
              ease: "back.out(1.45)",
              force3D: true,
            },
            useInterruptedRect ? 0 : 0.025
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
        if (shadowExpanded) gsap.set(shadowExpanded, { opacity: 0 })
        gsap.set(material, { opacity: 0 })
        gsap.set(glass, { "--morph-optics": 0 })
        gsap.set(frame, {
          x: Math.round(target.left),
          y: Math.round(target.top),
          width: target.width,
          height: target.height,
          maxHeight: "none",
          borderRadius: resolvedRadius,
          scale: 0.94,
          force3D: true,
        })
        gsap.set(shell, { overflow: "clip" })
        gsap.set(content, {
          opacity: 0,
          scale: 0.96,
          y: 10,
          width: target.contentWidth,
        })

        if (backdropEl) {
          tl.to(backdropEl, { opacity: 1, duration: 0.28, ease: "power2.out" }, 0)
        }
        if (shadowExpanded) {
          tl.to(shadowExpanded, { opacity: 1, duration: 0.34, ease: "power2.out" }, 0)
        }
        tl.to(material, { opacity: 1, duration: 0.4, ease: EASE_FLUID_OPEN }, 0)
          .to(glass, { "--morph-optics": 1, duration: 0.4, ease: EASE_AURORA_EXPO }, 0)
        tl.to(
          frame,
          {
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
          onComplete: finishClose,
        })
        tlRef.current = tl
        tl.to(frame, { y: "-=4" }, 0)
          .to(layers, { opacity: 0 }, 0)
          .to(glass, { "--morph-optics": 0 }, 0)
        if (backdropEl) tl.to(backdropEl, { opacity: 0 }, 0)
        return
      }
      const prevAnchor = activeAnchorRef.current
      const retargeted = Boolean(anchorEl && anchorEl !== prevAnchor)
      const candidate = retargeted ? anchorEl : prevAnchor ?? anchorEl
      const anchor = isUsableAnchor(candidate) ? candidate : null

      if (reduceMotion) {
        floatingBadgeHostRef.current?.replaceChildren()
        restoreAnchor(true)
        tlRef.current = gsap.timeline({ onComplete: finishClose })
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
        yPercent: 0,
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

      const finishReturn = () => {
        floatingBadgeHostRef.current?.replaceChildren()
        restoreAnchor(true)
        if (retargeted && anchor) {
          gsap.set(anchor, { clearProps: "transform" })
        }
        finishClose()
      }
      const tl = gsap.timeline({
        onComplete: () => {
          // A press can start on the last spring frame and end after it.
          // Let the picture settle on time and keep its target until release.
          if (returnPress.current) returnPress.current.finish = finishReturn
          else finishReturn()
        },
      })
      tlRef.current = tl
      if (retargeted && prevAnchor?.isConnected) {
        // The source can survive a retarget. Keep its fade on the same timeline
        // so reopening or unmounting cannot leave a delayed write on the button.
        tl.to(
          prevAnchor,
          { opacity: anchorOriginalStyleRef.current?.restingOpacity ?? 1, duration: 0.2, ease: "power2.out" },
          0.16
        )
      }
      if (retargeted && anchor) {
        tl.eventCallback("onInterrupt", () => {
          gsap.set(anchor, { clearProps: "transform" })
        })
      }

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
        // The tint and rim can blend into the trigger skin while the live
        // backdrop stays on this same frame throughout the flight.
        if (!retargeted && !samplesBackdrop(anchor)) {
          // Embedded labels have no independent glass at rest. Remove the
          // last optical patch only once the surface is back at button size.
          tl.to(glass, { "--morph-optics": 0, duration: 0.1, ease: "sine.inOut" }, 0.34)
        } else if (!retargeted) {
          tl.to(glass, { "--morph-optics": 1, duration: 0.08 }, 0)
        }
        // Accept a new press at the resting destination immediately. A
        // compound pill can contain a separate action such as "Done".
        const hit = dockHitRef.current
        const moving = movingHitRef.current
        if (hit && moving) {
          const control =
            anchor.querySelector<HTMLElement>("[data-morph-trigger]") ?? anchor
          const rect =
            control === anchor ? endRect : control.getBoundingClientRect()
          Object.assign(hit.style, {
            left: `${rect.left}px`,
            top: `${rect.top}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          })
          hit.hidden = false
          if (retargeted) {
            returnDestinationRef.current = control
          } else {
            // Position relative to the moving frame, using the same alignment
            // as the collapsed face without expanding to the outgoing panel.
            applyCollapsedGeometry(moving, anchor, endRect, placement)
            if (control !== anchor) {
              const outer = anchor.getBoundingClientRect()
              moving.style.width = `${rect.width}px`
              moving.style.height = `${rect.height}px`
              moving.style.translate = `${rect.left - outer.left}px ${rect.top - outer.top}px`
            } else {
              moving.style.translate = ""
            }
            tl.call(() => {
              moving.hidden = false
            }, [], 0.12)
          }
        }
        // A borderless trigger already has its final appearance in the returning
        // label. Framed controls carry their own exact skin to the last spring frame.
        if (!retargeted && !isTransparentAnchor) {
          triggerFace.replaceChildren(createAnchorSnapshot(anchor, true))
          const blend = { duration: 0.16, ease: "sine.inOut" }
          tl.to(
            triggerFace,
            {
              ...blend,
              opacity: anchorOriginalStyleRef.current?.restingOpacity ?? 1,
            },
            0.23
          ).to([material, shell], { ...blend, opacity: 0 }, "<")
        } else {
          tl.to(
            material,
            { opacity: 0, duration: 0.22, ease: "sine.inOut" },
            isTransparentAnchor ? 0.1 : 0.15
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
              [material, shell],
              { opacity: 0, duration: 0.09, ease: "power1.out" },
              0.29
            )
            .to(glass, { "--morph-optics": 0, duration: 0.09, ease: "power1.out" }, 0.29)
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
        tl.to(layers, { opacity: 0, duration: 0.2, ease: "power2.in" }, 0.02)
          .to(glass, { "--morph-optics": 0, duration: 0.2, ease: "power2.in" }, 0.02)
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
    finishClose,
    hideAnchor,
    restoreAnchor,
  ])

  if ((!rendered && !prepared) || typeof document === "undefined") return null

  const cancelReturnPress = (event: ReactPointerEvent) => {
    const press = returnPress.current
    if (!press || press.id !== event.pointerId) return
    returnPress.current = null
    press.finish?.()
  }
  const returnHitProps = {
    hidden: true,
    "aria-hidden": true,
    "data-morph-ignore-outside": "",
    onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
      if (!event.isPrimary || event.button !== 0 || !isClosingRef.current) return
      returnPress.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      }
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
      const press = returnPress.current
      if (!press || press.id !== event.pointerId) return
      const target = document.elementFromPoint(event.clientX, event.clientY)
      // Capturing the pointer keeps a steady tap on a moving face. A drag
      // ending outside both button positions must still cancel the press.
      const inside =
        target === dockHitRef.current || target === movingHitRef.current
      const tap = Math.hypot(event.clientX - press.x, event.clientY - press.y) < 8
      const destination = returnDestinationRef.current
      if (
        (!inside && !tap) ||
        rootRef.current?.inert ||
        !(destination ?? activeAnchorRef.current)?.isConnected
      ) {
        cancelReturnPress(event)
        return
      }
      returnPress.current = null
      if (destination) {
        // Saving a bookmark can dock it at a different group tab. Activate
        // that tab and let the form's exit finish normally.
        destination.click()
        press.finish?.()
      } else {
        onOpenChange(true)
      }
    },
    onLostPointerCapture: cancelReturnPress,
    onPointerCancel: cancelReturnPress,
  }

  const isDarkNow =
    themeMode !== undefined
      ? themeMode === "dark"
      : document.documentElement.classList.contains("dark")

  return createPortal(
    <div
      ref={rootRef}
      data-slot="morph-surface-root"
      style={{
        padding: "env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)",
      }}
      className={cn(
        "fixed inset-0 z-50",
        (!open || !hasBackdrop) && "pointer-events-none"
      )}
      role="presentation"
    >
      <div
        {...returnHitProps}
        ref={dockHitRef}
        className="pointer-events-auto fixed z-20 cursor-pointer touch-manipulation"
      />
      {hasBackdrop && (
        <div
          ref={!toolbar || backdrop !== "dim" ? backdropRef : undefined}
          data-slot="morph-surface-backdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && isTopMorph(frameRef.current)) {
              suppressNextClickOnAnchor(activeAnchorRef.current)
              onOpenChange(false)
            }
          }}
          className={cn(
            "fixed inset-0",
            !toolbar && "bg-black/38 dark:bg-black/58",
            backdrop !== "dim" && "glass-scrim"
          )}
        />
      )}
      <div
        ref={frameRef}
        role="dialog"
        tabIndex={open ? -1 : undefined}
        data-state={open ? "open" : "closed"}
        aria-modal={(hasBackdrop && !toolbar) || undefined}
        aria-label={ariaLabel}
        data-slot="morph-surface-shell"
        onKeyDownCapture={dismissOnEscape}
        className={cn(
          "pointer-events-auto fixed top-0 left-0 z-10 outline-none",
          !open && "pointer-events-none"
        )}
      >
        <div
          ref={glassRef}
          data-slot="morph-surface-glass"
          aria-hidden="true"
          className="morph-surface-glass pointer-events-none absolute inset-0 rounded-[inherit]"
        />
        <div
          ref={shadowExpandedRef}
          data-slot="morph-surface-shadow"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0"
          style={{ boxShadow: getPanelShadow(isDarkNow, isPopover) }}
        />
        {/* Blend the two tints inside their own group so their alpha adds up.
            The backdrop filter stays outside and keeps sampling the page. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 isolate rounded-[inherit]"
        >
          <div
            ref={glassSurfaceRef}
            data-slot="morph-surface-material"
            className="morph-surface-material absolute inset-0 rounded-[inherit] border border-[var(--glass-border-outer)]"
          >
            <span className="glass-rim-overlay pointer-events-none absolute -inset-px rounded-[inherit]" />
          </div>
          <div
            ref={triggerFaceRef}
            data-slot="morph-surface-trigger-face"
            inert
            className="absolute inset-0 rounded-[inherit] opacity-0 mix-blend-plus-lighter"
          />
        </div>
        <div
          ref={shellRef}
          inert={!open}
          className={cn(
            "no-scrollbar relative size-full overflow-clip overscroll-contain rounded-[inherit] border border-transparent text-popover-foreground",
            shellClassName
          )}
        >
          <div
            ref={contentRef}
            className={cn("relative w-full", contentClassName)}
          >
            <TooltipScope visible={open}>{children}</TooltipScope>
            {resolvedShowClose && (
              <GlassCloseButton
                onClick={() => onOpenChange(false)}
                aria-label="关闭弹窗"
                className="absolute top-4 right-4 z-20"
              />
            )}
          </div>
          <div
            ref={collapsedRef}
            data-slot="morph-surface-collapsed"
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
        <div
          ref={floatingBadgeHostRef}
          aria-hidden="true"
          inert
          className="pointer-events-none absolute inset-0 z-30"
        />
        <div
          {...returnHitProps}
          ref={movingHitRef}
          className="pointer-events-auto absolute z-40 cursor-pointer touch-manipulation"
        />
      </div>
    </div>,
    portalHost ?? document.body
  )
}
