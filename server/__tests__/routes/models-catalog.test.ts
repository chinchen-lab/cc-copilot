// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Middleware } from "../../http"

const mocks = vi.hoisted(() => ({ listModels: vi.fn(), runtimeFor: vi.fn() }))
vi.mock("../../agents/runtimes", () => ({
  allRuntimes: () => [{ kind: "acp", instanceId: "configured", listModels: mocks.listModels }],
  runtimeFor: mocks.runtimeFor,
}))
import { registerModelRoutes } from "../../routes/models"

beforeEach(() => {
  vi.clearAllMocks()
  mocks.runtimeFor.mockReturnValue({ listModels: mocks.listModels })
})

async function get(url: string) {
  let handler!: Middleware
  registerModelRoutes((_path, middleware) => { handler = middleware })
  const res = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() }
  await handler({ method: "GET", url } as Parameters<Middleware>[0], res as unknown as Parameters<Middleware>[1], vi.fn())
  return { status: res.statusCode, body: JSON.parse(res.end.mock.calls[0]![0]) }
}

describe("configured provider model catalogs", () => {
  it.each([false, true])("queries the selected provider with refresh=%s", async (refresh) => {
    const models = [{ value: "offered-model", label: "Offered model" }]
    mocks.listModels.mockResolvedValue(models)
    const response = await get(`/?instanceId=configured${refresh ? "&refresh=1" : ""}`)
    expect(response).toMatchObject({ status: 200, body: { acp: models } })
    expect(mocks.runtimeFor).toHaveBeenCalledWith("acp", "configured")
    expect(mocks.listModels).toHaveBeenCalledExactlyOnceWith(refresh)
  })

  it("returns a discovery error instead of pretending the provider has no models", async () => {
    mocks.listModels.mockRejectedValue(new Error("Authentication required"))
    expect(await get("/?instanceId=configured")).toMatchObject({ status: 502 })
  })

  it("does not query another provider when the selected instance is missing", async () => {
    expect(await get("/?instanceId=missing")).toMatchObject({ status: 404 })
    expect(mocks.listModels).not.toHaveBeenCalled()
  })
})
