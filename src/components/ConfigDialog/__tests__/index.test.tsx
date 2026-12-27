import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { __resetCapabilitiesForTest, setMe } from "@/lib/capabilities"
import { _resetProviderInstancesForTest } from "@/hooks/useProviderInstances"
import { NO_CAPABILITIES } from "../../../../shared/contracts/identity"
import { LANGUAGE_KEY, setLanguage } from "@/lib/i18n/language"
import { rememberServerMode } from "@/lib/serverMode"

afterEach(() => { act(() => setLanguage("en")); localStorage.removeItem(LANGUAGE_KEY); __resetCapabilitiesForTest(); _resetProviderInstancesForTest(); window.history.replaceState(null, "", "/") })

const mocks = vi.hoisted(() => ({ authFetch: vi.fn() }))
vi.mock("@/lib/auth", () => ({ authFetch: mocks.authFetch }))

import { ConfigDialog } from "@/components/ConfigDialog"
import { PASSWORD_MIN_LENGTH } from "../../../../shared/contracts/password"
import { MISSING_CODEX, agentCheck } from "@/components/AgentCheck/__tests__/fixtures"

const SAVED_CONFIG = {
  claudeDir: "/Users/me/.claude",
  agentExecutable: { source: "auto" } as Record<string, unknown>,
  networkAccess: false,
  networkPassword: null,
  terminalApp: "",
  editorApp: "cursor",
  useBuiltInEditor: false as boolean | undefined,
  notificationsEnabled: undefined as boolean | undefined,
  desktopNotificationsEnabled: undefined as boolean | undefined,
  codeMode: false,
}

const ACCOUNTS_REPORT = {
  status: "ok",
  tool: "claude-swap",
  version: "0.26.0",
  activeSlot: 2,
  accounts: [
    { slot: 1, alias: "work", email: "work@example.com", organization: null, active: false, disabled: false, usageStatus: "ok", usage: null },
    { slot: 2, alias: null, email: "me@example.com", organization: null, active: true, disabled: false, usageStatus: "ok", usage: null },
  ],
}

function mockConfig(
  overrides: Partial<typeof SAVED_CONFIG> = {},
  accounts: unknown = { status: "missing" },
  agentChecks: unknown[] = [],
) {
  mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
    if (url === "/api/agent-accounts/claude") return Promise.resolve({ ok: true, json: async () => accounts })
    if (url === "/api/config" && init?.method === "POST") {
      return Promise.resolve({ ok: true, json: async () => ({ success: true, claudeDir: SAVED_CONFIG.claudeDir }) })
    }
    if (url === "/api/config") {
      return Promise.resolve({ ok: true, json: async () => ({ ...SAVED_CONFIG, ...overrides }) })
    }
    if (url === "/api/shares") return Promise.resolve({ ok: true, json: async () => [] })
    if (url === "/api/slack") return Promise.resolve({ ok: true, json: async () => ({ available: false, bots: [], links: [] }) })
    if (url === "/api/agent-check") {
      return Promise.resolve({ ok: true, json: async () => ({ agents: agentChecks, checkedAt: "2026-11-04T00:00:00.000Z" }) })
    }
    if (url === "/api/agent-executable/claude") {
      return Promise.resolve({ ok: true, json: async () => EXECUTABLE_REPORT })
    }
    if (url === "/api/provider-instances") {
      return Promise.resolve({ ok: true, json: async () => ({ instances: [], administer: true }) })
    }
    throw new Error(`Unexpected request: ${url}`)
  })
}

const EXECUTABLE_REPORT = {
  choice: { source: "auto" },
  candidates: [
    { source: "path", path: "/Users/me/.local/bin/claude", version: "2.1.258" },
    { source: "bundled", path: "/Users/me/app/node_modules/sdk/claude", version: "2.1.245" },
  ],
  active: { source: "path", path: "/Users/me/.local/bin/claude", version: "2.1.258" },
}

function renderDialog() {
  const onSaved = vi.fn()
  render(
    <ConfigDialog
      open
      currentPath={SAVED_CONFIG.claudeDir}
      onClose={vi.fn()}
      onSaved={onSaved}
    />,
  )
  return { onSaved }
}

function editorInput() {
  return screen.getByLabelText("Editor application")
}

