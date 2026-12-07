import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { cn } from "cn"
import {
  computeCustomBackgroundTransform,
  getLastCustomBackgroundTransitionAt,
} from "@/lib/customBackground"
import type {
  CustomBackgroundFit,
  CustomBackgroundSettings,
} from "@/types/startpage"

const FIT_TRANSITION = "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)"

interface CustomWallpaperLayerProps {
  imageDataUrl: string
  settings: CustomBackgroundSettings
  className?: string
  onReady?: () => void
}

export function CustomWallpaperLayer({
  imageDataUrl,
  settings,
  className,
  onReady,
}: CustomWallpaperLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [boxSize, setBoxSize] = useState<{
    width: number
    height: number
  } | null>(null)
  const [decoded, setDecoded] = useState<{
    src: string
    width: number
    height: number
  } | null>(null)
  const announcedSrc = useRef<string | null>(null)

  const prevFitRef = useRef<CustomBackgroundFit>(settings.fit)
  const prevSrcRef = useRef<string>(imageDataUrl)
  const prevBoxRef = useRef<{ width: number; height: number } | null>(null)
  const prevTransformKeyRef = useRef<string | null>(null)
  const hasPaintedTransformRef = useRef(false)
  const transitionTimerRef = useRef<number | null>(null)

  const imageReady = decoded?.src === imageDataUrl
  const naturalWidth = imageReady ? decoded.width : (settings.naturalWidth ?? 0)
  const naturalHeight = imageReady
    ? decoded.height
    : (settings.naturalHeight ?? 0)

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return

    const measure = () => {
      const width = el.clientWidth
      const height = el.clientHeight
      if (width > 0 && height > 0) {
        setBoxSize((prev) =>
          prev && prev.width === width && prev.height === height
            ? prev
            : { width, height }
        )
      }
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const img = imgRef.current
    if (!img) return
    let cancelled = false
    const loaded = async () => {
      // Decode the element that will actually be shown. A CSS background or
      // detached probe can become visible a frame before the fitted image.
      try {
        await img.decode()
      } catch {
        // Some image formats can fire load even when decode is unsupported.
        if (!img.complete || !img.naturalWidth) return
      }
      if (cancelled || !img.naturalWidth || !img.naturalHeight) return
      setDecoded({
        src: imageDataUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
      })
    }
    if (img.complete && img.naturalWidth) void loaded()
    else img.addEventListener("load", loaded, { once: true })
    return () => {
      cancelled = true
      img.removeEventListener("load", loaded)
    }
  }, [imageDataUrl])

  const transform =
    boxSize && naturalWidth > 0 && naturalHeight > 0
      ? computeCustomBackgroundTransform(
          boxSize.width,
          boxSize.height,
          naturalWidth,
          naturalHeight,
          settings
        )
      : null

  useLayoutEffect(() => {
    const imgEl = imgRef.current
    if (!imgEl || !transform || !boxSize) {
      hasPaintedTransformRef.current = false
      prevTransformKeyRef.current = null
      return
    }

    const transformKey = `${transform.baseWidth.toFixed(2)}|${transform.baseHeight.toFixed(2)}|${transform.tx.toFixed(2)}|${transform.ty.toFixed(2)}|${transform.sx.toFixed(5)}|${transform.sy.toFixed(5)}`
    const srcChanged = prevSrcRef.current !== imageDataUrl
    if (!srcChanged && prevTransformKeyRef.current === transformKey) {
      return
    }

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    const fitChanged = prevFitRef.current !== settings.fit
    const boxChanged =
      !prevBoxRef.current ||
      prevBoxRef.current.width !== boxSize.width ||
      prevBoxRef.current.height !== boxSize.height
    const smoothHintActive =
      typeof performance !== "undefined" &&
      performance.now() - getLastCustomBackgroundTransitionAt() < 120

    const shouldAnimate =
      !reduceMotion &&
      hasPaintedTransformRef.current &&
      !srcChanged &&
      !boxChanged &&
      (fitChanged || smoothHintActive)

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current)
      transitionTimerRef.current = null
    }

    imgEl.style.transition = shouldAnimate ? FIT_TRANSITION : "none"
    imgEl.style.width = `${transform.baseWidth}px`
    imgEl.style.height = `${transform.baseHeight}px`
    imgEl.style.transform = `translate3d(${transform.tx}px, ${transform.ty}px, 0) scale(${transform.sx}, ${transform.sy})`

    if (shouldAnimate) {
      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null
        if (imgRef.current) {
          imgRef.current.style.transition = "none"
        }
      }, 450)
    }

    prevFitRef.current = settings.fit
    prevSrcRef.current = imageDataUrl
    prevBoxRef.current = boxSize
    prevTransformKeyRef.current = transformKey
    hasPaintedTransformRef.current = true
  }, [boxSize, imageDataUrl, settings.fit, transform])

  useLayoutEffect(() => {
    if (!imageReady) {
      announcedSrc.current = null
      return
    }
    if (transform && onReady && announcedSrc.current !== imageDataUrl) {
      announcedSrc.current = imageDataUrl
      onReady()
    }
  }, [imageDataUrl, imageReady, onReady, transform])

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current)
      }
    }
  }, [])

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    >
      <img
        ref={imgRef}
        src={imageDataUrl}
        alt=""
        draggable={false}
        decoding="async"
        style={{ visibility: imageReady && transform ? "visible" : "hidden" }}
        className="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left select-none"
      />
    </div>
  )
}
