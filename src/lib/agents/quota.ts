/**
 * Where each agent's live quota comes from, and how its own response shape
 * reads into the one meter the header shows. Every runtime reports its quota
 * differently, but a meter is a meter: a number between 0 and 100, an optional
 * reset instant and an optional label. The per-agent readers only locate those
 * three values; clamping and shaping happen once.
 */
import type { AgentKind } from "../../../shared/session/agent-descriptors"

export interface UsageBucket {
  utilization: number
  resetsAt?: string
  label?: string
  remaining?: number
  limit?: number
}

export interface UsageData {
  /** Agent this snapshot came from; names and colours are derived from it. */
  agentKind?: AgentKind
  /** Client timestamp captured when this snapshot was received. */
  fetchedAt?: number
  fiveHour?: UsageBucket
  sevenDay?: UsageBucket
  sevenDayOpus?: UsageBucket
  sevenDaySonnet?: UsageBucket
  /** Usage credits; amounts are in minor units of `currency` (cents for USD). */
  extraUsage?: {
    isEnabled: boolean
    monthlyLimit?: number
    usedCredits?: number
    utilization?: number
    currency?: string
  }
  subscriptionType?: string
  accountLogin?: string
  quotaUnavailable?: boolean
  /** The ChatGPT workspace the account is signed in to, when it names one. */
  workspaceName?: string
  lifetimeTokens?: number
  creditBalance?: string
  creditsUnlimited?: boolean
}

// ── Shared normalisation ──────────────────────────────────────────────────

