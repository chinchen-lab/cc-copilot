import { createHash } from "node:crypto"
import { afterEach, expect, it, vi } from "vitest"
import { reviewKey } from "../reviewModel"

afterEach(() => vi.unstubAllGlobals())

it("keeps review storage keys compatible in HTTP and sandboxed frames without SubtleCrypto", async () => {
  vi.stubGlobal("crypto", {})
  const expected = createHash("sha256").update("github.com/acme/app#7").digest("hex").slice(0, 40)
  await expect(reviewKey({ host: "GitHub.com", owner: "Acme", name: "App", number: 7 })).resolves.toBe(`review.${expected}`)
})
