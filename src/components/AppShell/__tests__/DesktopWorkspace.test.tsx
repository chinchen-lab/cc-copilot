import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Users } from "lucide-react"
import { DesktopWorkspace } from "../DesktopWorkspace"
import type { DesktopAppShellProps, DesktopPanelBridge } from "../desktopTypes"
import type { ParsedSession } from "../../../../shared/session/types"
import type { useAppContext } from "@/contexts/AppContext"
import type { SessionControls } from "@/contexts/SessionContext"
import type { EditionMainView } from "@/edition/contract"
import { __installEditionUiForTest, __resetEditionUiForTest } from "@/edition/registry"
import type { MainView } from "@/hooks/useSessionState"
import { NEW_YEAR_THEME_STORAGE_KEY } from "@/lib/newYearTheme"
import { showSession } from "@/__tests__/sessionContextMock"
import { emptyTurn } from "@/__tests__/fixtures"

const contextMocks = vi.hoisted(() => ({
  useAppContext: vi.fn(),
  useSessionContext: vi.fn(),
  useOpenSessionCrew: vi.fn(),
}))

vi.mock("@/hooks/useOpenSessionCrew", () => ({ useOpenSessionCrew: contextMocks.useOpenSessionCrew }))

vi.mock("@/contexts/AppContext", () => ({
  useAppContext: contextMocks.useAppContext,
}))

vi.mock("@/contexts/SessionContext", async () => (await import("@/__tests__/sessionContextMock")).withSessionHooks({
  useSessionContext: contextMocks.useSessionContext,
}))

vi.mock("@/components/session-browser", () => ({
  SessionBrowser: ({ activeSessionKey }: { activeSessionKey: string | null }) => (
    <div data-testid="session-browser">
      {activeSessionKey ?? "no-session"}
    </div>
  ),
}))

vi.mock("@/components/SessionHeader", () => ({
  SessionHeader: ({ showSession }: { showSession?: boolean }) => (
    <div data-testid="session-header">{showSession === false ? "session-hidden" : "session-shown"}</div>
  ),
}))

vi.mock("@/components/AppDock", () => ({
  AppDock: ({ onOpenAgentFiles, onToggleTerminal }: { onOpenAgentFiles: () => void; onToggleTerminal?: () => void }) => (
    <div data-testid="app-dock">
      <button onClick={onOpenAgentFiles}>Dock agent files</button>
      {onToggleTerminal && <button onClick={onToggleTerminal}>Dock terminal</button>}
    </div>
  ),
}))

vi.mock("@/components/Dashboard", () => ({
  Dashboard: () => <div data-testid="dashboard" />,
}))

vi.mock("@/components/ChatArea", () => ({
  ChatArea: () => <div data-testid="chat-area" />,
}))

vi.mock("@/components/StatsPanel", () => ({
  StatsPanel: () => <div data-testid="stats-panel" />,
}))

vi.mock("@/components/home/MissionHome", () => ({
  MissionHome: () => <div data-testid="mission-control" />,
}))

vi.mock("@/components/WorktreePanel", () => ({
  WorktreePanel: () => <div data-testid="worktrees-panel" />,
}))

vi.mock("@/components/FileChangesPanel", () => ({
  FileChangesPanel: () => <div data-testid="file-changes" />,
}))

vi.mock("@/components/TodoProgressPanel", () => ({
  TodoProgressPanel: () => <div data-testid="todo-progress" />,
}))

vi.mock("@/components/ui/resizable", () => ({
  ResizablePanelGroup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ResizablePanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ResizableHandle: () => <div data-testid="resize-handle" />,
}))

vi.mock("@/components/ConfigBrowser", () => ({
  ConfigBrowser: ({ projectPath }: { projectPath: string | null }) => (
    <div data-testid="config-browser">{projectPath ?? "no-project"}</div>
  ),
}))

vi.mock("@/components/PreviewPanel", () => ({
  PreviewPanel: ({ cwd }: { cwd: string }) => <div data-testid="preview-panel">{cwd}</div>,
}))

vi.mock("@/components/ProjectFilesPanel", () => ({
  ProjectFilesPanel: ({ cwd }: { cwd: string }) => <div data-testid="project-files-panel">{cwd}</div>,
}))

