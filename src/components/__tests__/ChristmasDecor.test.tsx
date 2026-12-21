import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render, screen } from "@testing-library/react"
import { CHRISTMAS_THEME_STORAGE_KEY } from "@/lib/christmasTheme"
import {
  ChristmasChatBackdrop,
  ChristmasCompletedIcon,
  ChristmasCompletionVignette,
  ChristmasHeroCrest,
  ChristmasReadyIcon,
  ChristmasSleighTrack,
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
        <ChristmasSleighTrack />
        <ChristmasCompletionVignette />
      </>,
    )

    expect(screen.getByTestId("christmas-chat-decor")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-hero-crest")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-sleigh-track")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-completion-vignette")).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(8)

    localStorage.setItem(CHRISTMAS_THEME_STORAGE_KEY, "0")
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: CHRISTMAS_THEME_STORAGE_KEY }))
    })
    expect(container).toBeEmptyDOMElement()
  })

  it("uses phrasing elements inside ChristmasSleighTrack so it is valid inside buttons", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 21, 10, 0, 0))

    render(
      <button type="button">
        <ChristmasSleighTrack compact />
      </button>,
    )

    const track = screen.getByTestId("christmas-sleigh-track")
    expect(track.tagName).toBe("SPAN")
    expect(track.querySelector("div")).toBeNull()
  })

  it("renders static completed and ready festive icons with aria-hidden", () => {
    render(
      <>
        <ChristmasCompletedIcon />
        <ChristmasReadyIcon />
      </>,
    )

    expect(screen.getByTestId("christmas-completed-icon")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-ready-icon")).toHaveAttribute("aria-hidden", "true")
  })

  it("disables all festive animations under prefers-reduced-motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/christmasTheme.css"), "utf8")
    const reducedSection = css.split("@media (prefers-reduced-motion: reduce)")[1] ?? ""
    for (const cls of [
      ".festive-sleigh-carrier",
      ".festive-sleigh-bob",
      ".festive-sparkle-a",
      ".festive-sparkle-b",
      ".festive-rudolph-glow",
      ".festive-check-draw",
      ".festive-star-bloom",
      ".festive-burst-dot",
      ".festive-sleigh-arrive",
    ]) {
      expect(reducedSection).toContain(cls)
    }
    expect(reducedSection).toContain("will-change: auto")
  })

  it("renders nothing starting January 1", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 0))

    const { container } = render(
      <>
        <ChristmasChatBackdrop />
        <ChristmasHeroCrest />
        <ChristmasSleighTrack />
        <ChristmasCompletionVignette />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
