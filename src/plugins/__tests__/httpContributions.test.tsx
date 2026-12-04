import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { RuntimePluginBlock, RuntimePluginContributions } from "../RuntimePluginContributions"
import { withLease, type RuntimeContributions } from "../lease"
import { type RuntimePluginClient } from "../runtimeClient"
import { panelPlugin, panelClientDescriptor, panelHostStatus } from "./runtimePanelFixtures"

vi.mock("../useRuntimeProject", () => ({ useRuntimeProject: () => ({ project: null, resolving: false }) }))
vi.mock("../runtimeClient", () => ({ clientRuntimeDescriptor: () => panelClientDescriptor }))
vi.mock("../PluginFrame", () => ({ PluginFrame: () => <div data-testid="http-plugin-block" /> }))

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
function client() {
  return {
    lease: vi.fn(async () => ({ id: "http-lease", expiresAt: Date.now() + 30_000 })),
    revokeLease: vi.fn(async () => {}), renewLease: vi.fn(async () => ({ id: "http-lease", expiresAt: Date.now() + 30_000 })),
    payload: vi.fn(async () => new ArrayBuffer(0)), call: vi.fn(async () => null),
  }
}

beforeEach(() => {
  const getRandomValues = crypto.getRandomValues.bind(crypto)
  vi.stubGlobal("crypto", { getRandomValues })
  vi.stubGlobal("IntersectionObserver", undefined)
})
afterEach(() => vi.unstubAllGlobals())

it("loads a chat block over HTTP and revokes its lease when removed", async () => {
  const transport = client()
  const plugin = { ...panelPlugin, manifest: { ...panelPlugin.manifest, contributes: { ...panelPlugin.manifest.contributes, chatBlocks: [{ id: "result", title: "Result", height: 200 }] } } }
  const view = render(
    <RuntimePluginContributions runtime={{ client: transport as unknown as RuntimePluginClient, status: { ...panelHostStatus, store: { ...panelHostStatus.store, plugins: [plugin] } }, error: null, activation: "http-host" }} workspacePath={null}>
      <RuntimePluginBlock language="cogpit:example.sample:result" source="{}" instanceKey="reply" fallback={<p>fallback</p>} />
    </RuntimePluginContributions>,
  )
  await screen.findByTestId("http-plugin-block")
  expect(transport.lease).toHaveBeenCalledWith(plugin.id, null, expect.stringMatching(uuid), expect.any(AbortSignal), null)
  view.unmount()
  expect(transport.revokeLease).toHaveBeenCalledExactlyOnceWith("http-lease")
})

it("runs a leased action over HTTP and revokes the lease after a failed action", async () => {
  const transport = client()
  const runtime = { client: transport, project: null, workspacePath: null } as unknown as RuntimeContributions
  const run = vi.fn(async () => { throw new Error("action failed") })
  await expect(withLease(runtime, panelPlugin, new AbortController().signal, run)).rejects.toThrow("action failed")
  expect(run).toHaveBeenCalledExactlyOnceWith("http-lease")
  expect(transport.lease).toHaveBeenCalledWith(panelPlugin.id, null, expect.stringMatching(uuid), expect.any(AbortSignal), null)
  expect(transport.revokeLease).toHaveBeenCalledExactlyOnceWith("http-lease")
})
