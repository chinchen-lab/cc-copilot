import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import {
  CHRISTMAS_THEME_STORAGE_KEY,
  isChristmasSeason,
  msUntilNextChristmasBoundary,
  useChristmasSeason,
  useChristmasThemeActive,
  useChristmasThemeEnabled,
  useSyncChristmasDocument,
} from "../christmasTheme"

describe("christmasTheme", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it("is active throughout December through Dec 31 and off starting Jan 1", () => {
    expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false)
    expect(isChristmasSeason(new Date(2026, 11, 1, 0, 0, 0))).toBe(true)
    expect(isChristmasSeason(new Date(2026, 11, 20, 23, 47, 0))).toBe(true)
    expect(isChristmasSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true)
    expect(isChristmasSeason(new Date(2027, 0, 1, 0, 0, 0))).toBe(false)
  })

  it("computes the delay to the next season boundary", () => {
    const dec31 = new Date(2026, 11, 31, 23, 59, 50)
    expect(msUntilNextChristmasBoundary(dec31)).toBe(10_000)

    const nov30 = new Date(2026, 10, 30, 23, 59, 30)
    expect(msUntilNextChristmasBoundary(nov30)).toBe(30_000)
  })

  it("automatically turns off when December 31 crosses midnight to January 1", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 55))

    const { result } = renderHook(() => useChristmasSeason())
    expect(result.current).toBe(true)

    act(() => {
      vi.advanceTimersByTime(6_000)
    })
    expect(result.current).toBe(false)
  })

  it("defaults enabled to true, persists toggles, and syncs across hooks", () => {
    const first = renderHook(() => useChristmasThemeEnabled())
    const second = renderHook(() => useChristmasThemeEnabled())
    expect(first.result.current[0]).toBe(true)
    expect(second.result.current[0]).toBe(true)

    act(() => {
      first.result.current[1](false)
    })
    expect(localStorage.getItem(CHRISTMAS_THEME_STORAGE_KEY)).toBe("0")
    expect(first.result.current[0]).toBe(false)
    expect(second.result.current[0]).toBe(false)

    act(() => {
      second.result.current[1](true)
    })
    expect(localStorage.getItem(CHRISTMAS_THEME_STORAGE_KEY)).toBe("1")
    expect(first.result.current[0]).toBe(true)
    expect(second.result.current[0]).toBe(true)
  })

  it("combines season and user toggle in useChristmasThemeActive", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0))

    const toggle = renderHook(() => useChristmasThemeEnabled())
    const active = renderHook(() => useChristmasThemeActive())
    expect(active.result.current).toBe(true)

    act(() => {
      toggle.result.current[1](false)
    })
    expect(active.result.current).toBe(false)

    act(() => {
      toggle.result.current[1](true)
    })
    expect(active.result.current).toBe(true)

    vi.setSystemTime(new Date(2027, 0, 1, 0, 0, 0))
    const janActive = renderHook(() => useChristmasThemeActive())
    expect(janActive.result.current).toBe(false)
  })

  it("syncs data-festive on the root html element and cleans up on toggle or unmount", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0))

    const toggle = renderHook(() => useChristmasThemeEnabled())
    const sync = renderHook(() => useSyncChristmasDocument())
    expect(document.documentElement.dataset.festive).toBe("christmas")

    act(() => {
      toggle.result.current[1](false)
    })
    expect(document.documentElement.dataset.festive).toBeUndefined()

    act(() => {
      toggle.result.current[1](true)
    })
    expect(document.documentElement.dataset.festive).toBe("christmas")

    sync.unmount()
    expect(document.documentElement.dataset.festive).toBeUndefined()
  })
})
