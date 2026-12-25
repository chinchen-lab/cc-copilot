import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import type { GroupImperativeHandle } from "react-resizable-panels"
import { Maximize2, Minimize2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useReportFeature } from "@/hooks/useReportFeature"
import { useTranslation } from "@/hooks/useTranslation"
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
import { PanelChromeProvider, type PanelCloseGuard } from "./PanelChromeContext"
import { availableWorkspacePanels, WorkspacePanelHost } from "./WorkspaceActivityBar"
import { orderWorkspaceStripPanels, panelShortcutLabel } from "./workspacePanelMeta"

interface DesktopWorkspacePanelsProps {
  children: ReactNode
  panels: readonly RegisteredWorkspacePanel[]
  context: WorkspacePanelContext
  activePanel: RegisteredWorkspacePanel | null
  services: BuiltInPanelServices
  onSelectPanel?: (panelId: string) => void
  onClosePanel: () => void
  registerCloseGuard?: (panelId: string, guard: PanelCloseGuard | null) => void
  expanded?: boolean
  onToggleExpanded?: () => void
}

function mainPanelDefaultSize(panelSize?: string): string {
  const match = panelSize?.match(/^(\d+(?:\.\d+)?)%$/)
  if (!match) return "64%"
  const percentage = Number(match[1])
  return percentage > 0 && percentage < 100 ? `${100 - percentage}%` : "64%"
}

