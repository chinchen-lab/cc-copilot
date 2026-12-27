import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render, screen } from "@testing-library/react"
import { NEW_YEAR_THEME_STORAGE_KEY } from "@/lib/newYearTheme"
import {
  NewYearChatBackdrop,
  NewYearCompletedIcon,
  NewYearCompletionVignette,
  NewYearHeroCrest,
  NewYearReadyIcon,
  NewYearSidebarEmblem,
  NewYearStatusGauge,
} from "../NewYearDecor"

describe("NewYearDecor", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
  })

  it("renders obsidian-gold 2027 architectural ornaments, live countdown, and ascending fireworks and hides when toggled off", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 25, 22, 55, 0))

    const { container } = render(
      <>
        <NewYearChatBackdrop />
        <NewYearSidebarEmblem />
        <NewYearHeroCrest />
        <NewYearStatusGauge />
        <NewYearCompletionVignette />
      </>,
    )

    expect(screen.getByTestId("new-year-chat-decor")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("new-year-frame")).toBeInTheDocument()
    expect(screen.getByTestId("new-year-fireworks")).toBeInTheDocument()
    expect(screen.getByTestId("new-year-sidebar-emblem")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("new-year-sidebar-emblem")).toHaveTextContent("2027")
    expect(screen.getByTestId("new-year-hero-crest")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("new-year-countdown")).toHaveTextContent("D-06 · 01:05:00")
    expect(screen.getByTestId("new-year-countdown-target")).toHaveTextContent("2027")
    expect(screen.getByTestId("new-year-status-gauge")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("new-year-completion-vignette")).toHaveAttribute("aria-hidden", "true")
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(10)

    // Ticks forward cleanly via DOM ref without remounting
    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(screen.getByTestId("new-year-countdown")).toHaveTextContent("D-06 · 01:04:59")

    localStorage.setItem(NEW_YEAR_THEME_STORAGE_KEY, "0")
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: NEW_YEAR_THEME_STORAGE_KEY }))
    })
    expect(container).toBeEmptyDOMElement()
  })

  it("caps pre-midnight progress below 100%, transitions cleanly across midnight, and stops 1Hz polling after arrival", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 40, 0))

    const { rerender, unmount } = render(<NewYearHeroCrest />)
    const preWidth = parseFloat(screen.getByTestId("new-year-countdown-progress").style.width)
    expect(preWidth).toBeLessThan(100)
    expect(screen.getByTestId("new-year-countdown-target")).toBeInTheDocument()

    // Advance to 1s before midnight, then across midnight
    act(() => {
      vi.advanceTimersByTime(19 * 60 * 1000 + 59 * 1000)
    })
    expect(screen.getByTestId("new-year-countdown")).toHaveTextContent("00:00:01")
    expect(parseFloat(screen.getByTestId("new-year-countdown-progress").style.width)).toBeLessThan(100)

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(screen.getByTestId("new-year-countdown")).toHaveTextContent("HAPPY 2027 · DAY 01")
    expect(screen.queryByTestId("new-year-countdown-target")).not.toBeInTheDocument()
    expect(screen.getByTestId("new-year-countdown-progress")).toHaveStyle({ width: "100%" })

    // Parent re-render after midnight keeps the arrived state intact without re-showing `-> 2027`
    rerender(<NewYearHeroCrest />)
    expect(screen.queryByTestId("new-year-countdown-target")).not.toBeInTheDocument()
    expect(screen.getByTestId("new-year-countdown")).toHaveTextContent("HAPPY 2027 · DAY 01")

    // Once arrived, timer is scheduled for next local midnight rather than 1Hz polling
    const timeoutSpy = vi.spyOn(globalThis, "setTimeout")
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(timeoutSpy).not.toHaveBeenCalled()
    unmount()
  })

  it("uses phrasing elements inside NewYearStatusGauge so it is valid inside buttons", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 26, 10, 0, 0))

    render(
      <button type="button">
        <NewYearStatusGauge compact mode="ignition" />
      </button>,
    )

    const gauge = screen.getByTestId("new-year-status-gauge")
    expect(gauge.tagName).toBe("SPAN")
    expect(gauge.querySelector("div")).toBeNull()
    expect(gauge).toHaveAttribute("data-gauge-mode", "ignition")
    expect(gauge.querySelector("[data-ignition-sparks]")).not.toBeNull()
  })

  it("updates NewYearStatusGauge reactively across all 4 modes and rotates completion vignettes across turns", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 3, 10, 0, 0))

    const { rerender } = render(<NewYearStatusGauge mode="chronometer" />)
    expect(screen.getByTestId("new-year-status-gauge")).toHaveAttribute("data-gauge-mode", "chronometer")
    expect(screen.getByTestId("new-year-status-gauge").querySelector("[data-charge-bars]")).not.toBeNull()

    rerender(<NewYearStatusGauge mode="ignition" />)
    expect(screen.getByTestId("new-year-status-gauge")).toHaveAttribute("data-gauge-mode", "ignition")
    expect(screen.getByTestId("new-year-status-gauge").querySelector("[data-ignition-sparks]")).not.toBeNull()

    rerender(<NewYearStatusGauge mode="radial" />)
    expect(screen.getByTestId("new-year-status-gauge")).toHaveAttribute("data-gauge-mode", "radial")
    expect(screen.getByTestId("new-year-status-gauge").querySelector(".festive-pulse-ring")).not.toBeNull()

    rerender(<NewYearStatusGauge mode="alignment" />)
    expect(screen.getByTestId("new-year-status-gauge")).toHaveAttribute("data-gauge-mode", "alignment")
    expect(screen.getByTestId("new-year-status-gauge").querySelector("[data-alignment-reticle]")).not.toBeNull()

    // Implicit round-robin cycles through all 3 completion firework geometries
    const seen = new Set<string | null>()
    for (let i = 0; i < 3; i += 1) {
      const view = render(<NewYearCompletionVignette />)
      seen.add(view.getByTestId("new-year-completion-vignette").getAttribute("data-completion-scene"))
      view.unmount()
    }
    expect(seen).toEqual(new Set(["chrysanthemum", "willow-ring", "starburst-2027"]))
  })

  it("renders static completed and ready festive icons with aria-hidden", () => {
    render(
      <>
        <NewYearCompletedIcon />
        <NewYearReadyIcon />
      </>,
    )

    expect(screen.getByTestId("new-year-completed-icon")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByTestId("new-year-ready-icon")).toHaveAttribute("aria-hidden", "true")
  })

  it("covers inverse color-scheme tokens, container-gated fireworks, horizontal separators, and reduced motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/newYearTheme.css"), "utf8")

    // Inverse color-scheme tokens for prompt bubbles in both light and dark modes
    expect(css).toContain('html.dark[data-festive="new-year"] .color-scheme-inverse:not(.theme-scope *)')
    expect(css).toContain('html[data-festive="new-year"]:not(.dark) .color-scheme-inverse:not(.theme-scope *)')

    // Outer-gutter fireworks use container query so narrow workspaces never draw behind chat
    expect(css).toContain("@container (min-width: 70rem)")

    // Separator styling is scoped to horizontal separators without opaque canvas cutout
    expect(css).toContain('[data-slot="separator"][data-orientation="horizontal"]')

    // Consistent composer radius across default and alert states
    expect(css).toContain('html[data-festive="new-year"] [data-festive-composer] {')

    const reducedSection = css.split("@media (prefers-reduced-motion: reduce)")[1] ?? ""
    for (const cls of [
      ".festive-fireworks-layer",
      ".festive-fw-streak",
      ".festive-fw-flash",
      ".festive-fw-bloom",
      ".festive-countdown-pulse",
      ".festive-dial-ring",
      ".festive-dial-sweep",
      ".festive-charge-arc",
      ".festive-charge-bar-1",
      ".festive-charge-bar-2",
      ".festive-charge-bar-3",
      ".festive-ignition-spark-1",
      ".festive-ignition-spark-2",
      ".festive-ignition-spark-3",
      ".festive-pulse-ring",
      ".festive-vernier-sweep",
      ".festive-check-draw",
      ".festive-star-bloom",
      ".festive-bloom-rays",
      ".festive-bloom-ring",
      ".festive-burst-dot",
      ".festive-monogram-in",
      "[data-festive-composer=\"default\"]::before",
      "[data-festive-batch-progress] span",
    ]) {
      expect(reducedSection).toContain(cls)
    }
    expect(reducedSection).toContain("will-change: auto")
    // `.festive-charge-arc` keeps its SVG rotate(-90) origin instead of transform: none
    expect(reducedSection).toMatch(/\.festive-charge-arc\s*\{\s*animation:\s*none\s*!important;\s*stroke-dashoffset:\s*16;/)
  })

  it("renders nothing starting January 11", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 11, 0, 0, 0))

    const { container } = render(
      <>
        <NewYearChatBackdrop />
        <NewYearSidebarEmblem />
        <NewYearHeroCrest />
        <NewYearStatusGauge />
        <NewYearCompletionVignette />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
