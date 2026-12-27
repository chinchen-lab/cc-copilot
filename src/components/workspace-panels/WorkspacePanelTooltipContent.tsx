import { TooltipContent } from "@/components/ui/tooltip"
import type { RegisteredWorkspacePanel, WorkspacePanelContext } from "@/plugin-api"
import { panelShortcutLabel } from "./workspacePanelMeta"

export interface WorkspacePanelDisplay {
  Indicator: RegisteredWorkspacePanel["indicator"]
  badge: string | number | null | undefined
  shortcut: string | undefined
  label: string
}

export function resolveWorkspacePanelDisplay(
  panel: RegisteredWorkspacePanel,
  context: WorkspacePanelContext,
  translate: (text: string) => string,
): WorkspacePanelDisplay {
  return {
    Indicator: panel.indicator,
    badge: panel.badge?.(context),
    shortcut: panelShortcutLabel(panel.id),
    label: translate(panel.title),
  }
}

export function WorkspacePanelTooltipContent({
  label,
  badge,
  shortcut,
}: {
  label: string
  badge: string | number | null | undefined
  shortcut: string | undefined
}) {
  return (
    <TooltipContent side="bottom" className="flex items-center gap-1.5">
      <span>{label}</span>
      {badge !== null && badge !== undefined && (
        <span className="tabular-nums text-muted-foreground">({badge})</span>
      )}
      {shortcut && (
        <span className="font-mono text-[11px] text-muted-foreground">{shortcut}</span>
      )}
    </TooltipContent>
  )
}