describe("ConfigDialog editor routing", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
  })

  it("leaves the editor field editable while files open externally", async () => {
    mockConfig()
    renderDialog()

    await waitFor(() => expect(editorInput()).toHaveValue("cursor"))
    expect(editorInput()).toBeEnabled()
    expect(screen.getByText(/Leave blank to use \$VISUAL/)).toBeInTheDocument()
  })

  it("disables the editor field as soon as files are routed into CC-Copilot", async () => {
    const user = userEvent.setup()
    mockConfig()
    const { onSaved } = renderDialog()

    await waitFor(() => expect(editorInput()).toHaveValue("cursor"))
    await user.click(screen.getByRole("checkbox", { name: /Open files in CC-Copilot/ }))

    expect(editorInput()).toBeDisabled()
    expect(screen.getByText("Not used while files open in CC-Copilot.")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SAVED_CONFIG.claudeDir))
    const save = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/config" && call[1]?.method === "POST")
    expect(JSON.parse(save?.[1]?.body as string)).toMatchObject({
      editorApp: "cursor",
      useBuiltInEditor: true,
    })
  })

  it("restores the persisted preference when reopened", async () => {
    mockConfig({ useBuiltInEditor: true })
    renderDialog()

    await waitFor(() => expect(editorInput()).toBeDisabled())
    expect(screen.getByRole("checkbox", { name: /Open files in CC-Copilot/ })).toBeChecked()
    // Nothing changed yet, so there is nothing to save.
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  it("shows the standalone default and saves an explicit opt-out", async () => {
    const user = userEvent.setup()
    rememberServerMode("standalone")
    try {
      mockConfig({ useBuiltInEditor: undefined })
      const { onSaved } = renderDialog()
      const checkbox = screen.getByRole("checkbox", { name: /Open files in CC-Copilot/ })
      await waitFor(() => expect(checkbox).toBeChecked())
      await user.click(checkbox)
      await user.click(screen.getByRole("button", { name: "Save" }))
      await waitFor(() => expect(onSaved).toHaveBeenCalled())
      const save = mocks.authFetch.mock.calls.find(([url, init]) => url === "/api/config" && init?.method === "POST")
      expect(JSON.parse(save?.[1]?.body as string)).toMatchObject({ useBuiltInEditor: false })
    } finally {
      rememberServerMode(null)
    }
  })
})

describe("ConfigDialog notification preferences", () => {
  beforeEach(() => { mocks.authFetch.mockReset() })

  it("defaults old configurations to enabled and saves a desktop-only opt out", async () => {
    const user = userEvent.setup()
    mockConfig()
    const { onSaved } = renderDialog()
    const desktop = screen.getByRole("switch", { name: "Desktop notifications" })
    await waitFor(() => expect(desktop).not.toHaveAttribute("aria-disabled", "true"))
    expect(desktop).toBeChecked()
    expect(screen.getByRole("switch", { name: "Enable notifications" })).toBeChecked()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await user.click(desktop)
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const save = mocks.authFetch.mock.calls.find(([url, init]) => url === "/api/config" && init?.method === "POST")
    expect(JSON.parse(save?.[1]?.body as string)).toMatchObject({ notificationsEnabled: true, desktopNotificationsEnabled: false })
  })

  it("restores disabled alerts and preserves the desktop choice across the master switch", async () => {
    const user = userEvent.setup()
    mockConfig({ notificationsEnabled: false, desktopNotificationsEnabled: true })
    const { onSaved } = renderDialog()
    const master = screen.getByRole("switch", { name: "Enable notifications" })
    const desktop = screen.getByRole("switch", { name: "Desktop notifications" })
    await waitFor(() => expect(master).not.toHaveAttribute("aria-disabled", "true"))
    expect(master).not.toBeChecked()
    expect(desktop).toHaveAttribute("aria-disabled", "true")
    expect(desktop).toBeChecked()
    await user.click(master)
    await user.click(desktop)
    await user.click(master)
    expect(desktop).toHaveAttribute("aria-disabled", "true")
    expect(desktop).not.toBeChecked()
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const save = mocks.authFetch.mock.calls.find(([url, init]) => url === "/api/config" && init?.method === "POST")
    expect(JSON.parse(save?.[1]?.body as string)).toMatchObject({ notificationsEnabled: false, desktopNotificationsEnabled: false })
  })

  it("translates the controls into Traditional Chinese", async () => {
    mockConfig({ desktopNotificationsEnabled: false })
    act(() => setLanguage("zh-TW"))
    renderDialog()
    await waitFor(() => expect(screen.getByRole("switch", { name: "啟用通知" })).not.toHaveAttribute("aria-disabled", "true"))
    expect(screen.getByRole("switch", { name: "桌面通知" })).not.toBeChecked()
    expect(screen.getByText(/關閉後仍會保留通知歷史/)).toBeInTheDocument()
  })

  it("does not overwrite notification preferences when loading the config fails", async () => {
    const user = userEvent.setup()
    mockConfig()
    const implementation = mocks.authFetch.getMockImplementation()!
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => url === "/api/config" && init?.method !== "POST"
      ? Promise.resolve({ ok: false, json: async () => ({ error: "Unavailable" }) }) : implementation(url, init))
    const { onSaved } = renderDialog()
    await user.type(screen.getByLabelText("Editor application"), "my-editor")
    expect(screen.getByRole("switch", { name: "Enable notifications" })).toHaveAttribute("aria-disabled", "true")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const save = mocks.authFetch.mock.calls.find(([url, init]) => url === "/api/config" && init?.method === "POST")
    const body = JSON.parse(save?.[1]?.body as string)
    expect(body).not.toHaveProperty("notificationsEnabled")
    expect(body).not.toHaveProperty("desktopNotificationsEnabled")
  })
})

