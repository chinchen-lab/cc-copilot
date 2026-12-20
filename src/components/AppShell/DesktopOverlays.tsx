import { lazy, useCallback, useEffect, useMemo, useState, Suspense } from "react"
import { AgentCheckHost, openAgentCheck } from "@/components/AgentCheck/AgentCheckHost"
import { FIND_IN_CONVERSATION_EVENT } from "@/components/ChatArea"
import type {
  CommandPaletteDevice,
  CommandPaletteExtraAction,
  CommandPalettePanelAction,
} from "@/components/CommandPalette"
import { DevicesDialog } from "@/components/DevicesDialog"
import { FolderBrowserHost } from "@/components/FolderBrowserHost"
import { availableWorkspacePanels } from "@/components/workspace-panels/WorkspaceActivityBar"
import {
  orderWorkspaceStripPanels,
  panelSearchKeywords,
  panelShortcutLabel,
} from "@/components/workspace-panels/workspacePanelMeta"
import { useAppContext } from "@/contexts/AppContext"
import { useOpenSession, useSessionControls } from "@/contexts/SessionContext"
import { useMainViews } from "@/edition/hooks"
import { useDevices } from "@/hooks/useDevices"
import { useCan } from "@/hooks/useCapability"
import { useOpenSessionCrew } from "@/hooks/useOpenSessionCrew"
import { useTranslation } from "@/hooks/useTranslation"
import { LOCAL_DEVICE_ID, switchDevice } from "@/lib/device"
import { dirNameToPath } from "@/lib/format"
import { isEditableTarget, matchesKeybinding } from "@/lib/keybindings"
import { agentKindForDirName, getResumeCommand } from "@/lib/agents"
import { useSimpleView } from "@/lib/simpleView"
import { copyToClipboard } from "@/lib/utils"
import type { RegisteredWorkspacePanel, WorkspacePanelContext } from "@/plugin-api"
import { BUILT_IN_WORKSPACE_PANEL_IDS } from "@/plugins/builtInPanelIds"
import { resolvePluginPanelPreference } from "@/plugins/panelAliases"
import { workspacePanels as builtInWorkspacePanels } from "@/plugins/registry"
import type { DesktopAppShellProps, DesktopPanelBridge } from "./desktopTypes"

const CommandPaletteHost = lazy(() => import("@/components/CommandPaletteHost").then((module) => ({ default: module.CommandPaletteHost })))
const ConfigDialog = lazy(() => import("@/components/ConfigDialog").then((module) => ({ default: module.ConfigDialog })))
const KeyboardShortcutsDialog = lazy(() => import("@/components/KeyboardShortcutsDialog").then((module) => ({ default: module.KeyboardShortcutsDialog })))
const ProjectSwitcherModal = lazy(() => import("@/components/ProjectSwitcherModal").then((module) => ({ default: module.ProjectSwitcherModal })))
const ThemeSelectorModal = lazy(() => import("@/components/ThemeSelectorModal").then((module) => ({ default: module.ThemeSelectorModal })))

type DesktopOverlaysProps = Pick<
  DesktopAppShellProps,
  "navigation" | "project" | "chrome"
> & {
  workspacePanels?: readonly RegisteredWorkspacePanel[]
  panelBridge?: DesktopPanelBridge | null
  hostedInShell?: boolean
}

const SIMPLE_VIEW_HIDDEN_PANELS: ReadonlySet<string> = new Set([
  BUILT_IN_WORKSPACE_PANEL_IDS.worktrees,
  BUILT_IN_WORKSPACE_PANEL_IDS.sessionInfo,
  BUILT_IN_WORKSPACE_PANEL_IDS.automations,
])

declare global {
  interface Window {
    /** Opens the shortcuts dialog; the desktop app's Help menu calls it. */
    __cogpitOpenKeyboardShortcuts?: () => void
  }
}

