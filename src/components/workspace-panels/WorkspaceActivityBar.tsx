import { useTranslation } from "@/hooks/useTranslation"
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { Check, ChevronDown, PanelsTopLeft, Pin, PinOff, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { BUILT_IN_WORKSPACE_PANEL_IDS as ids } from "@/plugins/builtInPanelIds"
import { cn } from "@/lib/utils"
import type {
  RegisteredWorkspacePanel,
  WorkspacePanelContext,
} from "@/plugin-api"
import { MAX_PINNED_TOOLS, usePinnedWorkspaceTools } from "./pinnedTools"
import { groupWorkspaceTools, panelShortcutLabel } from "./workspacePanelMeta"

interface WorkspaceActivityBarProps {
  panels: readonly RegisteredWorkspacePanel[]
  context: WorkspacePanelContext
  activePanelId: string | null
  onTogglePanel: (panelId: string) => void
  actions?: readonly WorkspaceActivityAction[]
  sidebarControl?: ReactNode
  sessionHeader?: ReactNode
  /** App-wide controls at the end of the header. */
  footer?: ReactNode
}

export interface WorkspaceActivityAction {
  id: string
  title: string
  /** Shorter than the title, for compact buttons. */
  label?: string
  icon: LucideIcon
  active: boolean
  onSelect: () => void
}

type ToolAlertSeverity = "destructive" | "warning" | "info"

interface ToolAlertSummary {
  severity: ToolAlertSeverity
  labels: string[]
}

const ALERT_DOT_CLASS: Record<ToolAlertSeverity, string> = {
  destructive: "bg-destructive",
  warning: "bg-warning",
  info: "bg-info",
}

function classifyToolIndicators(container: HTMLElement): ToolAlertSummary | null {
  let severity: ToolAlertSeverity | null = null
  const labels: string[] = []
  const seen = new Set<string>()
  const slots = container.querySelectorAll<HTMLElement>("[data-tool-indicator]")
  for (const slot of slots) {
    if (slot.childElementCount === 0) continue
    const elements = slot.querySelectorAll<HTMLElement>("*")
    for (const el of elements) {
      const variant = el.getAttribute("data-variant")
      const cls = typeof el.className === "string" ? el.className : ""
      if (variant === "destructive" || cls.includes("bg-destructive")) {
        severity = "destructive"
      } else if (severity !== "destructive" && cls.includes("bg-warning")) {
        severity = "warning"
      } else if (severity === null) {
        severity = "info"
      }
      const label = el.getAttribute("aria-label")
      if (label && !seen.has(label)) {
        seen.add(label)
        labels.push(label)
      }
    }
    if (severity === null) severity = "info"
  }
  return severity ? { severity, labels } : null
}

function sameAlert(a: ToolAlertSummary | null, b: ToolAlertSummary | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.severity === b.severity
    && a.labels.length === b.labels.length
    && a.labels.every((label, index) => label === b.labels[index])
}

/**
 * Keeps live indicators for tools hidden inside the Tools menu mounted so
 * background polling stays active and their highest-priority status rolls up
 * to a single dot on the Tools trigger.
 */
function HiddenToolIndicators({
  tools,
  context,
  activePanelId,
  onAlertChange,
}: {
  tools: readonly RegisteredWorkspacePanel[]
  context: WorkspacePanelContext
  activePanelId: string | null
  onAlertChange: (alert: ToolAlertSummary | null) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const indicatorTools = tools.filter((panel) => panel.indicator)
  const indicatorKey = indicatorTools.map((panel) => panel.id).join(",")

  useLayoutEffect(() => {
    const node = containerRef.current
    if (!node) {
      onAlertChange(null)
      return
    }
    const sync = () => onAlertChange(classifyToolIndicators(node))
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(node, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-variant", "aria-label"],
    })
    return () => observer.disconnect()
  }, [indicatorKey, onAlertChange])

  if (indicatorTools.length === 0) return null
  return (
    <div ref={containerRef} aria-hidden="true" hidden>
      {indicatorTools.map((panel) => {
        const Indicator = panel.indicator!
        return (
          <span key={panel.id} data-tool-indicator={panel.id}>
            <Indicator {...panel.indicatorProps} context={context} active={activePanelId === panel.id} />
          </span>
        )
      })}
    </div>
  )
}

export function availableWorkspacePanels(
  panels: readonly RegisteredWorkspacePanel[],
  context: WorkspacePanelContext,
): RegisteredWorkspacePanel[] {
  return panels.filter((panel) => panel.when?.(context) ?? true)
}

export function WorkspaceActivityBar({
  panels,
  context,
  activePanelId,
  onTogglePanel,
  actions = [],
  sidebarControl,
  sessionHeader,
  footer,
}: WorkspaceActivityBarProps) {
  const { t } = useTranslation()
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false)
  const [toolAlert, setToolAlert] = useState<ToolAlertSummary | null>(null)
  const updateToolAlert = useCallback((next: ToolAlertSummary | null) => {
    setToolAlert((current) => (sameAlert(current, next) ? current : next))
  }, [])

  const available = availableWorkspacePanels(panels, context)
  const home = actions.find((action) => action.id === "mission-control")
  const destinations = actions.filter((action) => action !== home)
  const tools = available.filter((panel) => panel.id !== ids.browser && panel.id !== ids.crew)
  const toolIdsKey = tools.map((panel) => panel.id).join(",")
  const toolIds = useMemo(() => (toolIdsKey ? toolIdsKey.split(",") : []), [toolIdsKey])
  const { pinnedIds, canPinMore, isPinned, togglePin } = usePinnedWorkspaceTools(toolIds)

  const toolGroups = groupWorkspaceTools(tools)
  const pinnedTools = pinnedIds
    .map((id) => tools.find((panel) => panel.id === id))
    .filter((panel): panel is RegisteredWorkspacePanel => Boolean(panel))
  const pinnedIdSet = new Set(pinnedTools.map((panel) => panel.id))
  const unpinnedTools = tools.filter((panel) => !pinnedIdSet.has(panel.id))

  const browser = available.find((panel) => panel.id === ids.browser)
  const BrowserIndicator = browser?.indicator
  const browserShortcut = browser ? panelShortcutLabel(browser.id) : undefined
  const crew = available.find((panel) => panel.id === ids.crew)
  const CrewIndicator = crew?.indicator
  const crewShortcut = crew ? panelShortcutLabel(crew.id) : undefined

  const activeToolPanel = unpinnedTools.find((panel) => panel.id === activePanelId) ?? null
  const activeDestination = destinations.find((action) => action.active) ?? null
  const activeTool = activeToolPanel
    ? {
        icon: activeToolPanel.icon,
        title: activeToolPanel.title,
        badge: activeToolPanel.badge?.(context),
        onClose: () => onTogglePanel(activeToolPanel.id),
      }
    : activeDestination
      ? {
          icon: activeDestination.icon,
          title: activeDestination.title,
          badge: null,
          onClose: activeDestination.onSelect,
        }
      : null

  if (!available.length && !actions.length && !footer && !sessionHeader && !sidebarControl) return null
  return (
    <aside
      data-festive-topbar=""
      aria-label={t("Workspace panels")}
      className="electron-drag window-inset-start window-inset-end relative flex h-10 shrink-0 items-center gap-0.5 border-b bg-canvas px-2"
    >
      {sidebarControl}
      {home && (
        <Tooltip>
          <TooltipTrigger
            render={(
              <Button
                aria-label={t("Home")}
                className="electron-no-drag shrink-0 text-muted-foreground hover:text-foreground"
                size="sm"
                variant={home.active ? "secondary" : "ghost"}
                aria-pressed={home.active}
                onClick={home.onSelect}
              />
            )}
          >
            <home.icon data-icon="inline-start" />
            <span className="hidden lg:inline">{t("Home")}</span>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("Home")}</TooltipContent>
        </Tooltip>
      )}
      {(sidebarControl || home) && <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />}
      {sessionHeader ?? <div className="flex-1" />}
      <div className="electron-no-drag flex items-center gap-0.5">
        {crew && context.crew && (
          <Tooltip>
            <TooltipTrigger
              render={(
                <Button
                  className="relative"
                  size="icon-sm"
                  variant={activePanelId === crew.id ? "secondary" : "ghost"}
                  aria-label={t(crew.title)}
                  aria-pressed={activePanelId === crew.id}
                  onClick={() => onTogglePanel(crew.id)}
                />
              )}
            >
              <crew.icon aria-hidden="true" />
              {CrewIndicator && <CrewIndicator {...crew.indicatorProps} context={context} active={activePanelId === crew.id} />}
            </TooltipTrigger>
            <TooltipContent side="bottom" className="flex items-center gap-1.5">
              <span>{t(crew.title)}</span>
              {crewShortcut && <span className="font-mono text-[11px] text-muted-foreground">{crewShortcut}</span>}
            </TooltipContent>
          </Tooltip>
        )}
        {browser && (
          <Tooltip>
            <TooltipTrigger
              render={(
                <Button
                  size="sm"
                  variant={activePanelId === browser.id ? "secondary" : "ghost"}
                  aria-label={t(browser.title)}
                  aria-pressed={activePanelId === browser.id}
                  className="relative max-xl:size-8 max-xl:px-0"
                  onClick={() => onTogglePanel(browser.id)}
                />
              )}
            >
              <browser.icon data-icon="inline-start" />
              <span className="hidden xl:inline">{t(browser.title)}</span>
              {BrowserIndicator && <BrowserIndicator {...browser.indicatorProps} context={context} active={activePanelId === browser.id} />}
            </TooltipTrigger>
            <TooltipContent side="bottom" className="flex items-center gap-1.5">
              <span>{t(browser.title)}</span>
              {browserShortcut && <span className="font-mono text-[11px] text-muted-foreground">{browserShortcut}</span>}
            </TooltipContent>
          </Tooltip>
        )}
        {pinnedTools.map((panel) => {
          const selected = activePanelId === panel.id
          const Indicator = panel.indicator
          const badge = panel.badge?.(context)
          const shortcut = panelShortcutLabel(panel.id)
          const label = t(panel.title)
          return (
            <Tooltip key={panel.id}>
              <TooltipTrigger
                render={(
                  <Button
                    type="button"
                    size="sm"
                    variant={selected ? "secondary" : "ghost"}
                    aria-label={label}
                    aria-pressed={selected}
                    className={cn(
                      "relative gap-1.5",
                      badge !== null && badge !== undefined
                        ? "px-2"
                        : "max-2xl:size-8 max-2xl:px-0",
                    )}
                    onClick={() => onTogglePanel(panel.id)}
                  />
                )}
              >
                <panel.icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden max-w-28 truncate 2xl:inline">{label}</span>
                {badge !== null && badge !== undefined && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums",
                      selected
                        ? "bg-background/80 text-muted-foreground"
                        : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    {badge}
                  </span>
                )}
                {Indicator && <Indicator {...panel.indicatorProps} context={context} active={selected} />}
              </TooltipTrigger>
              <TooltipContent side="bottom" className="flex items-center gap-1.5">
                <span>{label}</span>
                {badge !== null && badge !== undefined && (
                  <span className="tabular-nums text-muted-foreground">({badge})</span>
                )}
                {shortcut && <span className="font-mono text-[11px] text-muted-foreground">{shortcut}</span>}
              </TooltipContent>
            </Tooltip>
          )
        })}
        {activeTool && (
          <Tooltip>
            <TooltipTrigger
              render={(
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label={t("Close {0}", { 0: t(activeTool.title) })}
                  aria-pressed
                  className="max-w-44 gap-1.5 px-2 text-foreground"
                  onClick={activeTool.onClose}
                />
              )}
            >
              <activeTool.icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{t(activeTool.title)}</span>
              {activeTool.badge !== null && activeTool.badge !== undefined && (
                <span className="shrink-0 rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-muted-foreground">
                  {activeTool.badge}
                </span>
              )}
              <X className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("Close {0}", { 0: t(activeTool.title) })}</TooltipContent>
          </Tooltip>
        )}
        {(tools.length > 0 || destinations.length > 0) && (
          <>
            <HiddenToolIndicators
              tools={unpinnedTools}
              context={context}
              activePanelId={activePanelId}
              onAlertChange={updateToolAlert}
            />
            <DropdownMenu open={toolsMenuOpen} onOpenChange={setToolsMenuOpen}>
              <Tooltip open={toolsMenuOpen ? false : undefined}>
                <TooltipTrigger
                  render={(
                    <DropdownMenuTrigger
                      render={(
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t("Tools")}
                          className="relative max-xl:size-8 max-xl:px-0"
                        />
                      )}
                    />
                  )}
                >
                  <PanelsTopLeft data-icon="inline-start" aria-hidden="true" />
                  <span className="hidden xl:inline">{t("Tools")}</span>
                  <ChevronDown className="hidden size-3 opacity-60 xl:inline" aria-hidden="true" />
                  {toolAlert && (
                    <span
                      role="status"
                      aria-label={toolAlert.labels.join(" · ") || t("Tools need attention")}
                      className={cn(
                        "absolute -right-0.5 -top-0.5 size-2 rounded-full",
                        ALERT_DOT_CLASS[toolAlert.severity],
                      )}
                    />
                  )}
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {toolAlert?.labels.length ? `${t("Tools")} · ${toolAlert.labels.join(" · ")}` : t("Tools")}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent side="bottom" align="end" sideOffset={6} className="w-72">
                {toolGroups.map((group, groupIndex) => (
                  <Fragment key={group.id}>
                    {groupIndex > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>{t(group.label)}</DropdownMenuLabel>
                      {group.panels.map((panel) => {
                        const selected = activePanelId === panel.id
                        const pinned = isPinned(panel.id)
                        const pinDisabled = !pinned && !canPinMore
                        const Indicator = panel.indicator
                        const badge = panel.badge?.(context)
                        const shortcut = panelShortcutLabel(panel.id)
                        const label = t(panel.title)
                        return (
                          <div key={panel.id} className="group/tool-row flex items-center gap-0.5">
                            <DropdownMenuItem
                              data-active={selected || undefined}
                              className={cn("min-w-0 flex-1", selected && "font-medium")}
                              onClick={() => onTogglePanel(panel.id)}
                            >
                              <span className="relative inline-flex shrink-0">
                                <panel.icon aria-hidden="true" />
                                {Indicator && <Indicator {...panel.indicatorProps} context={context} active={selected} />}
                              </span>
                              <span className="min-w-0 flex-1 truncate">{label}</span>
                              {badge !== null && badge !== undefined && (
                                <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums text-secondary-foreground">
                                  {badge}
                                </span>
                              )}
                              {shortcut && (
                                <span className="shrink-0 pl-1 font-mono text-[11px] text-muted-foreground">
                                  {shortcut}
                                </span>
                              )}
                              {selected && <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
                            </DropdownMenuItem>
                            <Tooltip>
                              <TooltipTrigger render={<span className="inline-flex shrink-0" />}>
                                <DropdownMenuItem
                                  role="menuitemcheckbox"
                                  aria-checked={pinned}
                                  closeOnClick={false}
                                  disabled={pinDisabled}
                                  aria-label={pinned ? t("Unpin {0}", { 0: label }) : t("Pin {0}", { 0: label })}
                                  className={cn(
                                    "size-6 shrink-0 justify-center p-0 text-muted-foreground focus:text-foreground",
                                    pinned
                                      ? "text-primary opacity-100"
                                      : pinDisabled
                                        ? "opacity-0 group-hover/tool-row:opacity-40 group-focus-within/tool-row:opacity-40 [@media(hover:none)]:opacity-35"
                                        : "opacity-0 group-hover/tool-row:opacity-100 group-focus-within/tool-row:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-70",
                                  )}
                                  onClick={() => togglePin(panel.id)}
                                >
                                  {pinned
                                    ? <PinOff className="size-3" aria-hidden="true" />
                                    : <Pin className="size-3" aria-hidden="true" />}
                                </DropdownMenuItem>
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                {pinned
                                  ? t("Unpin from top bar")
                                  : pinDisabled
                                    ? t("Up to {0} tools can be pinned", { 0: MAX_PINNED_TOOLS })
                                    : t("Pin to top bar")}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        )
                      })}
                    </DropdownMenuGroup>
                  </Fragment>
                ))}
                {destinations.length > 0 && (
                  <>
                    {toolGroups.length > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>{t("Views")}</DropdownMenuLabel>
                      {destinations.map((action) => (
                        <DropdownMenuItem
                          key={action.id}
                          data-active={action.active || undefined}
                          className={cn(action.active && "font-medium")}
                          onClick={action.onSelect}
                        >
                          <action.icon aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{t(action.title)}</span>
                          {action.active && <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
      {footer && (
        <div className="electron-no-drag flex items-center gap-0.5 border-l pl-1 text-muted-foreground">
          {footer}
        </div>
      )}
    </aside>
  )
}

interface WorkspacePanelHostProps {
  panels: readonly RegisteredWorkspacePanel[]
  context: WorkspacePanelContext
  activePanelId: string | null
  onClosePanel: () => void
  active?: boolean
}

export function WorkspacePanelHost({
  panels,
  context,
  activePanelId,
  onClosePanel,
  active: hostActive = true,
}: WorkspacePanelHostProps) {
  const [visited, setVisited] = useState(() => new Set(activePanelId ? [activePanelId] : []))

  useEffect(() => {
    if (!activePanelId) return
    setVisited((current) => {
      if (current.has(activePanelId)) return current
      const next = new Set(current)
      next.add(activePanelId)
      return next
    })
  }, [activePanelId])

  return (
    <div className="relative h-full min-h-0 overflow-hidden bg-canvas">
      {panels.map((panel) => {
        const selected = panel.id === activePanelId
        const active = selected && hostActive
        if (!selected && (!panel.keepAlive || !visited.has(panel.id))) return null
        const Panel = panel.component
        return (
          <div
            key={panel.id}
            className={cn("absolute inset-0 min-h-0", !active && "hidden")}
            aria-hidden={!active}
          >
            <Panel
              {...panel.componentProps}
              context={context}
              active={active}
              closePanel={onClosePanel}
            />
          </div>
        )
      })}
    </div>
  )
}
