import { useCallback, useEffect, useRef, useState } from "react"

type SaveStatus = "initial" | "saved" | "tab-draft" | "memory-draft"

export interface LocalSaveState {
  status: SaveStatus
  retry: () => boolean
}

type Snapshot<T> = { value: T; base: T; status: SaveStatus }
type MergeDraft<T> = (base: T, draft: T, latest: T) => T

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
      for (const field of Object.keys(edit) as (keyof T)[]) {
        if (!Object.is(edit[field], before[field])) merged[field] = edit[field]
      }
      return [merged]
    }),
  ]
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  mergeDraft?: MergeDraft<T>
) {
  const draftKey = key + ":tab-draft"
  const [snapshot, setSnapshot] = useState<Snapshot<T>>(() => {
    let base = initialValue
    let status: SaveStatus = "initial"
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) {
        base = JSON.parse(raw) as T
        status = "saved"
      }
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    if (mergeDraft) {
      try {
        const raw = sessionStorage.getItem(draftKey)
        if (raw) {
          const draft = JSON.parse(raw) as { base: T; value: T }
          const value = mergeDraft(draft.base, draft.value, base)
          return { base, value, status: "tab-draft" }
        }
      } catch {
        /* No recoverable copy in this tab. */
      }
    }
    return { base, value: base, status }
  })
  const current = useRef(snapshot)

  const persist = useCallback(
    (value: T) => {
      let status: SaveStatus = "saved"
      let base = current.current.base
      try {
        if (mergeDraft && isUnsaved(current.current.status)) {
          const raw = localStorage.getItem(key)
          const latest = raw === null ? initialValue : (JSON.parse(raw) as T)
          value = mergeDraft(base, value, latest)
          base = latest
        }
        localStorage.setItem(key, JSON.stringify(value))
        base = value
      } catch {
        status = "memory-draft"
        if (mergeDraft) {
          try {
            sessionStorage.setItem(draftKey, JSON.stringify({ base, value }))
            status = "tab-draft"
          } catch {
            /* The fallback has its own quota and can also be blocked. */
          }
        }
      }
      if (
        status === "saved" &&
        mergeDraft &&
        isUnsaved(current.current.status)
      ) {
        try {
          sessionStorage.removeItem(draftKey)
        } catch {
          /* Storage access can change. */
        }
      }
      const next = { value, base, status }
      current.current = next
      setSnapshot(next)
      return status === "saved"
    },
    [key, draftKey, initialValue, mergeDraft]
  )

  // Write in the event handler. React may replay a state updater in StrictMode.
  const setValue = useCallback(
    (update: T | ((prev: T) => T)) => {
      persist(
        typeof update === "function"
          ? (update as (prev: T) => T)(current.current.value)
          : update
      )
    },
    [persist]
  )
  const retry = useCallback(() => persist(current.current.value), [persist])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return
      if (mergeDraft && isUnsaved(current.current.status)) return
      try {
        if (event.storageArea !== window.localStorage) return
        const raw = localStorage.getItem(key)
        const value = raw === null ? initialValue : (JSON.parse(raw) as T)
        const next: Snapshot<T> = {
          value,
          base: value,
          status: raw === null ? "initial" : "saved",
        }
        current.current = next
        setSnapshot(next)
      } catch {
        /* Keep the visible state if an external write cannot be read. */
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [key, initialValue, mergeDraft])

  return [
    snapshot.value,
    setValue,
    { status: snapshot.status, retry } satisfies LocalSaveState,
  ] as const
}
