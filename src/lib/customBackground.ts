import type { CSSProperties } from "react"
import type {
  CustomBackgroundFit,
  CustomBackgroundSettings,
} from "@/types/startpage"

export const CUSTOM_BG_STORAGE_KEY = "onll:custom-bg-image:v1"

/** Maximum raw input file size accepted before compression (8 MB) */
export const MAX_CUSTOM_BG_INPUT_BYTES = 8 * 1024 * 1024

/** Maximum stored Data URL length in localStorage (~2.5 MB) */
export const MAX_CUSTOM_BG_DATA_URL_BYTES = Math.round(2.5 * 1024 * 1024)

/** Direct pass-through threshold when image is already compact (~1.75 MB binary -> ~2.33 MB Data URL) */
const DIRECT_PASSTHROUGH_BYTES = Math.round(1.75 * 1024 * 1024)

const MAX_DIMENSION = 2560

export const DEFAULT_CUSTOM_BACKGROUND: CustomBackgroundSettings = {
  fit: "cover",
  posX: 50,
  posY: 50,
  scale: 100,
  blur: 0,
  overlay: 28,
}

const VALID_FITS = new Set<CustomBackgroundFit>([
  "cover",
  "contain",
  "fit-width",
  "fit-height",
  "fill",
])

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

export function normalizeCustomBackground(
  raw?: Partial<CustomBackgroundSettings>
): CustomBackgroundSettings {
  const fit: CustomBackgroundFit =
    raw?.fit && VALID_FITS.has(raw.fit)
      ? raw.fit
      : DEFAULT_CUSTOM_BACKGROUND.fit
  return {
    fit,
    posX: Math.round(clamp(raw?.posX ?? DEFAULT_CUSTOM_BACKGROUND.posX, 0, 100)),
    posY: Math.round(clamp(raw?.posY ?? DEFAULT_CUSTOM_BACKGROUND.posY, 0, 100)),
    scale: Math.round(
      clamp(raw?.scale ?? DEFAULT_CUSTOM_BACKGROUND.scale, 100, 220)
    ),
    blur: Math.round(clamp(raw?.blur ?? DEFAULT_CUSTOM_BACKGROUND.blur, 0, 24)),
    overlay: Math.round(
      clamp(raw?.overlay ?? DEFAULT_CUSTOM_BACKGROUND.overlay, 0, 80)
    ),
    fileName: raw?.fileName,
    sizeBytes: raw?.sizeBytes,
    naturalWidth: raw?.naturalWidth,
    naturalHeight: raw?.naturalHeight,
  }
}

export interface CustomBackgroundTransform {
  baseWidth: number
  baseHeight: number
  tx: number
  ty: number
  sx: number
  sy: number
}

let lastCustomBgSmoothTransitionAt = 0

export function triggerCustomBackgroundTransition() {
  if (typeof performance !== "undefined") {
    lastCustomBgSmoothTransitionAt = performance.now()
  }
}

export function getLastCustomBackgroundTransitionAt(): number {
  return lastCustomBgSmoothTransitionAt
}

export function computeCustomBackgroundTransform(
  containerWidth: number,
  containerHeight: number,
  naturalWidth: number,
  naturalHeight: number,
  settings: CustomBackgroundSettings
): CustomBackgroundTransform | null {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return null
  }

  const containerRatio = containerWidth / containerHeight
  const imageRatio = naturalWidth / naturalHeight

  // Cover box is always >= target box across all 5 fit modes, so base texture is never upscaled at 100% zoom
  const baseWidth =
    imageRatio > containerRatio ? containerHeight * imageRatio : containerWidth
  const baseHeight =
    imageRatio > containerRatio ? containerHeight : containerWidth / imageRatio

  let targetWidth = baseWidth
  let targetHeight = baseHeight

  if (settings.fit === "contain") {
    if (imageRatio > containerRatio) {
      targetWidth = containerWidth
      targetHeight = containerWidth / imageRatio
    } else {
      targetWidth = containerHeight * imageRatio
      targetHeight = containerHeight
    }
  } else if (settings.fit === "fit-width") {
    targetWidth = containerWidth
    targetHeight = containerWidth / imageRatio
  } else if (settings.fit === "fit-height") {
    targetWidth = containerHeight * imageRatio
    targetHeight = containerHeight
  } else if (settings.fit === "fill") {
    targetWidth = containerWidth
    targetHeight = containerHeight
  }

  const zoom = settings.scale / 100
  const posX = settings.fit === "fill" ? 50 : settings.posX
  const posY = settings.fit === "fill" ? 50 : settings.posY

  const finalWidth = targetWidth * zoom
  const finalHeight = targetHeight * zoom

  return {
    baseWidth,
    baseHeight,
    tx: (containerWidth - finalWidth) * (posX / 100),
    ty: (containerHeight - finalHeight) * (posY / 100),
    sx: finalWidth / baseWidth,
    sy: finalHeight / baseHeight,
  }
}

