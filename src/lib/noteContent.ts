const HTML_BLOCK_RE = /^<(?:p|h[1-6]|ul|ol|blockquote|pre|hr|div)\b/i

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function isNoteHtml(raw: string): boolean {
  return HTML_BLOCK_RE.test(raw.trim())
}

/**
 * Converts legacy plain-text notes (including bullet lines prefixed with • / - / *)
 * into clean Tiptap-ready HTML while passing existing HTML through untouched.
 */
export function normalizeNoteHtml(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  if (isNoteHtml(trimmed)) return raw

  const lines = raw.split(/\r?\n/)
  const out: string[] = []
  let inBulletList = false

  const closeList = () => {
    if (inBulletList) {
      out.push("</ul>")
      inBulletList = false
    }
  }

  for (const line of lines) {
    const bulletMatch = line.match(/^\s*[•\-*]\s+(.*)$/)
    if (bulletMatch) {
      if (!inBulletList) {
        out.push("<ul>")
        inBulletList = true
      }
      out.push(`<li><p>${escapeHtml(bulletMatch[1])}</p></li>`)
    } else {
      closeList()
      if (line.trim() === "") {
        out.push("<p></p>")
      } else {
        out.push(`<p>${escapeHtml(line)}</p>`)
      }
    }
  }
  closeList()
  return out.join("")
}

function serializeNodeToText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? ""
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return ""
  }

  const el = node as HTMLElement
  const tag = el.tagName.toLowerCase()
  if (tag === "br") return "\n"

  if (tag === "ul") {
    const isTaskList = el.getAttribute("data-type") === "taskList"
    const items = Array.from(el.children).filter(
      (child) => child.tagName.toLowerCase() === "li"
    )
    return items
      .map((li) => {
        const prefix = isTaskList
          ? li.getAttribute("data-checked") === "true"
            ? "[x] "
            : "[ ] "
          : "- "
        const inner = Array.from(li.childNodes)
          .filter(
            (child) =>
              !(
                child.nodeType === Node.ELEMENT_NODE &&
                (child as HTMLElement).tagName.toLowerCase() === "label"
              )
          )
          .map(serializeNodeToText)
          .join("")
          .trim()
        return `${prefix}${inner}`
      })
      .join("\n")
  }

  if (tag === "ol") {
    const items = Array.from(el.children).filter(
      (child) => child.tagName.toLowerCase() === "li"
    )
    return items
      .map((li, idx) => {
        const inner = Array.from(li.childNodes)
          .map(serializeNodeToText)
          .join("")
          .trim()
        return `${idx + 1}. ${inner}`
      })
      .join("\n")
  }

  const inner = Array.from(el.childNodes).map(serializeNodeToText).join("")
  if (tag === "pre") return inner.replace(/\n$/, "")
  return inner
}

/**
 * Extracts clean readable plain text from either Tiptap HTML or legacy plain text
 * for clipboard copy and character/line statistics.
 */
export function extractNotePlainText(raw: string): string {
  if (!raw.trim()) return ""
  if (!isNoteHtml(raw)) return raw

  if (typeof DOMParser === "undefined") {
    return raw
      .replace(/<\/(p|div|li|h[1-6]|blockquote|pre)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  }

  const doc = new DOMParser().parseFromString(raw, "text/html")
  const blocks = Array.from(doc.body.childNodes)
    .map(serializeNodeToText)
    .filter((block, idx, arr) => block !== "" || idx < arr.length - 1)
  return blocks.join("\n").trimEnd()
}

export function getNoteStats(raw: string): { chars: number; lines: number } {
  const plain = extractNotePlainText(raw)
  const trimmed = plain.trim()
  if (!trimmed) return { chars: 0, lines: 0 }
  const chars = plain.replace(/\r?\n/g, "").length
  const lines = plain.split(/\r?\n/).filter((l) => l.trim().length > 0).length
  return { chars, lines }
}
