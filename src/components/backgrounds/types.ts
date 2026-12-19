import type { RefObject } from "react"
import type { AuroraIntensity, GalleryBackgroundType } from "@/types/startpage"

export interface BackgroundRendererProps {
  onReady?: () => void
  type: GalleryBackgroundType
  colors: string[]
  accentColor: string
  lightMode: boolean
  paused: boolean
  pointerStrength: number
  intensity: AuroraIntensity
  initialTime: number
  clockRef: RefObject<number>
}
