import { useCallback, useEffect } from "react"
import { toast } from "sonner"
import { DEFAULT_BOOKMARKS, DEFAULT_GROUPS, STORAGE_KEYS } from "@/data/presets"
import {
  commitStorage,
  isUnsaved,
  mergeDraftItems,
  useLocalStorage,
  type StorageChange,
} from "@/hooks/useLocalStorage"
import { hasValidGroups, readBookmarks, readGroups } from "@/lib/startpageData"
import type { BookmarkGroup, BookmarkItem } from "@/types/startpage"

// Apply only fields edited since the form opened. Two different edits to
// the same field need an explicit choice instead of last-writer-wins.
export function mergeFormEdit<T extends BookmarkGroup | BookmarkItem>(
  original: T,
  current: T,
  draft: T
): T | null {
  const merged = { ...current }
  for (const key of Object.keys(draft) as (keyof T)[]) {
    if (draft[key] === original[key]) continue
    if (current[key] !== original[key] && current[key] !== draft[key])
      return null
    merged[key] = draft[key]
  }
  return merged
}

// New cards and groups append. Keep a remote reorder unless this draft also
// changed the order; in that case append any new remote items to our order.
function mergeOrderedDraft<T extends { id: string }>(
  base: T[],
  draft: T[],
  latest: T[]
) {
  const items = mergeDraftItems(base, draft, latest)
  const positions = new Map(draft.map((item, i) => [item.id, i]))
  const retained = base.filter((item) => positions.has(item.id))
  const reordered = retained.some((item, i) => draft[i]?.id !== item.id)
  const order = reordered
    ? positions
    : new Map(latest.map((item, i) => [item.id, i]))
  return items.sort(
    (a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size)
  )
}

interface Edit {
  groups?: (groups: BookmarkGroup[]) => BookmarkGroup[]
  bookmarks?: (bookmarks: BookmarkItem[]) => BookmarkItem[]
}

export function useBookmarkStorage() {
  const [groups, , groupSave] = useLocalStorage(
    STORAGE_KEYS.groups,
    DEFAULT_GROUPS,
    readGroups,
    mergeOrderedDraft
  )
  const [bookmarks, , bookmarkSave] = useLocalStorage(
    STORAGE_KEYS.bookmarks,
    DEFAULT_BOOKMARKS,
    readBookmarks,
    mergeOrderedDraft
  )
  const { getSnapshot: getGroups, prepare: prepareGroups } = groupSave
  const { getSnapshot: getBookmarks, prepare: prepareBookmarks } = bookmarkSave

  // Undo and retry can run long after a toast was created. Read the current
  // pair and include any pending draft, never just a card in an unsaved group.
  const getLibrary = useCallback(() => {
    const g = getGroups()
    const b = getBookmarks()
    function save(edit: Edit = {}) {
      const nextGroups =
        edit.groups || isUnsaved(g.status)
          ? prepareGroups(edit.groups ? edit.groups(g.value) : g.value)
          : null
      const nextBookmarks =
        edit.bookmarks || isUnsaved(b.status)
          ? prepareBookmarks(edit.bookmarks ? edit.bookmarks(b.value) : b.value)
          : null
      if (
        !hasValidGroups(
          nextGroups?.value ?? g.value,
          nextBookmarks?.value ?? b.value
        )
      ) {
        nextGroups?.defer()
        nextBookmarks?.defer()
        return false
      }
      const changes: StorageChange[] = []
      if (nextGroups) changes.push(nextGroups)
      if (nextBookmarks) changes.push(nextBookmarks)
      return commitStorage(changes, true)
    }
    return { groups: g.value, bookmarks: b.value, save }
  }, [getGroups, getBookmarks, prepareGroups, prepareBookmarks])
  const save = useCallback(
    (edit?: Edit) => getLibrary().save(edit),
    [getLibrary]
  )

  const hasDraft = isUnsaved(groupSave.status) || isUnsaved(bookmarkSave.status)
  const memoryOnly =
    groupSave.status === "memory-draft" ||
    bookmarkSave.status === "memory-draft"
  const missingGroup = hasDraft && !hasValidGroups(groups, bookmarks)
  useEffect(() => {
    const id = "bookmark-save-error"
    if (!hasDraft) {
      toast.dismiss(id)
      return
    }
    toast.error("书签或分组未保存到本机", {
      id,
      duration: Infinity,
      dismissible: false,
      closeButton: false,
      description: missingGroup
        ? "分组已删除，请在「全部」中为书签重新选择分组。"
        : memoryOnly
          ? "草稿仅在内存中，离开前请先导出备份。"
          : "草稿已暂存在此标签页。",
      action: {
        label: "重试保存",
        onClick(event) {
          event.preventDefault()
          if (save()) toast.success("已保存书签与分组")
          else if (!missingGroup)
            toast.error("保存仍然失败，请释放空间或检查存储权限")
        },
      },
    })
  }, [hasDraft, memoryOnly, missingGroup, save])

  return {
    groups,
    bookmarks,
    hasDraft,
    getLibrary,
    save,
    prepareGroups,
    prepareBookmarks,
  }
}
