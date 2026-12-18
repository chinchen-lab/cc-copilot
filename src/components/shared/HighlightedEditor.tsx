import { useTranslation } from "@/hooks/useTranslation"
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react"
import { cn } from "@/lib/utils"
import { canHighlightDiff } from "@/lib/diffHighlight"
import { getLangFromPath } from "@/lib/shiki"
import { useHighlightedTokens } from "@/hooks/useHighlightedTokens"
import { useIsDarkMode } from "@/hooks/useIsDarkMode"

interface HighlightedEditorProps {
  value: string
  onChange: (v: string) => void
  readOnly: boolean
  filePath: string
  searchMatch?: { start: number; end: number } | null
  showLineNumbers?: boolean
  ariaLabel?: string
  textareaRef?: RefObject<HTMLTextAreaElement | null>
  onKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
  onSelect?: (event: React.SyntheticEvent<HTMLTextAreaElement>) => void
}

const codeTypography = "font-mono text-[0.8125rem] leading-relaxed"

export function HighlightedEditor({
  value,
  onChange,
  readOnly,
  filePath,
  showLineNumbers = false,
  searchMatch,
  ariaLabel,
  textareaRef,
  onKeyDown,
  onSelect,
}: HighlightedEditorProps) {
  const { t } = useTranslation()
  const isDark = useIsDarkMode()
  const editorRef = useRef<HTMLDivElement>(null)

  const [viewport, setViewport] = useState({ top: 0, height: 600, lineHeight: 21.125 })
  // Match the DOM value so React doesn't reset the selection on every render
  // when the source has Windows line endings.
  const editorValue = useMemo(() => value.replace(/\r\n?/g, "\n"), [value])
  const lines = useMemo(() => value.split(/\r\n?|\n/), [value])
  const lineOffsets = useMemo(() => {
    let offset = 0
    return lines.map(line => {
      const start = offset
      offset += line.length
      offset += value[offset] === "\r" && value[offset + 1] === "\n" ? 2 : 1
      return start
    })
  }, [lines, value])
  const lang = useMemo(() => canHighlightDiff(value, "") ? getLangFromPath(filePath) : null, [filePath, value])
  // Shiki recognizes LF and CRLF. Convert lone CR without changing offsets.
  const tokenSource = useMemo(() => value.replace(/\r(?!\n)/g, "\n"), [value])
  const tokens = useHighlightedTokens(tokenSource, lang, isDark, 80)
  // The textarea retains the complete source; only its painted overlay is windowed.
  const start = showLineNumbers ? Math.max(0, Math.floor(viewport.top / viewport.lineHeight) - 10) : 0
  const end = showLineNumbers ? Math.min(lines.length, Math.ceil((viewport.top + viewport.height) / viewport.lineHeight) + 10) : lines.length
  const visibleLines = lines.slice(start, end)
  const lineNumbers = showLineNumbers ? visibleLines.map((_, index) => start + index + 1).join("\n") : null
  const offsetY = start * viewport.lineHeight

  useLayoutEffect(() => {
    const editor = editorRef.current?.querySelector("textarea")
    if (!editor) return
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 21.125
      setViewport({ top: editor.scrollTop, height: editor.clientHeight || 600, lineHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(editor)
    return () => observer.disconnect()
  }, [showLineNumbers, filePath])

  // The textarea owns scrolling, including the extra space its scrollbars take.
  const handleScroll = useCallback((event: React.UIEvent<HTMLTextAreaElement>) => {
    const { scrollLeft, scrollTop, clientHeight } = event.currentTarget
    const style = editorRef.current?.style
    style?.setProperty("--editor-scroll-x", `${-scrollLeft}px`)
    style?.setProperty("--editor-scroll-y", `${-scrollTop}px`)
    if (showLineNumbers) setViewport(current => ({ ...current, top: scrollTop, height: clientHeight || current.height }))
  }, [showLineNumbers])

  function paintText(text: string, offset: number) {
    if (!searchMatch || searchMatch.end <= offset || searchMatch.start >= offset + text.length) return text
    const from = Math.max(0, searchMatch.start - offset)
    const to = Math.min(text.length, searchMatch.end - offset)
    return <>{text.slice(0, from)}<mark className="bg-yellow-300/60 text-inherit dark:bg-yellow-500/40">{text.slice(from, to)}</mark>{text.slice(to)}</>
  }

  return (
    <div ref={editorRef} className={cn("flex min-h-0 min-w-0 flex-1 overflow-hidden", showLineNumbers ? "bg-slate-100 dark:bg-slate-900" : "bg-background")}>
      {lineNumbers !== null && (
        <div aria-hidden style={{ minWidth: `${Math.max(3, String(lines.length).length) + 3}ch` }} className="min-w-12 shrink-0 select-none overflow-hidden border-r border-slate-300 bg-slate-200 text-right text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
          <div style={{ position: "relative", top: offsetY }} className={cn(codeTypography, "translate-y-[var(--editor-scroll-y,0px)] whitespace-pre px-3 py-4 tabular-nums")}>
            {lineNumbers}
          </div>
        </div>
      )}
      <div className="relative min-w-0 flex-1 overflow-hidden">
        {/* Highlighted layer behind the transparent textarea. */}
        <div
          aria-hidden
          style={{ top: offsetY }}
          className={cn(
            codeTypography,
            "pointer-events-none absolute inset-0 p-4 text-foreground [transform:translate(var(--editor-scroll-x,0px),var(--editor-scroll-y,0px))]",
            showLineNumbers ? "whitespace-pre" : "whitespace-pre-wrap break-words",
          )}
        >
          {tokens ? (
            tokens.slice(start, end).map((line, i) => (
              <span key={i}>
                {line.map((token, j) => (
                  <span key={j} style={{ color: token.color }}>{paintText(token.content, token.offset)}</span>
                ))}
                {i < end - start - 1 && "\n"}
              </span>
            ))
          ) : searchMatch ? visibleLines.map((line, index) => <span key={index}>
            {paintText(line, lineOffsets[start + index])}{index < visibleLines.length - 1 && "\n"}
          </span>) : visibleLines.join("\n")}
        </div>

        <textarea
          ref={textareaRef}
          aria-label={ariaLabel}
          value={editorValue}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={onKeyDown}
          onSelect={onSelect}
          readOnly={readOnly}
          spellCheck={false}
          wrap={showLineNumbers ? "off" : undefined}
          className={cn(
            codeTypography,
            "absolute inset-0 size-full resize-none bg-transparent p-4 text-transparent caret-foreground outline-none selection:bg-selection",
            "scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border",
            showLineNumbers && "whitespace-pre",
            readOnly && "cursor-default",
          )}
          placeholder={t("Empty file")}
        />
      </div>
    </div>
  )
}
