import { StrictMode, createElement, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import {
  NEW_YEAR_THEME_STORAGE_KEY,
  formatNewYearCountdown,
  isNewYearSeason,
  msUntilNextNewYearBoundary,
  newYearCelebrationYear,
  useNewYearSeason,
  useNewYearSeasonYear,
  useNewYearThemeActive,
  useNewYearThemeEnabled,
  useSyncNewYearDocument,
} from "../newYearTheme"

describe("newYearTheme", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
    delete document.documentElement.dataset.festive
  })

  it("is active from Dec 25 through Jan 10 and off starting Jan 11", () => {
    expect(isNewYearSeason(new Date(2026, 11, 24, 23, 59, 59))).toBe(false)
    expect(isNewYearSeason(new Date(2026, 11, 25, 0, 0, 0))).toBe(true)
    expect(isNewYearSeason(new Date(2026, 11, 26, 12, 0, 0))).toBe(true)
    expect(isNewYearSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true)
    expect(isNewYearSeason(new Date(2027, 0, 1, 0, 0, 0))).toBe(true)
    expect(isNewYearSeason(new Date(2027, 0, 10, 23, 59, 59))).toBe(true)
    expect(isNewYearSeason(new Date(2027, 0, 11, 0, 0, 0))).toBe(false)
  })

  it("resolves the celebration year consistently across Dec and Jan", () => {
    expect(newYearCelebrationYear(new Date(2026, 11, 25, 0, 0, 0))).toBe(2027)
    expect(newYearCelebrationYear(new Date(2026, 11, 31, 23, 59, 59))).toBe(2027)
    expect(newYearCelebrationYear(new Date(2027, 0, 1, 0, 0, 0))).toBe(2027)
    expect(newYearCelebrationYear(new Date(2027, 0, 10, 23, 59, 59))).toBe(2027)
    expect(newYearCelebrationYear(new Date(2027, 11, 26, 12, 0, 0))).toBe(2028)
  })

  it("formats the live countdown across boundary edge cases and celebratory day counter on/after Jan 1", () => {
    const dec25Start = formatNewYearCountdown(new Date(2026, 11, 25, 0, 0, 0))
    expect(dec25Start).toEqual({
      arrived: false,
      year: 2027,
      text: "D-07 · 00:00:00",
      progress: 0,
    })

    const dec25 = formatNewYearCountdown(new Date(2026, 11, 25, 22, 55, 0))
    expect(dec25.arrived).toBe(false)
    expect(dec25.year).toBe(2027)
    expect(dec25.text).toBe("D-06 · 01:05:00")
    expect(dec25.progress).toBeGreaterThan(0)
    expect(dec25.progress).toBeLessThan(1)

    expect(formatNewYearCountdown(new Date(2026, 11, 31, 0, 0, 0)).text).toBe("D-01 · 00:00:00")
    expect(formatNewYearCountdown(new Date(2026, 11, 31, 0, 0, 1)).text).toBe("23:59:59")
    expect(formatNewYearCountdown(new Date(2026, 11, 31, 23, 59, 59, 500)).text).toBe("00:00:01")

    const dec31LastSec = formatNewYearCountdown(new Date(2026, 11, 31, 23, 59, 50))
    expect(dec31LastSec.arrived).toBe(false)
    expect(dec31LastSec.text).toBe("00:00:10")

    const jan1 = formatNewYearCountdown(new Date(2027, 0, 1, 0, 0, 0))
    expect(jan1).toEqual({
      arrived: true,
      year: 2027,
      text: "HAPPY 2027 · DAY 01",
      progress: 1,
    })

    const jan10 = formatNewYearCountdown(new Date(2027, 0, 10, 12, 0, 0))
    expect(jan10.text).toBe("HAPPY 2027 · DAY 10")
  })

  it("computes the delay to the next season boundary", () => {
    const jan10 = new Date(2027, 0, 10, 23, 59, 50)
    expect(msUntilNextNewYearBoundary(jan10)).toBe(10_000)

    const dec24 = new Date(2026, 11, 24, 23, 59, 30)
    expect(msUntilNextNewYearBoundary(dec24)).toBe(30_000)

    const dec31 = new Date(2026, 11, 31, 23, 59, 50)
    expect(msUntilNextNewYearBoundary(dec31)).toBe((10 * 24 * 60 * 60 + 10) * 1000)
  })

  it("automatically turns off when January 10 crosses midnight to January 11", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 10, 23, 59, 55))

    const { result } = renderHook(() => useNewYearSeason())
    expect(result.current).toBe(true)

    act(() => {
      vi.advanceTimersByTime(6_000)
    })
    expect(result.current).toBe(false)
  })

  it("re-syncs season and celebration year on visibilitychange across sleep jumps", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 26, 12, 0, 0))

    const { result } = renderHook(() => useNewYearSeasonYear())
    expect(result.current).toBe(2027)

    // Sleep directly into the next year's active window
    vi.setSystemTime(new Date(2027, 11, 26, 12, 0, 0))
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(result.current).toBe(2028)

    // Wake after Jan 11 turns season off immediately
    vi.setSystemTime(new Date(2028, 0, 11, 9, 0, 0))
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(result.current).toBeNull()
  })

  it("defaults enabled to true, persists toggles, and syncs across hooks", () => {
    const first = renderHook(() => useNewYearThemeEnabled())
    const second = renderHook(() => useNewYearThemeEnabled())
    expect(first.result.current[0]).toBe(true)
    expect(second.result.current[0]).toBe(true)

    act(() => {
      first.result.current[1](false)
    })
    expect(localStorage.getItem(NEW_YEAR_THEME_STORAGE_KEY)).toBe("0")
    expect(first.result.current[0]).toBe(false)
    expect(second.result.current[0]).toBe(false)

    act(() => {
      second.result.current[1](true)
    })
    expect(localStorage.getItem(NEW_YEAR_THEME_STORAGE_KEY)).toBe("1")
    expect(first.result.current[0]).toBe(true)
    expect(second.result.current[0]).toBe(true)
  })

  it("retains the in-memory toggle when localStorage.setItem throws QuotaExceededError", () => {
    const first = renderHook(() => useNewYearThemeEnabled())
    expect(first.result.current[0]).toBe(true)

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => {
      first.result.current[1](false)
    })
    expect(first.result.current[0]).toBe(false)

    setItemSpy.mockRestore()
    act(() => {
      first.result.current[1](true)
    })
    expect(first.result.current[0]).toBe(true)
    expect(localStorage.getItem(NEW_YEAR_THEME_STORAGE_KEY)).toBe("1")
  })

  it("combines season and user toggle in useNewYearThemeActive", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 26, 12, 0, 0))

    const toggle = renderHook(() => useNewYearThemeEnabled())
    const active = renderHook(() => useNewYearThemeActive())
    expect(active.result.current).toBe(true)

    act(() => {
      toggle.result.current[1](false)
    })
    expect(active.result.current).toBe(false)

    act(() => {
      toggle.result.current[1](true)
    })
    expect(active.result.current).toBe(true)

    vi.setSystemTime(new Date(2027, 0, 5, 12, 0, 0))
    const janActive = renderHook(() => useNewYearThemeActive())
    expect(janActive.result.current).toBe(true)

    vi.setSystemTime(new Date(2027, 0, 11, 0, 0, 0))
    const afterSeason = renderHook(() => useNewYearThemeActive())
    expect(afterSeason.result.current).toBe(false)
  })

  it("syncs data-festive with ref-counted concurrent holders and StrictMode safety", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 26, 12, 0, 0))

    const strictWrapper = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children)
    const toggle = renderHook(() => useNewYearThemeEnabled())
    const holderA = renderHook(() => useSyncNewYearDocument(), { wrapper: strictWrapper })
    const holderB = renderHook(() => useSyncNewYearDocument())
    expect(document.documentElement.dataset.festive).toBe("new-year")

    // Unmounting one holder preserves data-festive while another holder stays mounted
    holderA.unmount()
    expect(document.documentElement.dataset.festive).toBe("new-year")

    // Toggling off removes data-festive immediately
    act(() => {
      toggle.result.current[1](false)
    })
    expect(document.documentElement.dataset.festive).toBeUndefined()

    act(() => {
      toggle.result.current[1](true)
    })
    expect(document.documentElement.dataset.festive).toBe("new-year")

    // Unmounting the final holder cleans up data-festive
    holderB.unmount()
    expect(document.documentElement.dataset.festive).toBeUndefined()
  })
})
