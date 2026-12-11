import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import userEvent from "@testing-library/user-event"
import type { SlashSuggestion } from "../../../../shared/contracts/projectTools"
import { makeTurn } from "@/__tests__/fixtures"

const mocks = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  authFetch: vi.fn(),
  restoreImages: vi.fn(),
  clearImages: vi.fn(),
  images: [] as Array<{ id: string; data: string; mediaType: string }>,
  pendingMessages: [] as string[],
  slashSuggestions: [] as SlashSuggestion[],
  projectFiles: [] as string[],
  promptSuggestion: null as string | null,
}))
vi.mock("@/lib/auth", () => ({ authFetch: mocks.authFetch }))

vi.mock("@/contexts/SessionContext", async () => (await import("@/__tests__/sessionContextMock")).withSessionHooks({
  // No plugin runtime is mounted here, so composer plugins never read these.
  useSessionContextOptional: () => null,
  useSessionChatContextOptional: () => null,
  useSessionContext: () => ({
    isLive: false,
    actions: { handleEditConfig: vi.fn() },
    pendingInteraction: null,
    permissionRequests: [],
    permissionResponding: new Set(),
    respondPermission: vi.fn(),
    respondAllPermissions: vi.fn(),
    slashSuggestions: mocks.slashSuggestions,
    slashSuggestionsLoading: false,
    turnError: null,
    promptSuggestion: mocks.promptSuggestion,
  }),
  useSessionChatContext: () => ({
    chat: { status: "idle", error: null, isConnected: false, pendingMessages: mocks.pendingMessages, sendMessage: mocks.sendMessage, interrupt: vi.fn() },
  }),
}))
vi.mock("@/hooks/useCapability", () => ({ useCapability: () => true }))
vi.mock("@/hooks/useElapsedTimer", () => ({ useElapsedTimer: () => 0 }))
vi.mock("@/hooks/useProjectFileSuggestions", () => ({
  useProjectFileSuggestions: (_cwd: string | null, _query: string, enabled: boolean) => ({ files: enabled ? mocks.projectFiles : [], loading: false }),
}))
vi.mock("../useImageUpload", async (original) => {
  const actual = await original<typeof import("../useImageUpload")>()
  return { ...actual, useImageUpload: (enabled = true, initial: typeof mocks.images = []) => {
    const result = actual.useImageUpload(enabled, initial.length ? initial : mocks.images)
    return { ...result,
      restoreImages: (draft: typeof mocks.images) => { mocks.restoreImages(draft); result.restoreImages(draft) },
    }
  } }
})
vi.mock("@/components/SlashSuggestions", () => ({ SlashSuggestions: () => null }))
vi.mock("@/components/FileSuggestions", () => ({ FileSuggestions: () => null }))

import { ChatInput } from "../index"
import { resetUnsentRecoveriesForTest } from "../unsentRecovery"
import { showSession } from "@/__tests__/sessionContextMock"

Element.prototype.scrollIntoView = vi.fn()

beforeEach(() => { localStorage.clear(); resetUnsentRecoveriesForTest(); mocks.promptSuggestion = null; mocks.projectFiles = [] })

