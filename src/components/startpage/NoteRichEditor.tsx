import { useEffect, useLayoutEffect, useRef } from "react"
import { shortcutModifier } from "@/lib/pageShortcuts"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Code from "@tiptap/extension-code"
import Placeholder from "@tiptap/extension-placeholder"
import TaskList from "@tiptap/extension-task-list"
import TaskItem from "@tiptap/extension-task-item"
import { OverlayScrollbarsComponent, type OverlayScrollbarsComponentRef } from "overlayscrollbars-react"
import { panelScrollOptions } from "@/lib/scrollbars"
import {
  BoldIcon,
  CodeIcon,
  Heading2Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  SquareCodeIcon,
  StrikethroughIcon,
} from "lucide-react"
import { cn } from "cn"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { normalizeNoteHtml } from "@/lib/noteContent"
import type { ThemeMode } from "@/types/startpage"

const NonInclusiveCode = Code.extend({
  inclusive: false,
})

interface NoteRichEditorProps {
  noteId: string
  content: string
  themeMode: ThemeMode
  spotlightColor: string
  onChange: (nextHtml: string) => void
}

export default function NoteRichEditor({
  noteId,
  content,
  themeMode,
  spotlightColor,
  onChange,
}: NoteRichEditorProps) {
  const isDark = themeMode === "dark"
  const scrollRef = useRef<OverlayScrollbarsComponentRef>(null)
  const onChangeRef = useRef(onChange)
  const lastEmittedRef = useRef<string>(normalizeNoteHtml(content))
  const lastNoteIdRef = useRef<string>(noteId)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        code: false,
        heading: { levels: [2, 3] },
        link: {
          openOnClick: true,
          autolink: true,
          linkOnPaste: true,
          HTMLAttributes: {
            target: "_blank",
            rel: "noopener noreferrer",
          },
        },
      }),
      NonInclusiveCode,
      Placeholder.configure({
        placeholder:
          "随手记录灵感、命令片段… 支持 - 列表、[] 任务、# 标题、``` 代码块",
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
    ],
    content: normalizeNoteHtml(content),
    editorProps: {
      attributes: {
        class: "onll-tiptap focus:outline-none",
        spellcheck: "false",
        "aria-label": "便签正文",
      },
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.isEmpty ? "" : instance.getHTML()
      lastEmittedRef.current = html
      onChangeRef.current(html)
    },
  })

  // Tiptap can attach its document after the viewport was initialized empty.
  // Measure once when that editor mounts, before painting its first lines.
  useLayoutEffect(() => {
    if (editor) scrollRef.current?.osInstance()?.update()
  }, [editor])

  useEffect(() => {
    if (!editor) return
    const normalized = normalizeNoteHtml(content)
    const noteChanged = lastNoteIdRef.current !== noteId
    if (!noteChanged && normalized === lastEmittedRef.current) return
    lastNoteIdRef.current = noteId
    lastEmittedRef.current = normalized
    editor.commands.setContent(normalized, { emitUpdate: false })
  }, [editor, noteId, content])

  const activeState = useEditorState({
    editor,
    selector: (ctx) => ({
      heading: ctx.editor?.isActive("heading", { level: 2 }) ?? false,
      bold: ctx.editor?.isActive("bold") ?? false,
      strike: ctx.editor?.isActive("strike") ?? false,
      code: ctx.editor?.isActive("code") ?? false,
      bulletList: ctx.editor?.isActive("bulletList") ?? false,
      orderedList: ctx.editor?.isActive("orderedList") ?? false,
      taskList: ctx.editor?.isActive("taskList") ?? false,
      codeBlock: ctx.editor?.isActive("codeBlock") ?? false,
    }),
  })

  const toolbarGroups: {
    id: string
    items: {
      id: string
      label: string
      active: boolean
      Icon: typeof BoldIcon
      action: () => void
    }[]
  }[] = [
    {
      id: "inline",
      items: [
        {
          id: "heading",
          label: "标题 (## )",
          active: activeState?.heading ?? false,
          Icon: Heading2Icon,
          action: () =>
            editor?.chain().focus().toggleHeading({ level: 2 }).run(),
        },
        {
          id: "bold",
          label: `加粗 (${shortcutModifier}+B)`,
          active: activeState?.bold ?? false,
          Icon: BoldIcon,
          action: () => editor?.chain().focus().toggleBold().run(),
        },
        {
          id: "strike",
          label: "删除线",
          active: activeState?.strike ?? false,
          Icon: StrikethroughIcon,
          action: () => editor?.chain().focus().toggleStrike().run(),
        },
        {
          id: "code",
          label: "行内代码 (`code`)",
          active: activeState?.code ?? false,
          Icon: CodeIcon,
          action: () => editor?.chain().focus().toggleCode().run(),
        },
      ],
    },
    {
      id: "blocks",
      items: [
        {
          id: "bullet",
          label: "无序列表 (- )",
          active: activeState?.bulletList ?? false,
          Icon: ListIcon,
          action: () => editor?.chain().focus().toggleBulletList().run(),
        },
        {
          id: "ordered",
          label: "有序列表 (1. )",
          active: activeState?.orderedList ?? false,
          Icon: ListOrderedIcon,
          action: () => editor?.chain().focus().toggleOrderedList().run(),
        },
        {
          id: "task",
          label: "任务清单 ([ ] )",
          active: activeState?.taskList ?? false,
          Icon: ListTodoIcon,
          action: () => editor?.chain().focus().toggleTaskList().run(),
        },
        {
          id: "codeBlock",
          label: "代码块 (```)",
          active: activeState?.codeBlock ?? false,
          Icon: SquareCodeIcon,
          action: () => editor?.chain().focus().toggleCodeBlock().run(),
        },
      ],
    },
  ]

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      style={
        {
          "--tiptap-accent": spotlightColor,
        } as React.CSSProperties
      }
    >
      <div
        role="toolbar"
        aria-label="便签格式工具栏"
        className="flex h-8.5 shrink-0 items-center gap-1 border-b border-foreground/[0.06] bg-foreground/[0.015] px-2.5"
      >
        {toolbarGroups.map((group, groupIdx) => (
          <div key={group.id} className="flex items-center gap-0.5">
            {groupIdx > 0 && (
              <span
                aria-hidden="true"
                className="mx-1 h-3.5 w-px bg-foreground/[0.1]"
              />
            )}
            {group.items.map(({ id, label, active, Icon, action }) => (
              <SimpleTooltip key={id} content={label} side="top">
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={action}
                  className={cn(
                    "flex size-6.5 items-center justify-center rounded-md border border-transparent transition-all duration-150",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground/80 hover:bg-foreground/[0.07] hover:text-foreground"
                  )}
                  style={
                    active
                      ? {
                          backgroundColor: isDark
                            ? `color-mix(in srgb, ${spotlightColor} 20%, rgba(255, 255, 255, 0.08))`
                            : `color-mix(in srgb, ${spotlightColor} 18%, rgba(255, 255, 255, 0.85))`,
                          borderColor: `color-mix(in srgb, ${spotlightColor} 44%, transparent)`,
                        }
                      : undefined
                  }
                >
                  <Icon className="size-3.5 stroke-[2]" />
                </button>
              </SimpleTooltip>
            ))}
          </div>
        ))}
      </div>

      <OverlayScrollbarsComponent
        ref={scrollRef}
        options={panelScrollOptions}
        className="min-h-0 flex-1"
      >
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              editor?.chain().focus("end").run()
            }
          }}
          className="notes-document min-h-full cursor-text px-4 py-3"
        >
          <EditorContent editor={editor} />
        </div>
      </OverlayScrollbarsComponent>
    </div>
  )
}
