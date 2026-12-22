import { useTranslation } from "@/hooks/useTranslation"
import { WorktreeStartupStatus } from "@/components/WorktreeStartupStatus"
import { resolvePluginPanelPreference } from "@/plugins/panelAliases"
import { useOpenSessionCrew } from "@/hooks/useOpenSessionCrew"
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import { Code2, FolderSearch, House, PanelLeftClose, PanelLeftOpen, TerminalSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DisabledHint } from "@/components/ui/disabled-hint"
import { AppDock } from "@/components/AppDock"
import { ChatArea } from "@/components/ChatArea"
import { NewYearChatBackdrop } from "@/components/NewYearDecor"
import { StickyPromptSlot } from "@/components/StickyPromptBanner"
import { SessionHeader } from "@/components/SessionHeader"
import { HeaderIconButton } from "@/components/header-shared"
import { TodoProgressPanel } from "@/components/TodoProgressPanel"
import { DesktopWorkspacePanels } from "@/components/workspace-panels/DesktopWorkspacePanels"
import type { PanelCloseGuard } from "@/components/workspace-panels/PanelChromeContext"
import { StatusPanelProvider } from "@/components/board/StatusPanelContext"
import { ViewPanelProvider } from "@/components/views/ViewPanelContext"
import { WorkspaceActivityBar, availableWorkspacePanels } from "@/components/workspace-panels/WorkspaceActivityBar"
import { useAppContext } from "@/contexts/AppContext"
import { useOpenSession, useSessionControls } from "@/contexts/SessionContext"
import type { EditionMainView } from "@/edition/contract"
import { useMainView, useMainViews } from "@/edition/hooks"
import { useCan } from "@/hooks/useCapability"
import { useIsRemoteDevice } from "@/contexts/DevicePaneContext"
import { isBuiltInEditorEnabled, openProject, revealInFolder } from "@/lib/fileOpener"
import { dirNameToPath } from "@/lib/format"
import { shortcutLabel } from "@/lib/keybindings"
import { useSyncNewYearDocument } from "@/lib/newYearTheme"
import { useSimpleView } from "@/lib/simpleView"
import { cn } from "@/lib/utils"
import { BUILT_IN_WORKSPACE_PANEL_IDS } from "@/plugins/builtInPanelIds"
import type { ProjectPromptContext, WorkspacePanelContext } from "@/plugin-api"
import type { ComposerAttachment, ComposerContextItem } from "../../../shared/session/composerContext"
import { useRuntimePlugins } from "@/plugins/useRuntimePlugins"
import { RuntimePluginContributions } from "@/plugins/RuntimePluginContributions"
import { useRuntimeWorkspacePanels } from "@/plugins/runtimeWorkspacePanels"
import { SessionInputFooter } from "./SessionInputFooter"
import { NewSessionHeadline } from "./NewSessionHero"
import {
  ExtensionMainView,
  PrimarySessionBrowser,
  LazyViewFallback,
  MissionControlView,
} from "./SharedAppViews"
import {
  projectContextItem,
  resolveDesktopMainView,
  resolveDesktopProjectPath,
} from "./desktopView"
import type { DesktopMainView } from "./desktopView"
import type { DesktopAppShellProps, DesktopPanelBridge } from "./desktopTypes"
import type { WorktreeSessionRef } from "../../../shared/contracts/worktrees"

const ConfigBrowser = lazy(() => import("@/components/ConfigBrowser").then((module) => ({ default: module.ConfigBrowser })))
const PreviewPanel = lazy(() => import("@/components/PreviewPanel").then((module) => ({ default: module.PreviewPanel })))
const PluginsDialog = lazy(() => import("@/plugins/PluginsDialog").then((module) => ({ default: module.PluginsDialog })))

/** What a session is made of, rather than what it was asked for: left out of the simple view. */
const DETAIL_PANELS: ReadonlySet<string> = new Set([
  BUILT_IN_WORKSPACE_PANEL_IDS.worktrees,
  BUILT_IN_WORKSPACE_PANEL_IDS.sessionInfo,
  BUILT_IN_WORKSPACE_PANEL_IDS.automations,
])

type DesktopViewProps = Pick<
  DesktopAppShellProps,
  "navigation" | "sessionView" | "project"
>

