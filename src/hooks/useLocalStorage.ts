import { useCallback, useEffect, useRef, useState } from "react"

type SaveStatus = "initial" | "saved" | "tab-draft" | "memory-draft"

export interface LocalSaveState {
  status: SaveStatus
  retry: () => boolean
}

type Snapshot<T> = { value: T; base: T; status: SaveStatus }
type MergeDraft<T> = (base: T, draft: T, latest: T) => T

export interface StorageChange {
  key: string
  raw: string | null
  accept?: () => void
  defer?: () => void
}

function writeRaw(key: string, raw: string | null) {
  if (raw === null) localStorage.removeItem(key)
  else localStorage.setItem(key, raw)
}

// Release space first and publish to React only after every key was written.
// An import must never fall back to a partially applied draft.
export function commitStorage(changes: StorageChange[], keepDraft = false) {
  // Most writes (including every edit in a note) need no rollback snapshot.
  if (changes.length === 1) {
    const change = changes[0]
    try {
      writeRaw(change.key, change.raw)
    } catch {
      if (keepDraft) change.defer?.()
      return false
    }
    change.accept?.()
    return true
  }

  const written: { key: string; previous: string | null }[] = []
  try {
    const writes = changes.map(({ key, raw }) => {
      const previous = localStorage.getItem(key)
      const growth = (raw?.length ?? 0) - (previous?.length ?? 0)
      return { key, raw, previous, growth }
    })
    for (const change of writes.sort((a, b) => a.growth - b.growth)) {
      if (change.raw === change.previous) continue
      writeRaw(change.key, change.raw)
      written.push(change)
    }
  } catch {
    for (const { key, previous } of written.reverse()) {
      try {
        writeRaw(key, previous)
      } catch {
        // Access can be revoked. Still attempt to restore the remaining keys.
      }
    }
    if (keepDraft) changes.forEach((change) => change.defer?.())
    return false
  }
  changes.forEach((change) => change.accept?.())
  return true
}

export function isUnsaved(status: SaveStatus) {
  return status === "tab-draft" || status === "memory-draft"
}

// These collections contain flat records. Preserve unrelated changes from other
// tabs while retaining the fields edited in this tab, including local deletions.
export function mergeDraftItems<T extends { id: string }>(
  base: T[],
  draft: T[],
  latest: T[]
): T[] {
  const original = new Map(base.map((item) => [item.id, item]))
  const local = new Map(draft.map((item) => [item.id, item]))
  const remoteIds = new Set(latest.map((item) => item.id))
  const added = draft.filter(
    (item) =>
      !remoteIds.has(item.id) &&
      (!original.has(item.id) ||
        JSON.stringify(item) !== JSON.stringify(original.get(item.id)))
  )
  return [
    ...added,
    ...latest.flatMap((item) => {
      const before = original.get(item.id)
      const edit = local.get(item.id)
      if (!edit) return before ? [] : [item]
      if (!before) return [edit]
      const merged = { ...item }
      for (const field of Object.keys({ ...before, ...edit }) as (keyof T)[]) {
        if (!Object.is(edit[field], before[field])) merged[field] = edit[field]
      }
      return [merged]
    }),
  ]
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  parse: (input: unknown) => T,
  mergeDraft?: MergeDraft<T>
) {
  const draftKey = key + ":tab-draft"
  const [snapshot, setSnapshot] = useState<Snapshot<T>>(() => {
    let base = initialValue
    let status: SaveStatus = "initial"
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) {
        base = parse(JSON.parse(raw))
        status = "saved"
      }
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    if (mergeDraft) {
      try {
        const raw = sessionStorage.getItem(draftKey)
        if (raw) {
          const draft = JSON.parse(raw)
          const value = mergeDraft(parse(draft.base), parse(draft.value), base)
          return { base, value, status: "tab-draft" }
        }
      } catch {
        /* No recoverable copy in this tab. */
      }
    }
    return { base, value: base, status }
  })
  const current = useRef(snapshot)
  // A save can arrive before the browser delivers the other tab's storage event.
  const getSnapshot = useCallback((): Snapshot<T> => {
    if (mergeDraft && isUnsaved(current.current.status)) return current.current
    try {
      const raw = localStorage.getItem(key)
      const value = raw === null ? initialValue : parse(JSON.parse(raw))
      return { value, base: value, status: raw === null ? "initial" : "saved" }
    } catch {
      return current.current
    }
  }, [key, initialValue, parse, mergeDraft])

  const prepare = useCallback(
    (value: T, replace = false) => {
      let base = current.current.base
      if (!replace && mergeDraft && isUnsaved(current.current.status)) {
        try {
          const raw = localStorage.getItem(key)
          const latest = raw === null ? initialValue : parse(JSON.parse(raw))
          value = mergeDraft(base, value, latest)
          base = latest
        } catch {
          /* Use the last readable snapshot. */
        }
      }
      const publish = (next: Snapshot<T>) => {
        current.current = next
        setSnapshot(next)
      }
      return {
        key,
        value,
        raw: JSON.stringify(value),
        accept() {
          if (mergeDraft && isUnsaved(current.current.status)) {
            try {
              sessionStorage.removeItem(draftKey)
            } catch {
              /* Storage access can change. */
            }
          }
          publish({ value, base: value, status: "saved" })
        },
        defer() {
          let status: SaveStatus = "memory-draft"
          if (mergeDraft) {
            try {
              sessionStorage.setItem(draftKey, JSON.stringify({ base, value }))
              status = "tab-draft"
            } catch {
              /* The fallback has its own quota and can also be blocked. */
            }
          }
          publish({ value, base, status })
        },
      }
    },
    [key, draftKey, initialValue, parse, mergeDraft]
  )

  // Write in the event handler. React may replay a state updater in StrictMode.
  const setValue = useCallback(
    (update: T | ((prev: T) => T)) => {
      const value =
        typeof update === "function"
          ? (update as (prev: T) => T)(current.current.value)
          : update
      return commitStorage([prepare(value)], true)
    },
    [prepare]
  )
  const retry = useCallback(() => setValue(current.current.value), [setValue])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return
      try {
        if (event.storageArea !== window.localStorage) return
        const next = getSnapshot()
        current.current = next
        setSnapshot(next)
      } catch {
        /* Keep the visible state if an external write cannot be read. */
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [key, getSnapshot])

  return [
    snapshot.value,
    setValue,
    { status: snapshot.status, retry, prepare, getSnapshot },
  ] as const
}
