import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  useTokenUsageOverride: null as ((...args: unknown[]) => unknown) | null,
}))

vi.mock("@/lib/auth", () => ({ authFetch: vi.fn() }))
vi.mock("@/hooks/useTokenUsage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useTokenUsage")>()
  return {
    ...actual,
    useTokenUsage: (...args: Parameters<typeof actual.useTokenUsage>) =>
      mocks.useTokenUsageOverride ? mocks.useTokenUsageOverride(...args) : actual.useTokenUsage(...args),
  }
})

import { authFetch } from "@/lib/auth"
import type { UsageData } from "@/hooks/useTokenUsage"
import { __resetCapabilitiesForTest } from "@/lib/capabilities"
import { setLanguage } from "@/lib/i18n/language"
import { formatMinorUnits } from "@/lib/localCommandReports"
import { TokenUsageIndicator } from "@/components/TokenUsageWidget"

const fetchedAt = Date.parse("2026-10-21T00:00:00Z")
const usd = (minor: number) => formatMinorUnits(minor, "USD")

function usageWithReset(resetsAt: string): UsageData {
  return {
    accountLogin: "company-user", subscriptionType: "business", fetchedAt,
    fiveHour: { utilization: 30, label: "Premium interactions", resetsAt },
  }
}

function setUsage(usage: UsageData) {
  mocks.useTokenUsageOverride = () => ({ usage, available: true, loading: false, refresh: vi.fn() })
}

function claudeRuntime(rateLimits: Record<string, unknown>, subscriptionType: string | null = null) {
  vi.mocked(authFetch).mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      available: true,
      account: subscriptionType ? { subscriptionType } : {},
      usage: { subscription_type: subscriptionType, rate_limits: rateLimits },
    }),
  } as Response)
}

async function openTooltip(button: HTMLElement): Promise<HTMLElement> {
  await userEvent.setup().hover(button)
  return waitFor(() => {
    const popup = document.querySelector<HTMLElement>('[data-slot="tooltip-content"]')
    if (!popup) throw new Error("tooltip did not open")
    return popup
  })
}

describe("usage tooltip", () => {
  beforeEach(() => {
    mocks.useTokenUsageOverride = null
    __resetCapabilitiesForTest()
  })

  afterEach(() => {
    mocks.useTokenUsageOverride = null
    cleanup()
    setLanguage("en")
  })

  it("shows small quota changes as an exact remaining allowance", async () => {
    setUsage({ agentKind: "copilot", fiveHour: { utilization: 0.0125, label: "Premium interactions", remaining: 7999, limit: 8000 } })
    render(<TokenUsageIndicator agentKind="copilot" />)
    await userEvent.hover(screen.getByRole("button"))
    expect(await screen.findByText("Remaining: 7,999 / 8,000")).toBeInTheDocument()
  })

  it.each([
    ["2026-10-22T00:00:00Z", "1 Day"],
    ["2026-10-22T01:00:00Z", "1 Day 1h"],
    ["2026-10-23T05:00:00Z", "2 Days 5h"],
    ["2026-10-21T23:59:00Z", "24h"],
  ])("splits the reset countdown into days and hours (%s)", async (reset, expected) => {
    setUsage(usageWithReset(reset))
    render(<TokenUsageIndicator />)
    await userEvent.hover(screen.getByRole("button", { name: "Refresh agent usage" }))
    expect(await screen.findByText(`Resets in ${expected}`)).toBeInTheDocument()
  })

  it("localizes the day unit in Traditional Chinese", async () => {
    setLanguage("zh-TW")
    setUsage(usageWithReset("2026-10-23T05:00:00Z"))
    render(<TokenUsageIndicator />)
    await userEvent.hover(screen.getByRole("button"))
    expect(await screen.findByText(/重設倒數\s*2 天 5h/)).toBeInTheDocument()
  })

  it("identifies the account and uses the billing reset date", async () => {
    setUsage(usageWithReset("2026-11-01T00:00:00Z"))
    render(<TokenUsageIndicator />)
    await userEvent.hover(screen.getByRole("button", { name: "Refresh agent usage" }))
    expect(await screen.findByText("@company-user")).toBeInTheDocument()
    expect(screen.getByText("business")).toBeInTheDocument()
    expect(screen.getByText("Resets in 11 Days")).toBeInTheDocument()
  })

  it.each(["2026-10-21T00:00:00Z", "2026-10-20T23:00:00Z", "invalid-date"])("omits an expired or invalid reset (%s)", async (reset) => {
    setUsage(usageWithReset(reset))
    render(<TokenUsageIndicator />)
    await userEvent.hover(screen.getByRole("button", { name: "Refresh agent usage" }))
    await screen.findByText("@company-user")
    expect(screen.queryByText(/Resets in/)).not.toBeInTheDocument()
  })

  it("does not round a future reset down to zero hours", async () => {
    setUsage(usageWithReset("2026-10-21T00:10:00Z"))
    render(<TokenUsageIndicator />)
    await userEvent.hover(screen.getByRole("button", { name: "Refresh agent usage" }))
    expect(await screen.findByText("Resets in 1h")).toBeInTheDocument()
  })

  it("shows unavailable quota without inventing zero usage for an organization account", async () => {
    setUsage({ accountLogin: "company-user", subscriptionType: "business", quotaUnavailable: true })
    render(<TokenUsageIndicator />)
    const indicator = screen.getByRole("button", { name: "Refresh agent usage" })
    expect(indicator).toHaveTextContent("—")
    expect(indicator).not.toHaveTextContent("0%")
    await userEvent.hover(indicator)
    expect(await screen.findByText("This account does not report a usage quota.")).toBeInTheDocument()
    expect(screen.getByText("@company-user")).toBeInTheDocument()
  })
})

