import { lazy, Suspense } from "react"
import { BackgroundPreview } from "./BackgroundPreview"
import type { BackgroundRendererProps } from "./types"

const Organic = lazy(() => import("./OrganicBackground"))
const Geometry = lazy(() => import("./GeometryBackground"))

export default function GalleryBackground(props: BackgroundRendererProps) {
  const { type } = props
  const Renderer =
    type === "grainient" ||
    type === "gradient-waves" ||
    type === "iridescence" ||
    type === "ghost-fibers"
      ? Organic
      : Geometry
  return (
    <Suspense
      key={type}
      fallback={<BackgroundPreview type={type} lightMode={props.lightMode} />}
    >
      <div className="absolute inset-0 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in">
        <Renderer {...props} />
      </div>
    </Suspense>
  )
}
