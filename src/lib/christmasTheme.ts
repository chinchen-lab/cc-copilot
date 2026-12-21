import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

export const CHRISTMAS_THEME_STORAGE_KEY = "cogpit:christmas-theme"
const CHANGE_EVENT = "cogpit-christmas-theme-changed"
const MAX_TIMER_MS = 24 * 60 * 60 * 1000

let cachedRaw: string | null | undefined
let cachedEnabled = true
let activeDocumentHolders = 0

/**
 * Active through December 31 (local time): Dec 1 00:00:00 – Dec 31 23:59:59.
 * Automatically turns off starting Jan 1 00:00:00.
 */
export function isChristmasSeason(now: Date = new Date()): boolean {
  return now.getMonth() === 11
}

/** Milliseconds until the next local-time season boundary (Jan 1 or Dec 1). */
export function msUntilNextChristmasBoundary(now: Date = new Date()): number {
  const year = now.getFullYear()
  const nextBoundary = now.getMonth() === 11
    ? new Date(year + 1, 0, 1, 0, 0, 0, 0)
    : new Date(year, 11, 1, 0, 0, 0, 0)
  return Math.max(1_000, nextBoundary.getTime() - now.getTime())
}

/** Reactive seasonal check that turns off automatically when Dec 31 crosses midnight to Jan 1. */
export function useChristmasSeason(): boolean {
  const [inSeason, setInSeason] = useState(() => isChristmasSeason())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined

    const sync = () => {
      const now = new Date()
      setInSeason(isChristmasSeason(now))
      clearTimeout(timer)
      const delay = Math.min(msUntilNextChristmasBoundary(now), MAX_TIMER_MS)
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

  return inSeason
}

function readChristmasThemeEnabled(): boolean {
  if (typeof window === "undefined") return true
  let raw: string | null = null
  try {
    raw = localStorage.getItem(CHRISTMAS_THEME_STORAGE_KEY)
  } catch {
    return cachedEnabled
  }
  if (raw === cachedRaw) return cachedEnabled
  cachedRaw = raw
  cachedEnabled = raw !== "0" && raw !== "false"
  return cachedEnabled
}

function writeChristmasThemeEnabled(enabled: boolean): void {
  const serialized = enabled ? "1" : "0"
  cachedRaw = serialized
  cachedEnabled = enabled
  try {
    localStorage.setItem(CHRISTMAS_THEME_STORAGE_KEY, serialized)
  } catch {
    // Storage can be unavailable in private or sandboxed contexts.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}

function subscribeChristmasThemeEnabled(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CHRISTMAS_THEME_STORAGE_KEY) callback()
  }
  window.addEventListener(CHANGE_EVENT, callback)
  window.addEventListener("storage", onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback)
    window.removeEventListener("storage", onStorage)
  }
}

export function useChristmasThemeEnabled(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(
    subscribeChristmasThemeEnabled,
    readChristmasThemeEnabled,
    () => true,
  )
  const setEnabled = useCallback((next: boolean) => {
    writeChristmasThemeEnabled(next)
  }, [])
  return [enabled, setEnabled]
}

/** True only during December when the user has not switched back to the default styling. */
export function useChristmasThemeActive(): boolean {
  const inSeason = useChristmasSeason()
  const [enabled] = useChristmasThemeEnabled()
  return inSeason && enabled
}

/**
 * Syncs `data-festive="christmas"` on `<html>` so the minimalist seasonal theme
 * applies seamlessly across the app shell, sidebar, workspace, and modal portals.
 */
export function useSyncChristmasDocument(): boolean {
  const active = useChristmasThemeActive()

  useEffect(() => {
    if (!active || typeof document === "undefined") return
    activeDocumentHolders += 1
    document.documentElement.dataset.festive = "christmas"
    return () => {
      activeDocumentHolders = Math.max(0, activeDocumentHolders - 1)
      if (activeDocumentHolders === 0) {
        delete document.documentElement.dataset.festive
      }
    }
  }, [active])

  return active
}
