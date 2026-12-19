import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Circle } from "lucide-react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { setLanguage } from "@/lib/i18n/language"

afterEach(() => { cleanup(); setLanguage("en") })
import {
  availableWorkspacePanels,
  WorkspaceActivityBar,
  WorkspacePanelHost,
} from "../WorkspaceActivityBar"
import { builtInWorkspacePlugin } from "../builtInWorkspacePlugin"
import { collectWorkspacePanels } from "@/plugin-api"
import { DesktopWorkspacePanels } from "../DesktopWorkspacePanels"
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
  return <div>Second panel</div>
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
    expect(await screen.findByRole("menuitem", { name: /First panel.*Close/ })).toBeInTheDocument()
    await user.click(screen.getByRole("menuitem", { name: "Second panel" }))
    expect(onTogglePanel).toHaveBeenCalledWith("test.second")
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
    expect(screen.getByText("Second panel")).toBeVisible()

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
    expect(screen.getByText("Second panel")).toBeVisible()

    rerender(<DesktopWorkspacePanels {...props} activePanel={null} />)
    expect(screen.getByText("Count 1")).not.toBeVisible()
    expect(screen.queryByText("Second panel")).not.toBeInTheDocument()

    rerender(<DesktopWorkspacePanels {...props} activePanel={panels[0]} />)
    expect(screen.getByRole("button", { name: "Count 1" })).toBeVisible()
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
            expanded={expanded}
            onToggleExpanded={() => setExpanded(!expanded)}
          />
          <DesktopWorkspacePanels
            panels={panels} context={context} activePanel={panels[0]}
            expanded={expanded}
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

  it("offers no expand button when there is no active panel", () => {
    render(<WorkspaceActivityBar panels={panels} context={context} activePanelId={null} onTogglePanel={vi.fn()} onToggleExpanded={vi.fn()} />)
    expect(screen.queryByRole("button", { name: "Expand panel" })).not.toBeInTheDocument()
  })
})