function makeSession(overrides: Partial<ParsedSession> = {}): ParsedSession {
  return {
    sessionId: "session-1",
    version: "1.0",
    gitBranch: "",
    cwd: "/workspace/current",
    slug: "test",
    name: "",
    model: "",
    turns: [],
    stats: {
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCacheCreationTokens: 0,
      totalCacheReadTokens: 0,
      toolCallCounts: {},
      errorCount: 0,
      totalDurationMs: 0,
      turnCount: 0,
    },
    rawMessages: [],
    ...overrides,
  }
}

function setContexts({
  mainView = "sessions",
  extensionViewId = null,
  pendingDirName = null,
  pendingCwd = null,
  session = null,
  historyPaging,
  searchQuery = "",
  sessionChangeKey = 1,
  dispatch = vi.fn(),
}: {
  mainView?: MainView
  extensionViewId?: string | null
  pendingDirName?: string | null
  pendingCwd?: string | null
  session?: ParsedSession | null
  historyPaging?: SessionControls["historyPaging"]
  searchQuery?: string
  sessionChangeKey?: number
  dispatch?: ReturnType<typeof vi.fn>
} = {}): void {
  contextMocks.useAppContext.mockReturnValue({
    state: {
      session: null,
      sessionSource: null,
      pendingDirName,
      pendingCwd,
      searchQuery,
      expandAll: false,
      sessionChangeKey,
      currentMemberName: null,
      loadingMember: null,
      mainView,
      extensionViewId,
      configFilePath: null,
      mobileTab: "sessions",
      dashboardProject: null,
    },
    config: { openConfigDialog: vi.fn() },
    dispatch,
  } as unknown as ReturnType<typeof useAppContext>)

  showSession(session)
  contextMocks.useSessionContext.mockReturnValue({
    sessionSource: session ? {
      dirName: "-workspace-current",
      fileName: "session-1.jsonl",
      watchOffset: 0, loadId: 1,
    } : null,
    historyPaging,
    isSubAgentView: false,
    actions: {
      handleOpenQuoteSource: vi.fn(async () => true),
      handleStopSession: vi.fn(async () => {}),
      handleToggleExpandAll: vi.fn(),
      handleLoadSession: vi.fn(),
    },
  } satisfies Partial<SessionControls>)
}

function makeProps(
  overrides: Partial<DesktopAppShellProps> = {},
): DesktopAppShellProps {
  return {
    navigation: {
      panels: {
        showSidebar: true,
        activeWorkspacePanel: null,
        showProjectSwitcher: false,
        showThemeSelector: false,
        handleToggleSidebar: vi.fn(),
        toggleWorkspacePanel: vi.fn(),
        openWorkspacePanel: vi.fn(),
        closeWorkspacePanel: vi.fn(),
        handleToggleConfig: vi.fn(),
        handleToggleMission: vi.fn(),
        openMainView: vi.fn(),
        closeMainView: vi.fn(),
        handleOpenProjectSwitcher: vi.fn(),
        handleCloseProjectSwitcher: vi.fn(),
        handleToggleThemeSelector: vi.fn(),
        handleCloseThemeSelector: vi.fn(),
      },
      actions: {
        handleDashboardSelect: vi.fn(),
        handleGoHome: vi.fn(),
        handleJumpToTurn: vi.fn(),
      },
      handlers: {
        handleDuplicateSessionByPath: vi.fn(),
        handleDuplicateSession: vi.fn(),
        handleDeleteSession: vi.fn(),
        handleLoadSessionScrollAware: vi.fn(),
      },
      creatingSession: false,
      pendingSession: null,
      onStartNewSession: vi.fn(),
      onStartNewSessionWith: vi.fn(),
      newSessionModel: { selectedModel: "", onModelChange: vi.fn(), selectedEffort: "", onEffortChange: vi.fn() },
      onStartNewFolder: vi.fn(),
      onStartInStartFolder: vi.fn(),
      onSelectProject: vi.fn(),
      onOpenPaletteProject: vi.fn(),
      liveSessionsRefreshRef: { current: null },
      onPrefetchSession: vi.fn(),
    },
    sessionView: {
      searchInputRef: { current: null },
      chatInputRef: { current: null },
      teamMembersBar: null,
      activeComposer: <div data-testid="active-composer" />,
      pendingComposer: <div data-testid="pending-composer" />,
      pendingTurns: [],
      openingFromUrl: false,
      todoProgress: null,
      todosExpanded: false,
      onTodosExpandedChange: vi.fn(),
      hasMoreTurns: false,
      isLoadingOlderTurns: false,
      onLoadMoreTurns: vi.fn(),
      onBackToMain: vi.fn(),
      onShowWorkflows: vi.fn(),
      workflowCount: 0,
    },
    project: {
      processPanel: {
        addProcess: vi.fn(),
        handleServersChanged: vi.fn(),
        handleToggleServer: vi.fn(),
      },
      worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
      backgroundAgents: [],
      supportsWorktrees: true,
      hasFileChanges: false,
      currentCwd: undefined,
      showPreview: false,
      showProjectFiles: false,
      projectFilesRoot: undefined,
      projectFilesRequest: null,
      projectFilesNavigationRef: { current: null },
      launchTerminalRequest: 0,
      pendingProject: { path: null, dirName: null },
      onOpenTerminal: vi.fn(),
      onToggleIntegratedTerminal: vi.fn(),
      onTogglePreview: vi.fn(),
      onToggleProjectFiles: vi.fn(),
      onCloseRightWorkspace: vi.fn(),
    },
    chrome: {
      backgroundServers: null,
      processPanel: null,
      workflowsPanel: null,
      undoDialog: null,
      branchModal: null,
      killing: false,
      onKillAll: vi.fn(),
      onLogout: vi.fn(),
      commandPaletteOpen: false,
      onCommandPaletteOpenChange: vi.fn(),
      onOpenCommandPalette: vi.fn(),
      onFocusComposer: vi.fn(),
      onExpandAll: vi.fn(),
      onExpandToolPayloads: vi.fn(),
      onCollapseAll: vi.fn(),
      keyboardShortcutsOpen: false,
      onKeyboardShortcutsOpenChange: vi.fn(),
    },
    ...overrides,
  }
}