describe("ConfigDialog Code Mode", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
  })

  it("saves starting new sessions in Code Mode, and shows it saved", async () => {
    const user = userEvent.setup()
    mockConfig()
    const { onSaved } = renderDialog()

    const checkbox = await screen.findByRole("checkbox", { name: /Start Claude Code sessions in Code Mode/ })
    await waitFor(() => expect(editorInput()).toHaveValue("cursor"))
    expect(checkbox).not.toBeChecked()
    await user.click(checkbox)
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SAVED_CONFIG.claudeDir))
    const save = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/config" && call[1]?.method === "POST")
    expect(JSON.parse(save?.[1]?.body as string)).toMatchObject({ codeMode: true })
  })

  it("restores the saved choice when reopened", async () => {
    mockConfig({ codeMode: true })
    renderDialog()

    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Start Claude Code sessions in Code Mode/ })).toBeChecked())
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })
})

describe("ConfigDialog network password", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
  })

  it("holds the network password to the server's password rule", async () => {
    const user = userEvent.setup()
    mockConfig()
    renderDialog()

    await waitFor(() => expect(editorInput()).toHaveValue("cursor"))
    await user.click(screen.getByRole("tab", { name: "Network & sharing" }))
    await user.click(screen.getByRole("switch", { name: "Network Access" }))
    const password = screen.getByLabelText("Password")
    await user.type(password, "a".repeat(PASSWORD_MIN_LENGTH - 1))
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()

    await user.type(password, "a")
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  })
})

