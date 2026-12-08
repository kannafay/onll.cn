import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  CheckCheckIcon,
  CheckCircle2Icon,
  CheckIcon,
  CircleDotIcon,
  CopyIcon,
  LayoutGridIcon,
  ListChecksIcon,
  ListPlusIcon,
  NotebookPenIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  StickyNoteIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import { toast } from "sonner"
import SpotlightCard from "@/components/SpotlightCard"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { isUnsaved, type LocalSaveState } from "@/hooks/useLocalStorage"
import { useSmoothHorizontalScroll } from "@/hooks/useSmoothHorizontalScroll"
import { EASE_AURORA_EXPO, gsap } from "@/lib/gsap"
import { extractNotePlainText, getNoteStats } from "@/lib/noteContent"
import { createId } from "@/lib/url"
import type { NoteItem, ThemeMode, TodoItem } from "@/types/startpage"
import "./card-actions.css"

const NoteRichEditor = lazy(
  () => import("@/components/startpage/NoteRichEditor")
)

interface NotesTodoSheetProps {
  open: boolean
  anchorEl?: HTMLElement | null
  onOpenChange: (open: boolean) => void
  themeMode: ThemeMode
  spotlightColor: string
  todos: TodoItem[]
  notes: NoteItem[]
  noteSave: LocalSaveState
  todoSave: LocalSaveState
  onExportBackup: () => void
  onChangeTodos: (
    updater: TodoItem[] | ((prev: TodoItem[]) => TodoItem[])
  ) => void
  onChangeNotes: (
    updater: NoteItem[] | ((prev: NoteItem[]) => NoteItem[])
  ) => void
}

type DrawerTab = "todo" | "notes"
type TodoFilter = "all" | "active" | "done"

const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 28,
  mass: 0.78,
}

const CHECK_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 26,
  mass: 0.65,
}

const NOTES_SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "scroll" as const,
    autoHideDelay: 600,
  },
}

const TAB_SLIDE_VARIANTS = {
  enter: (dir: 1 | -1) => ({
    opacity: 0,
    x: dir * 10,
    scale: 0.994,
    filter: "blur(2px)",
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    filter: "blur(0px)",
  },
  exit: (dir: 1 | -1) => ({
    opacity: 0,
    x: dir * -8,
    scale: 0.995,
    filter: "blur(1.5px)",
  }),
}

type NoteMotionMeta = {
  dir: 1 | -1
  kind: "switch" | "create" | "delete"
}

const NOTE_STAGE_VARIANTS = {
  enter: (meta: NoteMotionMeta) =>
    meta.kind === "create"
      ? {
          opacity: 0,
          y: 12,
          scale: 0.982,
          filter: "blur(2.5px)",
        }
      : meta.kind === "delete"
        ? {
            opacity: 0,
            y: 6,
            scale: 0.988,
            filter: "blur(2px)",
          }
        : {
            opacity: 0,
            x: meta.dir * 12,
            scale: 0.994,
            filter: "blur(2px)",
          },
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
  },
  exit: (meta: NoteMotionMeta) =>
    meta.kind === "create"
      ? {
          opacity: 0,
          y: -6,
          scale: 0.99,
          filter: "blur(1.5px)",
        }
      : meta.kind === "delete"
        ? {
            opacity: 0,
            scale: 0.975,
            filter: "blur(2px)",
          }
        : {
            opacity: 0,
            x: meta.dir * -10,
            scale: 0.995,
            filter: "blur(1.5px)",
          },
}

function formatTodoTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) {
    return new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date)
  }
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
  }).format(date)
}

