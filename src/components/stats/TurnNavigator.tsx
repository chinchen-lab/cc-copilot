import { useTranslation } from "@/hooks/useTranslation"
import { useMemo, useState } from "react"
import { Virtualizer } from "virtua"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { SectionHeading } from "@/components/stats/SectionHeading"
import type { Turn } from "../../../shared/session/types"
import { truncate } from "@/lib/format"
import { getUserMessageText } from "../../../shared/session/parser"
import { generatedPromptSummary } from "@/lib/userMessageContent"
import { splitMessageBatch } from "../../../shared/session/messageBatch"
import { useSessionNamer } from "@/hooks/useSessionNamer"
import { turnKeysOf } from "@/lib/timelineScroll/turnKeys"
import { Button } from "@/components/ui/button"

const VIRTUALIZE_THRESHOLD = 100

interface TurnNavigatorProps {
  turns: Turn[]
  onJumpToTurn?: (turnIndex: number, toolCallId?: string) => void
  standalone?: boolean
  showTurnNumbers?: boolean
}

export function TurnNavigator({ turns, onJumpToTurn, standalone = false, showTurnNumbers = true }: TurnNavigatorProps): React.JSX.Element | null {
  const { t } = useTranslation()
  // By key: older turns arriving in front shift every index.
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const keys = useMemo(() => turnKeysOf(turns), [turns])
  const nameOf = useSessionNamer()

  if (turns.length === 0) return null

  function renderTurn(turn: Turn, index: number) {
    const text = getUserMessageText(turn.userMessage)
    const messages = splitMessageBatch(text)
    const first = generatedPromptSummary(messages[0]!, nameOf) ?? messages[0]!
    const preview = messages.length > 1 ? t("{0} messages: {1}", { "0": messages.length, "1": first }) : first
    const key = keys[index]
    const isActive = activeKey === key
    return (
      <Button
        key={key}
        type="button"
        variant="ghost"
        aria-current={isActive ? "true" : undefined}
        onClick={() => {
          setActiveKey(key)
          onJumpToTurn?.(index)
        }}
        className={cn(
          "group h-auto w-full justify-start gap-2 px-2 py-1.5 text-left font-normal",
          isActive
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        {showTurnNumbers && (
          <span className="mt-0.5 shrink-0 font-mono text-xs text-muted-foreground">
            {String(index + 1).padStart(2, "0")}
          </span>
        )}
        <span className={cn("min-w-0 flex-1 text-xs", standalone ? "line-clamp-2 whitespace-normal break-words" : "truncate")}>
          {preview ? truncate(preview, standalone ? 140 : 50) : t("(no message)")}
        </span>
        {turn.toolCalls.length > 0 && (
          <Badge variant="secondary" className="shrink-0 font-normal">
            {turn.toolCalls.length}
          </Badge>
        )}
      </Button>
    )
  }

  return (
    <section className={standalone ? "min-h-0 flex-1 overflow-y-auto px-2 pb-2" : undefined}>
      {!standalone && <SectionHeading>{t("Turns (")}{turns.length})</SectionHeading>}
      {standalone && turns.length > VIRTUALIZE_THRESHOLD ? (
        <Virtualizer data={turns} itemSize={32}>{renderTurn}</Virtualizer>
      ) : (
        <div className={cn("flex flex-col gap-0.5", !standalone && "max-h-[400px] overflow-y-auto pr-2")}>
          {turns.map(renderTurn)}
        </div>
      )}
    </section>
  )
}