describe("ConfigDialog executable picker", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
  })

  async function expandPicker(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("tab", { name: "Agents" }))
    await user.click(await screen.findByRole("button", { name: /Claude Code executable/ }))
  }

  it("starts collapsed, summarising the choice and the running version", async () => {
    mockConfig()
    renderDialog()

    fireEvent.click(screen.getByRole("tab", { name: "Agents" }))
    const trigger = await screen.findByRole("button", { name: /Claude Code executable/ })
    await waitFor(() => expect(trigger).toHaveTextContent("Automatic · v2.1.258"))
    expect(screen.queryByRole("radio", { name: "Automatic" })).not.toBeInTheDocument()
  })

  it("lists each detected binary with its version and what is running now", async () => {
    const user = userEvent.setup()
    mockConfig()
    renderDialog()
    await expandPicker(user)

    await waitFor(() => expect(screen.getByText(/Now running: v2\.1\.258/)).toBeInTheDocument())
    expect(screen.getByRole("radio", { name: "Automatic" })).toBeChecked()
    expect(screen.getByText("v2.1.245 · /Users/me/app/node_modules/sdk/claude")).toBeInTheDocument()
    // Nothing behind the npm option on this machine, so it cannot be picked.
    expect(screen.getByRole("radio", { name: "Global npm install" })).toBeDisabled()
    expect(screen.getByText("Not found on this machine.")).toBeInTheDocument()
  })

  it("saves the picked source", async () => {
    const user = userEvent.setup()
    mockConfig()
    const { onSaved } = renderDialog()
    await expandPicker(user)

    await waitFor(() => expect(screen.getByRole("radio", { name: "Automatic" })).toBeChecked())
    await user.click(screen.getByRole("radio", { name: "Bundled with CC-Copilot" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const save = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/config" && call[1]?.method === "POST")
    expect(JSON.parse(save?.[1]?.body as string)).toMatchObject({
      agentExecutable: { source: "bundled" },
    })
  })

  it("will not save a custom source without a path", async () => {
    const user = userEvent.setup()
    mockConfig()
    renderDialog()
    await expandPicker(user)

    await waitFor(() => expect(screen.getByRole("radio", { name: "Automatic" })).toBeChecked())
    await user.click(screen.getByRole("radio", { name: "Custom path" }))
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()

    await user.type(screen.getByLabelText("Claude Code executable path"), "/opt/claude")
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled()
  })

  it("keeps a saved npm choice selectable even when the shim has gone", async () => {
    const user = userEvent.setup()
    mockConfig({ agentExecutable: { source: "npm" } })
    renderDialog()
    await expandPicker(user)

    await waitFor(() => expect(screen.getByRole("radio", { name: "Global npm install" })).toBeChecked())
    expect(screen.getByRole("radio", { name: "Global npm install" })).toBeEnabled()
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })
})

describe("ConfigDialog account switcher", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
  })

  it("shows no accounts section when the switcher is not installed", async () => {
    mockConfig()
    renderDialog()

    fireEvent.click(screen.getByRole("tab", { name: "Agents" }))
    await screen.findByRole("button", { name: /Claude Code executable/ })
    await waitFor(() => expect(mocks.authFetch).toHaveBeenCalledWith("/api/agent-accounts/claude"))
    expect(screen.queryByRole("button", { name: /Claude Code accounts/ })).not.toBeInTheDocument()
  })

  it("shows the managed accounts when the switcher is installed", async () => {
    mockConfig({}, ACCOUNTS_REPORT)
    renderDialog()

    fireEvent.click(screen.getByRole("tab", { name: "Agents" }))
    const trigger = await screen.findByRole("button", { name: /Claude Code accounts/ })
    expect(trigger).toHaveTextContent("me@example.com · 2 accounts")
  })
})

describe("ConfigDialog language preference", () => {
  it("switches interface language without saving or changing the server configuration draft", async () => {
    mockConfig()
    const { onSaved } = renderDialog()
    const input = await screen.findByLabelText("Editor application")
    fireEvent.change(input, { target: { value: "my-editor --wait" } })
    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), { target: { value: "zh-TW" } })
    expect(screen.getByRole("combobox", { name: "語言" })).toHaveValue("zh-TW")
    expect(screen.getByRole("tab", { name: "ACP 代理" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "儲存" })).toBeInTheDocument()
    expect(input).toHaveValue("my-editor --wait")
    expect(onSaved).not.toHaveBeenCalled()
    expect(mocks.authFetch.mock.calls.some(([url, init]) => url === "/api/config" && (init as RequestInit | undefined)?.method === "POST")).toBe(false)
    fireEvent.change(screen.getByRole("combobox", { name: "語言" }), { target: { value: "en" } })
    expect(input).toHaveValue("my-editor --wait")
  })
})