describe("TokenUsageIndicator", () => {
  beforeEach(() => {
    mocks.useTokenUsageOverride = null
    vi.clearAllMocks()
    __resetCapabilitiesForTest()
    setLanguage("en")
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("shows credits spent for an account without plan windows, with the limit on hover", async () => {
    claudeRuntime({
      five_hour: null,
      seven_day: null,
      extra_usage: { is_enabled: true, used_credits: 1240, monthly_limit: 5000, utilization: 24.8, currency: "USD" },
    })

    render(<TokenUsageIndicator agentKind="claude" />)
    const button = await screen.findByRole("button", { name: /usage/i })
    expect(button).toHaveTextContent(usd(1240))
    expect(button).not.toHaveTextContent("%")

    const tooltip = await openTooltip(button)
    expect(tooltip).toHaveTextContent(`${usd(1240)} spent`)
    expect(tooltip).toHaveTextContent(`${usd(5000)} monthly limit`)
    expect(tooltip).toHaveTextContent("24.8% used")
  })

  it("says when the credits have no monthly limit", async () => {
    claudeRuntime({
      extra_usage: { is_enabled: true, used_credits: 300, monthly_limit: null, utilization: null },
    })

    render(<TokenUsageIndicator agentKind="claude" />)
    const button = await screen.findByRole("button", { name: /usage/i })
    expect(button).toHaveTextContent(usd(300))

    const tooltip = await openTooltip(button)
    expect(tooltip).toHaveTextContent("No monthly limit")
    expect(tooltip).not.toHaveTextContent("% used")
  })

  it("keeps the plan percentage for subscribers and lists their credits in minor units", async () => {
    claudeRuntime({
      seven_day: { utilization: 74, resets_at: null },
      extra_usage: { is_enabled: true, used_credits: 850, monthly_limit: 2000, utilization: 42.5 },
    }, "max")

    render(<TokenUsageIndicator agentKind="claude" />)
    const button = await screen.findByRole("button", { name: /usage/i })
    expect(button).toHaveTextContent("74%")

    const tooltip = await openTooltip(button)
    expect(tooltip).toHaveTextContent(`${usd(850)} spent`)
    expect(tooltip).toHaveTextContent(`${usd(2000)} monthly limit`)
  })

  it("shows the Codex plan with the ChatGPT workspace it belongs to", async () => {
    vi.mocked(authFetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        available: true,
        account: { account: { type: "chatgpt", email: "a@example.com", planType: "sci_plus", workspaceName: "Acme Research" }, requiresOpenaiAuth: true },
        rateLimits: { rateLimits: { planType: "sci_plus", primary: { usedPercent: 12, windowDurationMins: 300 } } },
      }),
    } as Response)

    render(<TokenUsageIndicator agentKind="codex" />)
    const tooltip = await openTooltip(await screen.findByRole("button", { name: /usage/i }))
    expect(tooltip).toHaveTextContent("Acme Research")
    expect(tooltip).toHaveTextContent("Academic Researchers Plus")
  })

  it("shows the Enterprise monthly spend and reset time when there are no rolling windows", async () => {
    vi.mocked(authFetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        available: true,
        account: { account: { type: "chatgpt", planType: "enterprise", workspaceName: "Example Workspace" } },
        rateLimits: { rateLimits: {
          primary: null,
          secondary: null,
          individualLimit: {
            used: "32.125",
            limit: "100",
            unit: "usd",
            remainingPercent: 68,
            resetsAt: Math.floor(Date.now() / 1000) + 7200,
          },
        } },
      }),
    } as Response)

    render(<TokenUsageIndicator agentKind="codex" />)
    const button = await screen.findByRole("button", { name: /usage/i })
    expect(button).toHaveTextContent("32%")
    const tooltip = await openTooltip(button)
    expect(tooltip).toHaveTextContent("Personal monthly usage")
    expect(tooltip).toHaveTextContent("$32.125 of $100.00 used")
    expect(tooltip).toHaveTextContent(/Resets in \dh/)
    expect(tooltip).toHaveTextContent("Example Workspace")
  })

  it("shows the amount spent and no percentage bar for an uncapped monthly plan", async () => {
    setUsage({ monthlyUsage: { unit: "credit", used: 12, unlimited: true } })
    render(<TokenUsageIndicator />)
    const button = screen.getByRole("button", { name: /usage/i })
    expect(button).toHaveTextContent("—")
    const tooltip = await openTooltip(button)
    expect(tooltip).toHaveTextContent("12 credits spent")
    expect(tooltip).toHaveTextContent("No monthly limit")
    expect(tooltip).not.toHaveTextContent("%")
  })

  it("renders nothing for an account with neither plan windows nor credits", async () => {
    claudeRuntime({ extra_usage: { is_enabled: false, used_credits: null, monthly_limit: null } })

    render(<TokenUsageIndicator agentKind="claude" />)
    await waitFor(() => expect(authFetch).toHaveBeenCalled())
    await act(async () => {})
    expect(screen.queryByRole("button", { name: /usage/i })).not.toBeInTheDocument()
  })
})