function AnimatedCount({
  value,
  className,
}: {
  value: number
  className?: string
}) {
  return (
    <span
      className={cn(
        "relative inline-flex h-[1.15em] items-center justify-center overflow-hidden tabular-nums",
        className
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: 7, opacity: 0, scale: 0.86 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -7, opacity: 0, scale: 0.86 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block leading-none"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export function NotesTodoSheet({
  open,
  anchorEl = null,
  onOpenChange,
  themeMode,
  spotlightColor,
  todos,
  notes,
  noteSave,
  todoSave,
  onExportBackup,
  onChangeTodos,
  onChangeNotes,
}: NotesTodoSheetProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("todo")
  const [todoDraft, setTodoDraft] = useState("")
  const [todoEdit, setTodoEdit] = useState<{ id: string; text: string } | null>(null)
  const [filter, setFilter] = useState<TodoFilter>("all")
  const [todoEnterDelay, setTodoEnterDelay] = useState(0)
  const [activeNoteId, setActiveNoteId] = useState<string>(notes[0]?.id ?? "")
  const [noteMotion, setNoteMotion] = useState<NoteMotionMeta>({
    dir: 1,
    kind: "switch",
  })
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null)
  const [deletedNotes, setDeletedNotes] = useState<{ note: NoteItem; index: number }[]>([])
  const lastDeleted = deletedNotes.at(-1)
  const unsavedNotes = isUnsaved(noteSave.status)
  const unsavedTodos = isUnsaved(todoSave.status)
  const hasUnsaved = unsavedNotes || unsavedTodos
  const memoryOnly = noteSave.status === "memory-draft" || todoSave.status === "memory-draft"
  useEffect(() => {
    if (!hasUnsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = "改动尚未保存"
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasUnsaved])
  const noteChipsRef = useRef<HTMLDivElement>(null)
  const [noteScrollEdges, setNoteScrollEdges] = useState({
    left: false,
    right: false,
  })
  const updateNoteScrollEdges = useCallback(() => {
    const el = noteChipsRef.current
    if (!el) return
    const left = el.scrollLeft > 2
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
    setNoteScrollEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    )
  }, [])

  const {
    bindRef: bindNoteChipsRef,
    isDragging: isDraggingNoteChips,
    cancelMotion: cancelNoteChipsMotion,
  } = useSmoothHorizontalScroll(noteChipsRef, updateNoteScrollEdges)

  const scrollNoteChipsTo = useCallback(
    (targetLeft: number, immediate = false) => {
      const container = noteChipsRef.current
      if (!container) return
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth)
      const clamped = Math.max(0, Math.min(maxScroll, targetLeft))
      cancelNoteChipsMotion()
      gsap.killTweensOf(container)

      const reduceMotion =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      if (immediate || reduceMotion || Math.abs(container.scrollLeft - clamped) <= 1) {
        container.scrollLeft = clamped
        updateNoteScrollEdges()
        return
      }

      gsap.to(container, {
        scrollLeft: clamped,
        duration: 0.36,
        ease: EASE_AURORA_EXPO,
        overwrite: "auto",
        onUpdate: updateNoteScrollEdges,
        onComplete: updateNoteScrollEdges,
      })
    },
    [cancelNoteChipsMotion, updateNoteScrollEdges]
  )

  const isDark = themeMode === "dark"
  const currentNote =
    notes.find((n) => n.id === activeNoteId) ?? notes[0] ?? null

  useEffect(() => {
    if (!open || activeTab !== "notes") return
    const el = noteChipsRef.current
    if (!el) return
    updateNoteScrollEdges()
    const observer = new ResizeObserver(updateNoteScrollEdges)
    observer.observe(el)
    const raf = window.requestAnimationFrame(updateNoteScrollEdges)
    const settleTimer = window.setTimeout(updateNoteScrollEdges, 320)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(settleTimer)
      observer.disconnect()
    }
  }, [open, activeTab, notes.length, updateNoteScrollEdges])

  const currentNoteId = currentNote?.id ?? ""

  useEffect(() => {
    if (!open || activeTab !== "notes" || !currentNoteId) return
    const container = noteChipsRef.current
    if (!container) return

    if (noteMotion.kind === "create") {
      const raf = window.requestAnimationFrame(() => {
        scrollNoteChipsTo(0)
      })
      return () => window.cancelAnimationFrame(raf)
    }

    const activeBtn = container.querySelector<HTMLElement>(
      `[data-note-tab-id="${CSS.escape(currentNoteId)}"]`
    )
    if (!activeBtn) return

    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth)
    if (maxScroll <= 2) return

    const containerRect = container.getBoundingClientRect()
    const btnRect = activeBtn.getBoundingClientRect()
    const btnLeft = btnRect.left - containerRect.left + container.scrollLeft
    const btnRight = btnLeft + btnRect.width
    const edgePad = 24

    if (btnLeft < container.scrollLeft + edgePad) {
      scrollNoteChipsTo(btnLeft - edgePad)
    } else if (btnRight > container.scrollLeft + container.clientWidth - edgePad) {
      scrollNoteChipsTo(btnRight - container.clientWidth + edgePad)
    }
  }, [open, activeTab, currentNoteId, noteMotion, scrollNoteChipsTo])

  const noteMaskImage =
    noteScrollEdges.left && noteScrollEdges.right
      ? "linear-gradient(to right, transparent 0%, black 22px, black calc(100% - 22px), transparent 100%)"
      : noteScrollEdges.left
        ? "linear-gradient(to right, transparent 0%, black 22px, black 100%)"
        : noteScrollEdges.right
          ? "linear-gradient(to right, black 0%, black calc(100% - 22px), transparent 100%)"
          : undefined

  const pendingCount = todos.filter((t) => !t.done).length
  const completedCount = todos.length - pendingCount
  const totalCount = todos.length
  const progressRatio = totalCount > 0 ? completedCount / totalCount : 0
  const ringCircumference = 2 * Math.PI * 11

  const visibleTodos = todos.filter((item) => {
    if (filter === "active") return !item.done
    if (filter === "done") return item.done
    return true
  })

  const handleSelectFilter = (nextFilter: TodoFilter) => {
    if (nextFilter === filter) return
    const nextIds = new Set(
      todos
        .filter((item) => {
          if (nextFilter === "active") return !item.done
          if (nextFilter === "done") return item.done
          return true
        })
        .map((item) => item.id)
    )
    if (todoEdit && !nextIds.has(todoEdit.id)) setTodoEdit(null)
    const hasExiting = visibleTodos.some((item) => !nextIds.has(item.id))
    setTodoEnterDelay(hasExiting ? 0.085 : 0)
    setFilter(nextFilter)
  }

  const handleAddTodo = (event: React.FormEvent) => {
    event.preventDefault()
    const text = todoDraft.trim()
    if (!text) return
    const next: TodoItem = {
      id: createId("todo"),
      text,
      done: false,
      createdAt: Date.now(),
    }
    setTodoEnterDelay(0)
    onChangeTodos((prev) => [next, ...prev])
    setTodoDraft("")
    if (filter === "done") setFilter("all")
  }

  const finishTodoEdit = (form: HTMLFormElement | null) => {
    setTodoEdit(null)
    form?.parentElement
      ?.querySelector<HTMLButtonElement>('[role="checkbox"]')
      ?.focus({ preventScroll: true })
  }

  const handleSaveTodo = (
    event: React.FormEvent<HTMLFormElement>,
    item: TodoItem
  ) => {
    event.preventDefault()
    const text = todoEdit?.id === item.id ? todoEdit.text.trim() : ""
    if (!text) return
    if (text !== item.text) {
      onChangeTodos((prev) =>
        prev.map((todo) => (todo.id === item.id ? { ...todo, text } : todo))
      )
    }
    finishTodoEdit(event.currentTarget)
  }

  const handleToggleTodo = (id: string) => {
    if (todoEdit?.id === id && filter !== "all") setTodoEdit(null)
    setTodoEnterDelay(0)
    onChangeTodos((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    )
  }

  const handleDeleteTodo = (id: string) => {
    setTodoEnterDelay(0)
    onChangeTodos((prev) => prev.filter((item) => item.id !== id))
  }

  const handleClearCompleted = () => {
    if (todoEdit && todos.some((item) => item.id === todoEdit.id && item.done)) {
      setTodoEdit(null)
    }
    setTodoEnterDelay(0)
    onChangeTodos((prev) => prev.filter((item) => !item.done))
    toast.success("已清理完成的待办")
  }

  const handleSelectNote = (nextId: string) => {
    if (!currentNote || nextId === currentNote.id) {
      setActiveNoteId(nextId)
      return
    }
    const prevIdx = notes.findIndex((n) => n.id === currentNote.id)
    const nextIdx = notes.findIndex((n) => n.id === nextId)
    setNoteMotion({
      dir: nextIdx >= prevIdx ? 1 : -1,
      kind: "switch",
    })
    setActiveNoteId(nextId)
  }

  const handleCreateNote = () => {
    const next: NoteItem = {
      id: createId("note"),
      title: `便签 ${notes.length + 1}`,
      content: "",
      updatedAt: Date.now(),
    }
    setNoteMotion({ dir: -1, kind: "create" })
    onChangeNotes((prev) => [next, ...prev])
    setActiveNoteId(next.id)
  }

  const handleUpdateNote = (
    id: string,
    patch: Partial<Pick<NoteItem, "title" | "content">>
  ) => {
    onChangeNotes((prev) =>
      prev.map((note) =>
        note.id === id ? { ...note, ...patch, updatedAt: Date.now() } : note
      )
    )
  }

  const handleDeleteNote = (id: string) => {
    const index = notes.findIndex((note) => note.id === id)
    if (index < 0) return
    setDeletedNotes((prev) => [...prev, { note: notes[index], index }])
    const rest = notes.filter((n) => n.id !== id)
    setNoteMotion({ dir: 1, kind: "delete" })
    if (activeNoteId === id) {
      setActiveNoteId(rest[0]?.id ?? "")
    }
    onChangeNotes((prev) => prev.filter((n) => n.id !== id))
  }

  const undoDeleteNote = () => {
    if (!lastDeleted) return
    const { note, index } = lastDeleted
    onChangeNotes((prev) => {
      if (prev.some((item) => item.id === note.id)) return prev
      const next = [...prev]
      next.splice(Math.min(index, next.length), 0, note)
      return next
    })
    setDeletedNotes((prev) => prev.slice(0, -1))
    setNoteMotion({ dir: -1, kind: "create" })
    setActiveNoteId(note.id)
  }

  const handleCopyNote = async () => {
    if (!currentNote) return
    try {
      await navigator.clipboard.writeText(
        extractNotePlainText(currentNote.content)
      )
      setCopiedNoteId(currentNote.id)
      toast.success("已复制便签内容")
      window.setTimeout(() => {
        setCopiedNoteId((prev) => (prev === currentNote.id ? null : prev))
      }, 1500)
    } catch {
      toast.error("复制失败，请手动选中复制")
    }
  }

  const tabDirection: 1 | -1 = activeTab === "notes" ? 1 : -1
  const canSubmitTodo = todoDraft.trim().length > 0
  const noteStats = useMemo(
    () => getNoteStats(currentNote?.content ?? ""),
    [currentNote?.content]
  )

  return (
    <MorphSurface
      open={open}
      onOpenChange={onOpenChange}
      anchorEl={anchorEl}
      placement="right-sheet"
      maxWidth={440}
      targetRadius={20}
      showCloseButton={false}
      themeMode={themeMode}
      ariaLabel="待办与便签"
      contentClassName="flex h-full flex-col"
      onClosed={() => setTodoEdit(null)}
    >
      <span
        aria-hidden="true"
        data-morph-fade
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-20"
        style={{
          background: `radial-gradient(ellipse 80% 100% at 78% 0%, ${spotlightColor}24 0%, transparent 72%)`,
        }}
      />

      <div
        data-morph-stagger
        className="flex items-center justify-between gap-3 px-5 pt-5 pb-3.5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-foreground/[0.09] bg-foreground/[0.05] text-foreground/80 shadow-[inset_0_1px_0_var(--glass-highlight)]">
            <NotebookPenIcon className="size-4" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] leading-none font-semibold tracking-tight text-foreground">
                待办与便签
              </h2>
              <kbd className="hidden rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline">
                Ctrl .
              </kbd>
            </div>
            <p className="truncate text-[11.5px] text-muted-foreground/85">
              本地自动保存，随时捕捉灵感与今日计划
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          <AnimatePresence initial={false}>
            {activeTab === "todo" && totalCount > 0 && (
              <motion.div
                key="todo-progress-pill"
                initial={{
                  width: 0,
                  marginRight: 0,
                  opacity: 0,
                  scale: 0.82,
                  filter: "blur(3px)",
                }}
                animate={{
                  width: "auto",
                  marginRight: 8,
                  opacity: 1,
                  scale: 1,
                  filter: "blur(0px)",
                }}
                exit={{
                  width: 0,
                  marginRight: 0,
                  opacity: 0,
                  scale: 0.82,
                  filter: "blur(3px)",
                }}
                transition={{
                  duration: 0.22,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex shrink-0 items-center overflow-hidden"
              >
                <SimpleTooltip
                  content={`已完成 ${completedCount} / ${totalCount} 项`}
                  side="bottom"
                >
                  <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-foreground/[0.08] bg-foreground/[0.035] py-1 pr-2.5 pl-1.5 whitespace-nowrap">
                    <svg
                      viewBox="0 0 28 28"
                      className="size-5.5 -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="14"
                        cy="14"
                        r="11"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        className="text-foreground/10"
                      />
                      <motion.circle
                        cx="14"
                        cy="14"
                        r="11"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        initial={false}
                        animate={{
                          strokeDashoffset:
                            ringCircumference * (1 - progressRatio),
                          opacity: progressRatio > 0 ? 1 : 0,
                        }}
                        transition={{
                          strokeDashoffset: {
                            duration: progressRatio > 0 ? 0.38 : 0.3,
                            ease:
                              progressRatio > 0
                                ? [0.22, 1, 0.36, 1]
                                : [0.32, 0, 0.2, 1],
                          },
                          opacity: {
                            duration: progressRatio > 0 ? 0.12 : 0.14,
                            delay: progressRatio > 0 ? 0 : 0.16,
                            ease: "easeOut",
                          },
                        }}
                        className="text-foreground/85"
                      />
                    </svg>
                    <span className="inline-flex items-center text-[11px] font-medium text-foreground/80 tabular-nums">
                      <AnimatedCount value={completedCount} />
                      <span className="mx-px opacity-55">/</span>
                      <AnimatedCount value={totalCount} />
                    </span>
                  </div>
                </SimpleTooltip>
              </motion.div>
            )}
          </AnimatePresence>

          <SimpleTooltip content="收起" side="bottom">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="关闭弹窗"
              className="flex size-8 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <XIcon className="size-4" />
            </button>
          </SimpleTooltip>
        </div>
      </div>

      <LayoutGroup id="notes-todo-sheet">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 pb-5">
          <div data-morph-stagger>
            <SpotlightCard
              theme={themeMode}
              spotlightColor={spotlightColor}
              intensity={isDark ? 0.13 : 0.36}
              borderGlow={isDark ? 0.5 : 0.62}
              spotlightSize={220}
              softness={0.85}
              proximity={44}
              role="tablist"
              className="grid grid-cols-2 gap-1 rounded-full p-1"
              style={
                {
                  "--spotlight-card-surface": "var(--glass-bg)",
                  "--spotlight-card-border": "var(--glass-border-outer)",
                  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                  "--spotlight-card-shadow": "none",
                } as React.CSSProperties
              }
            >
              {(
                [
                  {
                    id: "todo",
                    label: "待办清单",
                    count: pendingCount,
                    Icon: ListChecksIcon,
                  },
                  {
                    id: "notes",
                    label: "随手便签",
                    count: notes.length,
                    Icon: StickyNoteIcon,
                  },
                ] as const
              ).map(({ id, label, count, Icon }) => {
                const selected = activeTab === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      if (id !== activeTab) setTodoEdit(null)
                      setActiveTab(id)
                    }}
                    className={cn(
                      "relative z-10 inline-flex h-8.5 items-center justify-center rounded-full text-xs font-medium transition-colors duration-200",
                      selected
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="drawer-main-tab"
                        transition={PILL_SPRING}
                        className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                      />
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="size-3.5" />
                      <span>{label}</span>
                    </span>
                    <AnimatePresence initial={false}>
                      {count > 0 && (
                        <motion.span
                          key="tab-count-badge"
                          initial={{
                            width: 0,
                            marginLeft: 0,
                            opacity: 0,
                            scale: 0.6,
                          }}
                          animate={{
                            width: "auto",
                            marginLeft: 6,
                            opacity: 1,
                            scale: 1,
                          }}
                          exit={{
                            width: 0,
                            marginLeft: 0,
                            opacity: 0,
                            scale: 0.6,
                          }}
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 32,
                            mass: 0.65,
                          }}
                          className="inline-flex overflow-hidden"
                        >
                          <span
                            className={cn(
                              "inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold",
                              selected
                                ? "bg-foreground/12 text-foreground"
                                : "bg-foreground/7 text-muted-foreground"
                            )}
                          >
                            <AnimatedCount value={count} />
                          </span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>
                )
              })}
            </SpotlightCard>
          </div>

          <div data-morph-stagger className="flex min-h-0 flex-1 flex-col">
            {hasUnsaved && (
              <div className="mt-3 shrink-0 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-foreground">
                <p role="alert" className="font-medium">
                  {unsavedNotes && unsavedTodos
                    ? "便签和待办"
                    : unsavedNotes
                      ? "便签"
                      : "待办"}
                  未保存到本机
                </p>
                <p className="mt-1 leading-relaxed">
                  {memoryOnly
                    ? "草稿仅在内存中。请先导出备份，再离开页面。"
                    : "草稿已暂存在此标签页。关闭前请重试或导出备份。"}
                </p>
                <div className="mt-1 flex gap-2">
                  <button
                    type="button"
                    className="min-h-9 rounded-md px-2 font-semibold hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => {
                      const notesSaved = !unsavedNotes || noteSave.retry()
                      const todosSaved = !unsavedTodos || todoSave.retry()
                      if (!notesSaved || !todosSaved) {
                        toast.error("保存仍然失败，请检查浏览器存储权限或释放空间后重试")
                      }
                    }}
                  >
                    重试保存
                  </button>
                  <button
                    type="button"
                    className="min-h-9 rounded-md px-2 hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={onExportBackup}
                  >
                    导出备份
                  </button>
                </div>
              </div>
            )}
            {activeTab === "notes" && lastDeleted && (
              <div className="mt-3 flex shrink-0 items-center gap-2 rounded-lg bg-foreground/5 px-2.5 text-xs">
                <span role="status" className="min-w-0 flex-1 truncate">
                  已删除「{lastDeleted.note.title || "无标题便签"}」
                </span>
                <button
                  type="button"
                  aria-label="撤销删除便签"
                  onClick={undoDeleteNote}
                  className="min-h-10 rounded-md px-2 font-semibold hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  撤销
                </button>
                <button
                  type="button"
                  aria-label="关闭删除提示"
                  onClick={() => setDeletedNotes([])}
                  className="grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
            )}
            <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
              {activeTab === "todo" ? (
                <motion.div
                  key="drawer-todo"
                  custom={-1}
                  variants={TAB_SLIDE_VARIANTS}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-4 flex min-h-0 flex-1 flex-col gap-3.5"
                >
                  <form onSubmit={handleAddTodo}>
                    <SpotlightCard
                      theme={themeMode}
                      spotlightColor={spotlightColor}
                      intensity={isDark ? 0.1 : 0.28}
                      borderGlow={isDark ? 0.36 : 0.48}
                      spotlightSize={220}
                      softness={0.85}
                      proximity={44}
                      className="glass-input-field flex h-11 items-center gap-2 rounded-xl p-1.5 pl-3.5"
                      style={
                        {
                          "--spotlight-card-surface":
                            "var(--glass-card-surface)",
                          "--spotlight-card-border": "var(--glass-card-border)",
                          "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                          "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                          "--spotlight-card-shadow": "none",
                        } as React.CSSProperties
                      }
                    >
                      <ListPlusIcon className="size-4 shrink-0 text-muted-foreground/65" />
                      <input
                        type="text"
                        value={todoDraft}
                        onChange={(e) => setTodoDraft(e.target.value)}
                        placeholder="添加今日待办，按回车创建…"
                        aria-label="添加待办事项"
                        className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground placeholder:text-muted-foreground/55 focus:outline-none"
                      />
                      <SimpleTooltip content="添加待办" side="top">
                        <motion.button
                          type="submit"
                          disabled={!canSubmitTodo}
                          whileTap={canSubmitTodo ? { scale: 0.9 } : undefined}
                          aria-label="添加待办"
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200",
                            canSubmitTodo
                              ? "bg-foreground text-background shadow-xs hover:bg-foreground/90"
                              : "bg-foreground/[0.06] text-muted-foreground/45"
                          )}
                        >
                          <PlusIcon className="size-4 stroke-[2.3]" />
                        </motion.button>
                      </SimpleTooltip>
                    </SpotlightCard>
                  </form>

                  <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                    <SpotlightCard
                      theme={themeMode}
                      spotlightColor={spotlightColor}
                      intensity={isDark ? 0.12 : 0.34}
                      borderGlow={isDark ? 0.48 : 0.6}
                      spotlightSize={180}
                      softness={0.85}
                      proximity={40}
                      role="tablist"
                      aria-label="待办筛选"
                      className="inline-flex items-center gap-0.5 rounded-full p-1"
                      style={
                        {
                          "--spotlight-card-surface": "var(--glass-bg)",
                          "--spotlight-card-border":
                            "var(--glass-border-outer)",
                          "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                          "--spotlight-card-shadow": "none",
                        } as React.CSSProperties
                      }
                    >
                      {(
                        [
                          {
                            key: "all",
                            label: "全部",
                            count: totalCount,
                            Icon: LayoutGridIcon,
                          },
                          {
                            key: "active",
                            label: "待完成",
                            count: pendingCount,
                            Icon: CircleDotIcon,
                          },
                          {
                            key: "done",
                            label: "已完成",
                            count: completedCount,
                            Icon: CheckCircle2Icon,
                          },
                        ] as const
                      ).map(({ key, label, count, Icon }) => {
                        const active = filter === key
                        return (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => handleSelectFilter(key)}
                            className={cn(
                              "relative z-10 inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors duration-200",
                              active
                                ? "text-foreground"
                                : "text-foreground/65 hover:text-foreground"
                            )}
                          >
                            {active && (
                              <motion.span
                                layoutId="todo-filter-pill"
                                transition={PILL_SPRING}
                                className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                              />
                            )}
                            <Icon
                              className={cn(
                                "size-3 shrink-0 transition-opacity",
                                active ? "opacity-100" : "opacity-65"
                              )}
                            />
                            <span>{label}</span>
                            <AnimatedCount
                              value={count}
                              className={cn(
                                "text-[10.5px]",
                                active
                                  ? "text-foreground/75"
                                  : "text-muted-foreground/75"
                              )}
                            />
                          </button>
                        )
                      })}
                    </SpotlightCard>

                    <AnimatePresence>
                      {completedCount > 0 && (
                        <motion.button
                          type="button"
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.16 }}
                          onClick={handleClearCompleted}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/[0.05] px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                        >
                          <CheckCheckIcon className="size-3" />
                          <span>清理</span>
                        </motion.button>
                      )}
                    </AnimatePresence>
                  </div>

                  <OverlayScrollbarsComponent
                    defer
                    options={NOTES_SCROLLBAR_OPTIONS}
                    className="-mx-2 -mt-2.5 min-h-0 flex-1"
                  >
                    <ul className="relative flex flex-col gap-2 px-2 pt-2.5 pb-2.5">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {visibleTodos.length === 0 ? (
                          <motion.li
                            key={`todo-empty-${filter}`}
                            layout="position"
                            initial={{ opacity: 0, scale: 0.92, y: 8 }}
                            animate={{
                              opacity: 1,
                              scale: 1,
                              y: 0,
                              transition: {
                                duration: 0.22,
                                delay: todoEnterDelay,
                                ease: [0.22, 1, 0.36, 1],
                              },
                            }}
                            exit={{
                              opacity: 0,
                              scale: 0.92,
                              transition: {
                                duration: 0.13,
                                ease: [0.32, 0, 0.67, 0],
                              },
                            }}
                            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/[0.1] bg-foreground/[0.02] px-5 py-12 text-center"
                          >
                            <span className="flex size-10 items-center justify-center rounded-lg bg-foreground/[0.05] text-muted-foreground">
                              <SparklesIcon className="size-4.5" />
                            </span>
                            <p className="text-[13.5px] font-medium text-foreground/90">
                              {filter === "done"
                                ? "还没有已完成的任务"
                                : filter === "active" && totalCount > 0
                                  ? "今日待办已全部完成"
                                  : "此刻没有待办事项"}
                            </p>
                            <p className="text-xs text-muted-foreground/80">
                              {filter === "active" && totalCount > 0
                                ? "干得漂亮，好好放松一下吧。"
                                : "在上方输入框写下一件今天想完成的小事。"}
                            </p>
                          </motion.li>
                        ) : (
                          visibleTodos.map((item, index) => {
                            const enterDelay =
                              todoEnterDelay + Math.min(index, 8) * 0.02
                            const draft = todoEdit?.id === item.id ? todoEdit : null
                            const editLabel = draft ? "保存待办" : "编辑待办"
                            const secondaryLabel = draft ? "取消编辑" : "删除待办"
                            return (
                              <motion.li
                                key={item.id}
                                layout="position"
                                initial={{ opacity: 0, scale: 0.92, y: 8 }}
                                animate={{
                                  opacity: 1,
                                  scale: 1,
                                  y: 0,
                                  transition: {
                                    scale: {
                                      type: "spring",
                                      stiffness: 420,
                                      damping: 28,
                                      mass: 0.78,
                                      delay: enterDelay,
                                    },
                                    y: {
                                      type: "spring",
                                      stiffness: 380,
                                      damping: 30,
                                      mass: 0.8,
                                      delay: enterDelay,
                                    },
                                    opacity: {
                                      duration: 0.17,
                                      ease: [0.22, 1, 0.36, 1],
                                      delay:
                                        todoEnterDelay +
                                        Math.min(index, 8) * 0.015,
                                    },
                                  },
                                }}
                                exit={{
                                  opacity: 0,
                                  scale: 0.86,
                                  transition: {
                                    duration: 0.13,
                                    ease: [0.32, 0, 0.67, 0],
                                  },
                                }}
                                transition={{
                                  layout: {
                                    type: "spring",
                                    stiffness: 380,
                                    damping: 32,
                                    mass: 0.8,
                                  },
                                }}
                              >
                                <SpotlightCard
                                  theme={themeMode}
                                  spotlightColor={spotlightColor}
                                  intensity={isDark ? 0.13 : 0.36}
                                  borderGlow={isDark ? 0.5 : 0.62}
                                  spotlightSize={220}
                                  softness={0.85}
                                  proximity={44}
                                  className="todo-card relative flex items-start gap-3 rounded-xl py-3 pr-15 pl-3.5 transition-opacity duration-200"
                                  style={
                                    {
                                      "--spotlight-card-surface": item.done
                                        ? isDark
                                          ? "rgba(255, 255, 255, 0.02)"
                                          : "rgba(255, 255, 255, 0.42)"
                                        : "var(--glass-card-surface)",
                                      "--spotlight-card-border": item.done
                                        ? isDark
                                          ? "rgba(255, 255, 255, 0.06)"
                                          : "rgba(15, 23, 42, 0.06)"
                                        : "var(--glass-card-border)",
                                      "--spotlight-card-rim": item.done
                                        ? undefined
                                        : "var(--glass-rim-diagonal)",
                                      "--spotlight-card-sheen": item.done
                                        ? undefined
                                        : "var(--glass-surface-sheen)",
                                      "--spotlight-card-shadow": "none",
                                    } as React.CSSProperties
                                  }
                                >
                                  <AnimatePresence initial={false}>
                                    {item.done && (
                                      <motion.span
                                        key="done-sweep"
                                        aria-hidden="true"
                                        initial={{ x: "-100%", opacity: 0 }}
                                        animate={{
                                          x: "140%",
                                          opacity: [0, 0.36, 0],
                                        }}
                                        transition={{
                                          duration: 0.56,
                                          ease: [0.22, 1, 0.36, 1],
                                        }}
                                        className="pointer-events-none absolute inset-y-0 left-0 w-2/3 -skew-x-18"
                                        style={{
                                          background: `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${spotlightColor} 55%, transparent) 50%, transparent 100%)`,
                                        }}
                                      />
                                    )}
                                  </AnimatePresence>

                                  <motion.button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={item.done}
                                    aria-label={`标记 ${item.text}`}
                                    whileTap={{ scale: 0.84 }}
                                    onClick={() => handleToggleTodo(item.id)}
                                    className={cn(
                                      "relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-2 focus-visible:outline-ring",
                                      item.done
                                        ? "border-transparent text-foreground"
                                        : "border-foreground/25 bg-foreground/[0.03] hover:border-foreground/45"
                                    )}
                                    style={
                                      item.done
                                        ? {
                                            backgroundColor: isDark
                                              ? `color-mix(in srgb, ${spotlightColor} 28%, rgba(255, 255, 255, 0.14))`
                                              : `color-mix(in srgb, ${spotlightColor} 26%, rgba(255, 255, 255, 0.92))`,
                                            borderColor: `color-mix(in srgb, ${spotlightColor} 60%, transparent)`,
                                            boxShadow: `0 0 12px -2px color-mix(in srgb, ${spotlightColor} 50%, transparent)`,
                                          }
                                        : undefined
                                    }
                                  >
                                    <AnimatePresence initial={false}>
                                      {item.done && (
                                        <motion.span
                                          key="check-burst"
                                          aria-hidden="true"
                                          initial={{ scale: 0.7, opacity: 0.78 }}
                                          animate={{ scale: 2.05, opacity: 0 }}
                                          transition={{
                                            duration: 0.46,
                                            ease: [0.16, 1, 0.3, 1],
                                          }}
                                          className="pointer-events-none absolute inset-0 rounded-full border"
                                          style={{ borderColor: spotlightColor }}
                                        />
                                      )}
                                    </AnimatePresence>
                                    <AnimatePresence initial={false}>
                                      {item.done && (
                                        <motion.svg
                                          key="checked"
                                          viewBox="0 0 16 16"
                                          fill="none"
                                          initial={{ scale: 0.65, opacity: 0 }}
                                          animate={{ scale: 1, opacity: 1 }}
                                          exit={{ scale: 0.5, opacity: 0 }}
                                          transition={CHECK_SPRING}
                                          className="size-3"
                                          aria-hidden="true"
                                        >
                                          <motion.path
                                            d="M3.2 8.4L6.4 11.6L12.8 4.8"
                                            stroke="currentColor"
                                            strokeWidth="2.4"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            initial={{ pathLength: 0 }}
                                            animate={{ pathLength: 1 }}
                                            transition={{
                                              duration: 0.24,
                                              delay: 0.04,
                                              ease: [0.22, 1, 0.36, 1],
                                            }}
                                          />
                                        </motion.svg>
                                      )}
                                    </AnimatePresence>
                                  </motion.button>

                                  <form
                                    onSubmit={(event) => handleSaveTodo(event, item)}
                                    className="min-w-0 flex-1"
                                  >
                                    <div
                                      onClick={draft ? undefined : () => handleToggleTodo(item.id)}
                                      className={draft ? undefined : "cursor-pointer select-none"}
                                    >
                                      {draft ? (
                                        <textarea
                                          autoFocus
                                          aria-label="待办内容"
                                          rows={1}
                                          value={draft.text}
                                          onChange={(event) =>
                                            setTodoEdit({
                                              id: item.id,
                                              text: event.currentTarget.value,
                                            })
                                          }
                                          onKeyDown={(event) => {
                                            const { isComposing, keyCode } = event.nativeEvent
                                            if (
                                              event.key === "Enter" &&
                                              !event.shiftKey &&
                                              !isComposing &&
                                              keyCode !== 229
                                            ) {
                                              event.preventDefault()
                                              event.currentTarget.form?.requestSubmit()
                                            }
                                          }}
                                          className="block max-h-32 min-h-[1lh] w-full resize-none rounded-sm bg-transparent text-[13.5px] leading-relaxed text-foreground outline-1 outline-offset-2 outline-ring [field-sizing:content]"
                                        />
                                      ) : (
                                        <p
                                          className={cn(
                                            "text-[13.5px] leading-relaxed break-words whitespace-pre-wrap transition-colors duration-300",
                                            item.done
                                              ? "text-muted-foreground/65"
                                              : "text-foreground/95"
                                          )}
                                        >
                                          <span
                                            className="bg-no-repeat transition-[background-size] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                            style={{
                                              backgroundImage:
                                                "linear-gradient(currentColor, currentColor)",
                                              backgroundPosition: "0 54%",
                                              backgroundSize: item.done
                                                ? "100% 1.25px"
                                                : "0% 1.25px",
                                            }}
                                          >
                                            {item.text}
                                          </span>
                                        </p>
                                      )}
                                      <span className="mt-0.5 block text-[10.5px] text-muted-foreground/55 tabular-nums">
                                        {formatTodoTime(item.createdAt)}
                                      </span>
                                    </div>

                                    <div
                                      className="todo-card-actions"
                                      data-editing={draft ? true : undefined}
                                    >
                                      <SimpleTooltip content={editLabel}>
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            if (draft) event.currentTarget.form?.requestSubmit()
                                            else setTodoEdit({ id: item.id, text: item.text })
                                          }}
                                          disabled={draft !== null && !draft.text.trim()}
                                          aria-label={editLabel}
                                          className="card-action-button"
                                        >
                                          {draft ? (
                                            <CheckIcon aria-hidden="true" size={14} />
                                          ) : (
                                            <PencilIcon aria-hidden="true" size={13} />
                                          )}
                                        </button>
                                      </SimpleTooltip>
                                      <SimpleTooltip content={secondaryLabel}>
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            if (draft) finishTodoEdit(event.currentTarget.form)
                                            else handleDeleteTodo(item.id)
                                          }}
                                          aria-label={secondaryLabel}
                                          className={cn("card-action-button", !draft && "card-action-danger")}
                                        >
                                          {draft ? (
                                            <XIcon aria-hidden="true" size={14} />
                                          ) : (
                                            <Trash2Icon aria-hidden="true" size={14} />
                                          )}
                                        </button>
                                      </SimpleTooltip>
                                    </div>
                                  </form>
                                </SpotlightCard>
                              </motion.li>
                            )
                          })
                        )}
                      </AnimatePresence>
                    </ul>
                  </OverlayScrollbarsComponent>
                </motion.div>
              ) : (
                <motion.div
                  key="drawer-notes"
                  custom={1}
                  variants={TAB_SLIDE_VARIANTS}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-4 flex min-h-0 flex-1 flex-col gap-3"
                >
                  <div className="flex items-center pb-0.5">
                    <SimpleTooltip content="新建便签" side="top">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        onClick={handleCreateNote}
                        aria-label="新建便签"
                        className="relative z-10 inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-dashed border-foreground/20 bg-foreground/[0.02] px-2.5 text-xs text-muted-foreground transition-colors hover:border-foreground/35 hover:bg-foreground/[0.06] hover:text-foreground"
                      >
                        <PlusIcon className="size-3.5" />
                        <span>新建</span>
                      </motion.button>
                    </SimpleTooltip>

                    <motion.div
                      ref={bindNoteChipsRef}
                      layoutScroll
                      onScroll={updateNoteScrollEdges}
                      style={
                        noteMaskImage
                          ? {
                              maskImage: noteMaskImage,
                              WebkitMaskImage: noteMaskImage,
                            }
                          : undefined
                      }
                      className={cn(
                        "no-scrollbar relative flex min-w-0 flex-1 items-center overflow-x-auto select-none",
                        isDraggingNoteChips && "cursor-grabbing"
                      )}
                    >
                      <div className="flex w-max shrink-0 items-center gap-1.5 py-0.5 pl-1.5">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {notes.map((note) => {
                          const active = currentNote?.id === note.id
                          return (
                            <motion.button
                              key={note.id}
                              data-note-tab-id={note.id}
                              layout="position"
                              type="button"
                              initial={{ opacity: 0, scale: 0.9, x: -8 }}
                              animate={{ opacity: 1, scale: 1, x: 0 }}
                              exit={{ opacity: 0, scale: 0.86 }}
                              transition={{
                                layout: {
                                  type: "spring",
                                  stiffness: 520,
                                  damping: 36,
                                  mass: 0.65,
                                },
                                scale: {
                                  type: "spring",
                                  stiffness: 460,
                                  damping: 28,
                                },
                                x: {
                                  type: "spring",
                                  stiffness: 460,
                                  damping: 30,
                                },
                                opacity: { duration: 0.16 },
                              }}
                              whileTap={{ scale: 0.96 }}
                              onClick={() => handleSelectNote(note.id)}
                              className={cn(
                                "inline-flex h-8 max-w-36 shrink-0 items-center truncate rounded-lg border px-2.5 text-xs transition-colors duration-200",
                                active
                                  ? "font-medium text-foreground"
                                  : "border-foreground/[0.08] bg-foreground/[0.03] text-muted-foreground hover:border-foreground/[0.14] hover:bg-foreground/[0.065] hover:text-foreground"
                              )}
                              style={
                                active
                                  ? {
                                      borderColor:
                                        "color-mix(in srgb, var(--ring) 48%, transparent)",
                                      backgroundColor: isDark
                                        ? "color-mix(in srgb, var(--ring) 16%, rgba(255, 255, 255, 0.03))"
                                        : "color-mix(in srgb, var(--ring) 12%, rgba(255, 255, 255, 0.88))",
                                    }
                                  : undefined
                              }
                            >
                              <motion.span
                                aria-hidden="true"
                                initial={false}
                                animate={{
                                  width: active ? 6 : 0,
                                  marginRight: active ? 6 : 0,
                                  scale: active ? 1 : 0.2,
                                  opacity: active ? 1 : 0,
                                }}
                                transition={{
                                  type: "spring",
                                  stiffness: 460,
                                  damping: 32,
                                  mass: 0.7,
                                }}
                                className="inline-block h-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: spotlightColor }}
                              />
                              <span className="truncate">
                                {note.title || "未命名便签"}
                              </span>
                            </motion.button>
                          )
                        })}
                      </AnimatePresence>
                      </div>
                    </motion.div>
                  </div>

                  {currentNote ? (
                    <div className="relative flex min-h-0 flex-1 flex-col">
                      <AnimatePresence
                        mode="wait"
                        initial={false}
                        custom={noteMotion}
                      >
                        <motion.div
                          key={currentNote.id}
                          custom={noteMotion}
                          variants={NOTE_STAGE_VARIANTS}
                          initial="enter"
                          animate="center"
                          exit="exit"
                          transition={
                            noteMotion.kind === "create"
                              ? {
                                  type: "spring",
                                  stiffness: 420,
                                  damping: 30,
                                  mass: 0.76,
                                }
                              : {
                                  duration: 0.18,
                                  ease: [0.22, 1, 0.36, 1],
                                }
                          }
                          className="flex min-h-0 flex-1 flex-col"
                        >
                        <SpotlightCard
                          theme={themeMode}
                          spotlightColor={spotlightColor}
                          intensity={isDark ? 0.1 : 0.28}
                          borderGlow={isDark ? 0.36 : 0.48}
                          spotlightSize={240}
                          softness={0.85}
                          proximity={52}
                          className="glass-input-field flex min-h-0 flex-1 flex-col rounded-xl p-0"
                          style={
                            {
                              "--spotlight-card-surface":
                                "var(--glass-card-surface)",
                              "--spotlight-card-border":
                                "var(--glass-card-border)",
                              "--spotlight-card-rim":
                                "var(--glass-rim-diagonal)",
                              "--spotlight-card-sheen":
                                "var(--glass-surface-sheen)",
                              "--spotlight-card-shadow": "none",
                            } as React.CSSProperties
                          }
                        >
                        <div className="flex items-center gap-1.5 border-b border-foreground/[0.07] px-3.5 py-2.5">
                          <input
                            type="text"
                            value={currentNote.title}
                            onChange={(e) =>
                              handleUpdateNote(currentNote.id, {
                                title: e.target.value,
                              })
                            }
                            placeholder="便签标题…"
                            aria-label="便签标题"
                            className="min-w-0 flex-1 bg-transparent text-sm font-semibold tracking-tight text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                          />
                          <SimpleTooltip content="复制内容" side="top">
                            <button
                              type="button"
                              onClick={() => void handleCopyNote()}
                              aria-label="复制便签内容"
                              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              {copiedNoteId === currentNote.id ? (
                                <CheckIcon className="size-3.5 text-foreground" />
                              ) : (
                                <CopyIcon className="size-3.5" />
                              )}
                            </button>
                          </SimpleTooltip>
                          <SimpleTooltip content="删除便签" side="top">
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(currentNote.id)}
                              aria-label="删除便签"
                              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              <Trash2Icon className="size-3.5" />
                            </button>
                          </SimpleTooltip>
                        </div>

                        <Suspense
                          fallback={
                            <div className="flex min-h-60 flex-1 items-center justify-center text-xs text-muted-foreground/70">
                              正在加载编辑器…
                            </div>
                          }
                        >
                          <NoteRichEditor
                            noteId={currentNote.id}
                            content={currentNote.content}
                            themeMode={themeMode}
                            spotlightColor={spotlightColor}
                            onChange={(nextHtml) =>
                              handleUpdateNote(currentNote.id, {
                                content: nextHtml,
                              })
                            }
                          />
                        </Suspense>

                        <div className="flex items-center justify-between border-t border-foreground/[0.06] bg-foreground/[0.015] px-4 py-2 text-[11px] text-muted-foreground/80">
                          <span className="tabular-nums">
                            {noteStats.chars} 字
                            {noteStats.lines > 0 ? ` · ${noteStats.lines} 行` : ""}
                          </span>
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <span
                              aria-hidden="true"
                              className={cn(
                                "size-1.5 rounded-full",
                                unsavedNotes ? "bg-amber-500" : noteSave.status === "saved" ? "bg-emerald-500" : "bg-muted-foreground/55"
                              )}
                            />
                            <span>
                              {unsavedNotes
                                ? "尚未保存"
                                : noteSave.status === "saved"
                                  ? `已自动保存 · ${new Intl.DateTimeFormat("zh-CN", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    }).format(new Date(currentNote.updatedAt))}`
                                  : "编辑后自动保存"}
                            </span>
                          </span>
                        </div>
                        </SpotlightCard>
                      </motion.div>
                    </AnimatePresence>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-foreground/[0.1] bg-foreground/[0.02] p-8 text-center">
                      <span className="flex size-10 items-center justify-center rounded-lg bg-foreground/[0.05] text-muted-foreground">
                        <StickyNoteIcon className="size-4.5" />
                      </span>
                      <div className="flex flex-col gap-1">
                        <p className="text-[13.5px] font-medium text-foreground/90">
                          还没有随手便签
                        </p>
                        <p className="text-xs text-muted-foreground/80">
                          创建一个便签记录灵感、草稿或常用指令。
                        </p>
                      </div>
                      <SpotlightCard
                        theme={themeMode}
                        spotlightColor={spotlightColor}
                        intensity={isDark ? 0.22 : 0.34}
                        borderGlow={isDark ? 0.65 : 0.7}
                        spotlightSize={150}
                        softness={0.85}
                        proximity={40}
                        className="rounded-full p-0 transition-transform duration-150 active:scale-[0.96]"
                        style={
                          {
                            "--spotlight-card-surface": isDark
                              ? `color-mix(in srgb, ${spotlightColor} 20%, rgba(255, 255, 255, 0.07))`
                              : `color-mix(in srgb, ${spotlightColor} 18%, rgba(255, 255, 255, 0.84))`,
                            "--spotlight-card-border": isDark
                              ? `color-mix(in srgb, ${spotlightColor} 50%, rgba(255, 255, 255, 0.18))`
                              : `color-mix(in srgb, ${spotlightColor} 46%, rgba(15, 23, 42, 0.14))`,
                            "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                            "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                            "--spotlight-card-shadow": isDark
                              ? `0 8px 22px -10px color-mix(in srgb, ${spotlightColor} 48%, transparent)`
                              : `0 8px 20px -10px color-mix(in srgb, ${spotlightColor} 36%, rgba(15, 23, 42, 0.1))`,
                          } as React.CSSProperties
                        }
                      >
                        <button
                          type="button"
                          onClick={handleCreateNote}
                          className="inline-flex h-8.5 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-foreground transition-colors"
                        >
                          <PlusIcon className="size-3.5 stroke-[2.2]" />
                          <span>新建便签</span>
                        </button>
                      </SpotlightCard>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </LayoutGroup>
    </MorphSurface>
  )
}
