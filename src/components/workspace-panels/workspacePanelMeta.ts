import { shortcutLabel, type KeybindingCommand } from "@/lib/keybindings"
import { BUILT_IN_PLUGIN_ID, BUILT_IN_WORKSPACE_PANEL_IDS as ids } from "@/plugins/builtInPanelIds"
import type { RegisteredWorkspacePanel } from "@/plugin-api"

export type WorkspaceToolGroupId = "session" | "workspace" | "plugins"

export interface WorkspaceToolGroup {
  id: WorkspaceToolGroupId
  label: string
  panels: RegisteredWorkspacePanel[]
}

const SESSION_PANEL_ORDER: readonly string[] = [
  ids.fileChanges,
  ids.projectFiles,
  ids.turns,
  ids.worktrees,
  ids.sessionInfo,
]

const WORKSPACE_PANEL_ORDER: readonly string[] = [
  ids.crew,
  ids.browser,
  ids.library,
  ids.status,
  ids.automations,
]

const SESSION_PANEL_RANK = new Map(SESSION_PANEL_ORDER.map((id, index) => [id, index]))
const WORKSPACE_PANEL_RANK = new Map(WORKSPACE_PANEL_ORDER.map((id, index) => [id, index]))

const PANEL_KEYBINDINGS: Readonly<Partial<Record<string, KeybindingCommand>>> = {
  [ids.fileChanges]: "fileChanges",
  [ids.projectFiles]: "projectFiles",
  [ids.turns]: "turns",
  [ids.sessionInfo]: "toggleStats",
  [ids.browser]: "browser",
  [ids.crew]: "crew",
}

const PANEL_KEYWORDS: Readonly<Partial<Record<string, string>>> = {
  [ids.fileChanges]: "diff edits review panel file changes",
  [ids.projectFiles]: "browse edit save workspace source code project files",
  [ids.turns]: "turns history outline jump timeline navigation panel",
  [ids.worktrees]: "git branches worktrees panel",
  [ids.sessionInfo]: "stats tokens usage details analytics panel",
  [ids.browser]: "web page live view browse browser panel",
  [ids.crew]: "crew subagents team delegated sessions panel",
  [ids.status]: "status board checklist progress waiting panel",
  [ids.library]: "library views artifacts saved charts panel",
  [ids.automations]: "scheduled tasks automations cron webhook panel",
}

/** Keyboard shortcut label for a workspace panel, when bound. */
export function panelShortcutLabel(panelId: string): string | undefined {
  const command = PANEL_KEYBINDINGS[panelId]
  return command ? shortcutLabel(command) : undefined
}

/** Search keywords for finding a workspace panel in the command palette. */
export function panelSearchKeywords(panel: Pick<RegisteredWorkspacePanel, "id" | "title" | "pluginId" | "localId">): string {
  const known = PANEL_KEYWORDS[panel.id]
  if (known) return `${panel.title} ${known}`
  return `${panel.title} ${panel.pluginId} ${panel.localId} plugin panel tool`
}

function panelGroupOf(panel: RegisteredWorkspacePanel): WorkspaceToolGroupId {
  if (SESSION_PANEL_RANK.has(panel.id)) return "session"
  if (panel.pluginId === BUILT_IN_PLUGIN_ID) return "workspace"
  return "plugins"
}

function compareInGroup(group: WorkspaceToolGroupId, left: RegisteredWorkspacePanel, right: RegisteredWorkspacePanel): number {
  if (group === "session") {
    return (SESSION_PANEL_RANK.get(left.id) ?? 99) - (SESSION_PANEL_RANK.get(right.id) ?? 99)
  }
  if (group === "workspace") {
    return (WORKSPACE_PANEL_RANK.get(left.id) ?? 99) - (WORKSPACE_PANEL_RANK.get(right.id) ?? 99)
  }
  return (left.order ?? 100) - (right.order ?? 100) || left.title.localeCompare(right.title)
}

/** Groups tools semantically for the Tools menu: Session, Workspace, then installed Plugins. */
export function groupWorkspaceTools(panels: readonly RegisteredWorkspacePanel[]): WorkspaceToolGroup[] {
  const buckets: Record<WorkspaceToolGroupId, RegisteredWorkspacePanel[]> = {
    session: [],
    workspace: [],
    plugins: [],
  }
  for (const panel of panels) {
    buckets[panelGroupOf(panel)].push(panel)
  }
  const ordered: Array<{ id: WorkspaceToolGroupId; label: string }> = [
    { id: "session", label: "Session" },
    { id: "workspace", label: "Workspace" },
    { id: "plugins", label: "Plugins" },
  ]
  return ordered
    .filter(({ id }) => buckets[id].length > 0)
    .map(({ id, label }) => ({
      id,
      label,
      panels: [...buckets[id]].sort((a, b) => compareInGroup(id, a, b)),
    }))
}

/** Flat display order for the contextual side-panel switcher strip. */
export function orderWorkspaceStripPanels(panels: readonly RegisteredWorkspacePanel[]): RegisteredWorkspacePanel[] {
  return groupWorkspaceTools(panels).flatMap((group) => group.panels)
}
