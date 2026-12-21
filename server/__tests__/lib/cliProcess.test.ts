// @vitest-environment node
import { describe, expect, it } from "vitest"
import { CLI_OUTPUT_MAX_CHARS, runCli } from "../../lib/cliProcess"

describe("runCli", () => {
  it("retains the tail of unbounded output and preserves multi-byte UTF-8 across chunks", async () => {
    const script = [
      "process.stdout.write('a'.repeat(12000));",
      "const buf = Buffer.from('/Users/中文/路徑/END_MARKER', 'utf8');",
      "process.stdout.write(buf.subarray(0, 8));",
      "setTimeout(() => { process.stdout.write(buf.subarray(8)); }, 10);",
    ].join("")

    const result = await runCli(process.execPath, ["-e", script], 5_000)

    expect(result.code).toBe(0)
    expect(result.timedOut).toBe(false)
    expect(result.stdout.length).toBeLessThanOrEqual(CLI_OUTPUT_MAX_CHARS)
    expect(result.stdout).toContain("/Users/中文/路徑/END_MARKER")
    expect(result.stdout).not.toContain("\uFFFD")
  })
})
