import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { emptyTurn } from "@/__tests__/fixtures"

vi.mock("@/hooks/useSessionNamer", () => ({ useSessionNamer: () => () => undefined }))

import { TurnNavigator } from "../stats/TurnNavigator"

const makeTurn = (userMessage: string) => emptyTurn({ id: "shared-live-turn-id", userMessage })

describe("TurnNavigator", () => {
  it("keeps the right panel scrollable without mounting every turn button", () => {
    const turns = Array.from({ length: 2_000 }, (_, index) =>
      emptyTurn({ id: `turn-${index}`, userMessage: `Prompt ${index + 1}` }),
    )
    const { container } = render(<TurnNavigator turns={turns} standalone />)
    expect(container.querySelector('[style*="height: 64000px"]')).not.toBeNull()
    expect(screen.queryAllByRole("button").length).toBeLessThan(100)
  })

  it("gives live turns unique keys even when their persisted ids collide", () => {
    const turns = [makeTurn("first"), makeTurn("second")]

    const onJumpToTurn = vi.fn()
    render(<TurnNavigator turns={turns} onJumpToTurn={onJumpToTurn} />)
    fireEvent.click(screen.getByRole("button", { name: /second/ }))
    expect(onJumpToTurn).toHaveBeenCalledWith(1)
  })

  // LOAD QA F7 (crew 2275): the highlight stayed on the clicked index after older turns were prepended.
  it("keeps the highlight on the turn it jumped to when older turns arrive in front", () => {
    const turn = (id: string) => emptyTurn({ id, userMessage: `prompt ${id}` })
    const onJumpToTurn = vi.fn()
    const view = render(<TurnNavigator turns={[turn("a"), turn("b"), turn("c")]} onJumpToTurn={onJumpToTurn} />)
    fireEvent.click(screen.getByRole("button", { name: /prompt b/ }))
    expect(onJumpToTurn).toHaveBeenCalledWith(1)

    view.rerender(<TurnNavigator turns={[turn("x"), turn("y"), turn("a"), turn("b"), turn("c")]} onJumpToTurn={onJumpToTurn} />)
    expect(screen.getByRole("button", { name: /prompt b/ })).toHaveClass("bg-accent")
    expect(screen.getByRole("button", { name: /prompt y/ })).not.toHaveClass("bg-accent")
  })
})
