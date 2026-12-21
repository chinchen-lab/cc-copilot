import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render, screen } from "@testing-library/react"
import { CHRISTMAS_THEME_STORAGE_KEY } from "@/lib/christmasTheme"
import {
  ChristmasChatBackdrop,
  ChristmasHeroCrest,
} from "../ChristmasDecor"

describe("ChristmasDecor", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it("renders minimalist Christmas line-art ornaments in December and hides when toggled off", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 21, 10, 0, 0))

    const { container } = render(
      <>
        <ChristmasChatBackdrop />
        <ChristmasHeroCrest />
      </>,
    )

    expect(screen.getByTestId("christmas-chat-decor")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-hero-crest")).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(4)

    localStorage.setItem(CHRISTMAS_THEME_STORAGE_KEY, "0")
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: CHRISTMAS_THEME_STORAGE_KEY }))
    })
    expect(container).toBeEmptyDOMElement()
  })

  it("renders nothing starting January 1", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 0))

    const { container } = render(
      <>
        <ChristmasChatBackdrop />
        <ChristmasHeroCrest />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