function WorkspacePanelStrip({
  panels,
  context,
  activePanel,
  onSelectPanel,
  onClosePanel,
  expanded,
  onToggleExpanded,
}: {
  panels: readonly RegisteredWorkspacePanel[]
  context: WorkspacePanelContext
  activePanel: RegisteredWorkspacePanel
  onSelectPanel?: (panelId: string) => void
  onClosePanel: () => void
  expanded: boolean
  onToggleExpanded?: () => void
}) {
  const { t } = useTranslation()
  const ordered = orderWorkspaceStripPanels(availableWorkspacePanels(panels, context))
  const tablistRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const selectedTab = tablistRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    selectedTab?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }, [activePanel.id])

  function handleTabListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!onSelectPanel || ordered.length < 2) return
    const currentIndex = ordered.findIndex((panel) => panel.id === activePanel.id)
    if (currentIndex === -1) return
    let nextIndex: number | null = null
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % ordered.length
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + ordered.length) % ordered.length
    else if (event.key === "Home") nextIndex = 0
    else if (event.key === "End") nextIndex = ordered.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    const nextPanel = ordered[nextIndex]
    onSelectPanel(nextPanel.id)
    const buttons = tablistRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    const target = buttons?.[nextIndex]
    target?.focus()
    target?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b bg-muted/25 px-1.5">
      <div
        ref={tablistRef}
        role="tablist"
        aria-label={t("Workspace tools")}
        onKeyDown={handleTabListKeyDown}
        className="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {ordered.map((panel) => {
          const selected = panel.id === activePanel.id
          const Indicator = panel.indicator
          const badge = panel.badge?.(context)
          const shortcut = panelShortcutLabel(panel.id)
          const label = t(panel.title)
          return (
            <Tooltip key={panel.id}>
              <TooltipTrigger
                render={(
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={label}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => {
                      if (!selected) onSelectPanel?.(panel.id)
                    }}
                    className={cn(
                      "relative inline-flex h-7 shrink-0 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      selected
                        ? "gap-1.5 bg-secondary px-2 text-xs font-medium text-foreground"
                        : "w-7 text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  />
                )}
              >
                <span className="relative inline-flex shrink-0 items-center justify-center">
                  <panel.icon className="size-3.5" aria-hidden="true" />
                  {Indicator && <Indicator {...panel.indicatorProps} context={context} active={selected} />}
                </span>
                {selected && <span className="max-w-32 truncate">{label}</span>}
                {badge !== null && badge !== undefined && (
                  selected ? (
                    <span className="shrink-0 rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-muted-foreground">
                      {badge}
                    </span>
                  ) : !Indicator && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-0.5 -top-0.5 min-w-3.5 rounded-full bg-secondary px-1 text-center text-[9px] font-medium leading-3.5 tabular-nums text-foreground ring-1 ring-border/60"
                    >
                      {badge}
                    </span>
                  )
                )}
              </TooltipTrigger>
              <TooltipContent side="bottom" className="flex items-center gap-1.5">
                <span>{label}</span>
                {badge !== null && badge !== undefined && (
                  <span className="tabular-nums text-muted-foreground">({badge})</span>
                )}
                {shortcut && (
                  <span className="font-mono text-[11px] text-muted-foreground">{shortcut}</span>
                )}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
      <div className="flex shrink-0 items-center gap-0.5 border-l pl-1">
        {onToggleExpanded && (
          <Tooltip>
            <TooltipTrigger
              render={(
                <Button
                  type="button"
                  size="icon-xs"
                  variant={expanded ? "secondary" : "ghost"}
                  aria-label={t(expanded ? "Restore panel size" : "Expand panel")}
                  aria-pressed={expanded}
                  onClick={onToggleExpanded}
                />
              )}
            >
              {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {t(expanded ? "Restore panel size" : "Expand panel")}
            </TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger
            render={(
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={t("Close panel")}
                onClick={onClosePanel}
              />
            )}
          >
            <X aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("Close panel")}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

export function DesktopWorkspacePanels({
  children,
  panels,
  context,
  activePanel,
  services,
  onSelectPanel,
  onClosePanel,
  registerCloseGuard,
  expanded = false,
  onToggleExpanded,
}: DesktopWorkspacePanelsProps) {
  useReportFeature(panelFeature(activePanel?.id), activePanel !== null)
  const group = useRef<GroupImperativeHandle | null>(null)
  const previousLayout = useRef<Record<string, number> | null>(null)
  const wasExpanded = useRef(expanded)
  const pendingRestore = useRef(false)
  // Keep the split pane registered after its first use, so its host can retain visited tools.
  const [lastPanel, setLastPanel] = useState(activePanel)
  if (activePanel && activePanel !== lastPanel) setLastPanel(activePanel)
  const layoutPanel = activePanel ?? lastPanel
  const hasActivePanel = activePanel !== null

  useLayoutEffect(() => {
    const previouslyExpanded = wasExpanded.current
    wasExpanded.current = expanded
    if (expanded) {
      pendingRestore.current = false
      return
    }
    if (previouslyExpanded) {
      pendingRestore.current = previousLayout.current !== null
    }
    if (pendingRestore.current && hasActivePanel) {
      pendingRestore.current = false
      if (previousLayout.current) group.current?.setLayout(previousLayout.current)
    }
  }, [expanded, hasActivePanel])

  return (
    <ResizablePanelGroup
      groupRef={group}
      disabled={expanded || !activePanel}
      orientation="horizontal"
      onLayoutChanged={(layout) => {
        if (
          !expanded
          && !wasExpanded.current
          && !pendingRestore.current
          && activePanel
          && (layout["workspace-main"] ?? 0) > 0
        ) {
          previousLayout.current = layout
        }
      }}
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
            <div className="flex h-full min-h-0 flex-col">
              {activePanel && (
                <WorkspacePanelStrip
                  panels={panels}
                  context={context}
                  activePanel={activePanel}
                  onSelectPanel={onSelectPanel}
                  onClosePanel={onClosePanel}
                  expanded={expanded}
                  onToggleExpanded={onToggleExpanded}
                />
              )}
              <div className="min-h-0 flex-1">
                <PanelChromeProvider value registerCloseGuard={registerCloseGuard}>
                  <BuiltInPanelServicesProvider value={services}>
                    <WorkspacePanelHost
                      panels={panels}
                      context={context}
                      activePanelId={activePanel?.id ?? null}
                      onClosePanel={onClosePanel}
                    />
                  </BuiltInPanelServicesProvider>
                </PanelChromeProvider>
              </div>
            </div>
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  )
}
