import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { cn } from "cn"
import {
  computeCustomBackgroundTransform,
  getCustomBackgroundLayerStyle,
  getLastCustomBackgroundTransitionAt,
} from "@/lib/customBackground"
import type { CustomBackgroundFit, CustomBackgroundSettings } from "@/types/startpage"

const FIT_TRANSITION = "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)"

interface CustomWallpaperLayerProps {
  imageDataUrl: string
  settings: CustomBackgroundSettings
  className?: string
}

export function CustomWallpaperLayer({
  imageDataUrl,
  settings,
  className,
}: CustomWallpaperLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [boxSize, setBoxSize] = useState<{ width: number; height: number } | null>(
    null
  )
  const [probedSize, setProbedSize] = useState<{
    src: string
    width: number
    height: number
  } | null>(null)

  const prevFitRef = useRef<CustomBackgroundFit>(settings.fit)
  const prevSrcRef = useRef<string>(imageDataUrl)
  const prevBoxRef = useRef<{ width: number; height: number } | null>(null)
  const prevTransformKeyRef = useRef<string | null>(null)
  const hasPaintedTransformRef = useRef(false)
  const transitionTimerRef = useRef<number | null>(null)

  const naturalWidth =
    settings.naturalWidth && settings.naturalWidth > 0
      ? settings.naturalWidth
      : probedSize?.src === imageDataUrl
        ? probedSize.width
        : 0
  const naturalHeight =
    settings.naturalHeight && settings.naturalHeight > 0
      ? settings.naturalHeight
      : probedSize?.src === imageDataUrl
        ? probedSize.height
        : 0

  useEffect(() => {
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
    if (
      settings.naturalWidth &&
      settings.naturalWidth > 0 &&
      settings.naturalHeight &&
      settings.naturalHeight > 0
    ) {
      return
    }
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      const width = img.naturalWidth || img.width
      const height = img.naturalHeight || img.height
      if (width > 0 && height > 0) {
        setProbedSize({ src: imageDataUrl, width, height })
      }
    }
    img.src = imageDataUrl
    return () => {
      cancelled = true
    }
  }, [imageDataUrl, settings.naturalWidth, settings.naturalHeight])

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

    const transformKey = `${imageDataUrl}|${transform.baseWidth.toFixed(2)}|${transform.baseHeight.toFixed(2)}|${transform.tx.toFixed(2)}|${transform.ty.toFixed(2)}|${transform.sx.toFixed(5)}|${transform.sy.toFixed(5)}`
    if (prevTransformKeyRef.current === transformKey) {
      return
    }

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    const fitChanged = prevFitRef.current !== settings.fit
    const srcChanged = prevSrcRef.current !== imageDataUrl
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
      {transform ? (
        <img
          ref={imgRef}
          src={imageDataUrl}
          alt=""
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left will-change-transform select-none"
        />
      ) : (
        <div
          className="pointer-events-none absolute inset-0"
          style={getCustomBackgroundLayerStyle(imageDataUrl, settings)}
        />
      )}
    </div>
  )
}
