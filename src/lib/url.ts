export function createId(prefix: string): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (/^(localhost|127\.0\.0\.1|\[::1\])(?=[:/?#]|$)/i.test(trimmed)) {
    return `http://${trimmed}`
  }
  return `https://${trimmed}`
}

export function looksLikeUrl(input: string): boolean {
  const trimmed = input.trim()
  if (!trimmed || /[\t\r\n\\]/.test(trimmed)) return false
  const explicit = /^https?:\/\//i.test(trimmed)
  // Existing bookmarks may have unescaped spaces in an explicit URL's path.
  if (!explicit && /\s/.test(trimmed)) return false
  try {
    const url = new URL(normalizeUrl(trimmed))
    if (explicit) return Boolean(url.hostname)
    if (url.username || url.password || /^[/?#]/.test(trimmed)) return false
    const host = url.hostname
    if (host === "localhost" || host.startsWith("[")) return true
    // URL expands numeric shorthand (including decimals like 3.14) to IPv4.
    if (/^[\d.]+$/.test(host)) {
      return /^\d{1,3}(?:\.\d{1,3}){3}(?=[:/?#]|$)/.test(trimmed)
    }
    return /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)\.?$/i.test(
      host
    )
  } catch {
    return false
  }
}

export function getHostname(url: string): string {
  try {
    return new URL(normalizeUrl(url)).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

export function getFaviconUrl(url: string): string {
  try {
    const { hostname } = new URL(normalizeUrl(url))
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`
  } catch {
    return ""
  }
}

export function inferTitleFromUrl(url: string): string {
  const host = getHostname(url)
  const firstSegment = host.split(".")[0] ?? host
  if (!firstSegment) return "新书签"
  return firstSegment.charAt(0).toUpperCase() + firstSegment.slice(1)
}
