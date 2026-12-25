import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Circle } from "lucide-react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { setLanguage } from "@/lib/i18n/language"

afterEach(() => { cleanup(); setLanguage("en"); localStorage.clear() })
import {
  availableWorkspacePanels,
  WorkspaceActivityBar,
  WorkspacePanelHost,
} from "../WorkspaceActivityBar"
import { builtInWorkspacePlugin } from "../builtInWorkspacePlugin"
import { collectWorkspacePanels } from "@/plugin-api"
import { DesktopWorkspacePanels } from "../DesktopWorkspacePanels"
import { usePanelCloseGuard, type PanelCloseGuard } from "../PanelChromeContext"
import type {
  RegisteredWorkspacePanel,
  WorkspacePanelContext,
  WorkspacePanelProps,
} from "@/plugin-api"

const resizableMock = vi.hoisted(() => ({
  setLayout: vi.fn(),
}))

vi.mock("@/components/ui/resizable", () => ({
  ResizablePanelGroup: ({
    children,
    groupRef,
    disabled,
    onLayoutChanged,
  }: {
    children: ReactNode
    groupRef?: { current: { getLayout: () => Record<string, number>; setLayout: (layout: Record<string, number>) => void } | null }
    disabled?: boolean
    onLayoutChanged?: (layout: Record<string, number>) => void
  }) => {
    const prevDisabled = useRef(disabled)
    if (groupRef) {
      groupRef.current = {
        getLayout: () => ({ "workspace-main": 55, "workspace-panel": 45 }),
        setLayout: resizableMock.setLayout,
      }
    }
    useLayoutEffect(() => {
      if (prevDisabled.current && !disabled) {
        // Simulates react-resizable-panels emitting a clamped maxSize layout during un-expand.
        onLayoutChanged?.({ "workspace-main": 30, "workspace-panel": 70 })
      } else if (!disabled && prevDisabled.current === disabled) {
        onLayoutChanged?.({ "workspace-main": 55, "workspace-panel": 45 })
      }
      prevDisabled.current = disabled
    }, [disabled, onLayoutChanged])
    return <div>{children}</div>
  },
  ResizablePanel: ({ children, hidden }: { children: ReactNode; hidden?: boolean }) => <div hidden={hidden}>{children}</div>,
  ResizableHandle: () => <div />,
}))

const context: WorkspacePanelContext = {
  sessionId: null,
  sessionChangeKey: 0,
  projectPath: "/repo",
  hasFileChanges: false,
  canAccessHostFiles: true,
  canUseBrowser: true,
  supportsWorktrees: true,
}

function StatefulPanel(_props: WorkspacePanelProps) {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount((value) => value + 1)}>Count {count}</button>
}

function EmptyPanel(_props: WorkspacePanelProps) {
  return <div>Second panel body</div>
}

const panels: RegisteredWorkspacePanel[] = [
  {
    id: "test.first",
    pluginId: "test",
    localId: "first",
    title: "First panel",
    icon: Circle,
    component: StatefulPanel,
    keepAlive: true,
  },
  {
    id: "test.second",
    pluginId: "test",
    localId: "second",
    title: "Second panel",
    icon: Circle,
    component: EmptyPanel,
  },
]

