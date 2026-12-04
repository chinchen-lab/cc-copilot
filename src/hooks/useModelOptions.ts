import { useEffect, useMemo, useSyncExternalStore } from "react"
import { authFetch } from "@/lib/auth"
import { deviceScope, getActiveDeviceScope, getActiveIdentity } from "@/lib/device"
import { useDeviceId } from "@/contexts/DevicePaneContext"
import {
  getModelOptions,
  setDynamicModelOptions,
  subscribeModelOptions,
  resetDynamicModelOptions,
  type ModelOption,
} from "@/lib/utils"
import { AGENT_KINDS, type AgentKind } from "@/lib/agents"

/** A loaded catalog is trusted this long before the next lookup re-asks the server. */
export const CATALOG_TTL_MS = 5 * 60 * 1000
/** A failed load (server still booting, offline) is retried after this long. */
export const CATALOG_RETRY_MS = 30 * 1000

let nextFetchAt = 0
let inFlight: Promise<void> | null = null
let inFlightIsRefresh = false
let catalogScope = ""
let catalogGeneration = 0
const rememberedCatalogs = new Map<string, Map<AgentKind, ModelOption[]>>()
const scopeKey = () => JSON.stringify([getActiveDeviceScope(), getActiveIdentity()])

function isModelOptionArray(value: unknown): value is ModelOption[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (opt) =>
        opt && typeof opt === "object" &&
        typeof (opt as ModelOption).value === "string" &&
        typeof (opt as ModelOption).label === "string",
    )
  )
}

async function fetchModelCatalog(forceRefresh: boolean): Promise<void> {
  const generation = catalogGeneration
  const scope = scopeKey()
  try {
    const res = await authFetch(forceRefresh ? "/api/models?refresh=1" : "/api/models")
    if (!res.ok) throw new Error(`GET /api/models → ${res.status}`)
    const data = await res.json() as Record<string, unknown> | null
    if (generation !== catalogGeneration || scope !== scopeKey()) return
    const remembered = new Map<AgentKind, ModelOption[]>()
    for (const kind of AGENT_KINDS) {
      const options = data?.[kind]
      if (isModelOptionArray(options)) remembered.set(kind, options)
    }
    rememberedCatalogs.set(scope, remembered)
    for (const [kind, options] of remembered) setDynamicModelOptions(kind, options)
    nextFetchAt = Date.now() + CATALOG_TTL_MS
  } catch (error) {
    // Offline / server error — static fallback lists stay in effect
    if (generation === catalogGeneration && scope === scopeKey()) nextFetchAt = Date.now() + CATALOG_RETRY_MS
    if (forceRefresh) throw error
  }
}

/**
 * Fetch the live model catalogs from the installed provider CLIs
 * (GET /api/models) and swap them into the shared store. The desktop app stays
 * open for days, so this is a TTL rather than a once-per-page-load latch: a
 * CLI upgraded underneath a running app shows its new models within
 * `CATALOG_TTL_MS`. Any provider that fails keeps its static fallback list.
 */
export function loadModelCatalog(forceRefresh = false, agentKind?: AgentKind, instanceId = "default"): Promise<void> {
  if (agentKind && instanceId !== "default") {
    const key = JSON.stringify([scopeKey(), agentKind, instanceId])
    return instanceCatalogFor(key, agentKind, instanceId).refresh(forceRefresh)
  }
  if (catalogScope !== scopeKey()) { resetModelCatalogFetch(); resetDynamicModelOptions(); catalogScope = scopeKey(); for (const [kind, options] of rememberedCatalogs.get(catalogScope) ?? []) setDynamicModelOptions(kind, options) }
  if (inFlight) {
    // A manual refresh must still bypass the server cache after an ordinary
    // request settles. Concurrent manual callers share that follow-up request.
    if (forceRefresh && !inFlightIsRefresh) {
      const scope = scopeKey()
      return inFlight.then(() => { if (scope === scopeKey()) return loadModelCatalog(true) })
    }
    return forceRefresh ? inFlight : inFlight.catch(() => {})
  }
  if (!forceRefresh && Date.now() < nextFetchAt) return Promise.resolve()
  inFlightIsRefresh = forceRefresh
  const request = fetchModelCatalog(forceRefresh).finally(() => {
    if (inFlight === request) { inFlight = null; inFlightIsRefresh = false }
  })
  inFlight = request
  return inFlight
}

/**
 * Re-check the catalog whenever the app comes back to the foreground — the
 * moment a user who upgraded a CLI in a terminal returns to Cogpit.
 * Returns the teardown.
 */
export function refreshModelCatalogOnFocus(): () => void {
  const refresh = () => {
    if (document.visibilityState === "visible") void loadModelCatalog()
  }
  window.addEventListener("focus", refresh)
  window.addEventListener("cogpit-identity-changed", refresh)
  window.addEventListener("cogpit-device-scope-changed", refresh)
  document.addEventListener("visibilitychange", refresh)
  return () => {
    window.removeEventListener("focus", refresh)
    window.removeEventListener("cogpit-identity-changed", refresh)
    window.removeEventListener("cogpit-device-scope-changed", refresh)
    document.removeEventListener("visibilitychange", refresh)
  }
}

