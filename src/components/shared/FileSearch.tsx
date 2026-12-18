import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { ArrowDown, ArrowUp, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useTranslation } from "@/hooks/useTranslation"

export function FileSearch({ content, editorRef, onClose, onMatchChange }: {
  content: string
  editorRef: RefObject<HTMLTextAreaElement | null>
  onClose: () => void
  onMatchChange: (match: { start: number; end: number } | null) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const matches = useMemo(() => {
    if (!query) return []
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")
    const offsets: number[] = []
    for (const match of content.matchAll(pattern)) offsets.push(match.index)
    return offsets
  }, [content, query])
  const selectedIndex = matches.length ? index % matches.length : 0
  const start = matches[selectedIndex]
  const end = start === undefined ? undefined : start + query.length
  useEffect(() => { inputRef.current?.focus() }, [])
  useEffect(() => {
    onMatchChange(start === undefined || end === undefined ? null : { start, end })
  }, [start, end, onMatchChange])
  useEffect(() => {
    const editor = editorRef.current
    if (!editor || start === undefined || end === undefined) return
    // The overlay uses source offsets, but the textarea collapses CRLF to LF.
    const before = content.slice(0, start).replace(/\r\n?/g, "\n")
    const selectedText = content.slice(start, end).replace(/\r\n?/g, "\n")
    editor.setSelectionRange(before.length, before.length + selectedText.length)
    const style = getComputedStyle(editor)
    const lineHeight = parseFloat(style.lineHeight) || 21.125
    const line = before.split("\n").length - 1
    const column = before.length - (before.lastIndexOf("\n") + 1)
    // Keep the search input focused while revealing the selected source match.
    editor.scrollTop = Math.max(0, line * lineHeight - editor.clientHeight / 2)
    editor.scrollLeft = Math.max(0, column * (parseFloat(style.fontSize) || 13) * 0.61 - editor.clientWidth / 2)
    editor.dispatchEvent(new Event("scroll"))
  }, [start, end, content, editorRef])
  function step(delta: number) {
    if (matches.length) setIndex((selectedIndex + delta + matches.length) % matches.length)
  }
  function close() {
    onClose()
    editorRef.current?.focus()
  }
  return <div className="flex shrink-0 items-center gap-1 border-b px-3 py-1.5" onKeyDown={event => {
    if (event.nativeEvent.isComposing) return
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close() }
  }}>
    <Input
      data-file-search ref={inputRef} aria-label={t("Find in file")} placeholder={t("Find in file")}
      value={query} className="h-8 min-w-0 flex-1"
      onChange={event => { setQuery(event.target.value); setIndex(0) }}
      onKeyDown={event => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return
        event.preventDefault()
        step(event.shiftKey ? -1 : 1)
      }}
    />
    <span role="status" className="shrink-0 text-xs text-muted-foreground">{query ? matches.length ? `${selectedIndex + 1} / ${matches.length}` : t("No matches") : ""}</span>
    <Button variant="ghost" size="icon-sm" disabled={!matches.length} aria-label={t("Previous match")} onClick={() => step(-1)}><ArrowUp /></Button>
    <Button variant="ghost" size="icon-sm" disabled={!matches.length} aria-label={t("Next match")} onClick={() => step(1)}><ArrowDown /></Button>
    <Button variant="ghost" size="icon-sm" aria-label={t("Close file search")} onClick={close}><X /></Button>
  </div>
}