describe("WorkspaceActivityBar", () => {
  it("translates header browser and Tools menu items", async () => {
    const user = userEvent.setup()
    setLanguage("zh-TW")
    render(
      <WorkspaceActivityBar
        panels={[{ ...panels[0], id: "cogpit.browser", title: "Browser" }]}
        context={context}
        activePanelId={null}
        onTogglePanel={vi.fn()}
        actions={[
          { id: "config", title: "Config", icon: Circle, active: false, onSelect: vi.fn() },
          { id: "plugins", title: "Plugins", icon: Circle, active: false, onSelect: vi.fn() },
        ]}
      />,
    )
    expect(screen.getByRole("button", { name: "瀏覽器" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "工具" }))
    expect(await screen.findByRole("menuitem", { name: "設定" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "外掛" })).toBeInTheDocument()
  })

  it("keeps Crew icon-only alongside Browser even when members need attention", () => {
    const onTogglePanel = vi.fn()
    const crew = { rootId: "root", size: 14, working: 3, needsYou: 2 }
    render(
      <WorkspaceActivityBar
        panels={[
          collectWorkspacePanels([builtInWorkspacePlugin]).find(panel => panel.id === "cogpit.crew")!,
          { ...panels[1], id: "cogpit.browser", title: "Browser" },
        ]}
        context={{ ...context, crew }}
        activePanelId="cogpit.crew"
        onTogglePanel={onTogglePanel}
      />,
    )
    const button = screen.getByRole("button", { name: "Crew", pressed: true })
    expect(button.querySelector("svg")).toBeInTheDocument()
    expect(button.textContent).toBe("")
    expect(screen.getByRole("status", { name: "2 blocked · 3 running" })).toHaveClass("bg-warning")
    fireEvent.click(button)
    expect(onTogglePanel).toHaveBeenCalledWith("cogpit.crew")
    expect(screen.getByRole("button", { name: "Browser" })).toBeInTheDocument()
  })

  it("puts non-primary panels behind Tools and excludes unavailable panels", async () => {
    const user = userEvent.setup()
    const onTogglePanel = vi.fn()
    const filtered = [
      ...panels,
      { ...panels[1], id: "test.hidden", title: "Hidden panel", when: () => false },
    ]

    expect(availableWorkspacePanels(filtered, context)).toHaveLength(2)
    render(
      <WorkspaceActivityBar
        panels={filtered}
        context={context}
        activePanelId="test.first"
        onTogglePanel={onTogglePanel}
      />,
    )

    await user.click(screen.getByRole("button", { name: "Tools" }))
    expect(screen.queryByRole("menuitem", { name: "Hidden panel" })).not.toBeInTheDocument()
    const activeItem = await screen.findByRole("menuitem", { name: "First panel" })
    expect(activeItem).toHaveAttribute("data-active", "true")
    await user.click(screen.getByRole("menuitem", { name: "Second panel" }))
    expect(onTogglePanel).toHaveBeenCalledWith("test.second")

    // The active hidden tool is surfaced in the top bar with a one-click close button.
    const activePill = screen.getByRole("button", { name: "Close First panel" })
    expect(activePill).toHaveAttribute("aria-pressed", "true")
    await user.click(activePill)
    expect(onTogglePanel).toHaveBeenCalledWith("test.first")
  })

  it("groups Tools semantically with badges, shortcut hints, and aggregated alert dots", async () => {
    const user = userEvent.setup()
    const WarningDot = () => <span role="status" aria-label="Status waits on you" className="bg-warning" />
    const FailureDot = () => <span role="status" data-variant="destructive" aria-label="Latest build failed">!</span>
    const allBuiltIn = collectWorkspacePanels([builtInWorkspacePlugin]).map((panel) =>
      panel.id === "cogpit.status" ? { ...panel, indicator: WarningDot } : panel,
    )
    const pluginPanel: RegisteredWorkspacePanel = {
      id: "cogpit.github.main",
      pluginId: "cogpit.github",
      localId: "main",
      title: "GitHub",
      icon: Circle,
      component: EmptyPanel,
      indicator: FailureDot,
    }
    render(
      <WorkspaceActivityBar
        panels={[...allBuiltIn, pluginPanel]}
        context={{ ...context, sessionId: "s1", hasFileChanges: true, fileChangesCount: 4 }}
        activePanelId={null}
        onTogglePanel={vi.fn()}
        actions={[
          { id: "connections", title: "Connections", icon: Circle, active: false, onSelect: vi.fn() },
        ]}
      />,
    )

    // Hidden tool indicators stay mounted and roll up the highest-priority severity dot on Tools.
    const alertDot = screen.getByRole("status", { name: /Latest build failed/ })
    expect(alertDot).toHaveClass("bg-destructive")

    await user.click(screen.getByRole("button", { name: "Tools" }))
    const items = await screen.findAllByRole("menuitem")
    const labels = items.map((item) => item.textContent ?? "")
    // File changes leads the Session group with its changed-file count badge.
    expect(labels[0]).toContain("File changes")
    expect(labels[0]).toContain("4")
    expect(labels[1]).toContain("Project files")
    expect(labels[1]).toMatch(/⇧⌘F|Ctrl\+Shift\+F/)
    expect(screen.getByText("Session")).toBeInTheDocument()
    expect(screen.getByText("Workspace")).toBeInTheDocument()
    expect(screen.getByText("Plugins")).toBeInTheDocument()
    expect(screen.getByText("Views")).toBeInTheDocument()
  })

  it("smart-pins File changes when dirty and lets users pin up to three tools in Tools", async () => {
    const user = userEvent.setup()
    const onTogglePanel = vi.fn()
    const allBuiltIn = collectWorkspacePanels([builtInWorkspacePlugin])
    const FailureDot = () => <span role="status" data-variant="destructive" aria-label="Latest build failed">!</span>
    const pluginPanel: RegisteredWorkspacePanel = {
      id: "cogpit.github.main",
      pluginId: "cogpit.github",
      localId: "main",
      title: "GitHub",
      icon: Circle,
      component: EmptyPanel,
      indicator: FailureDot,
    }
    render(
      <WorkspaceActivityBar
        panels={[...allBuiltIn, pluginPanel]}
        context={{ ...context, sessionId: "s1", hasFileChanges: true, fileChangesCount: 3 }}
        activePanelId="cogpit.file-changes"
        onTogglePanel={onTogglePanel}
      />,
    )

    // File changes surfaces automatically with its count when dirty, without a duplicate close pill.
    const fileChangesButton = screen.getByRole("button", { name: "File changes", pressed: true })
    expect(fileChangesButton).toHaveTextContent("3")
    expect(screen.queryByRole("button", { name: "Close File changes" })).not.toBeInTheDocument()
    await user.click(fileChangesButton)
    expect(onTogglePanel).toHaveBeenCalledWith("cogpit.file-changes")

    // Pin Project files and GitHub (bringing pinned count to 3 — the cap).
    await user.click(screen.getByRole("button", { name: "Tools" }))
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Pin Project files" }))
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Pin GitHub" }))

    expect(screen.getByRole("button", { name: "Project files" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "GitHub" })).toBeInTheDocument()
    // Pinning a fourth visible tool is disabled once three visible slots are full.
    expect(screen.getByRole("menuitemcheckbox", { name: "Pin Turns" })).toHaveAttribute("aria-disabled", "true")

    // Unpinning File changes frees a slot and lets Turns be pinned.
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Unpin File changes" }))
    expect(screen.queryByRole("button", { name: "File changes" })).not.toBeInTheDocument()
    expect(screen.getByRole("menuitemcheckbox", { name: "Pin Turns" })).not.toHaveAttribute("aria-disabled", "true")
  })

  it("does not let uninstalled or unavailable pinned tools lock out visible pin slots", async () => {
    const user = userEvent.setup()
    localStorage.setItem(
      "cogpit:pinned-workspace-tools",
      JSON.stringify(["removed.plugin.a", "removed.plugin.b", "removed.plugin.c"]),
    )
    render(
      <WorkspaceActivityBar
        panels={panels}
        context={context}
        activePanelId={null}
        onTogglePanel={vi.fn()}
      />,
    )

    await user.click(screen.getByRole("button", { name: "Tools" }))
    const pinFirst = await screen.findByRole("menuitemcheckbox", { name: "Pin First panel" })
    expect(pinFirst).not.toHaveAttribute("aria-disabled", "true")
    await user.click(pinFirst)
    expect(screen.getByRole("button", { name: "First panel" })).toBeInTheDocument()
  })

  it("renders Home directly and places other global destinations in Tools", async () => {
    const user = userEvent.setup()
    const openConfig = vi.fn()
    render(
      <WorkspaceActivityBar
        panels={panels}
        context={context}
        activePanelId={null}
        onTogglePanel={vi.fn()}
        actions={[
          { id: "mission-control", title: "Mission Control", icon: Circle, active: true, onSelect: vi.fn() },
          { id: "config", title: "Config", icon: Circle, active: false, onSelect: openConfig },
        ]}
      />,
    )

    expect(screen.getByRole("button", { name: "Home" })).toHaveAttribute("aria-pressed", "true")
    await user.click(screen.getByRole("button", { name: "Tools" }))
    await user.click(await screen.findByRole("menuitem", { name: "Config" }))
    expect(openConfig).toHaveBeenCalledOnce()
  })

  it("renders the footer slot at the end of the header, after the Tools control", () => {
    render(
      <WorkspaceActivityBar
        panels={panels}
        context={context}
        activePanelId={null}
        onTogglePanel={vi.fn()}
        footer={<button>Dock control</button>}
      />,
    )

    const rail = screen.getByRole("complementary", { name: "Workspace panels" })
    const footer = screen.getByRole("button", { name: "Dock control" })
    const toolsButton = screen.getByRole("button", { name: "Tools" })
    expect(rail.lastElementChild).toContainElement(footer)
    expect(toolsButton.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("renders the rail with only a footer", () => {
    render(
      <WorkspaceActivityBar
        panels={[]}
        context={context}
        activePanelId={null}
        onTogglePanel={vi.fn()}
        footer={<button>Dock control</button>}
      />,
    )

    expect(screen.getByRole("complementary", { name: "Workspace panels" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Dock control" })).toBeInTheDocument()
  })

  it("renders nothing with no panels, actions or footer", () => {
    const { container } = render(
      <WorkspaceActivityBar panels={[]} context={context} activePanelId={null} onTogglePanel={vi.fn()} />,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it("keeps opted-in panels mounted while another panel is active", () => {
    const props = {
      panels,
      context,
      onClosePanel: vi.fn(),
    }
    const { rerender } = render(
      <WorkspacePanelHost {...props} activePanelId="test.first" />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Count 0" }))
    rerender(<WorkspacePanelHost {...props} activePanelId="test.second" />)
    expect(screen.getByText("Second panel body")).toBeVisible()

    rerender(<WorkspacePanelHost {...props} activePanelId="test.first" />)
    expect(screen.getByRole("button", { name: "Count 1" })).toBeVisible()
  })

  it("keeps opted-in panels mounted in the integrated desktop layout", () => {
    const props = {
      children: <main>Main</main>,
      panels,
      context,
      services: {
        projectFilesRoot: "/repo",
        projectFilesRequest: null,
        projectFilesNavigationRef: { current: null },
        backgroundAgents: [],
        searchInputRef: { current: null },
        addProjectContext: vi.fn(), addComposerContext: vi.fn(() => null),
        jumpToTurn: vi.fn(),
        toggleServer: vi.fn(),
        serversChanged: vi.fn(),
        loadSession: vi.fn(),
        worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
        worktreeDirName: "test",
        openWorktreeSession: vi.fn(),
      },
      onClosePanel: vi.fn(),
    }
    const { rerender } = render(
      <DesktopWorkspacePanels {...props} activePanel={panels[0]} />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Count 0" }))
    rerender(<DesktopWorkspacePanels {...props} activePanel={panels[1]} />)
    expect(screen.getByText("Second panel body")).toBeVisible()

    rerender(<DesktopWorkspacePanels {...props} activePanel={null} />)
    expect(screen.getByText("Count 1")).not.toBeVisible()
    expect(screen.queryByText("Second panel body")).not.toBeInTheDocument()

    rerender(<DesktopWorkspacePanels {...props} activePanel={panels[0]} />)
    expect(screen.getByRole("button", { name: "Count 1" })).toBeVisible()
  })

  it("shows a contextual switcher strip while a side panel is open and switches in one click", () => {
    const onSelectPanel = vi.fn()
    const onClosePanel = vi.fn()
    const services = {
      projectFilesRoot: "/repo",
      projectFilesRequest: null,
      projectFilesNavigationRef: { current: null },
      backgroundAgents: [],
      searchInputRef: { current: null },
      addProjectContext: vi.fn(),
      addComposerContext: vi.fn(() => null),
      jumpToTurn: vi.fn(),
      toggleServer: vi.fn(),
      serversChanged: vi.fn(),
      loadSession: vi.fn(),
      worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
      worktreeDirName: "test",
      openWorktreeSession: vi.fn(),
    }
    const { rerender } = render(
      <DesktopWorkspacePanels
        panels={panels}
        context={context}
        activePanel={null}
        services={services}
        onSelectPanel={onSelectPanel}
        onClosePanel={onClosePanel}
      >
        <main>Main</main>
      </DesktopWorkspacePanels>,
    )
    expect(screen.queryByRole("tablist", { name: "Workspace tools" })).not.toBeInTheDocument()

    rerender(
      <DesktopWorkspacePanels
        panels={panels}
        context={context}
        activePanel={panels[0]}
        services={services}
        onSelectPanel={onSelectPanel}
        onClosePanel={onClosePanel}
      >
        <main>Main</main>
      </DesktopWorkspacePanels>,
    )
    const tablist = screen.getByRole("tablist", { name: "Workspace tools" })
    expect(screen.getByRole("tab", { name: "First panel", selected: true })).toBeInTheDocument()
    const secondTab = screen.getByRole("tab", { name: "Second panel", selected: false })
    fireEvent.click(secondTab)
    expect(onSelectPanel).toHaveBeenCalledWith("test.second")

    fireEvent.keyDown(tablist, { key: "ArrowRight" })
    expect(onSelectPanel).toHaveBeenCalledTimes(2)

    fireEvent.click(screen.getByRole("button", { name: "Close panel" }))
    expect(onClosePanel).toHaveBeenCalledOnce()
  })

  it("expands any desktop panel and restores it without losing panel or composer state", () => {
    function Layout() {
      const [expanded, setExpanded] = useState(false)
      return (
        <>
          <WorkspaceActivityBar
            panels={panels}
            context={context}
            activePanelId={panels[0].id}
            onTogglePanel={vi.fn()}
          />
          <DesktopWorkspacePanels
            panels={panels} context={context} activePanel={panels[0]}
            expanded={expanded}
            onToggleExpanded={() => setExpanded(!expanded)}
            services={{
              projectFilesRoot: "/repo", projectFilesRequest: null, projectFilesNavigationRef: { current: null }, backgroundAgents: [],
              searchInputRef: { current: null }, addProjectContext: vi.fn(), addComposerContext: vi.fn(), jumpToTurn: vi.fn(),
              toggleServer: vi.fn(), serversChanged: vi.fn(), loadSession: vi.fn(),
              worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
              worktreeDirName: "test", openWorktreeSession: vi.fn(),
            }}
            onClosePanel={vi.fn()}
          >
            <input aria-label="Composer" defaultValue="Unsent draft" />
          </DesktopWorkspacePanels>
        </>
      )
    }
    render(<Layout />)
    fireEvent.click(screen.getByRole("button", { name: "Count 0" }))
    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }))
    expect(screen.getByLabelText("Composer")).not.toBeVisible()
    expect(screen.getByRole("button", { name: "Count 1" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Restore panel size" })).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(screen.getByRole("button", { name: "Restore panel size" }))
    expect(resizableMock.setLayout).toHaveBeenLastCalledWith({ "workspace-main": 55, "workspace-panel": 45 })
    expect(screen.getByLabelText("Composer")).toBeVisible()
    expect(screen.getByLabelText("Composer")).toHaveValue("Unsent draft")
    expect(screen.getByRole("button", { name: "Count 1" })).toBeVisible()
  })

  it("restores the pre-expand split layout even after closing an expanded panel and reopening it later", () => {
    resizableMock.setLayout.mockClear()
    function Layout() {
      const [active, setActive] = useState<RegisteredWorkspacePanel | null>(panels[0])
      const [expanded, setExpanded] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setActive(panels[0])}>Reopen panel</button>
          <DesktopWorkspacePanels
            panels={panels}
            context={context}
            activePanel={active}
            expanded={expanded}
            onToggleExpanded={() => setExpanded((value) => !value)}
            services={{
              projectFilesRoot: "/repo", projectFilesRequest: null, projectFilesNavigationRef: { current: null }, backgroundAgents: [],
              searchInputRef: { current: null }, addProjectContext: vi.fn(), addComposerContext: vi.fn(), jumpToTurn: vi.fn(),
              toggleServer: vi.fn(), serversChanged: vi.fn(), loadSession: vi.fn(),
              worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
              worktreeDirName: "test", openWorktreeSession: vi.fn(),
            }}
            onClosePanel={() => {
              setExpanded(false)
              setActive(null)
            }}
          >
            <main>Main</main>
          </DesktopWorkspacePanels>
        </>
      )
    }
    render(<Layout />)
    fireEvent.click(screen.getByRole("button", { name: "Expand panel" }))
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }))
    expect(resizableMock.setLayout).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Reopen panel" }))
    expect(resizableMock.setLayout).toHaveBeenLastCalledWith({ "workspace-main": 55, "workspace-panel": 45 })
  })

  it("offers no expand button when there is no active panel", () => {
    render(
      <DesktopWorkspacePanels
        panels={panels}
        context={context}
        activePanel={null}
        onToggleExpanded={vi.fn()}
        services={{
          projectFilesRoot: "/repo", projectFilesRequest: null, projectFilesNavigationRef: { current: null }, backgroundAgents: [],
          searchInputRef: { current: null }, addProjectContext: vi.fn(), addComposerContext: vi.fn(), jumpToTurn: vi.fn(),
          toggleServer: vi.fn(), serversChanged: vi.fn(), loadSession: vi.fn(),
          worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
          worktreeDirName: "test", openWorktreeSession: vi.fn(),
        }}
        onClosePanel={vi.fn()}
      >
        <main>Main</main>
      </DesktopWorkspacePanels>,
    )
    expect(screen.queryByRole("button", { name: "Expand panel" })).not.toBeInTheDocument()
  })

  it("lets an active panel guard closing from the unified strip", () => {
    const closeSpy = vi.fn()
    function GuardedPanel(_props: WorkspacePanelProps) {
      const [pending, setPending] = useState<(() => void) | null>(null)
      usePanelCloseGuard("test.guarded", (proceed) => setPending(() => proceed))
      return pending ? <button onClick={pending}>Confirm discard</button> : <div>Guarded body</div>
    }
    const guarded: RegisteredWorkspacePanel = {
      id: "test.guarded",
      pluginId: "test",
      localId: "guarded",
      title: "Guarded panel",
      icon: Circle,
      component: GuardedPanel,
    }
    function Host() {
      const guards = useRef(new Map<string, PanelCloseGuard>())
      return (
        <DesktopWorkspacePanels
          panels={[guarded]}
          context={context}
          activePanel={guarded}
          registerCloseGuard={(id, guard) => {
            if (guard) guards.current.set(id, guard)
            else guards.current.delete(id)
          }}
          services={{
            projectFilesRoot: "/repo", projectFilesRequest: null, projectFilesNavigationRef: { current: null }, backgroundAgents: [],
            searchInputRef: { current: null }, addProjectContext: vi.fn(), addComposerContext: vi.fn(() => null), jumpToTurn: vi.fn(),
            toggleServer: vi.fn(), serversChanged: vi.fn(), loadSession: vi.fn(),
            worktrees: { worktrees: [], loading: false, refetch: vi.fn() },
            worktreeDirName: "test", openWorktreeSession: vi.fn(),
          }}
          onClosePanel={() => {
            const guard = guards.current.get(guarded.id)
            if (guard) guard(closeSpy)
            else closeSpy()
          }}
        >
          <main>Main</main>
        </DesktopWorkspacePanels>
      )
    }
    render(<Host />)
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }))
    expect(closeSpy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Confirm discard" }))
    expect(closeSpy).toHaveBeenCalledOnce()
  })
})