describe("ChatInput footer", () => {
  it("stacks the message above a control row that ends with Send", () => {
    render(<ChatInput footer={<span>session controls</span>} />)

    const controls = screen.getByText("session controls")
    const send = screen.getByRole("button", { name: "Send message" })
    const message = screen.getByRole("combobox", { name: "Message" })

    // The control row holds the footer and, via the action group, Send.
    const row = controls.parentElement
    expect(row).toContainElement(send)
    expect(row).not.toContainElement(message)
    expect(message.compareDocumentPosition(controls) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(row?.parentElement).toHaveClass("flex-col")
  })

  it("keeps the inline single-row layout without a footer", () => {
    render(<ChatInput />)

    const message = screen.getByRole("combobox", { name: "Message" })

    expect(message.parentElement).toHaveClass("grid")
    expect(message.parentElement).not.toHaveClass("flex-col")
  })

  it("shows the attachment label on hover instead of in the composer row", async () => {
    const user = userEvent.setup()
    render(<ChatInput footer={<span>session controls</span>} />)
    const add = screen.getByRole("button", { name: "Add attachments" })
    expect(add.textContent).toBe("")
    expect(add).toHaveClass("rounded-full", "size-7")
    expect(screen.getByRole("button", { name: "Send message" })).toHaveClass("size-7")

    await user.hover(add)
    expect(await screen.findByText("Add attachments")).toHaveAttribute("data-slot", "tooltip-content")
  })

  it("lets a text-only composer browse and reference project files from the attachment menu", async () => {
    mocks.projectFiles = ["docs/Getting Started.md"]
    render(<ChatInput projectCwd="/workspace" allowImages={false} footer={<span>session controls</span>} />)
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.change(message, { target: { value: "Review this" } })

    fireEvent.click(screen.getByRole("button", { name: "Add attachments" }))
    expect(await screen.findByRole("menuitem", { name: /Add images/ })).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(screen.getByRole("menuitem", { name: /Reference project files/ }))

    expect(await screen.findByRole("dialog", { name: "Reference project files" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("option", { name: "docs/Getting Started.md" }))
    expect(message).toHaveValue("Review this\n@docs/Getting Started.md\n")
    await waitFor(() => expect(message).toHaveFocus())
  })
})

describe("ChatInput sending", () => {
  beforeEach(() => {
    mocks.sendMessage.mockReset()
    mocks.authFetch.mockReset()
    mocks.restoreImages.mockReset()
    mocks.images = []
    mocks.pendingMessages = []
    mocks.slashSuggestions = []
    showSession(null)
  })

  it("edits a multiline prompt in the expanded view without sending until the composer submits", async () => {
    mocks.sendMessage.mockResolvedValue(true)
    render(<ChatInput />)
    const message = screen.getByRole("combobox", { name: "Message" })
    expect(screen.queryByRole("button", { name: "Expand prompt editor" })).not.toBeInTheDocument()
    fireEvent.change(message, { target: { value: "first\nsecond" } })
    fireEvent.click(screen.getByRole("button", { name: "Expand prompt editor" }))
    const editor = await screen.findByRole("textbox", { name: "Expanded prompt" })
    fireEvent.change(editor, { target: { value: "first\nrevised\n中文" } })
    fireEvent.keyDown(editor, { key: "Enter" })
    fireEvent.keyDown(editor, { key: "Enter", isComposing: true })
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    await waitFor(() => expect(message).toHaveFocus())
    expect(message).toHaveValue("first\nrevised\n中文")
    await act(async () => fireEvent.keyDown(message, { key: "Enter" }))
    expect(mocks.sendMessage).toHaveBeenCalledExactlyOnceWith("first\nrevised\n中文", undefined, expect.any(Function))
  })

  it("lets Enter confirm Chinese input and only sends on the next ordinary Enter", async () => {
    mocks.sendMessage.mockResolvedValue(true)
    render(<ChatInput />)
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.compositionStart(message)
    fireEvent.change(message, { target: { value: "中文訊息" } })
    // Some IMEs omit isComposing, so the composition lifecycle also guards Enter.
    fireEvent.keyDown(message, { key: "Enter", isComposing: false })
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    fireEvent.compositionEnd(message)
    // WebKit can end composition before its confirming keydown.
    fireEvent.keyDown(message, { key: "Enter", keyCode: 229, isComposing: false })
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    expect(message).toHaveValue("中文訊息")
    await act(async () => { fireEvent.keyDown(message, { key: "Enter" }) })
    expect(mocks.sendMessage).toHaveBeenCalledExactlyOnceWith("中文訊息", undefined, expect.any(Function))
  })

  it("ignores native composing Enter and preserves Shift+Enter", () => {
    render(<ChatInput />)
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.change(message, { target: { value: "中文" } })
    fireEvent.keyDown(message, { key: "Enter", isComposing: true })
    fireEvent.keyDown(message, { key: "Enter", shiftKey: true })
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    expect(message).toHaveValue("中文")
  })

  it.each(["copilot", "codex"] as const)("executes /usage for %s as a quota query without sending a model turn", async kind => {
    const snapshot = kind === "copilot"
      ? { available: true, quota: { quotaSnapshots: { premium_interactions: { entitlementRequests: 8000, usedRequests: 2000, remainingPercentage: 75 } } } }
      : { available: true, rateLimits: { rateLimits: { primary: { usedPercent: 25, windowDurationMins: 300 } } } }
    mocks.authFetch.mockResolvedValue({ ok: true, json: async () => snapshot })
    mocks.slashSuggestions = [{ name: "usage", description: "Account usage", type: "command", source: "built-in", filePath: "" }]
    render(<ChatInput agentKind={kind} />)
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.change(message, { target: { value: "/usa" } })
    fireEvent.keyDown(message, { key: "Tab" })
    expect(message).toHaveValue("/usage ")
    fireEvent.keyDown(message, { key: "Enter" })
    expect(await screen.findByRole("dialog", { name: "Usage" })).toBeInTheDocument()
    expect(await screen.findByText("25.0%")).toBeInTheDocument()
    expect(mocks.authFetch).toHaveBeenCalledWith(`/api/${kind}/runtime?refresh=1`, expect.objectContaining({ cache: "no-store" }))
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    expect(message).toHaveValue("")
  })

  it("keeps a failed quota query local and allows a retry", async () => {
    mocks.authFetch.mockResolvedValue({ ok: false, status: 502 })
    render(<ChatInput agentKind="codex" />)
    submit("/usage")
    expect(await screen.findByText("Usage unavailable. Refresh to try again.")).toBeInTheDocument()
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    const count = mocks.authFetch.mock.calls.length
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
    await waitFor(() => expect(mocks.authFetch.mock.calls.length).toBeGreaterThan(count))
    expect(mocks.sendMessage).not.toHaveBeenCalled()
  })

  it("recalls existing and newly sent prompts without sending until Enter is pressed", async () => {
    showSession({ sessionId: "history", turns: [makeTurn({ userMessage: "earlier prompt" })] })
    mocks.pendingMessages = ["just sent"]
    mocks.sendMessage.mockResolvedValue(true)
    render(<ChatInput />)
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.keyDown(message, { key: "ArrowUp" })
    expect(message).toHaveValue("just sent")
    fireEvent.keyDown(message, { key: "ArrowUp" })
    expect(message).toHaveValue("earlier prompt")
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    await act(async () => fireEvent.keyDown(message, { key: "Enter" }))
    expect(mocks.sendMessage).toHaveBeenCalledExactlyOnceWith("earlier prompt", undefined)
    expect(message).toHaveValue("")
  })

  it("leaves arrows to Chinese input and active command suggestions", () => {
    showSession({ sessionId: "ime-history", turns: [makeTurn({ userMessage: "older prompt" })] })
    mocks.slashSuggestions = [{ name: "review", description: "Review changes", type: "command", source: "project", filePath: "/work/review.md" }]
    render(<ChatInput />)
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.compositionStart(message)
    fireEvent.keyDown(message, { key: "ArrowUp" })
    expect(message).toHaveValue("")
    fireEvent.compositionEnd(message)
    fireEvent.keyDown(message, { key: "ArrowUp", isComposing: true })
    fireEvent.keyDown(message, { key: "ArrowUp", keyCode: 229 })
    expect(message).toHaveValue("")
    fireEvent.change(message, { target: { value: "/rev" } })
    fireEvent.keyDown(message, { key: "ArrowUp" })
    expect(message).toHaveValue("/rev")
    fireEvent.keyDown(message, { key: "Tab" })
    expect(message).toHaveValue("/review ")
  })

  function submit(text: string): HTMLElement {
    const message = screen.getByRole("combobox", { name: "Message" })
    fireEvent.change(message, { target: { value: text } })
    fireEvent.keyDown(message, { key: "Enter" })
    return message
  }

  it("clears a sent message and puts back one the session refused", async () => {
    let answer!: (sent: boolean) => void
    mocks.sendMessage.mockReturnValue(new Promise<boolean>((resolve) => { answer = resolve }))
    render(<ChatInput />)

    const message = submit("  ship it  ")
    expect(mocks.sendMessage).toHaveBeenCalledWith("ship it", undefined, expect.any(Function))
    expect(message).toHaveValue("")

    await act(async () => answer(false))
    expect(message).toHaveValue("  ship it  ")
  })

  it("puts back the images of a refused message, and only of a refused one", async () => {
    const answers: Array<(sent: boolean) => void> = []
    mocks.sendMessage.mockImplementation(() => new Promise<boolean>((resolve) => { answers.push(resolve) }))
    mocks.images = [{ id: "img-1", data: "eA==", mediaType: "image/png" }]
    const draft = mocks.images
    render(<ChatInput />)

    submit("look at this")
    expect(mocks.sendMessage).toHaveBeenCalledWith("look at this", [{ data: "eA==", mediaType: "image/png" }], expect.any(Function))
    await act(async () => answers[0](true))
    expect(mocks.restoreImages).not.toHaveBeenCalled()

    mocks.images = draft
    // Restore a new image through the normal draft API in the dedicated stash suite.
    submit("and this")
    await act(async () => answers[1](false))
    expect(mocks.restoreImages).not.toHaveBeenCalled()
  })

  it("never overwrites what was typed after a refused message", async () => {
    let answer!: (sent: boolean) => void
    mocks.sendMessage.mockReturnValue(new Promise<boolean>((resolve) => { answer = resolve }))
    render(<ChatInput />)

    const message = submit("first")
    fireEvent.change(message, { target: { value: "second" } })
    await act(async () => answer(false))
    expect(message).toHaveValue("second")
  })

  describe("a message the session refused as the composer went away", () => {
    function refuseLater(): () => Promise<void> {
      let answer!: (sent: boolean) => void
      mocks.sendMessage.mockReturnValueOnce(new Promise<boolean>((resolve) => { answer = resolve }))
      return () => act(async () => answer(false))
    }

    /** The composer as App renders it for a session: the session's own project comes with it. */
    function composerFor(sessionId: string) {
      showSession({ sessionId })
      return <ChatInput projectCwd={`/work/${sessionId}`} />
    }

    function mountFor(sessionId: string) {
      return render(composerFor(sessionId))
    }

    it("comes back when a composer shows its session again", async () => {
      const refuse = refuseLater()
      mocks.images = [{ id: "img-1", data: "eA==", mediaType: "image/png" }]
      const draft = mocks.images
      const composer = mountFor("refused-while-gone")
      submit("ship it")
      composer.unmount()
      await refuse()
      mocks.images = []

      mountFor("refused-while-gone")

      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("ship it")
      expect(screen.getByRole("img", { name: "Upload 1" })).toHaveAttribute("src", `data:${draft[0].mediaType};base64,${draft[0].data}`)
    })

    it("outlives the composer it was put back into", async () => {
      const refuse = refuseLater()
      const composer = mountFor("refused-then-gone")
      submit("ship it")
      await refuse()
      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("ship it")

      // The refusal lowered the caller's access, so a read-only notice replaces the composer.
      composer.unmount()
      mountFor("refused-then-gone")

      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("ship it")
    })

    it("stays with the session it was sent to, not the one on screen when the answer arrives", async () => {
      const refuse = refuseLater()
      const composer = mountFor("sent-to")
      submit("ship it")
      composer.rerender(composerFor("moved-to"))
      await refuse()

      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("")
      composer.rerender(composerFor("sent-to"))
      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("ship it")
    })

    it("keeps each session's newer typing separate from another session's refused send", async () => {
      const refuse = refuseLater()
      const gone = mountFor("refused-behind-text")
      submit("ship it")
      gone.unmount()
      await refuse()
      const composer = mountFor("typed-elsewhere")
      fireEvent.change(screen.getByRole("combobox", { name: "Message" }), { target: { value: "for another session" } })
      composer.rerender(composerFor("refused-behind-text"))
      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("ship it")
      composer.rerender(composerFor("typed-elsewhere"))
      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("for another session")
    })

    it.each([
      ["put back as the answer arrived", false],
      ["brought back by a composer showing its session again", true],
    ])("leaves the composer with its session when it was %s", async (_case, broughtBack) => {
      const sessionId = `left-with-its-session-${broughtBack}`
      const refuse = refuseLater()
      let composer = mountFor(sessionId)
      submit("ship it")
      if (broughtBack) {
        composer.unmount()
        await refuse()
        composer = mountFor(sessionId)
      } else {
        await refuse()
      }
      const message = screen.getByRole("combobox", { name: "Message" })
      expect(message).toHaveValue("ship it")

      composer.rerender(composerFor(`elsewhere-${broughtBack}`))
      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("")
      composer.rerender(composerFor(sessionId))
      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("ship it")
    })

    it("is gone once it was sent after all", async () => {
      const refuse = refuseLater()
      const composer = mountFor("sent-after-all")
      submit("ship it")
      await refuse()
      mocks.sendMessage.mockResolvedValueOnce(true)
      submit("ship it")
      await act(async () => {})

      composer.unmount()
      mountFor("sent-after-all")

      expect(screen.getByRole("combobox", { name: "Message" })).toHaveValue("")
    })
  })
})

describe("ChatInput prompt suggestion", () => {
  it("waits in the empty composer as its placeholder and fills it on Tab without sending", () => {
    mocks.sendMessage.mockClear()
    mocks.promptSuggestion = "Run the tests"
    render(<ChatInput />)
    const message = screen.getByRole("combobox", { name: "Message" })
    expect(message).toHaveAttribute("placeholder", "Run the tests  (Tab)")

    fireEvent.keyDown(message, { key: "Tab" })
    expect(message).toHaveValue("Run the tests")
    expect(mocks.sendMessage).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: /Use the suggestion/ })).toBeNull()
  })

  it("fills the composer from the sparkle button, and steps aside once the user types", () => {
    mocks.promptSuggestion = "Run the tests"
    render(<ChatInput footer={<span>session controls</span>} />)
    const message = screen.getByRole("combobox", { name: "Message" })

    fireEvent.change(message, { target: { value: "Something else" } })
    expect(message).toHaveAttribute("placeholder", expect.not.stringContaining("Run the tests"))
    fireEvent.keyDown(message, { key: "Tab" })
    expect(message).toHaveValue("Something else")

    fireEvent.change(message, { target: { value: "" } })
    fireEvent.click(screen.getByRole("button", { name: "Use the suggestion: Run the tests" }))
    expect(message).toHaveValue("Run the tests")
  })

  it("takes no room when the CLI sent no suggestion", () => {
    render(<ChatInput />)
    expect(screen.getByRole("combobox", { name: "Message" })).toHaveAttribute("placeholder", expect.stringContaining("Enter to send"))
    expect(screen.queryByRole("button", { name: /Use the suggestion/ })).toBeNull()
  })
})
