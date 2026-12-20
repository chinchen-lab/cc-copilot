import { useCallback, useSyncExternalStore } from "react"
import { BUILT_IN_WORKSPACE_PANEL_IDS as ids } from "@/plugins/builtInPanelIds"

export const MAX_PINNED_TOOLS = 3
export const PINNED_TOOLS_STORAGE_KEY = "cogpit:pinned-workspace-tools"

const ALWAYS_TOP_BAR_IDS = new Set<string>([ids.browser, ids.crew])
const DEFAULT_PINNED_TOOLS: readonly string[] = [ids.fileChanges]
const CHANGE_EVENT = "cogpit-pinned-tools-changed"

let cachedRaw: string | null | undefined
let cachedValue: readonly string[] = DEFAULT_PINNED_TOOLS

function sanitizePinnedIds(rawIds: unknown): readonly string[] {
  if (!Array.isArray(rawIds)) return DEFAULT_PINNED_TOOLS
  const unique: string[] = []
  const seen = new Set<string>()
  for (const item of rawIds) {
    if (typeof item !== "string" || !item || ALWAYS_TOP_BAR_IDS.has(item) || seen.has(item)) continue
    seen.add(item)
    unique.push(item)
    if (unique.length >= MAX_PINNED_TOOLS) break
  }
  return unique
}

function readPinnedTools(): readonly string[] {
  if (typeof window === "undefined") return DEFAULT_PINNED_TOOLS
  let raw: string | null = null
  try {
    raw = localStorage.getItem(PINNED_TOOLS_STORAGE_KEY)
  } catch {
    // Preserve in-memory pins when storage is blocked in private/sandboxed contexts.
    return cachedValue
  }
  if (raw === cachedRaw) return cachedValue
  cachedRaw = raw
  if (raw === null) {
    cachedValue = DEFAULT_PINNED_TOOLS
    return cachedValue
  }
  try {
    cachedValue = sanitizePinnedIds(JSON.parse(raw))
  } catch {
    cachedValue = DEFAULT_PINNED_TOOLS
  }
  return cachedValue
}

function writePinnedTools(next: readonly string[]): void {
  const sanitized = sanitizePinnedIds(next)
  const serialized = JSON.stringify(sanitized)
  cachedRaw = serialized
  cachedValue = sanitized
  try {
    localStorage.setItem(PINNED_TOOLS_STORAGE_KEY, serialized)
  } catch {
    // Storage can be unavailable in private or sandboxed contexts.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}

function subscribePinnedTools(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PINNED_TOOLS_STORAGE_KEY) callback()
  }
  window.addEventListener(CHANGE_EVENT, callback)
  window.addEventListener("storage", onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback)
    window.removeEventListener("storage", onStorage)
  }
}

export function usePinnedWorkspaceTools(visibleToolIds?: readonly string[]) {
  const pinnedIds = useSyncExternalStore(
    subscribePinnedTools,
    readPinnedTools,
    () => DEFAULT_PINNED_TOOLS,
  )

  const visibleSet = visibleToolIds ? new Set(visibleToolIds) : null
  const visiblePinnedCount = visibleSet
    ? pinnedIds.filter((id) => visibleSet.has(id)).length
    : pinnedIds.length

  const togglePin = useCallback((panelId: string) => {
    if (ALWAYS_TOP_BAR_IDS.has(panelId)) return
    const current = readPinnedTools()
    if (current.includes(panelId)) {
      writePinnedTools(current.filter((id) => id !== panelId))
      return
    }
    const available = visibleToolIds ? new Set(visibleToolIds) : null
    const activeVisible = available ? current.filter((id) => available.has(id)) : current
    if (activeVisible.length >= MAX_PINNED_TOOLS) return
    // If hidden/uninstalled pins occupy persisted slots, evict the oldest non-visible
    // one first so users can always pin up to MAX_PINNED_TOOLS visible tools.
    const next = [...current]
    while (next.length >= MAX_PINNED_TOOLS && available) {
      const hiddenIndex = next.findIndex((id) => !available.has(id))
      if (hiddenIndex === -1) return
      next.splice(hiddenIndex, 1)
    }
    writePinnedTools([...next, panelId])
  }, [visibleToolIds])

  return {
    pinnedIds,
    canPinMore: visiblePinnedCount < MAX_PINNED_TOOLS,
    isPinned: (panelId: string) => pinnedIds.includes(panelId),
    togglePin,
  }
}
