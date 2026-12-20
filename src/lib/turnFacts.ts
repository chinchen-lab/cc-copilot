import { expandEditToolCalls, hasEditToolCalls } from "../../shared/session/edit-calls"
import type { ToolCall, Turn } from "../../shared/session/types"

/**
 * Facts the app shell reads from every turn on every live update, cached per
 * turn object. A streamed update keeps every turn it did not change, so only
 * the changed ones are looked at again.
 */
const editsByTurn = new WeakMap<Turn, { cwd: string; edits: boolean }>()
const changedFilesByTurn = new WeakMap<Turn, { cwd: string; files: readonly string[] }>()
const workflowsByTurn = new WeakMap<Turn, number>()

function turnEdits(turn: Turn, cwd: string): boolean {
  const cached = editsByTurn.get(turn)
  if (cached?.cwd === cwd) return cached.edits
  const edits = hasEditToolCalls(turn.toolCalls, cwd)
    || turn.subAgentActivity.some((message) => hasEditToolCalls(message.toolCalls, cwd))
  editsByTurn.set(turn, { cwd, edits })
  return edits
}

function turnChangedFiles(turn: Turn, cwd: string): readonly string[] {
  const cached = changedFilesByTurn.get(turn)
  if (cached?.cwd === cwd) return cached.files
  const paths = new Set<string>()
  const collect = (calls: readonly ToolCall[]) => {
    for (const tc of expandEditToolCalls(calls, cwd)) {
      const raw = tc.input.file_path ?? tc.input.path
      if (typeof raw === "string" && raw) paths.add(raw)
    }
  }
  collect(turn.toolCalls)
  for (const message of turn.subAgentActivity) collect(message.toolCalls)
  const files = [...paths]
  changedFilesByTurn.set(turn, { cwd, files })
  return files
}

/** Whether any turn changes files: Edit/Write, MultiEdit, or the Bash writes bypass-permissions sessions make. */
export function turnsChangeFiles(turns: readonly Turn[], cwd: string): boolean {
  return turns.some((turn) => turnEdits(turn, cwd))
}

/** Distinct file paths changed across the loaded turns. */
export function changedFileCount(turns: readonly Turn[], cwd: string): number {
  const all = new Set<string>()
  for (const turn of turns) {
    if (!turnEdits(turn, cwd)) continue
    for (const file of turnChangedFiles(turn, cwd)) all.add(file)
  }
  return all.size
}

/** How many Workflow tool calls the turns made. */
export function workflowCallCount(turns: readonly Turn[]): number {
  let count = 0
  for (const turn of turns) {
    let calls = workflowsByTurn.get(turn)
    if (calls === undefined) {
      calls = turn.toolCalls.reduce((total, call) => total + (call.name === "Workflow" ? 1 : 0), 0)
      workflowsByTurn.set(turn, calls)
    }
    count += calls
  }
  return count
}
