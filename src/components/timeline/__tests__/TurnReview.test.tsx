import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { emptyTurn } from "@/__tests__/fixtures"
import { checkResult, TurnReview } from "../TurnReview"

function check(command: string, result: string | null, isError = false) {
  return checkResult({ id: "check", timestamp: "", name: "Bash", input: { command }, result, isError })
}

describe("turn review", () => {
  it("requires evidence and reports failed checks before successes", () => {
    expect(check("bun run test", "15 passed")).toBe("passed")
    expect(check("bun run test", "1 failed | 15 passed")).toBe("failed")
    expect(check("cargo test", "ok", true)).toBe("failed")
    expect(check("pytest", "All tests skipped")).toBe("skipped")
    expect(check("go test ./...", null)).toBe("unverified")
    expect(check("bun run lint", "Process running with session ID 41")).toBe("unverified")
    expect(check("bun test || true", "exit code 0")).toBe("unverified")
    expect(check("bun run test", "✓ handles cancelled requests\n15 passed")).toBe("passed")
    expect(check("bun run test", "zsh: command not found: bun")).toBe("unverified")
    expect(check("echo bun test", "exit code 0")).toBeNull()
  })

  it("summarizes check commands, PR links (including subagents), and unverified edits", () => {
    const withChecks = emptyTurn({
      toolCalls: [
        { id: "c1", timestamp: "", name: "Bash", input: { command: "bun run test" }, result: "15 passed", isError: false },
      ],
      subAgentActivity: [
        {
          agentId: "agent-1",
          agentName: "worker",
          subagentType: null,
          type: "assistant",
          content: "",
          timestamp: "",
          toolCalls: [
            { id: "c2", timestamp: "", name: "Bash", input: { command: "gh pr create" }, result: "https://github.com/acme/app/pull/42", isError: false },
          ],
          thinking: [],
          text: [],
          tokenUsage: null,
          model: null,
          isBackground: false,
        },
      ],
    })
    const { rerender, container } = render(<TurnReview turn={withChecks} edited />)
    expect(screen.getByLabelText("Turn review")).toHaveTextContent("Check commands · 1 passed")
    expect(screen.getByRole("link", { name: /acme\/app #42/ })).toHaveAttribute("href", "https://github.com/acme/app/pull/42")

    rerender(<TurnReview turn={emptyTurn()} edited />)
    expect(screen.getByLabelText("Turn review")).toHaveTextContent("No checks recorded")

    rerender(<TurnReview turn={emptyTurn()} edited={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})
