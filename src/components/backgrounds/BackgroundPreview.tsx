import type { GalleryBackgroundType } from "@/types/startpage"

/** The same still shown by the picker, used while a renderer is unavailable. */
export function BackgroundPreview({
  type,
  lightMode,
}: {
  type: GalleryBackgroundType
  lightMode: boolean
}) {
  const theme = lightMode ? "light" : "dark"
  return (
    <img
      alt=""
      aria-hidden="true"
      draggable={false}
      className="pointer-events-none absolute inset-0 size-full object-cover"
      src={`${import.meta.env.BASE_URL}background-previews/${theme}/${type}.webp`}
    />
  )
}