describe("DesktopWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    contextMocks.useOpenSessionCrew.mockReturnValue(null)
  })

  it("renders the fresh SessionContext session when AppContext intentionally omits it", () => {
    setContexts({ session: makeSession() })

    render(<DesktopWorkspace {...makeProps()} />)

    expect(screen.getByTestId("session-browser")).toHaveTextContent("session-1")
    expect(screen.getByTestId("chat-area")).toBeInTheDocument()
    expect(screen.getByTestId("active-composer")).toBeInTheDocument()
  })

  it("gives config precedence and resolves the fresh session cwd", async () => {
    setContexts({ mainView: "config", session: makeSession({ cwd: "/fresh/session" }) })

    render(<DesktopWorkspace {...makeProps()} />)

    expect(await screen.findByTestId("config-browser")).toHaveTextContent("/fresh/session")
    expect(screen.queryByTestId("chat-area")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Home" })).toHaveAttribute("aria-pressed", "false")
  })

  it("opens agent files from the dock", () => {
    setContexts({ session: makeSession() })
    const props = makeProps()

    render(<DesktopWorkspace {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Dock agent files" }))

    expect(props.navigation.panels.handleToggleConfig).toHaveBeenCalledOnce()
  })

  describe("an edition main view", () => {
    function reportsView(available: boolean): EditionMainView {
      return {
        id: "reports",
        label: "Reports",
        icon: Users,
        keywords: "reports",
        isAvailable: () => available,
        Component: ({ onClose }) => <button onClick={onClose}>Close Reports</button>,
      }
    }

    afterEach(() => __resetEditionUiForTest())

    it("replaces the open session while the caller may open it", () => {
      __installEditionUiForTest({ mainViews: [reportsView(true)] })
      setContexts({ mainView: "extension", extensionViewId: "reports", session: makeSession() })
      const props = makeProps()

      render(<DesktopWorkspace {...props} />)

      screen.getByRole("button", { name: "Close Reports" }).click()
      expect(props.navigation.panels.closeMainView).toHaveBeenCalledOnce()
      expect(screen.queryByTestId("chat-area")).not.toBeInTheDocument()
    })

    it("falls through to the dashboard once the caller may not open it", async () => {
      __installEditionUiForTest({ mainViews: [reportsView(false)] })
      setContexts({ mainView: "extension", extensionViewId: "reports" })

      render(<DesktopWorkspace {...makeProps()} />)

      expect(await screen.findByTestId("mission-control")).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Close Reports" })).not.toBeInTheDocument()
    })

    it("falls through to the dashboard when no edition registered it", async () => {
      setContexts({ mainView: "extension", extensionViewId: "reports" })

      render(<DesktopWorkspace {...makeProps()} />)

      expect(await screen.findByTestId("mission-control")).toBeInTheDocument()
    })
  })

  it("renders pending turns and the pending composer before the dashboard", () => {
    setContexts({ pendingDirName: "-workspace-pending", pendingCwd: "/workspace/pending" })
    const props = makeProps()
    props.sessionView.pendingTurns = [<div key="turn" data-testid="pending-turn" />]

    render(<DesktopWorkspace {...props} />)

    expect(screen.getByTestId("pending-turn")).toBeInTheDocument()
    expect(screen.getByTestId("pending-composer")).toBeInTheDocument()
    expect(screen.queryByTestId("dashboard")).not.toBeInTheDocument()
  })

  it("renders Mission Control for the empty home state and folds the sidebar away", async () => {
    setContexts()

    render(<DesktopWorkspace {...makeProps()} />)

    expect(await screen.findByTestId("mission-control")).toBeInTheDocument()
    expect(screen.queryByTestId("session-browser")).not.toBeInTheDocument()
  })

  it("places the session header and sidebar toggle in the single top header row", () => {
    setContexts({ session: makeSession() })
    const props = makeProps()

    render(<DesktopWorkspace {...props} />)

    expect(screen.getByTestId("session-header")).toHaveTextContent("session-shown")
    const hide = screen.getByRole("button", { name: /Hide sidebar/ })
    fireEvent.click(hide)
    expect(props.navigation.panels.handleToggleSidebar).toHaveBeenCalledOnce()
  })

  it("shows a Show sidebar toggle when the sidebar is hidden in a session", () => {
    setContexts({ session: makeSession() })
    const props = makeProps()
    props.navigation.panels.showSidebar = false

    render(<DesktopWorkspace {...props} />)

    expect(screen.getByRole("button", { name: /Show sidebar/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Hide sidebar/ })).not.toBeInTheDocument()
  })

  it("removes the permanent session rail when the sidebar is disabled", () => {
    setContexts()
    const props = makeProps()
    props.navigation.panels.showSidebar = false

    render(<DesktopWorkspace {...props} />)

    expect(screen.queryByTestId("session-browser")).not.toBeInTheDocument()
  })

  it("smart-surfaces File changes when dirty, keeps Project files in Tools, and switches via the side strip", async () => {
    const user = userEvent.setup()
    setContexts({ session: makeSession() })
    const props = makeProps()
    props.project.currentCwd = "/workspace/current"
    props.project.hasFileChanges = true
    props.project.fileChangesCount = 2
    props.navigation.panels.activeWorkspacePanel = "cogpit.file-changes"

    const { rerender } = render(<DesktopWorkspace {...props} />)

    expect(screen.queryByRole("button", { name: "Project files" })).toBeNull()
    expect(screen.getByRole("button", { name: "File changes", pressed: true })).toHaveTextContent("2")

    // The contextual side-panel strip allows one-click switching between tools and closing.
    fireEvent.click(screen.getByRole("tab", { name: "Project files" }))
    expect(props.navigation.panels.openWorkspacePanel).toHaveBeenCalledWith("cogpit.project-files")
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }))
    expect(props.navigation.panels.closeWorkspacePanel).toHaveBeenCalledOnce()

    await user.click(screen.getByRole("button", { name: "Tools" }))
    expect(await screen.findByRole("menuitem", { name: /File changes/ })).toHaveAttribute("data-active", "true")
    expect(screen.getByRole("menuitem", { name: "Worktrees" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: /Session details/ })).toBeInTheDocument()
    await user.click(screen.getByRole("menuitem", { name: /Project files/ }))
    expect(props.navigation.panels.toggleWorkspacePanel).toHaveBeenCalledWith("cogpit.project-files")
    expect(screen.getByTestId("file-changes")).toBeInTheDocument()
    expect(screen.queryByTestId("stats-panel")).not.toBeInTheDocument()

    props.navigation.panels.activeWorkspacePanel = "cogpit.session-info"
    rerender(<DesktopWorkspace {...props} />)

    expect(screen.queryByTestId("file-changes")).not.toBeInTheDocument()
    expect(screen.getByTestId("stats-panel")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Close Session details" })).toHaveAttribute("aria-pressed", "true")
  })

  it("loads earlier pages in the Turns panel and jumps to a selected turn", async () => {
    const user = userEvent.setup()
    const recent = emptyTurn({ id: "recent", userMessage: "Recent prompt" })
    const earlier = emptyTurn({ id: "earlier", userMessage: "Earlier prompt" })
    const historyPaging = {
      ready: true,
      hasMore: true,
      isLoadingOlder: false,
      loadFailed: false,
      historyBytes: { remaining: 500, loaded: 100 },
      loadMore: vi.fn(async () => 0),
      retry: vi.fn(),
    }
    const session = makeSession({ turns: [recent] })
    setContexts({ session, historyPaging })
    const props = makeProps()
    const view = render(<DesktopWorkspace {...props} />)

    await user.click(screen.getByRole("button", { name: "Tools" }))
    await user.click(await screen.findByRole("menuitem", { name: /Turns/ }))
    expect(props.navigation.panels.toggleWorkspacePanel).toHaveBeenCalledWith("cogpit.turns")
    expect(historyPaging.loadMore).not.toHaveBeenCalled()
    props.navigation.panels.activeWorkspacePanel = "cogpit.turns"
    view.rerender(<DesktopWorkspace {...props} />)
    expect(screen.getByText("Loading older turns…")).toBeInTheDocument()
    expect(historyPaging.loadMore).toHaveBeenCalledOnce()

    // A page can advance the cursor without adding any rows.
    historyPaging.historyBytes = { remaining: 200, loaded: 400 }
    view.rerender(<DesktopWorkspace {...props} />)
    expect(historyPaging.loadMore).toHaveBeenCalledTimes(2)

    historyPaging.loadFailed = true
    view.rerender(<DesktopWorkspace {...props} />)
    expect(historyPaging.loadMore).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    expect(historyPaging.retry).toHaveBeenCalledOnce()

    historyPaging.hasMore = false
    historyPaging.loadFailed = false
    const dispatch = vi.fn()
    setContexts({ session: { ...session, turns: [earlier, recent] }, historyPaging, searchQuery: "Recent prompt", sessionChangeKey: 2, dispatch })
    view.rerender(<DesktopWorkspace {...props} />)
    const panel = screen.getByRole("complementary", { name: "Turns" })
    expect(within(panel).queryByText("Loading older turns…")).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole("button", { name: /Earlier prompt/ }))
    expect(dispatch).toHaveBeenNthCalledWith(1, { type: "SET_SEARCH_QUERY", value: "" })
    expect(dispatch).toHaveBeenNthCalledWith(2, { type: "JUMP_TO_TURN", key: "earlier", sessionChangeKey: 2 })
  })

  it("keeps Home as the top action in the header bar and opens session-independent tools beside Mission Control", async () => {
    const user = userEvent.setup()
    setContexts({ mainView: "mission", session: makeSession() })
    const props = makeProps()

    render(<DesktopWorkspace {...props} />)

    expect(await screen.findByTestId("mission-control")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Home" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "Browser" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Agent files" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Plugins" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Tools" }))
    expect(await screen.findByRole("menuitem", { name: "Library" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "Status" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "Scheduled tasks" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: /File changes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: /Turns/ })).not.toBeInTheDocument()

    // Opening Library on Mission Control renders it right beside Mission Control without leaving Home.
    await user.click(screen.getByRole("menuitem", { name: "Library" }))
    expect(props.navigation.panels.openWorkspacePanel).not.toHaveBeenCalled()
    expect(screen.getByTestId("mission-control")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Close Library" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("tab", { name: "Library", selected: true })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close panel" }))
    expect(screen.queryByRole("tab", { name: "Library" })).not.toBeInTheDocument()
    expect(screen.getByTestId("mission-control")).toBeInTheDocument()
  })

  it("syncs panelBridgeRef so shortcuts ignore unavailable panels and toggleLastPanel never gets stuck", () => {
    setContexts({ session: makeSession() })
    const panelBridgeRef = { current: null as DesktopPanelBridge | null }
    const props = makeProps()
    props.project.currentCwd = "/workspace/current"
    props.project.hasFileChanges = false
    // Persisted preference points to File changes, which is unavailable in this clean session.
    props.navigation.panels.activeWorkspacePanel = "cogpit.file-changes"
    props.chrome.panelBridgeRef = panelBridgeRef

    render(<DesktopWorkspace {...props} />)
    expect(panelBridgeRef.current?.activePanelId).toBeNull()

    // Crew shortcut in a solo session is a no-op (never closes panels or poisons state).
    panelBridgeRef.current?.togglePanel("cogpit.crew")
    expect(props.navigation.panels.toggleWorkspacePanel).not.toHaveBeenCalled()
    expect(props.navigation.panels.openWorkspacePanel).not.toHaveBeenCalled()

    // toggleLastPanel falls back cleanly to the first available panel (Project files) instead of oscillating.
    panelBridgeRef.current?.toggleLastPanel()
    expect(props.navigation.panels.openWorkspacePanel).toHaveBeenCalledWith("cogpit.project-files")
  })

  describe("the rail", () => {
    const view = (id: string, label: string, inRail: boolean): EditionMainView => ({
      id, label, icon: Users, keywords: id, inRail, isAvailable: () => true, Component: () => null,
    })
    const rail = () => screen.getByRole("complementary", { name: "Workspace panels" })

    afterEach(() => {
      __resetEditionUiForTest()
      localStorage.clear()
    })

    it("lists each edition view that asks for one in Tools, opening and closing it", async () => {
      const user = userEvent.setup()
      __installEditionUiForTest({ mainViews: [view("connections", "Connections", true), view("reports", "Reports", false)] })
      setContexts({ session: makeSession() })
      const props = makeProps()
      const { rerender } = render(<DesktopWorkspace {...props} />)
      await user.click(within(rail()).getByRole("button", { name: "Tools" }))
      expect(screen.queryByRole("menuitem", { name: "Reports" })).not.toBeInTheDocument()

      await user.click(await screen.findByRole("menuitem", { name: "Connections" }))
      expect(props.navigation.panels.openMainView).toHaveBeenCalledExactlyOnceWith("connections")

      setContexts({ mainView: "extension", extensionViewId: "connections" })
      rerender(<DesktopWorkspace {...props} navigation={{ ...props.navigation }} />)
      expect(within(rail()).getByRole("button", { name: "Close Connections" })).toBeInTheDocument()
      await user.click(within(rail()).getByRole("button", { name: "Tools" }))
      const open = await screen.findByRole("menuitem", { name: "Connections" })
      expect(open).toHaveAttribute("data-active", "true")
      await user.click(open)
      expect(props.navigation.panels.closeMainView).toHaveBeenCalledOnce()
    })

    it("hides detail panels from Tools in the simple view", async () => {
      const user = userEvent.setup()
      localStorage.setItem("cogpit:simple-view", "1")
      setContexts({ session: makeSession() })
      const props = makeProps()
      props.project.currentCwd = "/workspace/current"
      props.project.hasFileChanges = true
      // Open from before the simple view was turned on.
      props.navigation.panels.activeWorkspacePanel = "cogpit.worktrees"

      render(<DesktopWorkspace {...props} />)

      expect(within(rail()).getByRole("button", { name: "Home" })).toHaveTextContent("Home")
      await user.click(within(rail()).getByRole("button", { name: "Tools" }))
      expect(await screen.findByRole("menuitem", { name: /File changes/ })).toBeInTheDocument()
      for (const name of ["Worktrees", "Session details", "Scheduled tasks"]) {
        expect(screen.queryByRole("menuitem", { name })).not.toBeInTheDocument()
      }
      expect(screen.queryByTestId("worktrees-panel")).not.toBeInTheDocument()
    })
  })

  it("mounts the app dock in the rail's footer and wires the terminal toggle", () => {
    setContexts({ session: makeSession() })
    const props = makeProps()

    render(<DesktopWorkspace {...props} />)

    const rail = screen.getByRole("complementary", { name: "Workspace panels" })
    expect(within(rail).getByTestId("app-dock")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Dock terminal" }))
    expect(props.project.onToggleIntegratedTerminal).toHaveBeenCalledOnce()
  })

  it("expands a right panel across the workspace, preserves the session and restores the sidebar", async () => {
    setContexts({ session: makeSession() })
    const props = makeProps()
    props.navigation.panels.activeWorkspacePanel = "cogpit.file-changes"
    props.project.hasFileChanges = true
    const view = render(<DesktopWorkspace {...props} />)
    const chat = screen.getByTestId("chat-area")
    const sidebar = screen.getByTestId("session-browser").parentElement
    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }))
    expect(sidebar).toHaveClass("hidden")
    expect(screen.queryByRole("button", { name: /Hide sidebar|Show sidebar/ })).not.toBeInTheDocument()
    expect(chat.closest("[hidden]")).not.toBeNull()
    expect(screen.getByTestId("file-changes")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Restore panel size" }))
    expect(sidebar).not.toHaveClass("hidden")
    expect(screen.getByRole("button", { name: /Hide sidebar/ })).toBeInTheDocument()
    expect(chat.closest("[hidden]")).toBeNull()
    expect(screen.getByTestId("chat-area")).toBe(chat)

    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }))
    props.navigation.panels.activeWorkspacePanel = "cogpit.session-info"
    view.rerender(<DesktopWorkspace {...props} />)
    expect(screen.getByRole("button", { name: "Expand panel" })).toBeInTheDocument()
    expect(sidebar).not.toHaveClass("hidden")
    expect(screen.getByTestId("stats-panel")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }))
    setContexts({ mainView: "config", session: makeSession() })
    view.rerender(<DesktopWorkspace {...props} />)
    expect(await screen.findByTestId("config-browser")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Restore panel size" })).not.toBeInTheDocument()
    setContexts({ session: makeSession() })
    view.rerender(<DesktopWorkspace {...props} />)
    expect(screen.getByRole("button", { name: "Expand panel" })).toBeInTheDocument()
  })

  it("keeps the right panel collapsed when opening a session with a crew", () => {
    setContexts({ session: makeSession() })
    contextMocks.useOpenSessionCrew.mockReturnValue({ rootId: "session-1", size: 2, needsYou: 0, working: 1 })
    const props = makeProps()
    render(<DesktopWorkspace {...props} />)
    expect(props.navigation.panels.openWorkspacePanel).not.toHaveBeenCalled()
    expect(screen.queryByTestId("file-changes")).not.toBeInTheDocument()
    expect(screen.queryByTestId("stats-panel")).not.toBeInTheDocument()
  })

  it("opens worktrees inside the resizable workspace panel", async () => {
    const user = userEvent.setup()
    setContexts({ session: makeSession() })
    const props = makeProps()
    props.navigation.panels.activeWorkspacePanel = "cogpit.worktrees"

    render(<DesktopWorkspace {...props} />)

    await user.click(screen.getByRole("button", { name: "Tools" }))
    expect(await screen.findByRole("menuitem", { name: "Worktrees" })).toHaveAttribute("data-active", "true")
    expect(await screen.findByTestId("worktrees-panel")).toBeInTheDocument()
    expect(screen.getByTestId("resize-handle")).toBeInTheDocument()
  })

  it("applies the whole-app 2027 New Year festive theme across Dec 25 – Jan 10 and reverts instantaneously when toggled off", () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(2026, 11, 26, 23, 30, 0))
      setContexts({ session: makeSession() })
      const props = makeProps()
      const { rerender, unmount } = render(<DesktopWorkspace {...props} />)

      expect(document.documentElement.dataset.festive).toBe("new-year")
      expect(screen.getByRole("main")).toContainElement(screen.getByTestId("new-year-chat-decor"))

      // Home keeps the cohesive festive theme and backdrop
      setContexts({ mainView: "mission", session: null })
      rerender(<DesktopWorkspace {...props} />)
      expect(document.documentElement.dataset.festive).toBe("new-year")
      expect(screen.getByTestId("new-year-chat-decor")).toBeInTheDocument()

      // Config view omits corner backdrop while keeping root festive theme
      setContexts({ mainView: "config", session: makeSession() })
      rerender(<DesktopWorkspace {...props} />)
      expect(document.documentElement.dataset.festive).toBe("new-year")
      expect(screen.queryByTestId("new-year-chat-decor")).not.toBeInTheDocument()

      // Turning the preference off reverts the whole document immediately
      localStorage.setItem(NEW_YEAR_THEME_STORAGE_KEY, "0")
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: NEW_YEAR_THEME_STORAGE_KEY }))
      })
      expect(document.documentElement.dataset.festive).toBeUndefined()
      unmount()
    } finally {
      vi.useRealTimers()
    }
  })

})
