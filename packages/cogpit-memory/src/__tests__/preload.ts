import { afterAll } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// No test may resolve the live memory store under the real home.
const memoryDir = mkdtempSync(join(tmpdir(), "cogpit-memory-store-"))
process.env.COGPIT_MEMORY_DIR = memoryDir
// Sessions launched by Cogpit inherit the host account-instance directory.
process.env.COGPIT_ORCHESTRATION_ROOT = join(memoryDir, "orchestration")
// This store resolves its home lazily, outside the per-suite dirs mock.
process.env.COGPIT_ANTIGRAVITY_HOME = join(memoryDir, "antigravity")
afterAll(() => rmSync(memoryDir, { recursive: true, force: true }))