/** Test-only: forget the TTL so the next load fetches again. */
export function resetModelCatalogFetch() {
  catalogGeneration++
  nextFetchAt = 0
  inFlight = null
  inFlightIsRefresh = false
}

/**
 * Reactive model options for a provider: static fallback list initially,
 * replaced by the live CLI catalog once /api/models responds, and kept current
 * while the app stays open.
 */
export function useModelOptions(agentKind: AgentKind, instanceId = "default"): readonly ModelOption[] {
  // A background pane keeps showing its own machine's models, not the active one's.
  const paneScope = JSON.stringify([deviceScope(useDeviceId()), getActiveIdentity()])
  const key = JSON.stringify([scopeKey(), agentKind, instanceId])
  const catalog = useMemo(() => instanceCatalogFor(key, agentKind, instanceId), [key, agentKind, instanceId])
  useEffect(() => {
    if (instanceId !== "default") return
    void loadModelCatalog()
    return refreshModelCatalogOnFocus()
  }, [agentKind, instanceId])
  const defaults = useSyncExternalStore(
    subscribeModelOptions,
    () => rememberedCatalogs.get(paneScope)?.get(agentKind) ?? getModelOptions(agentKind),
  )
  const options = useSyncExternalStore(catalog.subscribe, catalog.snapshot)
  return instanceId === "default" ? defaults : options
}

const INSTANCE_DEFAULT_MODELS: readonly ModelOption[] = [{ value: "", label: "Provider default" }]
const instanceCatalogs = new Map<string, InstanceCatalog>()
class InstanceCatalog {
  private options: readonly ModelOption[] = INSTANCE_DEFAULT_MODELS
  private readonly listeners = new Set<() => void>()
  private controller?: AbortController
  private request?: Promise<void>
  private refreshingForce = false
  private nextFetchAt = 0
  constructor(readonly key: string, readonly agent: AgentKind, readonly instanceId: string, readonly scope: string) {}
  snapshot = () => this.options
  private publish = () => { for (const listener of this.listeners) listener() }
  private invalidate = () => { this.controller?.abort(); this.options = INSTANCE_DEFAULT_MODELS; this.publish(); instanceCatalogs.delete(this.key) }
  refresh = (forceRefresh = false): Promise<void> => {
    if (this.instanceId === "default" || this.scope !== scopeKey()) return Promise.resolve()
    if (this.request) {
      if (forceRefresh && !this.refreshingForce) return this.request.then(() => this.refresh(true))
      return forceRefresh ? this.request : this.request.catch(() => {})
    }
    if (!forceRefresh && Date.now() < this.nextFetchAt) return Promise.resolve()
    const controller = new AbortController(); this.controller = controller
    this.refreshingForce = forceRefresh
    const url = `/api/models?instanceId=${encodeURIComponent(this.instanceId)}${forceRefresh ? "&refresh=1" : ""}`
    const request = Promise.resolve().then(() => authFetch(url, { signal: controller.signal })).then(async (response) => {
      if (!response.ok) throw new Error("Model catalog unavailable")
      const data = await response.json() as Record<string, unknown>
      if (controller.signal.aborted || this.scope !== scopeKey()) return
      if (!isModelOptionArray(data[this.agent])) throw new Error("Model catalog unavailable")
      this.options = data[this.agent] as ModelOption[]; this.publish()
      this.nextFetchAt = Date.now() + CATALOG_TTL_MS
    }).catch((error) => {
      if (!controller.signal.aborted && this.scope === scopeKey()) this.nextFetchAt = Date.now() + CATALOG_RETRY_MS
      if (forceRefresh) throw error
    }).finally(() => {
      if (this.controller === controller) this.controller = undefined
      if (this.request === request) { this.request = undefined; this.refreshingForce = false }
    })
    this.request = request
    return request
  }
  private onFocus = () => { void this.refresh() }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    if (this.listeners.size === 1 && this.instanceId !== "default") {
      void this.refresh()
      window.addEventListener("focus", this.onFocus)
      window.addEventListener("cogpit-identity-changed", this.invalidate)
      window.addEventListener("cogpit-device-scope-changed", this.invalidate)
    }
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) {
        this.controller?.abort()
        window.removeEventListener("focus", this.onFocus)
        window.removeEventListener("cogpit-identity-changed", this.invalidate)
        window.removeEventListener("cogpit-device-scope-changed", this.invalidate)
        instanceCatalogs.delete(this.key)
      }
    }
  }
}
function instanceCatalogFor(key: string, agent: AgentKind, instanceId: string): InstanceCatalog {
  let catalog = instanceCatalogs.get(key)
  if (!catalog) { catalog = new InstanceCatalog(key, agent, instanceId, scopeKey()); instanceCatalogs.set(key, catalog) }
  return catalog
}
