import { memo } from "react"
import { useTranslation } from "@/hooks/useTranslation"
import { extractPullRequests } from "../../../shared/session/prLinks"
import { getCommandText } from "../../../shared/session/toolSummary"
import type { ToolCall, Turn } from "../../../shared/session/types"
import { toolCallFailed } from "@/lib/toolActivity"

const CHECK = /^(?:(?:bun|npm|yarn|pnpm)(?: run)? (?:test|lint|typecheck|check|build)(?=[: \t]|$)|cargo (?:test|check|clippy)|(?:npx |bunx )?(?:vitest|jest|tsc|eslint)|(?:python3? -m )?pytest|go test)\b/

type CheckOutcome = "passed" | "failed" | "skipped" | "unverified"

const CHECK_LABEL_KEYS: Record<CheckOutcome, string> = {
  passed: "{0} passed",
  failed: "{0} failed",
  skipped: "{0} skipped",
  unverified: "{0} unverified",
}

export function checkResult(call: ToolCall): CheckOutcome | null {
  const command = getCommandText(call.input).trim()
  if (!CHECK.test(command)) return null
  if (toolCallFailed(call)) return "failed"
  if (call.result === null || call.resultRef || call.awaitingReview || /[;&|\n]/.test(command)) return "unverified"
  if (/\b(?:exit(?:ed with)? code|exit status)[: ]+[1-9]|\b[1-9]\d* fail(?:ed)?\b|^FAIL\s/im.test(call.result)) return "failed"
  if (/\b(?:skipped all|all tests (?:were )?skipped|no tests found)\b/i.test(call.result)) return "skipped"
  if (/\brunning with session\b/i.test(call.result)) return "unverified"
  if (/\b(?:exit(?:ed with)? code|exit status)[: ]+0\b|\b[1-9]\d* (?:passed|pass)\b/i.test(call.result)) return "passed"
  return "unverified"
}

export const TurnReview = memo(function TurnReview({ turn, edited }: { turn: Turn; edited: boolean }) {
  const { t } = useTranslation()
  const counts: Record<CheckOutcome, number> = { passed: 0, failed: 0, skipped: 0, unverified: 0 }
  const calls = [...turn.toolCalls, ...turn.subAgentActivity.flatMap((message) => message.toolCalls)]
  for (const call of calls) {
    const result = checkResult(call)
    if (result) counts[result]++
  }
  const prs = extractPullRequests([{ ...turn, toolCalls: calls }])
  const labels = (Object.entries(counts) as [CheckOutcome, number][])
    .filter(([, count]) => count)
    .map(([label, count]) => t(CHECK_LABEL_KEYS[label], { "0": count }))
  if (!edited && !labels.length && !prs.length) return null
  return <div className="flex flex-wrap items-center gap-2 px-1 py-1 text-xs text-muted-foreground" aria-label={t("Turn review")}>
    <span className={counts.failed ? "text-destructive" : undefined}>
      {labels.length ? t("Check commands · {0}", { "0": labels.join(" · ") }) : t("No checks recorded")}
    </span>
    {prs.map((pr) => <a key={pr.url} href={pr.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
      {pr.repo} #{pr.number} ↗
    </a>)}
  </div>
})