function DesktopSessionContent({
  sessionView,
}: Pick<DesktopAppShellProps, "sessionView">) {
  const hasSession = useOpenSession((open) => open !== null)
  if (!hasSession) return null

  return (
    <div className="flex min-h-0 flex-1">
      <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
        {sessionView.teamMembersBar}
        <ChatArea
          searchInputRef={sessionView.searchInputRef}
          hasTodos={Boolean(sessionView.todoProgress) && sessionView.todosExpanded}
          hasMore={sessionView.hasMoreTurns}
          isLoadingOlder={sessionView.isLoadingOlderTurns}
          onLoadMore={sessionView.onLoadMoreTurns}
        />
        <SessionInputFooter floating>
          {sessionView.todoProgress && (
            <TodoProgressPanel
              progress={sessionView.todoProgress}
              expanded={sessionView.todosExpanded}
              onExpandedChange={sessionView.onTodosExpandedChange}
            />
          )}
          {sessionView.activeComposer}
        </SessionInputFooter>
      </div>
    </div>
  )
}

function DesktopMainView({
  navigation,
  sessionView,
  project,
  view,
  extensionView,
}: DesktopViewProps & { view: DesktopMainView; extensionView: EditionMainView | null }) {
  const { t } = useTranslation()
  const can = useCan()
  const { state, config } = useAppContext()
  const { sessionSource } = useSessionControls()
  const sessionCwd = useOpenSession((open) => open?.cwd)
  const remoteDevice = useIsRemoteDevice()
  const pendingPath = state.pendingCwd
    ?? (state.pendingDirName ? dirNameToPath(state.pendingDirName) : null)

  if (view === "config") {
    return (
      <Suspense fallback={<LazyViewFallback label={t("Loading configuration…")} />}>
        <div className="motion-session-enter flex min-h-0 flex-1">
          <ConfigBrowser
            projectPath={resolveDesktopProjectPath({
              sessionCwd,
              pendingPath,
              sessionDirPath: sessionSource?.dirName ? dirNameToPath(sessionSource.dirName) : null,
              dashboardProjectPath: state.dashboardProject ? dirNameToPath(state.dashboardProject) : null,
            })}
            initialFilePath={state.configFilePath}
          />
        </div>
      </Suspense>
    )
  }

  if (view === "mission") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <MissionControlView navigation={navigation} />
      </div>
    )
  }

  if (view === "extension" && extensionView) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <ExtensionMainView view={extensionView} onClose={navigation.panels.closeMainView} />
      </div>
    )
  }

  if (view === "session") {
    return <DesktopSessionContent sessionView={sessionView} />
  }

  if (view === "pending") {
    const hasPendingTurns = sessionView.pendingTurns.length > 0
    // These reach into the host filesystem, so they stay visible but explain
    // themselves when the active device is somewhere else.
    const hostActionReason = remoteDevice
      ? t("Only on the machine running this session")
      : undefined
    // The built-in workspace reads the remote device's files over the proxy, so
    // it is the one host action that still works from another machine.
    const editorActionReason = isBuiltInEditorEnabled() ? undefined : hostActionReason
    return (
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-1 flex-col",
          // Before the first message there is no transcript to sit above, so the
          // composer becomes the page instead of hugging the bottom edge.
          !hasPendingTurns && "justify-center gap-4",
        )}
      >
        {hasPendingTurns ? (
          <div className="flex-1 overflow-y-auto px-4 pb-6 pt-6">
            <div className="mx-auto w-full max-w-[var(--chat-width)]">
              {sessionView.pendingTurns}
            </div>
          </div>
        ) : (
          <NewSessionHeadline
            projectPath={pendingPath}
            switcher={{
              onNewSession: navigation.onStartNewSession,
              onNewFolder: navigation.onStartNewFolder,
              defaultAgentKind: config.defaultAgentKind,
            }}
          />
        )}
        {hasPendingTurns && <WorktreeStartupStatus projectCwd={pendingPath} />}
        <SessionInputFooter>{sessionView.pendingComposer}</SessionInputFooter>
        {!hasPendingTurns && (
          <div className="flex items-center justify-center gap-2">
            {can("terminal") && (
              <DisabledHint reason={hostActionReason}>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={Boolean(hostActionReason)}
                  onClick={project.onOpenTerminal}
                >
                  <TerminalSquare data-icon="inline-start" />
                  {t("Terminal")}
                </Button>
              </DisabledHint>
            )}
            {can("hostFiles") && (
              <>
                <DisabledHint reason={editorActionReason}>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={Boolean(editorActionReason)}
                    onClick={() => openProject(project.pendingProject)}
                  >
                    <Code2 data-icon="inline-start" />
                    {t("Open in editor")}
                  </Button>
                </DisabledHint>
                <DisabledHint reason={hostActionReason}>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={Boolean(hostActionReason)}
                    onClick={() => revealInFolder(project.pendingProject)}
                  >
                    <FolderSearch data-icon="inline-start" />
                    {t("Reveal in files")}
                  </Button>
                </DisabledHint>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  if (view === "opening") return <LazyViewFallback label={t("Opening session…")} />

  return <MissionControlView navigation={navigation} showProjectHistory />
}

export function DesktopWorkspace({
  navigation,
  sessionView,
  project,
  chrome,
  onPanelBridgeChange,
}: DesktopAppShellProps & {
  onPanelBridgeChange?: (bridge: DesktopPanelBridge) => void
}) {
  const { t } = useTranslation()
  const can = useCan()
  const [simple] = useSimpleView()
  useSyncNewYearDocument()
  const railViews = useMainViews().filter((view) => view.inRail)
  const { state, config } = useAppContext()
  const { sessionSource } = useSessionControls()
  const sessionId = useOpenSession((open) => open?.sessionId ?? null)
  const openCrew = useOpenSessionCrew(sessionId)
  const [pluginsOpen, setPluginsOpen] = useState(() => new URLSearchParams(window.location.search).get("pluginSafeMode") === "1")
  const [pluginSettingsId, setPluginSettingsId] = useState<string>()
  const [expandedPanelId, setExpandedPanelId] = useState<string | null>(null)
  const [promptSlot, setPromptSlot] = useState<HTMLElement | null>(null)
  const openPluginSettings = useCallback((pluginId: string) => { setPluginSettingsId(pluginId); setPluginsOpen(true) }, [])
  const runtimePlugins = useRuntimePlugins(can("configWrite"))
  const workspacePanels = useRuntimeWorkspacePanels({ ...runtimePlugins, projectPath: project.currentCwd ?? null, openSettings: openPluginSettings })
  const extensionView = useMainView(state.mainView === "extension" ? state.extensionViewId : null)

  function composePrompt(text: string): void {
    const current = sessionView.chatInputRef.current?.getText().trimEnd() ?? ""
    sessionView.chatInputRef.current?.setText(current ? `${current}\n\n${text}\n` : `${text}\n`)
    sessionView.chatInputRef.current?.focus()
  }

  function addProjectContext(value: ProjectPromptContext): void {
    const item = projectContextItem(value)
    if (!item) {
      composePrompt(`@${value.path}`)
      return
    }
    sessionView.chatInputRef.current?.addContext(item)
    sessionView.chatInputRef.current?.focus()
  }

  function addComposerContext(item: ComposerContextItem, attachments?: ComposerAttachment[]): string | null {
    const input = sessionView.chatInputRef.current
    if (!input) return t("Open a session or start a new one to add context")
    const refusal = input.addContext(item, attachments)
    input.focus()
    return refusal
  }

  const view = resolveDesktopMainView({
    mainView: state.mainView,
    hasSession: sessionId !== null,
    pendingDirName: state.pendingDirName,
    openingFromUrl: sessionView.openingFromUrl,
    extensionViewAvailable: extensionView !== null,
  })

  const isHome = view === "mission" || (view === "dashboard" && !state.dashboardProject)
  const sidebarRendered = navigation.panels.showSidebar && state.mainView !== "config" && !isHome

  const panelContext: WorkspacePanelContext = {
    sessionId,
    sessionAddress: sessionSource ? { dirName: sessionSource.dirName, fileName: sessionSource.fileName } : null,
    sessionChangeKey: state.sessionChangeKey,
    projectPath: project.currentCwd ?? project.projectFilesRoot ?? null,
    hasFileChanges: project.hasFileChanges,
    fileChangesCount: project.fileChangesCount,
    canAccessHostFiles: can("hostFiles"),
    canUseBrowser: can("browser"),
    supportsWorktrees: project.supportsWorktrees,
    openSession: navigation.handlers.handleLoadSessionScrollAware,
    composePrompt,
    addFileContext: (value) => {
      const item = projectContextItem(value)
      return item ? addComposerContext(item) : t("The reference has no text to add")
    },
    crew: openCrew,
  }
  const visiblePanels = availableWorkspacePanels(workspacePanels, panelContext)
    .filter((panel) => !simple || !DETAIL_PANELS.has(panel.id))
  const homePanelContext: WorkspacePanelContext = {
    ...panelContext,
    sessionId: null,
    sessionAddress: null,
    projectPath: null,
    hasFileChanges: false,
    fileChangesCount: 0,
    supportsWorktrees: false,
    crew: null,
  }
  const homePanels = availableWorkspacePanels(workspacePanels, homePanelContext)
    .filter((panel) => !simple || !DETAIL_PANELS.has(panel.id))
  const displayedPanels = isHome ? homePanels : visiblePanels

  const [homePanelId, setHomePanelId] = useState<string | null>(null)
  const prevHomeRef = useRef(isHome)
  useEffect(() => {
    if (!isHome || (isHome && !prevHomeRef.current)) {
      setHomePanelId(null)
    }
    prevHomeRef.current = isHome
  }, [isHome])

  const activePanel = isHome
    ? (homePanelId ? resolvePluginPanelPreference(homePanelId, homePanels) : null)
    : state.mainView === "sessions"
      ? resolvePluginPanelPreference(navigation.panels.activeWorkspacePanel, visiblePanels)
      : null
  const activeRightPanelId = isHome
    ? activePanel?.id ?? null
    : state.mainView === "sessions"
      ? project.showPreview ? "development-preview" : activePanel?.id ?? null
      : null
  const panelExpanded = activeRightPanelId !== null && expandedPanelId === activeRightPanelId
  const previewExpanded = project.showPreview && panelExpanded
  useEffect(() => { setExpandedPanelId(null) }, [activeRightPanelId])
  const togglePanelExpanded = () => setExpandedPanelId(panelExpanded ? null : activeRightPanelId)

  const lastVisiblePanelRef = useRef<string | null>(activePanel?.id ?? null)
  if (activePanel) lastVisiblePanelRef.current = activePanel.id

  const closeGuardsRef = useRef(new Map<string, PanelCloseGuard>())
  const registerCloseGuard = useCallback((panelId: string, guard: PanelCloseGuard | null) => {
    if (guard) closeGuardsRef.current.set(panelId, guard)
    else closeGuardsRef.current.delete(panelId)
  }, [])

  const worktreeDirName = sessionSource?.dirName
    ?? state.pendingDirName
    ?? state.dashboardProject
    ?? null

  const guardedCloseActivePanel = useCallback(() => {
    const proceed = () => {
      if (isHome) setHomePanelId(null)
      else navigation.panels.closeWorkspacePanel()
    }
    const guard = activePanel ? closeGuardsRef.current.get(activePanel.id) : undefined
    if (guard) guard(proceed)
    else proceed()
  }, [activePanel, isHome, navigation.panels])

  const toggleWorkspacePanel = useCallback((panelId: string): void => {
    if (!displayedPanels.some((panel) => panel.id === panelId)) return
    if (activePanel?.id === panelId) {
      guardedCloseActivePanel()
      return
    }
    if (project.showPreview) project.onCloseRightWorkspace()
    if (isHome) {
      setHomePanelId(panelId)
      return
    }
    if (state.mainView === "sessions") navigation.panels.toggleWorkspacePanel(panelId)
    else navigation.panels.openWorkspacePanel(panelId)
  }, [displayedPanels, activePanel, guardedCloseActivePanel, project, isHome, state.mainView, navigation.panels])

  const selectWorkspacePanel = useCallback((panelId: string): void => {
    if (!displayedPanels.some((panel) => panel.id === panelId)) return
    if (project.showPreview) project.onCloseRightWorkspace()
    if (isHome) {
      setHomePanelId(panelId)
      return
    }
    navigation.panels.openWorkspacePanel(panelId)
  }, [displayedPanels, project, isHome, navigation.panels])

  const toggleLastWorkspacePanel = useCallback((): void => {
    if (project.showPreview) {
      project.onCloseRightWorkspace()
      return
    }
    if (activePanel !== null) {
      guardedCloseActivePanel()
      return
    }
    const candidates = [
      lastVisiblePanelRef.current,
      BUILT_IN_WORKSPACE_PANEL_IDS.fileChanges,
      BUILT_IN_WORKSPACE_PANEL_IDS.projectFiles,
      BUILT_IN_WORKSPACE_PANEL_IDS.turns,
      BUILT_IN_WORKSPACE_PANEL_IDS.library,
      displayedPanels[0]?.id ?? null,
    ]
    const target = candidates.find((id): id is string =>
      Boolean(id && displayedPanels.some((panel) => panel.id === id)),
    )
    if (!target) return
    if (isHome) setHomePanelId(target)
    else navigation.panels.openWorkspacePanel(target)
  }, [project, activePanel, guardedCloseActivePanel, displayedPanels, isHome, navigation.panels])

  const togglePanelRef = useRef(toggleWorkspacePanel)
  const toggleLastPanelRef = useRef(toggleLastWorkspacePanel)
  togglePanelRef.current = toggleWorkspacePanel
  toggleLastPanelRef.current = toggleLastWorkspacePanel
  const stableTogglePanel = useCallback((panelId: string) => togglePanelRef.current(panelId), [])
  const stableToggleLastPanel = useCallback(() => toggleLastPanelRef.current(), [])

  const bridgeSignature = `${activePanel?.id ?? ""}|${displayedPanels.map((panel) => `${panel.id}:${panel.title}:${panel.order ?? 100}`).join(",")}`
  const lastBridgeSignatureRef = useRef<string | null>(null)
  const panelBridgeRef = chrome.panelBridgeRef
  useEffect(() => {
    const bridge: DesktopPanelBridge = {
      panels: displayedPanels,
      activePanelId: activePanel?.id ?? null,
      togglePanel: stableTogglePanel,
      toggleLastPanel: stableToggleLastPanel,
    }
    if (panelBridgeRef) panelBridgeRef.current = bridge
    if (onPanelBridgeChange && lastBridgeSignatureRef.current !== bridgeSignature) {
      lastBridgeSignatureRef.current = bridgeSignature
      onPanelBridgeChange(bridge)
    }
  }, [panelBridgeRef, onPanelBridgeChange, bridgeSignature, displayedPanels, activePanel, stableTogglePanel, stableToggleLastPanel])

  useEffect(() => () => {
    if (panelBridgeRef) panelBridgeRef.current = null
  }, [panelBridgeRef])

  function revealViewPanel(): void {
    selectWorkspacePanel(BUILT_IN_WORKSPACE_PANEL_IDS.library)
  }

  function revealStatusPanel(): void {
    selectWorkspacePanel(BUILT_IN_WORKSPACE_PANEL_IDS.status)
  }

  function openWorktreeSession(session: WorktreeSessionRef): void {
    navigation.actions.handleDashboardSelect(session.dirName, `${session.sessionId}.jsonl`)
    navigation.panels.closeWorkspacePanel()
  }

  const sessionHeader = (
    <SessionHeader
      creatingSession={navigation.creatingSession}
      onNewSession={navigation.onStartNewSession}
      onDuplicateSession={navigation.handlers.handleDuplicateSession}
      onOpenTerminal={project.onOpenTerminal}
      onBackToMain={sessionView.onBackToMain}
      onShowWorkflows={sessionView.onShowWorkflows}
      workflowCount={sessionView.workflowCount}
      promptSlotRef={setPromptSlot}
      showSession={view === "session"}
    />
  )

  return (
    <RuntimePluginContributions runtime={runtimePlugins} workspacePath={project.currentCwd ?? null}>
    <ViewPanelProvider shown={activePanel?.id === BUILT_IN_WORKSPACE_PANEL_IDS.library} onReveal={revealViewPanel}>
    <StatusPanelProvider openSessionId={sessionId} onReveal={revealStatusPanel}>
    <WorkspaceActivityBar
      sidebarControl={!isHome && view !== "config" && !panelExpanded && (
        <HeaderIconButton
          icon={sidebarRendered ? PanelLeftClose : PanelLeftOpen}
          label={sidebarRendered
            ? t("Hide sidebar ({0})", { "0": shortcutLabel("toggleSidebar") })
            : t("Show sidebar ({0})", { "0": shortcutLabel("toggleSidebar") })}
          onClick={navigation.panels.handleToggleSidebar}
          size="default"
          tooltipSide="bottom"
          className="electron-no-drag shrink-0 text-muted-foreground hover:text-foreground"
        />
      )}
      sessionHeader={sessionHeader}
      panels={view === "config" || view === "extension" ? [] : displayedPanels}
      context={isHome ? homePanelContext : panelContext}
      activePanelId={activePanel?.id ?? null}
      onTogglePanel={toggleWorkspacePanel}
      actions={[
        {
          id: "mission-control",
          title: "Mission Control",
          label: "Home",
          icon: House,
          active: isHome,
          onSelect: navigation.panels.handleToggleMission,
        },
        ...railViews.map((view) => {
          const active = view.id === extensionView?.id
          return {
            id: `main-view-${view.id}`,
            title: view.label,
            icon: view.icon,
            active,
            onSelect: active ? navigation.panels.closeMainView : () => navigation.panels.openMainView(view.id),
          }
        }),
      ]}
      footer={(
        <AppDock
          killing={chrome.killing}
          onKillAll={chrome.onKillAll}
          onOpenSettings={config.openConfigDialog}
          onOpenCommandPalette={chrome.onOpenCommandPalette}
          onOpenKeyboardShortcuts={() => chrome.onKeyboardShortcutsOpenChange(true)}
          onOpenPlugins={() => setPluginsOpen(true)}
          onOpenAgentFiles={navigation.panels.handleToggleConfig}
          onToggleTerminal={can("terminal") ? project.onToggleIntegratedTerminal : undefined}
          terminalShortcut={shortcutLabel("integratedTerminal")}
          onLogout={chrome.onLogout}
          onOpenMainView={navigation.panels.openMainView}
        />
      )}
    />
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      {sidebarRendered && (
        <div
          data-festive-sidebar=""
          className={cn("view-transition-sidebar panel-enter relative w-80 shrink-0 border-r bg-sidebar text-sidebar-foreground", panelExpanded && "hidden")}
        >
          <PrimarySessionBrowser navigation={navigation} />
        </div>
      )}

      <div className={cn("flex min-h-0 min-w-0 flex-1", previewExpanded && "invisible")} inert={previewExpanded}>
      <DesktopWorkspacePanels
        panels={displayedPanels}
        context={isHome ? homePanelContext : panelContext}
        activePanel={activePanel ?? null}
        expanded={panelExpanded && !project.showPreview}
        onSelectPanel={selectWorkspacePanel}
        onToggleExpanded={activePanel && !project.showPreview ? togglePanelExpanded : undefined}
        registerCloseGuard={registerCloseGuard}
        services={{
          projectFilesRoot: project.projectFilesRoot ?? project.currentCwd ?? null,
          projectFilesRequest: project.projectFilesRequest,
          projectFilesNavigationRef: project.projectFilesNavigationRef,
          backgroundAgents: project.backgroundAgents,
          searchInputRef: sessionView.searchInputRef,
          addProjectContext,
          addComposerContext,
          jumpToTurn: navigation.actions.handleJumpToTurn,
          revealConversation: () => setExpandedPanelId(null),
          toggleServer: project.processPanel.handleToggleServer,
          serversChanged: project.processPanel.handleServersChanged,
          loadSession: navigation.handlers.handleLoadSessionScrollAware,
          worktrees: project.worktrees,
          worktreeDirName,
          openWorktreeSession,
        }}
        onClosePanel={guardedCloseActivePanel}
      >
        <main
          data-festive-workspace=""
          className="app-view-transition relative flex size-full min-w-0 flex-col overflow-hidden"
        >
          {view !== "config" && view !== "extension" && <NewYearChatBackdrop />}
          <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col">
            <StickyPromptSlot.Provider value={promptSlot}>
              <DesktopMainView
                navigation={navigation}
                sessionView={sessionView}
                project={project}
                view={view}
                extensionView={extensionView}
              />
            </StickyPromptSlot.Provider>
          </div>
        </main>
      </DesktopWorkspacePanels>
      </div>

      {project.showPreview && project.currentCwd && (
        <Suspense fallback={null}>
          <PreviewPanel cwd={project.currentCwd} onClose={project.onCloseRightWorkspace} expanded={previewExpanded} onToggleExpanded={togglePanelExpanded} />
        </Suspense>
      )}

      {pluginsOpen && can("configWrite") && <Suspense fallback={null}>
        <PluginsDialog client={runtimePlugins.client} state={runtimePlugins} currentPath={project.currentCwd ?? null} initialPluginId={pluginSettingsId} onClose={() => { setPluginsOpen(false); setPluginSettingsId(undefined) }} />
      </Suspense>}

    </div>
    </StatusPanelProvider>
    </ViewPanelProvider>
    </RuntimePluginContributions>
  )
}
