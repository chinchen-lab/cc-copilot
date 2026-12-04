import { useMemo, useSyncExternalStore } from "react"
import { authFetch } from "@/lib/auth"
import { getActiveDeviceScope, getActiveIdentity } from "@/lib/device"
import type { ProviderInstance } from "../../shared/contracts/orchestration"

export const PROVIDER_INSTANCES_CHANGED_EVENT = "cogpit-provider-instances-changed"

export interface ProviderInstancesSnapshot {
  instances: readonly ProviderInstance[]
  administer: boolean
  loading: boolean
}

const EMPTY_SNAPSHOT: ProviderInstancesSnapshot = {
  instances: [],
  administer: false,
  loading: false,
}

const scopeKey = () => JSON.stringify([getActiveDeviceScope(), getActiveIdentity()])

class ProviderInstancesStore {
  private state: ProviderInstancesSnapshot = EMPTY_SNAPSHOT
  private readonly listeners = new Set<() => void>()
  private controller?: AbortController
  private fetched = false

  constructor(readonly scope: string) {}

  snapshot = () => this.state

  private publish = (next: ProviderInstancesSnapshot) => {
    this.state = next
    for (const listener of this.listeners) listener()
  }

  refresh = () => {
    if (this.scope !== scopeKey()) return
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller
    this.fetched = true
    if (this.state.instances.length === 0) {
      this.publish({ ...this.state, loading: true })
    }
    void Promise.resolve()
      .then(() => authFetch("/api/provider-instances", { signal: controller.signal }))
      .then(async (response) => {
        if (!response || !response.ok) return
        const data = await response.json() as { instances?: ProviderInstance[]; administer?: boolean }
        if (controller.signal.aborted || this.scope !== scopeKey()) return
        const active = Array.isArray(data?.instances)
          ? data.instances.filter((instance) => !instance.retired)
          : []
        this.publish({
          instances: active,
          administer: Boolean(data?.administer),
          loading: false,
        })
      })
      .catch(() => {
        if (controller.signal.aborted || this.scope !== scopeKey()) return
        this.publish({ ...this.state, loading: false })
      })
      .finally(() => {
        if (this.controller === controller) this.controller = undefined
      })
  }

  private invalidate = () => {
    this.controller?.abort()
    this.controller = undefined
    this.fetched = false
    this.publish(EMPTY_SNAPSHOT)
    stores.delete(this.scope)
  }

  private toggleListeners(bind: boolean) {
    const method = bind ? "addEventListener" : "removeEventListener"
    window[method](PROVIDER_INSTANCES_CHANGED_EVENT, this.refresh)
    window[method]("cogpit-identity-changed", this.invalidate)
    window[method]("cogpit-device-scope-changed", this.invalidate)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    if (this.listeners.size === 1) {
      if (!this.fetched) this.refresh()
      this.toggleListeners(true)
    }
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) {
        this.controller?.abort()
        this.controller = undefined
        this.toggleListeners(false)
        stores.delete(this.scope)
      }
    }
  }
}

const stores = new Map<string, ProviderInstancesStore>()

function storeFor(scope: string): ProviderInstancesStore {
  let store = stores.get(scope)
  if (!store) {
    store = new ProviderInstancesStore(scope)
    stores.set(scope, store)
  }
  return store
}

export function notifyProviderInstancesChanged(): void {
  window.dispatchEvent(new Event(PROVIDER_INSTANCES_CHANGED_EVENT))
}

export function _resetProviderInstancesForTest(): void {
  stores.clear()
}

export function useProviderInstances(): ProviderInstancesSnapshot & { refresh: () => void } {
  const scope = scopeKey()
  const store = useMemo(() => storeFor(scope), [scope])
  const snapshot = useSyncExternalStore(store.subscribe, store.snapshot)
  return { ...snapshot, refresh: store.refresh }
}
