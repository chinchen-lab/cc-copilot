import { useTranslation } from "@/hooks/useTranslation"
import { useTokenUsage, type UsageData } from "@/hooks/useTokenUsage"
import { agentShortName } from "@/lib/agents/presentation"
import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip"
import { DEFAULT_AGENT_KIND, type AgentKind } from "@/lib/agents"
import { formatTokenCount } from "@/lib/format"
import { formatMinorUnits } from "@/lib/localCommandReports"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"

type UsageLevel = "nominal" | "caution" | "warning" | "danger"

/** Quota bands. Nominal reads neutral — only pressure earns a colour. */
function usageLevel(pct: number): UsageLevel {
  if (pct >= 90) return "danger"
  if (pct >= 80) return "warning"
  if (pct >= 60) return "caution"
  return "nominal"
}

const USAGE_TEXT_COLOR: Record<UsageLevel, string> = {
  nominal: "text-muted-foreground",
  caution: "text-warning",
  warning: "text-warning",
  danger: "text-destructive",
}

function levelColor(pct: number | undefined): string {
  return USAGE_TEXT_COLOR[pct == null ? "nominal" : usageLevel(pct)]
}

type Credits = NonNullable<UsageData["extraUsage"]> & { usedCredits: number }

function isSpendingCredits(extra: UsageData["extraUsage"]): extra is Credits {
  return !!extra?.isEnabled && extra.usedCredits != null
}

/** Share of the monthly credit limit spent; undefined when there is no limit. */
function creditsPct({ usedCredits, monthlyLimit, utilization }: Credits): number | undefined {
  if (monthlyLimit == null) return undefined
  return utilization ?? (monthlyLimit > 0 ? usedCredits / monthlyLimit * 100 : 0)
}

/** Plan utilization, credits spent for an account without plan windows, or explicit unavailable state. */
function headline(usage: UsageData): { text: string; pct?: number } | null {
  const planPct = usage.fiveHour?.utilization ?? usage.sevenDay?.utilization ?? usage.monthlyUsage?.utilization
  if (planPct != null) return { text: `${planPct.toFixed(0)}%`, pct: planPct }
  const credits = usage.extraUsage
  if (isSpendingCredits(credits)) return { text: formatMinorUnits(credits.usedCredits, credits.currency), pct: creditsPct(credits) }
  if (usage.monthlyUsage || usage.creditBalance || usage.creditsUnlimited || usage.quotaUnavailable) return { text: "—" }
  return null
}

function CreditsSection({ credits }: { credits: Credits }) {
  const { t } = useTranslation()
  const pct = creditsPct(credits)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{t("Usage credits")}</span>
        <span className="font-semibold">{t("{0} spent", { "0": formatMinorUnits(credits.usedCredits, credits.currency) })}</span>
      </div>
      {credits.monthlyLimit == null || pct == null ? (
        <div className="text-xs text-muted-foreground">{t("No monthly limit")}</div>
      ) : (
        <>
          <Progress value={Math.min(pct, 100)} />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("{0} monthly limit", { "0": formatMinorUnits(credits.monthlyLimit, credits.currency) })}</span>
            <span className={cn("font-semibold", levelColor(pct))}>{t("{0}% used", { "0": pct.toFixed(1) })}</span>
          </div>
        </>
      )}
    </div>
  )
}

