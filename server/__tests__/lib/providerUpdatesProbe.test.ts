// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  spawnedExecutableFor: vi.fn(),
  probeCliVersion: vi.fn(),
  runCli: vi.fn(),
}))
vi.mock("../../agents/executables", () => ({ spawnedExecutableFor: mocks.spawnedExecutableFor }))
vi.mock("../../lib/cliProcess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/cliProcess")>()),
  probeCliVersion: mocks.probeCliVersion,
  runCli: mocks.runCli,
}))

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { _resetProviderUpdateCachesForTests, getProviderUpdates, runProviderUpdate } from "../../lib/providerUpdates"
import { npmRetiredPath } from "../../lib/npmRetiredFolders"

const fetchMock = vi.fn()
const CODEX = "/Users/x/.bun/bin/codex"
const LOGGED_IN = { code: 0, stdout: "Logged in using ChatGPT", stderr: "", timedOut: false }
const SIGNED_OUT = { code: 1, stdout: "", stderr: "Not logged in", timedOut: false }

beforeEach(() => {
  _resetProviderUpdateCachesForTests()
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ version: "9.9.9" }) })
  mocks.probeCliVersion.mockResolvedValue("2.1.0")
  mocks.runCli.mockResolvedValue(LOGGED_IN)
  mocks.spawnedExecutableFor.mockReturnValue(null)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

const entry = async (provider: string) => (await getProviderUpdates()).find((info) => info.provider === provider)!

