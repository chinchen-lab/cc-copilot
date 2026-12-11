import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import type { GroupImperativeHandle } from "react-resizable-panels"
import { useReportFeature } from "@/hooks/useReportFeature"
import { panelFeature } from "@/lib/telemetry"
import { cn } from "@/lib/utils"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import type {
  RegisteredWorkspacePanel,
  WorkspacePanelContext,
} from "@/plugin-api"
import {
  BuiltInPanelServicesProvider,
  type BuiltInPanelServices,
} from "./BuiltInPanelServices"
import {
  WorkspaceActivityBar,
  WorkspacePanelHost,
  type WorkspaceActivityAction,
} from "./WorkspaceActivityBar"

interface DesktopWorkspacePanelsProps {
  children: ReactNode
  panels: readonly RegisteredWorkspacePanel[]
  context: WorkspacePanelContext
  activePanel: RegisteredWorkspacePanel | null
  services: BuiltInPanelServices
  onClosePanel: () => void
  onTogglePanel: (panelId: string) => void
  actions?: readonly WorkspaceActivityAction[]
  expanded?: boolean
  onToggleExpanded?: () => void
  railFooter?: ReactNode
  /** Names under the rail's icons. */
  labelled?: boolean
}

function mainPanelDefaultSize(panelSize?: string): string {
  const match = panelSize?.match(/^(\d+(?:\.\d+)?)%$/)
  if (!match) return "64%"
  const percentage = Number(match[1])
  return percentage > 0 && percentage < 100 ? `${100 - percentage}%` : "64%"
}

export function DesktopWorkspacePanels({
  children,
  panels,
  context,
  activePanel,
  services,
  onClosePanel,
  onTogglePanel,
  actions,
  expanded = false,
  onToggleExpanded,
  railFooter,
  labelled,
}: DesktopWorkspacePanelsProps) {
  useReportFeature(panelFeature(activePanel?.id), activePanel !== null)
  const group = useRef<GroupImperativeHandle | null>(null)
  const previousLayout = useRef<Record<string, number> | null>(null)
  // Keep the split pane registered after its first use, so its host can retain visited tools.
  const [lastPanel, setLastPanel] = useState(activePanel)
  if (activePanel && activePanel !== lastPanel) setLastPanel(activePanel)
  const layoutPanel = activePanel ?? lastPanel

  useLayoutEffect(() => {
    if (expanded || !previousLayout.current) return
    group.current?.setLayout(previousLayout.current)
    previousLayout.current = null
  }, [expanded])

  function toggleExpanded() {
    if (!expanded) previousLayout.current = group.current?.getLayout() ?? null
    onToggleExpanded?.()
  }

  return (
    <>
      <ResizablePanelGroup
        groupRef={group}
        disabled={expanded || !activePanel}
        orientation="horizontal"
        className={cn("min-h-0 min-w-0 w-auto flex-1", !activePanel && "[&>#workspace-main]:grow!")}
      >
        <ResizablePanel
          id="workspace-main"
          defaultSize={layoutPanel
            ? mainPanelDefaultSize(layoutPanel.defaultSize)
            : "100%"}
          minSize={expanded ? "0%" : "320px"}
          maxSize={expanded ? "0%" : "100%"}
        >
          <div className="h-full min-h-0" hidden={expanded} inert={expanded}>{children}</div>
        </ResizablePanel>

        {layoutPanel && (
          <>
            <ResizableHandle withHandle hidden={!activePanel || expanded} />
            <ResizablePanel
              id="workspace-panel"
              hidden={!activePanel}
              defaultSize={layoutPanel.defaultSize ?? "36%"}
              minSize={expanded ? "100%" : layoutPanel.minSize ?? "300px"}
              maxSize={expanded ? "100%" : layoutPanel.maxSize ?? "70%"}
            >
              <BuiltInPanelServicesProvider value={services}>
                <WorkspacePanelHost
                  panels={panels}
                  context={context}
                  activePanelId={activePanel?.id ?? null}
                  onClosePanel={onClosePanel}
                />
              </BuiltInPanelServicesProvider>
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>

      <WorkspaceActivityBar
        panels={panels}
        context={context}
        activePanelId={activePanel?.id ?? null}
        onTogglePanel={onTogglePanel}
        actions={actions}
        expanded={expanded}
        onToggleExpanded={onToggleExpanded ? toggleExpanded : undefined}
        footer={railFooter}
        labelled={labelled}
      />
    </>
  )
}
