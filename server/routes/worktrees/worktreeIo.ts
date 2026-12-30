import { execFile } from "node:child_process"
import { promisify } from "node:util"

export const WORKTREE_COMMAND_TIMEOUT_MS = 60_000
export const WORKTREE_NETWORK_TIMEOUT_MS = 300_000
export const WORKTREE_COMMAND_MAX_BUFFER = 4 * 1024 * 1024
export const WORKTREE_SCAN_CONCURRENCY = 4
export const SESSION_HEADER_CONCURRENCY = 8

const execFileAsync = promisify(execFile)

const NONINTERACTIVE_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  GCM_INTERACTIVE: "Never",
  GH_PAGER: "cat",
  GH_PROMPT_DISABLED: "1",
  // Read-only git inspection must not acquire `.git/index.lock` or rewrite
  // `.git/index` while an agent or project file route is using the repo.
  GIT_OPTIONAL_LOCKS: "0",
  GIT_PAGER: "cat",
  GIT_TERMINAL_PROMPT: "0",
}

interface WorktreeCommandOptions {
  cwd: string
  timeoutMs?: number
  signal?: AbortSignal
}

/** Run a bounded, non-interactive subprocess without blocking the event loop. */
export async function runWorktreeCommand(
  file: string,
  args: readonly string[],
  { cwd, timeoutMs = WORKTREE_COMMAND_TIMEOUT_MS, signal }: WorktreeCommandOptions,
): Promise<string> {
  const result = await execFileAsync(file, [...args], {
    cwd,
    encoding: "utf-8",
    env: NONINTERACTIVE_ENV,
    maxBuffer: WORKTREE_COMMAND_MAX_BUFFER,
    signal,
    timeout: timeoutMs,
    windowsHide: true,
  })

  // Node's execFile defines a custom promisifier that returns { stdout, stderr }.
  // Test doubles and compatible runtimes may expose the standard single-value form.
  return typeof result === "string" ? result : result.stdout
}
