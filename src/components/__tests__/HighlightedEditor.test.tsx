import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { HighlightedEditor } from "@/components/shared/HighlightedEditor"

const mocks = vi.hoisted(() => ({ highlightCode: vi.fn() }))
vi.mock("@/lib/shiki", () => ({
  highlightCode: mocks.highlightCode,
  getLangFromPath: (path: string) => (path.endsWith(".ts") ? "typescript" : null),
}))

function renderEditor(value: string) {
  return render(
    <HighlightedEditor
      value={value}
      onChange={vi.fn()}
      readOnly={false}
      filePath="src/app.ts"
      ariaLabel="Editing src/app.ts"
    />,
  )
}

describe("HighlightedEditor", () => {
  beforeEach(() => {
    mocks.highlightCode.mockReset()
    mocks.highlightCode.mockResolvedValue([[{ content: "const", color: "#79c0ff", offset: 0 }]])
  })

  it("tokenizes the file with the language inferred from its path", async () => {
    renderEditor("const value = 1\n")

    await waitFor(() => expect(mocks.highlightCode).toHaveBeenCalledWith(
      "const value = 1\n",
      "typescript",
      expect.any(Boolean),
      expect.any(AbortSignal),
    ))
  })

  it("keeps the file editable without tokenizing when it is too large", async () => {
    const huge = "x".repeat(200_001)
    const { rerender } = renderEditor(huge)

    expect(screen.getByRole("textbox", { name: "Editing src/app.ts" })).toHaveValue(huge)

    // Re-render small so there is a positive signal to wait on: if the huge
    // value had been tokenized, this would be the second call, not the first.
    const small = "const value = 1\n"
    rerender(
      <HighlightedEditor
        value={small}
        onChange={vi.fn()}
        readOnly={false}
        filePath="src/app.ts"
        ariaLabel="Editing src/app.ts"
      />,
    )

    await waitFor(() => expect(mocks.highlightCode).toHaveBeenCalledTimes(1))
    expect(mocks.highlightCode).toHaveBeenCalledWith(small, "typescript", expect.any(Boolean), expect.any(AbortSignal))
  })
  it("renders only nearby highlighted lines and follows scrolling without re-tokenizing", async () => {
    const lines = Array.from({ length: 10_000 }, (_, i) => `line ${i + 1}`)
    mocks.highlightCode.mockResolvedValue(lines.map(content => [{ content, color: "#79c0ff", offset: 0 }]))
    const { container } = render(<HighlightedEditor value={lines.join("\n")} onChange={vi.fn()} readOnly={false} filePath="app.ts" showLineNumbers />)
    await waitFor(() => expect(container.querySelectorAll("span[style]").length).toBeGreaterThan(0))
    expect(container.querySelectorAll("span[style]").length).toBeLessThan(100)
    expect(screen.queryByText("line 5001")).not.toBeInTheDocument()
    const editor = screen.getByRole("textbox")
    fireEvent.scroll(editor, { target: { scrollTop: 5000 * 21.125 } })
    expect(screen.getByText("line 5001")).toBeInTheDocument()
    expect(container.querySelectorAll("span[style]").length).toBeLessThan(100)
    expect(mocks.highlightCode).toHaveBeenCalledTimes(1)
  })

  it("keeps the active search result visible across syntax token boundaries", async () => {
    mocks.highlightCode.mockResolvedValue([[{ content: "const", offset: 0, color: "red" }, { content: " value", offset: 5, color: "blue" }]])
    const { container } = render(<HighlightedEditor value="const value" onChange={vi.fn()} readOnly={false} filePath="app.ts" searchMatch={{ start: 3, end: 8 }} />)
    await waitFor(() => expect(container.querySelectorAll("mark")).toHaveLength(2))
    expect([...container.querySelectorAll("mark")].map(mark => mark.textContent).join("")).toBe("st va")
  })

})