export function TokenUsageDetails({ usage }: { usage: UsageData }) {
  const { language, t } = useTranslation()
  const rows: {
    label: string
    pct?: number
    resetsAt?: string
    remaining?: number
    limit?: number
    detail?: string
    note?: string
  }[] = []

  if (usage.fiveHour) rows.push({ label: usage.fiveHour.label ?? "5-hour", pct: usage.fiveHour.utilization, resetsAt: usage.fiveHour.resetsAt, remaining: usage.fiveHour.remaining, limit: usage.fiveHour.limit })
  if (usage.sevenDay) rows.push({ label: usage.sevenDay.label ?? "7-day", pct: usage.sevenDay.utilization, resetsAt: usage.sevenDay.resetsAt })
  if (usage.sevenDayOpus) rows.push({ label: "Opus", pct: usage.sevenDayOpus.utilization, resetsAt: usage.sevenDayOpus.resetsAt })
  if (usage.sevenDaySonnet) rows.push({ label: "Sonnet", pct: usage.sevenDaySonnet.utilization, resetsAt: usage.sevenDaySonnet.resetsAt })
  const monthly = usage.monthlyUsage
  if (monthly) {
    const amount = (value: number) => monthly.unit === "usd"
      ? new Intl.NumberFormat(language, { style: "currency", currency: "USD", maximumFractionDigits: 6 }).format(value)
      : t("{0} credits", { "0": value.toLocaleString(language, { maximumFractionDigits: 3 }) })
    const detail = monthly.used === undefined
      ? undefined
      : monthly.limit === undefined
        ? t("{0} spent", { "0": amount(monthly.used) })
        : t("{0} of {1} used", { "0": amount(monthly.used), "1": amount(monthly.limit) })
    rows.push({
      label: t("Personal monthly usage"),
      pct: monthly.utilization,
      resetsAt: monthly.unlimited ? undefined : monthly.resetsAt,
      detail,
      note: monthly.unlimited ? t("No monthly limit") : undefined,
    })
  }

  return (
    <div className="flex min-w-[200px] flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="shrink-0 text-xs font-medium uppercase tracking-wide">{usage.agentKind ? agentShortName(usage.agentKind) : t("Agent")} {t("usage")}</span>
        <span className="flex min-w-0 items-center gap-1.5">
          {usage.workspaceName && (
            <span className="truncate text-xs text-muted-foreground" title={usage.workspaceName}>
              {usage.workspaceName}
            </span>
          )}
          {usage.subscriptionType && (
            <Badge variant="secondary">
              {usage.subscriptionType}
            </Badge>
          )}
        </span>
      </div>
      {usage.accountLogin && <div className="truncate text-xs text-muted-foreground">@{usage.accountLogin}</div>}
      {usage.quotaUnavailable && <p className="max-w-64 text-xs text-muted-foreground">{t("This account does not report a usage quota.")}</p>}
      {rows.map((r) => {
        const resetMs = r.resetsAt && usage.fetchedAt != null
          ? new Date(r.resetsAt).getTime() - usage.fetchedAt
          : null
        const resetH = resetMs != null && Number.isFinite(resetMs) && resetMs > 0
          ? Math.ceil(resetMs / 3_600_000)
          : null
        const resetHours = resetH ?? 0
        const resetDays = resetMs != null && resetMs >= 86_400_000 ? Math.floor(resetHours / 24) : 0
        const resetLabel = resetDays > 0
          ? `${t(resetDays === 1 ? "{0} Day" : "{0} Days", { "0": resetDays })}${resetHours % 24 ? ` ${resetHours % 24}h` : ""}`
          : `${resetHours}h`
        return (
          <div key={r.label} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{r.label}</span>
              {r.pct != null && (
                <span className={cn("font-semibold", levelColor(r.pct))}>{r.pct.toFixed(1)}%</span>
              )}
            </div>
            {r.pct != null && <Progress value={Math.min(r.pct, 100)} />}
            {r.detail && <div className="text-xs text-muted-foreground">{r.detail}</div>}
            {r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}
            {r.remaining != null && r.limit != null && <div className="text-xs text-muted-foreground">{t("Remaining: {0} / {1}", { "0": r.remaining.toLocaleString(undefined, { maximumFractionDigits: 3 }), "1": r.limit.toLocaleString() })}</div>}
            {resetH != null && (
              <div className="text-xs text-muted-foreground">{t("Resets in ")}{resetLabel}</div>
            )}
          </div>
        )
      })}
      {isSpendingCredits(usage.extraUsage) && (
        <>
          {rows.length > 0 && <Separator />}
          <CreditsSection credits={usage.extraUsage} />
        </>
      )}
      {(usage.lifetimeTokens != null || usage.creditBalance || usage.creditsUnlimited) && (
        <div className="flex flex-col gap-1 pt-1 text-xs text-muted-foreground">
          <Separator />
          {usage.lifetimeTokens != null && <div>{t("Lifetime: ")}{formatTokenCount(usage.lifetimeTokens)} {t(" tokens")}</div>}
          {usage.creditsUnlimited
            ? <div>{t("Credits: Unlimited")}</div>
            : usage.creditBalance ? <div>{t("Credits: ")}{usage.creditBalance}</div> : null}
        </div>
      )}
    </div>
  )
}

/**
 * Quota readout for the rail: a single quiet number, because its slope is
 * what gets sampled. It only takes on colour under real quota pressure.
 * Renders nothing if usage is unavailable.
 */
export function TokenUsageIndicator({ agentKind = DEFAULT_AGENT_KIND }: { agentKind?: AgentKind }) {
  const { t } = useTranslation()
  const { usage, loading, available, refresh } = useTokenUsage(agentKind)

  if (!available || !usage) return null

  const primary = headline(usage)
  if (!primary) return null

  return (
    <Tooltip>
      <TooltipTrigger render={<Button type="button" variant="ghost" size="xs" aria-label={t("Refresh {0} usage", { "0": usage.agentKind ? agentShortName(usage.agentKind) : "agent" })} onClick={refresh} disabled={loading} className="h-6 w-9 rounded-md px-0 font-mono text-[10px]" />}>
          <span className={cn(
            "tabular-nums",
            levelColor(primary.pct),
            loading && "opacity-50",
          )}>
            {primary.text}
          </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="p-3">
        <TokenUsageDetails usage={usage} />
      </TooltipContent>
    </Tooltip>
  )
}