describe("ConfigDialog categories", () => {
  it("opens plugin management from General without losing local preferences or unsaved configuration", async () => {
    const user = userEvent.setup()
    mockConfig()
    renderDialog()
    const input = await screen.findByLabelText("Editor application")
    fireEvent.change(input, { target: { value: "my-editor --wait" } })
    act(() => setLanguage("zh-TW"))
    await user.click(screen.getByRole("button", { name: "管理外掛" }))
    const plugins = await screen.findByRole("dialog", { name: "外掛" })
    await user.click(within(plugins).getByRole("button", { name: "關閉" }))
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "外掛" })).not.toBeInTheDocument())
    expect(screen.getByRole("tab", { name: "一般" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("combobox", { name: "語言" })).toHaveValue("zh-TW")
    expect(input).toHaveValue("my-editor --wait")
    expect(mocks.authFetch.mock.calls.some(([url, init]) => url === "/api/config" && (init as RequestInit | undefined)?.method === "POST")).toBe(false)
  })

  it("shows one category at a time and preserves edits across all three tabs when saving", async () => {
    const user = userEvent.setup()
    mockConfig()
    const { onSaved } = renderDialog()
    await waitFor(() => expect(editorInput()).toHaveValue("cursor"))
    expect(screen.getByRole("tab", { name: "General" })).toHaveAttribute("aria-selected", "true")
    expect(screen.queryByRole("switch", { name: "Network Access" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Claude Code executable/ })).not.toBeInTheDocument()
    await user.clear(editorInput())
    await user.type(editorInput(), "my-editor")

    await user.click(screen.getByRole("tab", { name: "Agents" }))
    await user.click(await screen.findByRole("button", { name: /Claude Code executable/ }))
    await user.click(await screen.findByRole("radio", { name: "Bundled with CC-Copilot" }))
    await waitFor(() => expect(screen.queryByRole("combobox", { name: "Language" })).not.toBeInTheDocument())

    await user.click(screen.getByRole("tab", { name: "Network & sharing" }))
    await user.click(await screen.findByRole("switch", { name: "Network Access" }))
    await user.type(screen.getByLabelText("Password"), "secret")
    await user.click(screen.getByRole("tab", { name: "General" }))
    expect(editorInput()).toHaveValue("my-editor")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const saved = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/config" && call[1]?.method === "POST")
    expect(JSON.parse(saved?.[1]?.body as string)).toMatchObject({
      editorApp: "my-editor", agentExecutable: { source: "bundled" }, networkAccess: true, networkPassword: "secret",
    })
    // Eight sequential userEvent interactions across three tabs can exceed 5s under CI coverage.
  }, 15_000)

  it("translates category tabs and retains the selected category during language changes", async () => {
    mockConfig()
    renderDialog()
    await waitFor(() => expect(editorInput()).toHaveValue("cursor"))
    fireEvent.click(screen.getByRole("tab", { name: "Agents" }))
    act(() => setLanguage("zh-TW"))
    expect(screen.getByRole("tab", { name: "代理" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tab", { name: "網路與分享" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("tab", { name: "一般" }))
    expect(screen.getByRole("combobox", { name: "語言" })).toHaveValue("zh-TW")
  })

  it("omits network settings on remote devices and reopens on General", async () => {
    window.history.replaceState(null, "", "/d/remote")
    mockConfig()
    const props = { open: true, currentPath: SAVED_CONFIG.claudeDir, onClose: vi.fn(), onSaved: vi.fn() }
    const { rerender } = render(<ConfigDialog {...props} />)
    expect(screen.queryByRole("tab", { name: "Network & sharing" })).not.toBeInTheDocument()
    expect(screen.queryByRole("switch", { name: "Network Access", hidden: true })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("tab", { name: "Agents" }))
    rerender(<ConfigDialog {...props} open={false} />)
    rerender(<ConfigDialog {...props} />)
    expect(screen.getByRole("tab", { name: "General" })).toHaveAttribute("aria-selected", "true")
  })

  it("keeps local preferences available without permission to write server configuration", () => {
    setMe({ authenticated: true, edition: "personal", user: null, capabilities: NO_CAPABILITIES })
    mockConfig()
    renderDialog()
    expect(screen.queryByRole("tab", { name: "Network & sharing" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Manage plugins" })).not.toBeInTheDocument()
    expect(screen.getByRole("switch", { name: "Enable notifications" })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("switch", { name: "Desktop notifications" })).toHaveAttribute("aria-disabled", "true")
    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), { target: { value: "zh-TW" } })
    expect(screen.getByRole("combobox", { name: "語言" })).toHaveValue("zh-TW")
    expect(screen.getByRole("slider", { name: "文字大小" })).toBeEnabled()
  })

  it("creates an ACP agent instance from the Antigravity preset", async () => {
    const user = userEvent.setup()
    let instances: Array<Record<string, unknown>> = []
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/agent-accounts/claude") return Promise.resolve({ ok: true, json: async () => ({ status: "missing" }) })
      if (url === "/api/config") return Promise.resolve({ ok: true, json: async () => SAVED_CONFIG })
      if (url === "/api/shares") return Promise.resolve({ ok: true, json: async () => [] })
      if (url === "/api/slack") return Promise.resolve({ ok: true, json: async () => ({ available: false, bots: [], links: [] }) })
      if (url === "/api/agent-check") return Promise.resolve({ ok: true, json: async () => ({ agents: [], checkedAt: "2026-11-04T00:00:00.000Z" }) })
      if (url === "/api/agent-executable/claude") return Promise.resolve({ ok: true, json: async () => EXECUTABLE_REPORT })
      if (url === "/api/provider-instances" && init?.method === "POST") {
        const body = JSON.parse(init.body as string) as Record<string, unknown>
        const created = { id: "agy-1", agent: body.agent, label: body.label, executable: body.executable, args: body.args, inheritHome: body.inheritHome, homeDir: "/tmp/p", createdAt: 1 }
        instances = [created]
        return Promise.resolve({ ok: true, json: async () => ({ instance: created }) })
      }
      if (url === "/api/provider-instances") return Promise.resolve({ ok: true, json: async () => ({ instances, administer: true }) })
      throw new Error(`Unexpected request: ${url}`)
    })

    renderDialog()
    await user.click(screen.getByRole("tab", { name: "ACP agents" }))
    await user.click(screen.getByRole("button", { name: "Preset: agy (Antigravity)" }))
    await user.click(screen.getByRole("button", { name: "Add ACP agent" }))

    await waitFor(() => {
      const post = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/provider-instances" && call[1]?.method === "POST")
      expect(post).toBeTruthy()
      expect(JSON.parse(post?.[1]?.body as string)).toEqual({
        action: "create",
        agent: "acp",
        label: "Antigravity (agy)",
        executable: "agy",
        args: ["acp"],
        inheritHome: true,
      })
    })
    expect(await screen.findByText("Antigravity (agy)")).toBeInTheDocument()
  })

  it("creates an ACP agent instance from the agy Turbo preset", async () => {
    mocks.authFetch.mockClear()
    const user = userEvent.setup()
    let instances: Array<Record<string, unknown>> = []
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/agent-accounts/claude") return Promise.resolve({ ok: true, json: async () => ({ status: "missing" }) })
      if (url === "/api/config") return Promise.resolve({ ok: true, json: async () => SAVED_CONFIG })
      if (url === "/api/shares") return Promise.resolve({ ok: true, json: async () => [] })
      if (url === "/api/slack") return Promise.resolve({ ok: true, json: async () => ({ available: false, bots: [], links: [] }) })
      if (url === "/api/agent-check") return Promise.resolve({ ok: true, json: async () => ({ agents: [], checkedAt: "2026-11-04T00:00:00.000Z" }) })
      if (url === "/api/agent-executable/claude") return Promise.resolve({ ok: true, json: async () => EXECUTABLE_REPORT })
      if (url === "/api/provider-instances" && init?.method === "POST") {
        const body = JSON.parse(init.body as string) as Record<string, unknown>
        const created = { id: "agy-turbo", agent: body.agent, label: body.label, executable: body.executable, args: body.args, inheritHome: body.inheritHome, homeDir: "/tmp/p", createdAt: 1 }
        instances = [created]
        return Promise.resolve({ ok: true, json: async () => ({ instance: created }) })
      }
      if (url === "/api/provider-instances") return Promise.resolve({ ok: true, json: async () => ({ instances, administer: true }) })
      throw new Error(`Unexpected request: ${url}`)
    })

    renderDialog()
    await user.click(screen.getByRole("tab", { name: "ACP agents" }))
    await user.click(screen.getByRole("button", { name: "Preset: agy Turbo" }))
    await user.click(screen.getByRole("button", { name: "Add ACP agent" }))

    await waitFor(() => {
      const post = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/provider-instances" && call[1]?.method === "POST")
      expect(post).toBeTruthy()
      expect(JSON.parse(post?.[1]?.body as string)).toEqual({
        action: "create",
        agent: "acp",
        label: "Antigravity Turbo (agy)",
        executable: "agy",
        args: ["acp", "--dangerously-skip-permissions"],
        inheritHome: true,
      })
    })
    expect(await screen.findByText("Antigravity Turbo (agy)")).toBeInTheDocument()
  })
})

describe("ConfigDialog agents section", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
  })

  it("summarises how many agents are ready and lists each one with its next step", async () => {
    mockConfig({}, { status: "missing" }, [agentCheck(), MISSING_CODEX])
    const user = userEvent.setup()
    renderDialog()

    await user.click(screen.getByRole("tab", { name: "Agents" }))
    const trigger = await screen.findByRole("button", { name: /Agents.*1 of 2 ready/ })
    await user.click(trigger)

    expect(screen.getByText("Ready")).toBeInTheDocument()
    expect(screen.getByText("npm install -g @openai/codex")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument()
  })
})
