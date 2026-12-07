import { useEffect, useRef, useState } from "react"
import type { BackgroundType } from "@/types/startpage"

/** A permanent still for unsupported renderers, never a loading placeholder. */
export function BackgroundPreview({
  type,
  lightMode,
  onReady,
}: {
  type: Exclude<BackgroundType, "custom-image">
  lightMode: boolean
  onReady?: () => void
}) {
  const image = useRef<HTMLImageElement>(null)
  const theme = lightMode ? "light" : "dark"
  const src = `${import.meta.env.BASE_URL}background-previews/${theme}/${type}.webp`
  const [failed, setFailed] = useState("")
  useEffect(() => {
    if (failed === src) {
      onReady?.()
      return
    }
    let active = true
    image.current?.decode().then(
      () => {
        if (active) onReady?.()
      },
      () => {
        if (active) setFailed(src)
      }
    )
    return () => {
      active = false
    }
  }, [failed, src, onReady])

  if (failed === src) {
    return <div aria-hidden="true" className="absolute inset-0 bg-background" />
  }
  return (
    <img
      ref={image}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="pointer-events-none absolute inset-0 size-full object-cover"
      src={src}
    />
  )
}
