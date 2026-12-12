import { useState } from "react"
import { cn } from "cn"
import { EngineIcon } from "@/components/startpage/EngineIcon"

const LOADED_FAVICON_URLS = new Set<string>()

const BRAND_LOGO_HOSTNAMES = new Set([
  "github.com",
  "bilibili.com",
  "perplexity.ai",
  "vercel.com",
  "youtube.com",
  "unsplash.com",
])

export function hasBrandVectorLogo(hostname: string): boolean {
  return BRAND_LOGO_HOSTNAMES.has(hostname)
}

export function BrandVectorLogo({
  hostname,
  compact = false,
}: {
  hostname: string
  compact?: boolean
}) {
  if (hostname === "github.com") {
    return (
      <EngineIcon
        engineId="github"
        className={cn(
          "text-foreground",
          compact ? "size-8" : "size-8 sm:size-9"
        )}
      />
    )
  }
  if (hostname === "bilibili.com") {
    return (
      <EngineIcon
        engineId="bilibili"
        className={compact ? "size-8" : "size-8 sm:size-9"}
      />
    )
  }
  if (hostname === "perplexity.ai") {
    return (
      <EngineIcon
        engineId="perplexity"
        className={compact ? "size-8" : "size-8 sm:size-9"}
      />
    )
  }
  if (hostname === "vercel.com") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={cn(
          "text-foreground",
          compact ? "size-8" : "size-8 sm:size-9"
        )}
        aria-hidden="true"
      >
        <path fill="currentColor" d="M12 3.5L22 20.5H2L12 3.5z" />
      </svg>
    )
  }
  if (hostname === "youtube.com") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={compact ? "size-8" : "size-8 sm:size-9"}
        aria-hidden="true"
      >
        <path
          fill="#FF0000"
          d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8z"
        />
        <path fill="#FFFFFF" d="M9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
      </svg>
    )
  }
  if (hostname === "unsplash.com") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={cn(
          "text-foreground",
          compact ? "size-7.5" : "size-7.5 sm:size-8"
        )}
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M7.5 6.75V0h9v6.75h-9zm9 3.75H24V24H0V10.5h7.5v6.75h9V10.5z"
        />
      </svg>
    )
  }
  return null
}

interface SiteFaviconImageProps {
  src: string
  initial: string
  className?: string
  imgClassName?: string
  invertInDark?: boolean
}

export function SiteFaviconImage({
  src,
  initial,
  className,
  imgClassName,
  invertInDark = false,
}: SiteFaviconImageProps) {
  const isLocalAsset = src.startsWith("/site-icons/")
  const [loadedUrl, setLoadedUrl] = useState<string | null>(() =>
    isLocalAsset || LOADED_FAVICON_URLS.has(src) ? src : null
  )
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const isFailed = failedUrl === src
  const isLoaded =
    !isFailed &&
    (isLocalAsset || LOADED_FAVICON_URLS.has(src) || loadedUrl === src)

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center",
        className
      )}
    >
      {(!isLocalAsset || isFailed) && (
        <span
          aria-hidden="true"
          className={cn(
            "relative flex size-full items-center justify-center overflow-hidden rounded-[8px] border border-foreground/[0.08] bg-foreground/[0.06] font-semibold select-none motion-safe:transition-[opacity,scale,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
            isLoaded
              ? "pointer-events-none scale-[0.86] opacity-0"
              : isFailed
                ? "scale-100 text-foreground/85 opacity-100"
                : "scale-100 text-foreground/45 opacity-100"
          )}
        >
          {!isLoaded && !isFailed && (
            <span
              aria-hidden="true"
              className="animate-favicon-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-2/3 bg-gradient-to-r from-transparent via-foreground/[0.16] to-transparent"
            />
          )}
          <span className="relative text-[13px] leading-none">{initial}</span>
        </span>
      )}

      {!isFailed && (
        <img
          ref={(img) => {
            if (
              !isLocalAsset &&
              img &&
              img.complete &&
              img.naturalWidth > 0 &&
              loadedUrl !== src
            ) {
              LOADED_FAVICON_URLS.add(src)
              window.requestAnimationFrame(() => setLoadedUrl(src))
            }
          }}
          src={src}
          alt=""
          draggable={false}
          decoding={isLocalAsset ? "sync" : "async"}
          onLoad={() => {
            LOADED_FAVICON_URLS.add(src)
            if (!isLocalAsset) setLoadedUrl(src)
          }}
          onError={() => setFailedUrl(src)}
          className={cn(
            "m-auto rounded-[8px] object-contain",
            !isLocalAsset &&
              "absolute inset-0 motion-safe:transition-[opacity,scale,filter] duration-380 ease-[cubic-bezier(0.22,1,0.36,1)]",
            invertInDark && "dark:invert dark:brightness-110",
            imgClassName,
            isLoaded
              ? "scale-100 opacity-100 blur-0"
              : "pointer-events-none scale-[0.84] opacity-0 blur-[6px]"
          )}
        />
      )}
    </span>
  )
}
