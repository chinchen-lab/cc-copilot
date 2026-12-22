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
  ChristmasSidebarTree,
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
        <ChristmasSidebarTree />
        <ChristmasHeroCrest />
        <ChristmasSleighTrack />
        <ChristmasCompletionVignette />
      </>,
    )

    expect(screen.getByTestId("christmas-chat-decor")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-fairy-lights")).toBeInTheDocument()
    expect(screen.getByTestId("christmas-snowfall")).toBeInTheDocument()
    expect(screen.getByTestId("christmas-sidebar-tree")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-hero-crest")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-sleigh-track")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("christmas-completion-vignette")).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(10)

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
    expect(track.querySelectorAll("[data-parade-scene]")).toHaveLength(4)
    expect(track.querySelectorAll("[data-parade-lead]")).toHaveLength(1)
  })

  it("rotates the parade order based on startScene and supports completion scene variants", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 21, 10, 0, 0))

    const { rerender } = render(
      <>
        <ChristmasSleighTrack startScene="train" />
        <ChristmasCompletionVignette scene="train-arrival" />
      </>,
    )

    const scenes = [...screen.getByTestId("christmas-sleigh-track").querySelectorAll("[data-parade-scene]")]
      .map((el) => el.getAttribute("data-parade-scene"))
    expect(scenes).toEqual(["train", "snowman", "gifts", "sleigh"])
    expect(screen.getByTestId("christmas-completion-vignette")).toHaveAttribute("data-completion-scene", "train-arrival")

    // Changing startScene while mounted keeps the latched order so mid-turn status flips do not teleport sprites.
    rerender(
      <>
        <ChristmasSleighTrack startScene="gifts" />
        <ChristmasCompletionVignette scene="train-arrival" />
      </>,
    )
    const latchedScenes = [...screen.getByTestId("christmas-sleigh-track").querySelectorAll("[data-parade-scene]")]
      .map((el) => el.getAttribute("data-parade-scene"))
    expect(latchedScenes).toEqual(["train", "snowman", "gifts", "sleigh"])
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
      ".festive-aurora-ribbon-a",
      ".festive-aurora-ribbon-b",
      ".festive-snow-fall",
      ".festive-bulb-1",
      ".festive-bulb-2",
      ".festive-bulb-3",
      ".festive-bulb-4",
      ".festive-tree-star",
      ".festive-sleigh-carrier",
      ".festive-sleigh-bob",
      ".festive-sparkle-a",
      ".festive-sparkle-b",
      ".festive-rudolph-glow",
      ".festive-check-draw",
      ".festive-star-bloom",
      ".festive-burst-dot",
      ".festive-sleigh-arrive",
      "[data-festive-composer=\"default\"]::before",
      "[data-festive-batch-progress] span",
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
        <ChristmasSidebarTree />
        <ChristmasHeroCrest />
        <ChristmasSleighTrack />
        <ChristmasCompletionVignette />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