export function DesktopOverlays({
  navigation,
  project,
  chrome,
  workspacePanels,
  panelBridge,
  hostedInShell = false,
}: DesktopOverlaysProps) {
  const { t } = useTranslation()
  const can = useCan()
  const [simple] = useSimpleView()
  const { state, config, theme } = useAppContext()
  const { sessionSource } = useSessionControls()
  const sessionId = useOpenSession((open) => open?.sessionId ?? null)
  const sessionCwd = useOpenSession((open) => open?.cwd)
  const hasSession = sessionId !== null
  const openCrew = useOpenSessionCrew(hostedInShell || workspacePanels !== undefined || panelBridge ? null : sessionId)
  const { devices, activeDeviceId } = useDevices()
  const [devicesDialogMode, setDevicesDialogMode] = useState<null | "add" | "manage">(null)
  const canManageDevices = can("manageDevices")
  const mainViews = useMainViews()
  const openMainViewId = state.mainView === "extension" ? state.extensionViewId : null
  const pendingPath = state.pendingCwd
    ?? (state.pendingDirName ? dirNameToPath(state.pendingDirName) : null)
  const currentDirName = sessionSource?.dirName ?? state.pendingDirName ?? state.dashboardProject ?? null

  const onKeyboardShortcutsOpenChange = chrome.onKeyboardShortcutsOpenChange
  // Ways in besides ⌘K: "?" and the desktop app's Help menu.
  useEffect(() => {
    const open = () => onKeyboardShortcutsOpenChange(true)
    function handleKeyDown(event: KeyboardEvent) {
      if (!matchesKeybinding("keyboardShortcuts", event)) return
      if (isEditableTarget(document.activeElement)) return
      event.preventDefault()
      open()
    }
    window.addEventListener("keydown", handleKeyDown)
    window.__cogpitOpenKeyboardShortcuts = open
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      delete window.__cogpitOpenKeyboardShortcuts
    }
  }, [onKeyboardShortcutsOpenChange])

  // Slot 1 is always this machine, 2..9 follow registry order — the same
  // ordering the device-switch shortcuts use in DeviceRoot.
  const paletteDevices = useMemo<CommandPaletteDevice[]>(() => [
    {
      id: LOCAL_DEVICE_ID,
      name: "This machine",
      isLocal: true,
      isActive: activeDeviceId === LOCAL_DEVICE_ID,
    },
    ...devices.map((device) => ({
      id: device.id,
      name: device.name,
      isLocal: false,
      isActive: device.id === activeDeviceId,
    })),
  ], [devices, activeDeviceId])

  const { openMainView, closeMainView, toggleWorkspacePanel, activeWorkspacePanel } = navigation.panels
  const mainViewActions = useMemo<CommandPaletteExtraAction[]>(() => mainViews.map((view) => {
    const open = view.id === openMainViewId
    return {
      id: `main-view-${view.id}`,
      label: `${open ? "Close" : "Open"} ${view.label}`,
      keywords: view.keywords,
      icon: view.icon,
      onSelect: open ? closeMainView : () => openMainView(view.id),
    }
  }), [mainViews, openMainViewId, openMainView, closeMainView])

  const canHostFiles = can("hostFiles")
  const canBrowser = can("browser")
  const resolvedPanels = useMemo(() => {
    if (panelBridge) return panelBridge.panels
    if (workspacePanels !== undefined) return workspacePanels
    const fallbackContext: WorkspacePanelContext = {
      sessionId,
      sessionAddress: sessionSource ? { dirName: sessionSource.dirName, fileName: sessionSource.fileName } : null,
      sessionChangeKey: state.sessionChangeKey ?? 0,
      projectPath: project.currentCwd ?? project.projectFilesRoot ?? null,
      hasFileChanges: canHostFiles && project.hasFileChanges,
      fileChangesCount: project.fileChangesCount,
      canAccessHostFiles: canHostFiles,
      canUseBrowser: canBrowser,
      supportsWorktrees: project.supportsWorktrees,
      crew: openCrew,
    }
    return availableWorkspacePanels(builtInWorkspacePanels, fallbackContext)
      .filter((panel) => !simple || !SIMPLE_VIEW_HIDDEN_PANELS.has(panel.id))
  }, [
    panelBridge,
    workspacePanels,
    sessionId,
    sessionSource,
    state.sessionChangeKey,
    project.currentCwd,
    project.projectFilesRoot,
    project.hasFileChanges,
    project.fileChangesCount,
    project.supportsWorktrees,
    canHostFiles,
    canBrowser,
    openCrew,
    simple,
  ])

  const { showProjectFiles, showPreview, onCloseRightWorkspace, onToggleProjectFiles } = project
  const bridgeActivePanelId = panelBridge?.activePanelId
  const bridgeTogglePanel = panelBridge?.togglePanel
  const workspacePanelActions = useMemo<CommandPalettePanelAction[]>(() => {
    const activeResolved = panelBridge
      ? bridgeActivePanelId
      : state.mainView === "sessions"
        ? resolvePluginPanelPreference(activeWorkspacePanel, resolvedPanels)?.id ?? null
        : null
    return orderWorkspaceStripPanels(resolvedPanels).map((panel) => {
      const isProjectFiles = panel.id === BUILT_IN_WORKSPACE_PANEL_IDS.projectFiles
      const isOpen = panelBridge
        ? activeResolved === panel.id
        : isProjectFiles
          ? state.mainView === "sessions" && showProjectFiles
          : activeResolved === panel.id
      const translatedTitle = t(panel.title)
      return {
        id: `workspace-panel-${panel.id}`,
        label: isOpen
          ? t("Close {0}", { 0: translatedTitle })
          : t("Open {0}", { 0: translatedTitle }),
        keywords: `${panelSearchKeywords(panel)} ${translatedTitle}`,
        icon: panel.icon,
        shortcut: panelShortcutLabel(panel.id),
        onSelect: bridgeTogglePanel
          ? () => bridgeTogglePanel(panel.id)
          : isProjectFiles
            ? onToggleProjectFiles
            : () => {
                if (showPreview) onCloseRightWorkspace?.()
                toggleWorkspacePanel(panel.id)
              },
      }
    })
  }, [
    panelBridge,
    bridgeActivePanelId,
    bridgeTogglePanel,
    resolvedPanels,
    state.mainView,
    activeWorkspacePanel,
    showProjectFiles,
    showPreview,
    onCloseRightWorkspace,
    onToggleProjectFiles,
    toggleWorkspacePanel,
    t,
  ])

  const handleCopyResumeCommand = useCallback(() => {
    if (sessionId === null) return
    const agentKind = sessionSource?.agentKind ?? agentKindForDirName(sessionSource?.dirName ?? null)
    void copyToClipboard(getResumeCommand(agentKind, sessionId, sessionCwd))
  }, [sessionId, sessionCwd, sessionSource])

  const handleFindInConversation = useCallback(() => {
    window.dispatchEvent(new Event(FIND_IN_CONVERSATION_EVENT))
  }, [])

  return (
    <>
      {chrome.processPanel}
      {chrome.workflowsPanel}
      {chrome.undoDialog}
      {chrome.branchModal}

      <Suspense fallback={null}>
        <ConfigDialog
          open={config.showConfigDialog}
          currentPath={config.claudeDir ?? ""}
          onClose={config.handleCloseConfigDialog}
          onSaved={config.handleConfigSaved}
        />
      </Suspense>

      <Suspense fallback={null}>
        <ProjectSwitcherModal
          open={navigation.panels.showProjectSwitcher}
          onClose={navigation.panels.handleCloseProjectSwitcher}
          onNewSession={navigation.onStartNewSession}
          onNewFolder={navigation.onStartNewFolder}
          defaultAgentKind={config.defaultAgentKind}
          currentProjectDirName={sessionSource?.dirName ?? state.pendingDirName ?? null}
          currentProjectCwd={sessionCwd ?? state.pendingCwd ?? null}
        />
      </Suspense>

      <FolderBrowserHost
        onNewSession={navigation.onStartNewSession}
        onNewFolder={navigation.onStartNewFolder}
        defaultAgentKind={config.defaultAgentKind}
      />

      <Suspense fallback={null}>
        <ThemeSelectorModal
          open={navigation.panels.showThemeSelector}
          onClose={navigation.panels.handleCloseThemeSelector}
          currentTheme={theme.theme}
          onSelectTheme={theme.setTheme}
          onPreviewTheme={theme.setPreview}
        />
      </Suspense>

      <Suspense fallback={null}>
        <CommandPaletteHost
          open={chrome.commandPaletteOpen}
          onOpenChange={chrome.onCommandPaletteOpenChange}
          onGoHome={navigation.actions.handleGoHome}
          onNewSession={navigation.panels.handleOpenProjectSwitcher}
          onOpenProject={navigation.onOpenPaletteProject}
          onOpenSession={navigation.actions.handleDashboardSelect}
          onToggleSidebar={navigation.panels.handleToggleSidebar}
          onToggleStats={() => navigation.panels.toggleWorkspacePanel(
            BUILT_IN_WORKSPACE_PANEL_IDS.sessionInfo,
          )}
          onToggleFileChanges={() => navigation.panels.toggleWorkspacePanel(
            BUILT_IN_WORKSPACE_PANEL_IDS.fileChanges,
          )}
          onToggleWorktrees={() => navigation.panels.toggleWorkspacePanel(
            BUILT_IN_WORKSPACE_PANEL_IDS.worktrees,
          )}
          onToggleMissionControl={navigation.panels.handleToggleMission}
          extraActions={mainViewActions}
          workspacePanelActions={workspacePanelActions}
          onDuplicateSession={hasSession ? navigation.handlers.handleDuplicateSession : undefined}
          onCopyResumeCommand={hasSession ? handleCopyResumeCommand : undefined}
          onFindInConversation={hasSession ? handleFindInConversation : undefined}
          onKillAll={can("killAny") ? chrome.onKillAll : undefined}
          onOpenConfig={can("configWrite") ? navigation.panels.handleToggleConfig : undefined}
          onOpenSettings={config.openConfigDialog}
          onCheckAgents={openAgentCheck}
          onOpenKeyboardShortcuts={() => onKeyboardShortcutsOpenChange(true)}
          onTogglePreview={project.currentCwd ? project.onTogglePreview : undefined}
          onToggleProjectFiles={can("hostFiles") && project.currentCwd ? project.onToggleProjectFiles : undefined}
          onToggleBrowser={can("browser")
            ? () => navigation.panels.toggleWorkspacePanel(BUILT_IN_WORKSPACE_PANEL_IDS.browser)
            : undefined}
          onOpenTheme={navigation.panels.handleToggleThemeSelector}
          onOpenTerminal={project.onOpenTerminal}
          onOpenDevices={canManageDevices ? setDevicesDialogMode : undefined}
          onSwitchDevice={switchDevice}
          devices={paletteDevices}
          onFocusComposer={chrome.onFocusComposer}
          onExpandAll={chrome.onExpandAll}
          onExpandToolPayloads={chrome.onExpandToolPayloads}
          onCollapseAll={chrome.onCollapseAll}
          canFocusComposer={Boolean(hasSession || state.pendingDirName)}
          canOpenTerminal={can("terminal") && Boolean(
            sessionCwd
            ?? pendingPath
            ?? sessionSource?.dirName
            ?? state.pendingDirName
            ?? state.dashboardProject
          )}
          hasSession={hasSession}
          hasFileChanges={can("hostFiles") && project.hasFileChanges}
          supportsWorktrees={project.supportsWorktrees}
          showSidebar={navigation.panels.showSidebar}
          showStats={navigation.panels.activeWorkspacePanel === BUILT_IN_WORKSPACE_PANEL_IDS.sessionInfo}
          showProjectFiles={project.showProjectFiles}
          showBrowser={navigation.panels.activeWorkspacePanel === BUILT_IN_WORKSPACE_PANEL_IDS.browser}
          showFileChanges={navigation.panels.activeWorkspacePanel === BUILT_IN_WORKSPACE_PANEL_IDS.fileChanges}
          showWorktrees={navigation.panels.activeWorkspacePanel === BUILT_IN_WORKSPACE_PANEL_IDS.worktrees}
          showConfig={state.mainView === "config"}
          showMission={state.mainView === "mission"}
          currentProjectDirName={currentDirName}
          projectCwd={sessionCwd ?? pendingPath ?? null}
          onProcessStarted={project.processPanel.addProcess}
          launchTerminalRequest={project.launchTerminalRequest}
        />
      </Suspense>

      <AgentCheckHost />

      <Suspense fallback={null}>
        <KeyboardShortcutsDialog
          open={chrome.keyboardShortcutsOpen}
          onOpenChange={onKeyboardShortcutsOpenChange}
        />
      </Suspense>

      {canManageDevices && (
        <DevicesDialog
          open={devicesDialogMode !== null}
          initialMode={devicesDialogMode ?? "manage"}
          onClose={() => setDevicesDialogMode(null)}
        />
      )}

    </>
  )
}