describe("getProviderUpdates", () => {
  it("counts Cogpit's bundled Claude as installed but never offers an update it cannot run", async () => {
    mocks.spawnedExecutableFor.mockImplementation((kind: string) =>
      kind === "claude" ? { path: "/app/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude", source: "bundled" } : null)

    const claude = await entry("claude")

    expect(claude).toMatchObject({ installed: true, installMethod: "bundled", status: "unknown", updateCommand: null, latestVersion: null })
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("claude-code"), expect.anything())
  })

  it("reports an agent with nothing to run as not installed, with the command that installs it here", async () => {
    expect(await entry("codex")).toMatchObject({
      installed: false, status: "not-installed", binaryPath: null, installCommand: "npm install -g @openai/codex",
    })
    expect((await entry("acp")).installCommand).toBeNull()
  })

  it("still compares an installed CLI with the registry", async () => {
    mocks.spawnedExecutableFor.mockImplementation((kind: string) =>
      kind === "codex" ? { path: CODEX, source: "path" } : null)
    expect(await entry("codex")).toMatchObject({ installed: true, installMethod: "bun", status: "behind", latestVersion: "9.9.9" })
  })

  describe("running an npm update", () => {
    let root: string
    let pkg: string
    let retired: string
    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), "provider-update-"))
      pkg = join(root, "lib", "node_modules", "@openai", "codex")
      mkdirSync(join(pkg, "bin"), { recursive: true })
      writeFileSync(join(pkg, "bin", "codex.js"), "")
      retired = npmRetiredPath(pkg)
      mkdirSync(retired, { recursive: true })
      writeFileSync(join(retired, "package.json"), "{}")
      mocks.spawnedExecutableFor.mockImplementation((kind: string) =>
        kind === "codex" ? { path: join(pkg, "bin", "codex.js"), source: "path" } : null)
    })
    afterEach(() => rmSync(root, { recursive: true, force: true }))

    const enotempty = () => ({
      code: 217,
      stdout: "",
      stderr: `npm error code ENOTEMPTY\nnpm error errno -39\nnpm error ENOTEMPTY: directory not empty, rename '${pkg}' -> '${retired}'`,
      timedOut: false,
    })

    it("clears the folder an interrupted install left behind and retries once", async () => {
      const installs: unknown[] = []
      mocks.runCli.mockImplementation(async (_exe: string, args: string[]) => {
        if (args[0] !== "install") return LOGGED_IN
        installs.push(args)
        if (existsSync(retired)) return enotempty()
        mocks.probeCliVersion.mockResolvedValue("9.9.9")
        return { code: 0, stdout: "changed 1 package", stderr: "", timedOut: false }
      })

      const result = await runProviderUpdate("codex")

      expect(installs).toHaveLength(2)
      expect(existsSync(retired)).toBe(false)
      expect(result).toMatchObject({ status: "succeeded" })
      expect(result.output).toContain("interrupted npm install")
    })

    it("does not retry an ENOTEMPTY it has nothing to clear for", async () => {
      rmSync(retired, { recursive: true, force: true })
      mocks.runCli.mockImplementation(async (_exe: string, args: string[]) =>
        args[0] === "install" ? { ...enotempty(), stderr: "npm error code ENOTEMPTY" } : LOGGED_IN)

      const result = await runProviderUpdate("codex")

      expect(mocks.runCli.mock.calls.filter(([, args]) => args[0] === "install")).toHaveLength(1)
      expect(result).toMatchObject({ status: "failed" })
      expect(result.message).toContain("exited with code 217")
    })

    it("keeps both the recovery note and the retry error tail when the retry also fails", async () => {
      const installs: unknown[] = []
      mocks.runCli.mockImplementation(async (_exe: string, args: string[]) => {
        if (args[0] !== "install") return LOGGED_IN
        installs.push(args)
        if (installs.length === 1) return enotempty()
        return {
          code: 1,
          stdout: "x".repeat(9_900),
          stderr: "y".repeat(500) + "\nFINAL_RETRY_ERROR",
          timedOut: false,
        }
      })

      const result = await runProviderUpdate("codex")

      expect(installs).toHaveLength(2)
      expect(result).toMatchObject({ status: "failed" })
      expect(result.output).toContain("interrupted npm install")
      expect(result.output).toContain("FINAL_RETRY_ERROR")
    })

    it("does not retry when the first attempt timed out", async () => {
      mocks.runCli.mockImplementation(async (_exe: string, args: string[]) =>
        args[0] === "install" ? { ...enotempty(), timedOut: true } : LOGGED_IN)

      const timedOut = await runProviderUpdate("codex")
      expect(mocks.runCli.mock.calls.filter(([, args]) => args[0] === "install")).toHaveLength(1)
      expect(timedOut).toMatchObject({ status: "failed" })
      expect(existsSync(retired)).toBe(true)
    })

    it("does not clear retired folders or retry when installMethod is not npm", async () => {
      mocks.spawnedExecutableFor.mockImplementation((kind: string) =>
        kind === "codex" ? { path: CODEX, source: "path" } : null)
      mocks.runCli.mockImplementation(async (exe: string, args: string[]) =>
        exe === "bun" && args[0] === "i" ? enotempty() : LOGGED_IN)

      const nonNpm = await runProviderUpdate("codex")
      expect(mocks.runCli.mock.calls.filter(([exe, args]) => exe === "bun" && args[0] === "i")).toHaveLength(1)
      expect(nonNpm).toMatchObject({ status: "failed" })
      expect(existsSync(retired)).toBe(true)
    })
  })

  describe("whether the account is signed in", () => {
    afterEach(() => vi.useRealTimers())

    function install(...kinds: string[]) {
      mocks.spawnedExecutableFor.mockImplementation((kind: string) => kinds.includes(kind) ? { path: CODEX, source: "path" } : null)
    }

    it("is what the CLI's own status says, and unknown where there is none to ask", async () => {
      vi.stubEnv("COPILOT_GITHUB_TOKEN", "")
      vi.stubEnv("GH_TOKEN", "")
      vi.stubEnv("GITHUB_TOKEN", "")
      install("codex", "copilot", "acp")
      mocks.runCli.mockResolvedValue(SIGNED_OUT)

      const signedIn = Object.fromEntries((await getProviderUpdates()).map((info) => [info.provider, info.signedIn]))

      expect(signedIn).toMatchObject({ codex: false, copilot: "unknown", acp: "unknown", claude: "unknown" })
    })

    it("is asked again after ten seconds, while the version probe keeps its answer for a minute", async () => {
      vi.useFakeTimers()
      install("codex")
      mocks.runCli.mockResolvedValue(SIGNED_OUT)
      const statusRuns = () => mocks.runCli.mock.calls.filter(([, args]) => args[0] === "login").length
      expect((await entry("codex")).signedIn).toBe(false)

      mocks.runCli.mockResolvedValue(LOGGED_IN)
      await vi.advanceTimersByTimeAsync(9_000)
      expect((await entry("codex")).signedIn).toBe(false)
      expect(statusRuns()).toBe(1)

      await vi.advanceTimersByTimeAsync(1_001)
      expect((await entry("codex")).signedIn).toBe(true)
      expect(statusRuns()).toBe(2)
      expect(mocks.probeCliVersion).toHaveBeenCalledOnce()
    })
  })
})
