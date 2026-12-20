import { describe, expect, it } from "vitest"
import { makeEditToolCall, makeToolCall, makeTurn } from "@/__tests__/fixtures"
import { changedFileCount, turnsChangeFiles, workflowCallCount } from "@/lib/turnFacts"

describe("turn facts", () => {
  it("tells whether turns change files, including a sub-agent's edits", () => {
    const plain = makeTurn({ toolCalls: [makeToolCall({ name: "Read" })] })
    expect(turnsChangeFiles([plain], "/project")).toBe(false)
    const edited = makeTurn({ toolCalls: [makeEditToolCall("/project/a.ts", "old", "new")] })
    expect(turnsChangeFiles([plain, edited], "/project")).toBe(true)
  })

  it("counts distinct changed files across turns and sub-agents", () => {
    const first = makeTurn({
      toolCalls: [
        makeEditToolCall("/project/a.ts", "old", "new"),
        makeEditToolCall("/project/b.ts", "old", "new"),
      ],
    })
    const second = makeTurn({
      toolCalls: [makeEditToolCall("/project/a.ts", "new", "newer")],
      subAgentActivity: [{
        agentId: "agent-1",
        agentName: "worker",
        subagentType: "general",
        type: "assistant",
        content: null,
        text: [],
        thinking: [],
        toolCalls: [makeEditToolCall("/project/c.ts", "1", "2")],
        timestamp: "2026-01-01T00:00:00Z",
        tokenUsage: null,
        model: null,
        isBackground: false,
      }],
    })
    expect(changedFileCount([first], "/project")).toBe(2)
    expect(changedFileCount([first, second], "/project")).toBe(3)
  })

  it("counts workflow calls, and a later list of the same turns plus a new one", () => {
    const first = makeTurn({ toolCalls: [makeToolCall({ name: "Workflow" }), makeToolCall({ name: "Bash" })] })
    expect(workflowCallCount([first])).toBe(1)
    const next = makeTurn({ toolCalls: [makeToolCall({ name: "Workflow" })] })
    expect(workflowCallCount([first, next])).toBe(2)
  })
})
