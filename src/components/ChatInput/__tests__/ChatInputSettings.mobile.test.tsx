import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ChatInputSettings } from "../ChatInputSettings"
import { NEW_YEAR_THEME_STORAGE_KEY } from "@/lib/newYearTheme"
import { resetDynamicModelOptions, setDynamicModelOptions } from "@/lib/utils"
import { loadModelCatalog } from "@/hooks/useModelOptions"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  resetDynamicModelOptions()
})

describe("ChatInputSettings mobile", () => {
  it("uses Copilot's model-specific reasoning choices and hides them for Auto", async () => {
    await loadModelCatalog()
    setDynamicModelOptions("copilot", [
      { value: "reasoning-model", label: "Reasoning model", defaultReasoningEffort: "low",
        supportedReasoningEfforts: [{ value: "low", label: "Light" }, { value: "high", label: "High" }] },
      { value: "auto", label: "Auto", supportsEffort: false },
    ])
    const user = userEvent.setup()
    const onEffortChange = vi.fn()
    const props = { mobile: true, agentKind: "copilot" as const, selectedModel: "reasoning-model",
      onModelChange: vi.fn(), selectedEffort: "low", onEffortChange, isNewSession: true }
    const { rerender } = render(<ChatInputSettings {...props} />)
    await user.click(screen.getByRole("button", { name: "Session controls" }))
    const sheet = await screen.findByRole("dialog", { name: "Session controls" })
    await user.click(within(sheet).getByRole("combobox", { name: "Reasoning effort" }))
    expect(screen.queryByRole("option", { name: "Medium" })).not.toBeInTheDocument()
    await user.click(await screen.findByRole("option", { name: "High" }))
    expect(onEffortChange).toHaveBeenCalledExactlyOnceWith("high")
    rerender(<ChatInputSettings {...props} selectedModel="auto" />)
    expect(within(sheet).queryByRole("combobox", { name: "Reasoning effort" })).not.toBeInTheDocument()
  })

  it("opens a bottom sheet with the core controls and applies selections", async () => {
    const user = userEvent.setup()
    const onAgentKindChange = vi.fn()
    const onModelChange = vi.fn()
    const onEffortChange = vi.fn()
    const onFastModeEnabledChange = vi.fn()
    const onPermissionModeChange = vi.fn()

    render(
      <ChatInputSettings
        mobile
        agentKind="codex"
        onAgentKindChange={onAgentKindChange}
        selectedModel="gpt-5.6-sol"
        onModelChange={onModelChange}
        selectedEffort="medium"
        onEffortChange={onEffortChange}
        fastModeEnabled={false}
        onFastModeEnabledChange={onFastModeEnabledChange}
        permissionMode="default"
        onPermissionModeChange={onPermissionModeChange}
        isNewSession
        mobileExtra={<button type="button">Set goal</button>}
      />,
    )

    expect(screen.queryByRole("dialog", { name: "Session controls" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Session controls" }))

    const sheet = await screen.findByRole("dialog", { name: "Session controls" })
    expect(within(sheet).getByRole("heading", { name: "Model and behavior" })).toBeInTheDocument()
    expect(within(sheet).getByRole("heading", { name: "Long-running goal" })).toBeInTheDocument()
    expect(within(sheet).getByRole("button", { name: "Set goal" })).toBeInTheDocument()

    const agentSelect = within(sheet).getByRole("combobox", { name: "Agent" })
    const modelSelect = within(sheet).getByRole("combobox", { name: "Model" })
    const effortSelect = within(sheet).getByRole("combobox", { name: "Reasoning effort" })
    const accessSelect = within(sheet).getByRole("combobox", { name: "Access policy" })
    expect(agentSelect).toHaveTextContent("Codex")
    expect(modelSelect).toHaveTextContent("GPT-5.6 Sol")
    expect(effortSelect).toHaveTextContent("Medium")
    const selectOption = async (trigger: HTMLElement, name: string) => {
      await user.click(trigger)
      const option = await screen.findByRole("option", { name })
      await user.click(option)
      await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"))
    }

    await selectOption(agentSelect, "Claude")
    await selectOption(modelSelect, "GPT-5.6 Terra")
    await selectOption(effortSelect, "High")
    await selectOption(accessSelect, "Read only")
    await user.click(within(sheet).getByRole("button", { name: "Standard" }))

    expect(onAgentKindChange).toHaveBeenCalledWith("claude")
    expect(onModelChange).toHaveBeenCalledWith("gpt-5.6-terra")
    expect(onEffortChange).toHaveBeenCalledWith("high")
    expect(onPermissionModeChange).toHaveBeenCalledWith("plan")
    expect(onFastModeEnabledChange).toHaveBeenCalledWith(true)
    // Four sequential Radix select round-trips, each animated. ~1s locally,
    // ~7s on the Windows runner, which overran the 5s default.
  }, 20_000)

  it("keeps advanced worktree, Ultracode, and MCP actions available", async () => {
    const user = userEvent.setup()
    const onWorktreeEnabledChange = vi.fn()
    const onUltracodeEnabledChange = vi.fn()
    const onToggleMcpServer = vi.fn()
    const onRefreshMcpServers = vi.fn()
    const onMcpAuth = vi.fn()

    render(
      <ChatInputSettings
        mobile
        agentKind="claude"
        selectedModel="fable"
        onModelChange={vi.fn()}
        selectedEffort="high"
        onEffortChange={vi.fn()}
        isNewSession
        worktreeEnabled={false}
        onWorktreeEnabledChange={onWorktreeEnabledChange}
        ultracodeEnabled={false}
        onUltracodeEnabledChange={onUltracodeEnabledChange}
        mcpServers={[
          { name: "filesystem", status: "connected" },
          { name: "github", status: "needs_auth" },
        ]}
        selectedMcpServers={[]}
        onToggleMcpServer={onToggleMcpServer}
        onRefreshMcpServers={onRefreshMcpServers}
        onMcpAuth={onMcpAuth}
      />,
    )

    await user.click(screen.getByRole("button", { name: "Session controls" }))
    const sheet = await screen.findByRole("dialog", { name: "Session controls" })

    await user.click(within(sheet).getByRole("button", { name: "Worktree" }))
    await user.click(within(sheet).getByRole("button", { name: "Ultracode" }))
    await user.click(within(sheet).getByRole("button", { name: /Refresh MCP status/i }))
    await user.click(within(sheet).getByRole("button", { name: /filesystem/i }))
    await user.click(within(sheet).getByRole("button", { name: /github/i }))

    expect(onWorktreeEnabledChange).toHaveBeenCalledWith(true)
    expect(onUltracodeEnabledChange).toHaveBeenCalledWith(true)
    expect(onRefreshMcpServers).toHaveBeenCalledOnce()
    expect(onToggleMcpServer).toHaveBeenCalledWith("filesystem")
    expect(onMcpAuth).toHaveBeenCalledWith("github")
  })

  it("explains full access once, then enables it directly", async () => {
    localStorage.removeItem("cogpit:full-access-explained")
    const user = userEvent.setup()
    const onPermissionModeChange = vi.fn()

    render(
      <ChatInputSettings
        mobile
        agentKind="codex"
        selectedModel="gpt-5.6-sol"
        onModelChange={vi.fn()}
        selectedEffort="medium"
        onEffortChange={vi.fn()}
        permissionMode="default"
        onPermissionModeChange={onPermissionModeChange}
        isNewSession
      />,
    )

    await user.click(screen.getByRole("button", { name: "Session controls" }))
    const sheet = await screen.findByRole("dialog", { name: "Session controls" })
    await user.click(within(sheet).getByRole("combobox", { name: "Access policy" }))
    await user.click(await screen.findByRole("option", { name: "Full access" }))

    expect(onPermissionModeChange).not.toHaveBeenCalled()
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Use Full access" }))
    expect(onPermissionModeChange).toHaveBeenCalledExactlyOnceWith("bypassPermissions")

    await user.click(within(sheet).getByRole("combobox", { name: "Access policy" }))
    await user.click(await screen.findByRole("option", { name: "Full access" }))
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(onPermissionModeChange).toHaveBeenCalledTimes(2)
  })

  it("shows the 2027 New Year theme switch during Dec 25 – Jan 10 and hides it on Jan 11", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      localStorage.clear()
      vi.setSystemTime(new Date(2026, 11, 27, 12, 0, 0))
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const baseProps = {
        mobile: true as const,
        agentKind: "claude" as const,
        selectedModel: "fable",
        onModelChange: vi.fn(),
        selectedEffort: "high",
        onEffortChange: vi.fn(),
        isNewSession: true,
      }

      const view = render(<ChatInputSettings {...baseProps} />)
      await user.click(screen.getByRole("button", { name: "Session controls" }))
      const sheet = await screen.findByRole("dialog", { name: "Session controls" })
      const toggle = within(sheet).getByRole("switch", { name: "2027 New Year theme" })
      expect(toggle).toHaveAttribute("aria-checked", "true")

      await user.click(toggle)
      expect(localStorage.getItem(NEW_YEAR_THEME_STORAGE_KEY)).toBe("0")
      expect(toggle).toHaveAttribute("aria-checked", "false")
      view.unmount()

      vi.setSystemTime(new Date(2027, 0, 11, 0, 0, 0))
      render(<ChatInputSettings {...baseProps} />)
      await user.click(screen.getByRole("button", { name: "Session controls" }))
      const offSeasonSheet = await screen.findByRole("dialog", { name: "Session controls" })
      expect(within(offSeasonSheet).queryByRole("switch", { name: /New Year theme/ })).not.toBeInTheDocument()
    } finally {
      localStorage.clear()
      vi.useRealTimers()
    }
  })
})
