import { lazy, Suspense } from "react"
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
    <Suspense key={type} fallback={null}>
      <Renderer {...props} />
    </Suspense>
  )
}
