import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

export const NEW_YEAR_THEME_STORAGE_KEY = "cogpit:new-year-theme"
const CHANGE_EVENT = "cogpit-new-year-theme-changed"
const MAX_TIMER_MS = 24 * 60 * 60 * 1000

let cachedRaw: string | null | undefined
let cachedEnabled = true
let memoryFallback = false
let activeDocumentHolders = 0

/**
 * Active across the Gregorian New Year celebration window (local time):
 * Dec 25 00:00:00 – Jan 10 23:59:59 (inclusive).
 * Automatically turns off starting Jan 11 00:00:00.
 */
export function isNewYearSeason(now: Date = new Date()): boolean {
  const month = now.getMonth()
  const day = now.getDate()
  return (month === 11 && day >= 25) || (month === 0 && day <= 10)
}

/**
 * Celebration year displayed by the New Year theme:
 * returns `year + 1` in December (e.g. Dec 2026 -> 2027) and `year` in January (Jan 2027 -> 2027).
 */
export function newYearCelebrationYear(now: Date = new Date()): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear()
}

export interface NewYearCountdownReadout {
  /** True once local time reaches Jan 1 00:00:00 of the celebration year. */
  arrived: boolean
  /** Target celebration year (e.g. 2027). */
  year: number
  /** Compact tabular-nums readout: e.g. "D-06 · 01:08:24" or "HAPPY 2027 · DAY 01". */
  text: string
  /** Progress fraction [0, 1] across Dec 25 00:00 -> Jan 1 00:00 (1 once arrived). */
  progress: number
}

/**
 * Formats the live countdown toward Jan 1 00:00:00 (local time), switching
 * seamlessly to a celebratory day counter once the new year arrives.
 */
export function formatNewYearCountdown(now: Date = new Date()): NewYearCountdownReadout {
  const year = newYearCelebrationYear(now)
  const targetMs = new Date(year, 0, 1, 0, 0, 0, 0).getTime()
  const remainingMs = targetMs - now.getTime()

  if (remainingMs <= 0) {
    const day = Math.max(1, now.getDate())
    return {
      arrived: true,
      year,
      text: `HAPPY ${year} · DAY ${String(day).padStart(2, "0")}`,
      progress: 1,
    }
  }

  const totalSec = Math.ceil(remainingMs / 1000)
  const days = Math.floor(totalSec / 86_400)
  const hours = Math.floor((totalSec % 86_400) / 3_600)
  const minutes = Math.floor((totalSec % 3_600) / 60)
  const seconds = totalSec % 60
  const hh = String(hours).padStart(2, "0")
  const mm = String(minutes).padStart(2, "0")
  const ss = String(seconds).padStart(2, "0")

  const windowStartMs = new Date(year - 1, 11, 25, 0, 0, 0, 0).getTime()
  const span = Math.max(1, targetMs - windowStartMs)
  const progress = Math.min(1, Math.max(0, (now.getTime() - windowStartMs) / span))
  const prefix = days > 0 ? `D-${String(days).padStart(2, "0")} · ` : ""

  return {
    arrived: false,
    year,
    text: `${prefix}${hh}:${mm}:${ss}`,
    progress,
  }
}

/** Milliseconds until the next local-time season boundary (Jan 11 or Dec 25). */
export function msUntilNextNewYearBoundary(now: Date = new Date()): number {
  const year = now.getFullYear()
  const month = now.getMonth()
  const day = now.getDate()
  let nextBoundary: Date
  if (month === 11 && day >= 25) {
    nextBoundary = new Date(year + 1, 0, 11, 0, 0, 0, 0)
  } else if (month === 0 && day <= 10) {
    nextBoundary = new Date(year, 0, 11, 0, 0, 0, 0)
  } else {
    nextBoundary = new Date(year, 11, 25, 0, 0, 0, 0)
  }
  return Math.max(1_000, nextBoundary.getTime() - now.getTime())
}

function currentSeasonYear(now: Date = new Date()): number | null {
  return isNewYearSeason(now) ? newYearCelebrationYear(now) : null
}

/**
 * Reactive celebration year while inside the Dec 25 – Jan 10 window (or `null` outside).
 * Updates across midnight boundaries and visibility wakes, including multi-year sleep jumps.
 */
export function useNewYearSeasonYear(): number | null {
  const [seasonYear, setSeasonYear] = useState<number | null>(() => currentSeasonYear())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined

    const sync = () => {
      const now = new Date()
      setSeasonYear(currentSeasonYear(now))
      clearTimeout(timer)
      const delay = Math.min(msUntilNextNewYearBoundary(now), MAX_TIMER_MS)
      timer = setTimeout(sync, delay)
    }

    sync()
    const onVisibility = () => {
      if (document.visibilityState === "visible") sync()
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [])

  return seasonYear
}

/** Reactive seasonal check that turns off automatically when Jan 10 crosses midnight to Jan 11. */
export function useNewYearSeason(): boolean {
  return useNewYearSeasonYear() !== null
}

function readNewYearThemeEnabled(): boolean {
  if (typeof window === "undefined") return true
  if (memoryFallback) return cachedEnabled
  let raw: string | null = null
  try {
    raw = localStorage.getItem(NEW_YEAR_THEME_STORAGE_KEY)
  } catch {
    return cachedEnabled
  }
  if (raw === cachedRaw) return cachedEnabled
  cachedRaw = raw
  cachedEnabled = raw !== "0" && raw !== "false"
  return cachedEnabled
}

function writeNewYearThemeEnabled(enabled: boolean): void {
  const serialized = enabled ? "1" : "0"
  cachedRaw = serialized
  cachedEnabled = enabled
  try {
    localStorage.setItem(NEW_YEAR_THEME_STORAGE_KEY, serialized)
    memoryFallback = false
  } catch {
    // Storage can be full or unavailable (e.g. QuotaExceededError / private browsing);
    // keep the in-memory toggle sticky so reading back doesn't snap back to stale storage.
    memoryFallback = true
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}

function subscribeNewYearThemeEnabled(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === NEW_YEAR_THEME_STORAGE_KEY) {
      memoryFallback = false
      cachedRaw = undefined
      callback()
    }
  }
  window.addEventListener(CHANGE_EVENT, callback)
  window.addEventListener("storage", onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback)
    window.removeEventListener("storage", onStorage)
  }
}

export function useNewYearThemeEnabled(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(
    subscribeNewYearThemeEnabled,
    readNewYearThemeEnabled,
    () => true,
  )
  const setEnabled = useCallback((next: boolean) => {
    writeNewYearThemeEnabled(next)
  }, [])
  return [enabled, setEnabled]
}

/** True only during the New Year window (Dec 25 – Jan 10) when the user has not switched back to default styling. */
export function useNewYearThemeActive(): boolean {
  const inSeason = useNewYearSeason()
  const [enabled] = useNewYearThemeEnabled()
  return inSeason && enabled
}

/**
 * Syncs `data-festive="new-year"` on `<html>` so the Obsidian & Gold 2027 theme
 * applies seamlessly across the app shell, sidebar, workspace, preview, shared views,
 * and modal portals.
 */
export function useSyncNewYearDocument(): boolean {
  const active = useNewYearThemeActive()

  useEffect(() => {
    if (!active || typeof document === "undefined") return
    activeDocumentHolders += 1
    document.documentElement.dataset.festive = "new-year"
    return () => {
      activeDocumentHolders = Math.max(0, activeDocumentHolders - 1)
      if (activeDocumentHolders === 0) {
        delete document.documentElement.dataset.festive
      }
    }
  }, [active])

  return active
}
