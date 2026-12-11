import { useTranslation } from "@/hooks/useTranslation"
import { useCallback, useMemo, useRef, type RefObject } from "react"
import { cn } from "@/lib/utils"
import { getLangFromPath } from "@/lib/shiki"
import { useHighlightedTokens } from "@/hooks/useHighlightedTokens"
import { useIsDarkMode } from "@/hooks/useIsDarkMode"

interface HighlightedEditorProps {
  value: string
  onChange: (v: string) => void
  readOnly: boolean
  filePath: string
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
  ariaLabel,
  textareaRef,
  onKeyDown,
  onSelect,
}: HighlightedEditorProps) {
  const { t } = useTranslation()
  const isDark = useIsDarkMode()
  const editorRef = useRef<HTMLDivElement>(null)

  const lang = getLangFromPath(filePath)
  const tokens = useHighlightedTokens(value, lang, isDark, 80)
  const lineNumbers = useMemo(() => {
    if (!showLineNumbers) return null
    const lineCount = value.split(/\r\n?|\n/).length
    return Array.from({ length: lineCount }, (_, index) => index + 1).join("\n")
  }, [showLineNumbers, value])

  // The textarea owns scrolling, including the extra space its scrollbars take.
  const handleScroll = useCallback((event: React.UIEvent<HTMLTextAreaElement>) => {
    const { scrollLeft, scrollTop } = event.currentTarget
    const style = editorRef.current?.style
    style?.setProperty("--editor-scroll-x", `${-scrollLeft}px`)
    style?.setProperty("--editor-scroll-y", `${-scrollTop}px`)
  }, [])

  return (
    <div ref={editorRef} className={cn("flex min-h-0 min-w-0 flex-1 overflow-hidden", showLineNumbers ? "bg-slate-100 dark:bg-slate-900" : "bg-background")}>
      {lineNumbers !== null && (
        <div aria-hidden className="min-w-12 shrink-0 select-none overflow-hidden border-r border-slate-300 bg-slate-200 text-right text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
          <div className={cn(codeTypography, "translate-y-[var(--editor-scroll-y,0px)] whitespace-pre px-3 py-4 tabular-nums")}>
            {lineNumbers}
          </div>
        </div>
      )}
      <div className="relative min-w-0 flex-1 overflow-hidden">
        {/* Highlighted layer behind the transparent textarea. */}
        <div
          aria-hidden
          className={cn(
            codeTypography,
            "pointer-events-none absolute inset-0 p-4 text-foreground [transform:translate(var(--editor-scroll-x,0px),var(--editor-scroll-y,0px))]",
            showLineNumbers ? "whitespace-pre" : "whitespace-pre-wrap break-words",
          )}
        >
          {tokens ? (
            tokens.map((line, i) => (
              <span key={i}>
                {line.map((token, j) => (
                  <span key={j} style={{ color: token.color }}>{token.content}</span>
                ))}
                {i < tokens.length - 1 && "\n"}
              </span>
            ))
          ) : value}
        </div>

        <textarea
          ref={textareaRef}
          aria-label={ariaLabel}
          value={value}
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
