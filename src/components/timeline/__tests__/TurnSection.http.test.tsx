import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { emptyTurn } from "@/__tests__/fixtures"
import { TurnSection } from "../TurnSection"
import { TimelineRowsProvider } from "../TimelineRowsProvider"

const state = vi.hoisted(() => ({ addContext: vi.fn(() => null) }))
vi.mock("@/contexts/AppContext", () => ({
  useAppContext: () => ({ state: { expandAll: false, expandToolPayloads: false }, isMobile: false }),
}))
vi.mock("@/contexts/SessionContext", () => ({
  useSessionContextOptional: () => null,
  useSessionContext: () => ({
    session: { sessionId: "session-http", cwd: "/repo", turns: [], digest: { status: { status: "completed" } } },
    sessionSource: { dirName: "-repo", fileName: "session-http.jsonl", watchOffset: 0, loadId: 1 },
    isLive: false, isSubAgentView: false, permissions: { send: true, answer: true }, pendingInteraction: null,
    undoRedo: { enabled: false, branches: [] }, actions: { handleAddComposerContext: state.addContext },
  }),
}))
vi.mock("@/hooks/useSkillMetadata", () => ({ useSkillMetadata: () => new Map() }))

afterEach(() => { vi.unstubAllGlobals(); state.addContext.mockClear(); window.getSelection()?.removeAllRanges() })

describe("quoting replies over HTTP", () => {
  it.each(["whole", "selected"])("adds the %s reply to the composer without crypto.randomUUID", (part) => {
    const getRandomValues = crypto.getRandomValues.bind(crypto)
    vi.stubGlobal("crypto", { getRandomValues })
    const turn = emptyTurn({ id: "turn-http", userMessage: null, contentBlocks: [{ kind: "text", text: ["First sentence. Second sentence."] }] })
    render(<TimelineRowsProvider><TurnSection turn={turn} index={0} turnKey={turn.id} isLast /></TimelineRowsProvider>)
    if (part === "selected") {
      const paragraph = screen.getByText("First sentence. Second sentence.")
      const range = document.createRange()
      range.setStart(paragraph.firstChild!, 0)
      range.setEnd(paragraph.firstChild!, "First sentence.".length)
      window.getSelection()!.addRange(range)
    }
    fireEvent.click(screen.getByRole("button", { name: /Quote in reply/ }))
    expect(state.addContext).toHaveBeenCalledExactlyOnceWith({
      id: expect.stringMatching(/^ctx-[a-z0-9]{16}$/), kind: "quote",
      text: part === "selected" ? "First sentence." : "First sentence. Second sentence.",
      source: { dirName: "-repo", fileName: "session-http.jsonl", sessionId: "session-http", turnId: "turn-http" },
    })
  })
})