export function getCustomBackgroundLayerStyle(
  imageDataUrl: string,
  settings: CustomBackgroundSettings
): CSSProperties {
  const backgroundSize =
    settings.fit === "contain"
      ? "contain"
      : settings.fit === "fit-width"
        ? "100% auto"
        : settings.fit === "fit-height"
          ? "auto 100%"
          : settings.fit === "fill"
            ? "100% 100%"
            : "cover"

  const posX = settings.fit === "fill" ? 50 : settings.posX
  const posY = settings.fit === "fill" ? 50 : settings.posY

  return {
    backgroundImage: `url("${imageDataUrl}")`,
    backgroundRepeat: "no-repeat",
    backgroundSize,
    backgroundPosition: `${posX}% ${posY}%`,
    transformOrigin: `${posX}% ${posY}%`,
    transform:
      settings.scale !== 100 ? `scale(${settings.scale / 100})` : undefined,
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB"
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function loadCustomBackgroundImage(): string | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(CUSTOM_BG_STORAGE_KEY)
    return raw && raw.startsWith("data:image/") ? raw : null
  } catch {
    return null
  }
}

export function saveCustomBackgroundImage(
  dataUrl: string | null
): { ok: true } | { ok: false; error: string } {
  if (typeof window === "undefined") return { ok: true }
  try {
    if (!dataUrl) {
      window.localStorage.removeItem(CUSTOM_BG_STORAGE_KEY)
      return { ok: true }
    }
    if (dataUrl.length > MAX_CUSTOM_BG_DATA_URL_BYTES) {
      return {
        ok: false,
        error: `图片编码后超出本地存储上限（${formatBytes(MAX_CUSTOM_BG_DATA_URL_BYTES)}），请换用更小的图片`,
      }
    }
    window.localStorage.setItem(CUSTOM_BG_STORAGE_KEY, dataUrl)
    return { ok: true }
  } catch {
    return {
      ok: false,
      error: "浏览器本地存储空间不足，请尝试上传体积更小的图片",
    }
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("读取图片文件失败"))
    reader.readAsDataURL(file)
  })
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("无法解析该图片格式"))
    img.src = src
  })
}

export interface ProcessedCustomBackground {
  dataUrl: string
  width: number
  height: number
  sizeBytes: number
  compressed: boolean
}

export async function processCustomBackgroundFile(
  file: File
): Promise<ProcessedCustomBackground> {
  if (!file.type.startsWith("image/")) {
    throw new Error("请选择图片文件（支持 JPG、PNG、WebP、GIF）")
  }
  if (file.size > MAX_CUSTOM_BG_INPUT_BYTES) {
    throw new Error(
      `原始图片过大（上限 ${formatBytes(MAX_CUSTOM_BG_INPUT_BYTES)}），请压缩后再试`
    )
  }

  const rawDataUrl = await readFileAsDataUrl(file)
  const img = await loadImageElement(rawDataUrl)
  const width = img.naturalWidth || img.width
  const height = img.naturalHeight || img.height

  // Preserve animated GIFs directly if within localStorage budget
  if (file.type === "image/gif") {
    if (rawDataUrl.length <= MAX_CUSTOM_BG_DATA_URL_BYTES) {
      return {
        dataUrl: rawDataUrl,
        width,
        height,
        sizeBytes: rawDataUrl.length,
        compressed: false,
      }
    }
    throw new Error(
      `GIF 动图超出本地存储上限（${formatBytes(MAX_CUSTOM_BG_DATA_URL_BYTES)}），请选择体积更小的 GIF`
    )
  }

  // Pass through directly if already compact and reasonably sized
  if (
    file.size <= DIRECT_PASSTHROUGH_BYTES &&
    rawDataUrl.length <= MAX_CUSTOM_BG_DATA_URL_BYTES &&
    Math.max(width, height) <= MAX_DIMENSION
  ) {
    return {
      dataUrl: rawDataUrl,
      width,
      height,
      sizeBytes: rawDataUrl.length,
      compressed: false,
    }
  }

  // Downscale and compress gracefully so high-res wallpapers fit within 2.5 MB localStorage budget
  const attempts: { maxDim: number; quality: number; mime: string }[] = [
    { maxDim: MAX_DIMENSION, quality: 0.86, mime: "image/webp" },
    { maxDim: 2048, quality: 0.8, mime: "image/webp" },
    { maxDim: 1920, quality: 0.72, mime: "image/webp" },
    { maxDim: 1920, quality: 0.78, mime: "image/jpeg" },
    { maxDim: 1600, quality: 0.68, mime: "image/jpeg" },
  ]

  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")
  if (!ctx) {
    throw new Error("当前浏览器不支持图片压缩处理")
  }

  for (const attempt of attempts) {
    const longest = Math.max(width, height, 1)
    const ratio = longest > attempt.maxDim ? attempt.maxDim / longest : 1
    const targetW = Math.max(1, Math.round(width * ratio))
    const targetH = Math.max(1, Math.round(height * ratio))
    canvas.width = targetW
    canvas.height = targetH
    ctx.clearRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const encoded = canvas.toDataURL(attempt.mime, attempt.quality)
    if (encoded.length <= MAX_CUSTOM_BG_DATA_URL_BYTES) {
      return {
        dataUrl: encoded,
        width: targetW,
        height: targetH,
        sizeBytes: encoded.length,
        compressed: true,
      }
    }
  }

  throw new Error(
    `图片压缩后仍超出本地存储上限（${formatBytes(MAX_CUSTOM_BG_DATA_URL_BYTES)}），请换用更小的图片`
  )
}