function usageBucket(
  utilization: number | undefined,
  resetsAt?: string,
  label?: string,
): UsageBucket | undefined {
  if (utilization === undefined || !Number.isFinite(utilization)) return undefined
  return {
    utilization: Math.min(100, Math.max(0, utilization)),
    ...(resetsAt === undefined ? {} : { resetsAt }),
    ...(label === undefined ? {} : { label }),
  }
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

// ── Per-runtime readers ───────────────────────────────────────────────────

/** Anthropic-shaped `{ utilization, resets_at }`. */
function anthropicBucket(raw: Record<string, unknown> | undefined): UsageBucket | undefined {
  return raw ? usageBucket(num(raw.utilization), str(raw.resets_at)) : undefined
}

function anthropicExtraUsage(raw: Record<string, unknown> | undefined): UsageData["extraUsage"] {
  if (!raw) return undefined
  return {
    isEnabled: !!raw.is_enabled,
    monthlyLimit: num(raw.monthly_limit),
    usedCredits: num(raw.used_credits),
    utilization: num(raw.utilization),
    currency: str(raw.currency),
  }
}

/**
 * The macOS-keychain path, kept only as a fallback for a Claude Code that
 * predates structured usage on its own control channel.
 */
export function mapLegacyClaudeUsage(data: Record<string, unknown>): UsageData {
  return {
    fiveHour: anthropicBucket(asObject(data.five_hour)),
    sevenDay: anthropicBucket(asObject(data.seven_day)),
    sevenDayOpus: anthropicBucket(asObject(data.seven_day_opus)),
    sevenDaySonnet: anthropicBucket(asObject(data.seven_day_sonnet)),
    extraUsage: anthropicExtraUsage(asObject(data.extra_usage)),
    subscriptionType: str(data.subscriptionType),
  }
}

export function mapClaudeRuntimeResponse(data: Record<string, unknown>): UsageData | null {
  if (data.available !== true) return null
  const usage = asObject(data.usage)
  const limits = asObject(usage?.rate_limits)
  const account = asObject(data.account)
  const mapped: UsageData = {
    fiveHour: anthropicBucket(asObject(limits?.five_hour)),
    sevenDay: anthropicBucket(asObject(limits?.seven_day)),
    sevenDayOpus: anthropicBucket(asObject(limits?.seven_day_opus)),
    sevenDaySonnet: anthropicBucket(asObject(limits?.seven_day_sonnet)),
    extraUsage: anthropicExtraUsage(asObject(limits?.extra_usage)),
    subscriptionType: str(usage?.subscription_type) ?? str(account?.subscriptionType),
  }
  return mapped.fiveHour || mapped.sevenDay || mapped.extraUsage || mapped.subscriptionType
    ? mapped
    : null
}

function codexResetTime(value: unknown): string | undefined {
  const seconds = num(value)
  if (seconds === undefined) return undefined
  // App-server reports Unix seconds; tolerate milliseconds for forwards
  // compatibility with alternate providers.
  return new Date(seconds < 10_000_000_000 ? seconds * 1000 : seconds).toISOString()
}

function codexWindowLabel(minutes: unknown, fallback: string): string {
  const value = num(minutes)
  if (value === undefined || value <= 0) return fallback
  if (value % 1440 === 0) return `${value / 1440}-day`
  if (value % 60 === 0) return `${value / 60}-hour`
  return `${value}-minute`
}

function codexBucket(
  raw: Record<string, unknown> | undefined,
  fallbackLabel: string,
): UsageBucket | undefined {
  if (!raw) return undefined
  return usageBucket(
    num(raw.usedPercent),
    codexResetTime(raw.resetsAt),
    codexWindowLabel(raw.windowDurationMins, fallbackLabel),
  )
}

/** Plan ids as Codex 0.167's `/status` names them; an id missing here is shown as it is. */
const CODEX_PLAN_NAMES: Record<string, string> = {
  free: "Free",
  go: "Go",
  plus: "Plus",
  pro: "Pro 200",
  prolite: "Pro 100",
  promax: "Pro 500",
  team: "Business",
  self_serve_business_usage_based: "Business",
  self_serve_business_prolite: "Business Premium",
  business: "Enterprise",
  ent26: "Enterprise",
  enterprise: "Enterprise",
  enterprise_cbp_automation: "Enterprise (Automation)",
  enterprise_cbp_usage_based: "Enterprise",
  edu: "Edu",
  edu_plus: "Edu Plus",
  edu_pro: "Edu Pro",
  sci: "Academic Researchers",
  sci_plus: "Academic Researchers Plus",
}

/** Map the app-server runtime response into the shared header UI. */
export function mapCodexRuntimeResponse(data: Record<string, unknown>): UsageData | null {
  if (data.available !== true) return null
  const snapshot = asObject(asObject(data.rateLimits)?.rateLimits)
  const account = asObject(asObject(data.account)?.account)
  const summary = asObject(asObject(data.usage)?.summary)
  const credits = asObject(snapshot?.credits)
  const primary = codexBucket(asObject(snapshot?.primary), "Primary")
  const secondary = codexBucket(asObject(snapshot?.secondary), "Secondary")
  const lifetime = summary?.lifetimeTokens
  const lifetimeTokens = num(lifetime)
    ?? (typeof lifetime === "string" && Number.isSafeInteger(Number(lifetime))
      ? Number(lifetime)
      : undefined)

  const planType = str(snapshot?.planType) ?? str(account?.planType)

  if (!primary && !secondary && lifetimeTokens === undefined) return null
  return {
    fiveHour: primary,
    sevenDay: secondary,
    subscriptionType: planType ? CODEX_PLAN_NAMES[planType] ?? planType : undefined,
    workspaceName: str(account?.workspaceName),
    lifetimeTokens,
    creditBalance: str(credits?.balance),
    creditsUnlimited: credits?.unlimited === true,
  }
}

function copilotQuotaBucket(
  raw: Record<string, unknown> | undefined,
  label: string,
): UsageBucket | undefined {
  if (!raw) return undefined
  // Business seats may have unlimited Chat plus a finite premium allowance.
  // An unlimited/disabled placeholder must not mask that allowance as 0%.
  const remaining = num(raw.remainingPercentage)
  const used = num(raw.usedRequests)
  const entitlement = num(raw.entitlementRequests)
  if (raw.isUnlimitedEntitlement === true || entitlement === -1 || entitlement === 0) return undefined
  // hasQuota can also be false for an exhausted finite allowance.
  if (raw.hasQuota === false && !(entitlement !== undefined && entitlement > 0)) return undefined

  let utilization: number | undefined
  if (used !== undefined && used >= 0 && entitlement !== undefined && entitlement > 0) {
    utilization = used / entitlement * 100
  }
  else if (remaining !== undefined) utilization = 100 - remaining
  const bucket = usageBucket(utilization, str(raw.resetDate), label)
  if (bucket && used !== undefined && used >= 0 && entitlement !== undefined && entitlement > 0) {
    bucket.remaining = Math.max(0, entitlement - used)
    bucket.limit = entitlement
  }
  return bucket
}

/** Map Copilot's account quota into the primary shared usage meter. */
export function mapCopilotRuntimeResponse(data: Record<string, unknown>): UsageData | null {
  if (data.available !== true) return null
  const quota = asObject(data.quota)
  const snapshots = asObject(quota?.quotaSnapshots)
  const account = asObject(quota?.account)
  const candidates = [
    ["chat", "Chat"],
    ["premium_interactions", "Premium interactions"],
    ["completions", "Completions"],
  ].map(([key, label]) => {
    const raw = asObject(snapshots?.[key])
    return { entitlement: num(raw?.entitlementRequests), bucket: copilotQuotaBucket(raw, label) }
  })
  const primary = candidates.find(({ entitlement, bucket }) => bucket && entitlement !== undefined && entitlement > 0)?.bucket
    ?? candidates.find(({ bucket }) => bucket)?.bucket
  if (!primary && !account) return null
  return {
    ...(primary ? { fiveHour: primary } : { quotaUnavailable: true }),
    ...(str(account?.login) ? { accountLogin: str(account?.login) } : {}),
    ...(str(account?.plan) ? { subscriptionType: str(account?.plan) } : {}),
  }
}

// ── The table ─────────────────────────────────────────────────────────────

export interface QuotaSource {
  pollIntervalMs?: number
  /** Durable completion signals for runtimes without token-stream clear events. */
  hasUsageUpdate?(lines: readonly string[]): boolean
  /** Retry after a turn so delayed billing settlement is picked up too. */
  completionRefreshDelaysMs?: readonly number[]
  /** Endpoint carrying this agent's live quota. */
  endpoint: string
  /** Reads that endpoint's own response shape into the shared meter. */
  read(data: Record<string, unknown>): UsageData | null
  /** Older runtime shape, tried only when the primary endpoint fails. */
  legacy?: { endpoint: string; read(data: Record<string, unknown>): UsageData | null }
}

const QUOTA_SOURCES: Record<AgentKind, QuotaSource> = {
  acp: { endpoint: "/api/acp/runtime", read: () => ({}) },
  antigravity: { endpoint: "/api/agy/runtime", read: () => ({}) },
  claude: {
    endpoint: "/api/claude/runtime",
    read: mapClaudeRuntimeResponse,
    legacy: { endpoint: "/api/usage", read: mapLegacyClaudeUsage },
  },
  codex: { endpoint: "/api/codex/runtime", read: mapCodexRuntimeResponse },
  copilot: {
    endpoint: "/api/copilot/runtime", read: mapCopilotRuntimeResponse, pollIntervalMs: 30_000, completionRefreshDelaysMs: [0, 2_000, 10_000],
    hasUsageUpdate: lines => lines.some(line => {
      try { return ["assistant.turn_end", "session.idle", "session.shutdown"].includes(JSON.parse(line)?.type) }
      catch { return false }
    }),
  },
}

export function quotaSourceFor(kind: AgentKind): QuotaSource {
  return QUOTA_SOURCES[kind]
}
