import { useTranslation } from "@/hooks/useTranslation"
import { type ComponentType } from "react"
import { defaultFilter, useCommandState } from "cmdk"
import {
  BarChart3,
  BookOpen,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  Copy,
  CopyPlus,
  FileCode2,
  FolderOpen,
  FolderSearch,
  FolderTree,
  GitBranch,
  Globe,
  Globe2,
  Home,
  Keyboard,
  Laptop,
  LayoutGrid,
  MessageSquare,
  PanelLeft,
  Palette,
  Plus,
  Search,
  Server,
  Settings,
  Settings2,
  Skull,
  SlidersHorizontal,
  Stethoscope,
  Terminal,
  TerminalSquare,
} from "lucide-react"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command"
import { Spinner } from "@/components/ui/Spinner"
import { DEVICE_SWITCH_COMMANDS, shortcutLabel } from "@/lib/keybindings"
import { DOCUMENTATION_URL } from "../../shared/helpLinks"
import { useReportFeature } from "@/hooks/useReportFeature"

export interface CommandPaletteProject {
  dirName: string
  path: string
  shortName: string
  sessionCount: number
  lastModified: string | null
}

export interface CommandPaletteSession {
  dirName: string
  fileName: string
  sessionId: string
  projectShortName: string
  name?: string
  aiTitle?: string
  slug?: string
  firstUserMessage?: string
  lastUserMessage?: string
  gitBranch?: string
  cwd?: string
  lastModified?: string
}

export interface CommandPaletteDevice {
  id: string
  name: string
  isLocal: boolean
  isActive: boolean
}

/** An entry the host adds to the navigation group, such as opening an edition's main view. */
export interface CommandPaletteExtraAction {
  id: string
  label: string
  /** Search terms besides the label. */
  keywords: string
  icon: ComponentType
  onSelect: () => void
}

/** A dynamically registered workspace panel exposed in the View group. */
export interface CommandPalettePanelAction {
  id: string
  label: string
  keywords: string
  icon: ComponentType
  shortcut?: string
  onSelect: () => void
}

export interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGoHome: () => void
  onNewSession: () => void
  onOpenProject?: (dirName: string) => void
  onOpenSession?: (dirName: string, fileName: string) => void
  onToggleSidebar: () => void
  onToggleStats: () => void
  onToggleFileChanges: () => void
  onToggleWorktrees: () => void
  onToggleMissionControl: () => void
  onDuplicateSession?: () => void
  onCopyResumeCommand?: () => void
  onFindInConversation?: () => void
  onKillAll?: () => void
  onOpenConfig?: () => void
  onOpenSettings: () => void
  onCheckAgents?: () => void
  onOpenKeyboardShortcuts?: () => void
  onTogglePreview?: () => void
  onToggleProjectFiles?: () => void
  onToggleBrowser?: () => void
  onOpenTheme: () => void
  onOpenTerminal: () => void
  onOpenIntegratedTerminal?: () => void
  onOpenProjectInEditor?: () => void
  onRevealProject?: () => void
  onCopyProjectPath?: () => void
  onOpenDevices?: (mode: "add" | "manage") => void
  onSwitchDevice?: (deviceId: string) => void
  onFocusComposer: () => void
  onExpandAll: () => void
  onExpandToolPayloads: () => void
  onCollapseAll: () => void
  canFocusComposer: boolean
  canOpenTerminal: boolean
  hasSession: boolean
  hasFileChanges: boolean
  supportsWorktrees: boolean
  showSidebar: boolean
  showStats: boolean
  showFileChanges: boolean
  showWorktrees: boolean
  showConfig: boolean
  showMission: boolean
  showProjectFiles?: boolean
  showBrowser?: boolean
  projects?: CommandPaletteProject[]
  recentSessions?: CommandPaletteSession[]
  devices?: CommandPaletteDevice[]
  extraActions?: CommandPaletteExtraAction[]
  workspacePanelActions?: CommandPalettePanelAction[]
  loadingNavigation?: boolean
}

interface PaletteAction {
  id: string
  value: string
  label: string
  description?: string
  shortcut?: string
  icon: ComponentType
  run: () => void
}

interface PaletteGroup {
  value: string
  items: PaletteAction[]
}

function action(
  id: string,
  label: string,
  keywords: string,
  icon: ComponentType,
  run: () => void,
  shortcut?: string,
  description?: string,
): PaletteAction {
  return {
    id,
    label,
    icon,
    run,
    shortcut,
    description,
    value: `${label} ${keywords}`,
  }
}

/**
 * Keeps the entries the current session can actually run, in listed order, so
 * the source order and the on-screen order stay the same thing.
 */
function availableActions(...items: (PaletteAction | false | undefined)[]): PaletteAction[] {
  return items.filter((item): item is PaletteAction => item !== false && item !== undefined)
}

/** Matched as if its label began with "Help", so typing "help" ranks it above sessions that mention the word. */
function helpAction(id: string, label: string, keywords: string, icon: ComponentType, run: () => void): PaletteAction {
  const item = action(id, label, keywords, icon, run)
  return { ...item, value: `Help ${item.value}` }
}

export function CommandPalette(props: CommandPaletteProps) {
  const { t } = useTranslation()
  useReportFeature("command_palette.open", props.open)
  const navigation = availableActions(
    action("home", t("Go to Mission Control"), "home overview dashboard", Home, props.onGoHome),
    action(
      "mission-control",
      props.showMission ? t("Exit Mission Control") : t("Open Mission Control"),
      "live sessions blocked waiting answer everything at once",
      LayoutGrid,
      props.onToggleMissionControl,
      shortcutLabel("missionControl"),
    ),
    ...(props.extraActions ?? []).map((extra) => action(extra.id, extra.label, extra.keywords, extra.icon, extra.onSelect)),
    action(
      "new-session",
      t("Start a new session"),
      "project agent chat create",
      Plus,
      props.onNewSession,
      shortcutLabel("newSession"),
    ),
    props.onDuplicateSession && action(
      "duplicate-session",
      t("Duplicate this session"),
      "copy fork clone branch thread",
      CopyPlus,
      props.onDuplicateSession,
    ),
    props.canFocusComposer && action(
      "focus-composer",
      t("Focus message composer"),
      "chat prompt input",
      MessageSquare,
      props.onFocusComposer,
      shortcutLabel("focusComposer"),
    ),
    props.onFindInConversation && action(
      "find-in-conversation",
      t("Find in conversation"),
      "search text transcript turns matches",
      Search,
      props.onFindInConversation,
      shortcutLabel("findInConversation"),
    ),
  )

  const projects = (props.projects ?? []).slice(0, 8).map((project) =>
    action(
      `project-${project.dirName}`,
      project.shortName,
      `${project.path} ${project.dirName} project workspace`,
      FolderOpen,
      () => props.onOpenProject?.(project.dirName),
      undefined,
      project.sessionCount === 1 ? `${project.path} · 1 ${t("session")}` : t("{0} · {1} sessions", { "0": project.path, "1": project.sessionCount }),
    ),
  )

  const recentSessions = (props.recentSessions ?? []).slice(0, 10).map((session) => {
    const rawLabel = session.aiTitle
      || session.name
      || session.slug
      || session.lastUserMessage
      || session.firstUserMessage
      || session.sessionId
    const label = rawLabel.replace(/\s+/g, " ").trim().slice(0, 160) || session.sessionId
    const details = [session.projectShortName, session.gitBranch].filter(Boolean).join(" · ")
    return action(
      `session-${session.dirName}-${session.fileName}`,
      label,
      `${session.projectShortName} ${session.cwd ?? ""} ${session.gitBranch ?? ""} ${session.sessionId} recent thread conversation`,
      MessageSquare,
      () => props.onOpenSession?.(session.dirName, session.fileName),
      undefined,
      details,
    )
  })

  // Only worth its own group once a remote device exists — a single-machine
  // install has nothing to switch between.
  const deviceList = props.devices ?? []
  const devices = deviceList.length > 1 && props.onSwitchDevice
    ? deviceList.slice(0, DEVICE_SWITCH_COMMANDS.length).map((device, index) =>
        action(
          `device-${device.id}`,
          device.isActive ? t("{0} (current)", { "0": device.name }) : t("Switch to {0}", { "0": device.name }),
          `device machine host remote ${device.id}`,
          device.isLocal ? Laptop : Server,
          () => props.onSwitchDevice?.(device.id),
          shortcutLabel(DEVICE_SWITCH_COMMANDS[index]),
        ),
      )
    : []

  const view = availableActions(
    action(
      "toggle-sidebar",
      props.showSidebar ? t("Hide session sidebar") : t("Show session sidebar"),
      "projects navigation panel",
      PanelLeft,
      props.onToggleSidebar,
      shortcutLabel("toggleSidebar"),
    ),
    ...(props.workspacePanelActions
      ? props.workspacePanelActions.map((panel) =>
          action(panel.id, panel.label, panel.keywords, panel.icon, panel.onSelect, panel.shortcut),
        )
      : [
          props.hasSession && action(
            "toggle-stats",
            props.showStats ? t("Hide session details") : t("Show session details"),
            "stats tokens usage panel",
            BarChart3,
            props.onToggleStats,
            shortcutLabel("toggleStats"),
          ),
          props.onToggleProjectFiles && action(
            "project-files",
            props.showProjectFiles ? t("Close project files") : t("Open project files"),
            "browse edit save workspace source code",
            FolderTree,
            props.onToggleProjectFiles,
            shortcutLabel("projectFiles"),
          ),
          props.onToggleBrowser && action(
            "toggle-browser",
            props.showBrowser ? t("Hide browser") : t("Show browser"),
            "web page live view browse panel",
            Globe,
            props.onToggleBrowser,
          ),
          props.hasFileChanges && action(
            "toggle-file-changes",
            props.showFileChanges ? t("Hide file changes") : t("Show file changes"),
            "diff edits review panel",
            FileCode2,
            props.onToggleFileChanges,
          ),
          props.supportsWorktrees && props.canOpenTerminal && action(
            "toggle-worktrees",
            props.showWorktrees ? t("Hide worktrees") : t("Show worktrees"),
            "git branches panel",
            GitBranch,
            props.onToggleWorktrees,
          ),
        ]),
  )

  const tools = availableActions(
    props.onOpenProjectInEditor && action(
      "open-project-editor",
      t("Open project in editor"),
      "code cursor vscode zed workspace",
      Code2,
      props.onOpenProjectInEditor,
    ),
    props.onRevealProject && action(
      "reveal-project",
      t("Reveal project in file manager"),
      "finder explorer folder directory",
      FolderSearch,
      props.onRevealProject,
    ),
    props.onCopyResumeCommand && action(
      "copy-resume-command",
      t("Copy resume command"),
      "cli claude codex copilot terminal clipboard continue session",
      Copy,
      props.onCopyResumeCommand,
    ),
    props.onCopyProjectPath && action(
      "copy-project-path",
      t("Copy project path"),
      "workspace directory clipboard",
      Copy,
      props.onCopyProjectPath,
    ),
    props.onOpenIntegratedTerminal && action(
      "integrated-terminal",
      t("New integrated terminal"),
      "embedded shell command line process panel",
      Terminal,
      props.onOpenIntegratedTerminal,
      shortcutLabel("newIntegratedTerminal"),
    ),
    props.canOpenTerminal && action(
      "terminal",
      t("Open in system terminal"),
      "external shell command line app",
      TerminalSquare,
      props.onOpenTerminal,
      shortcutLabel("systemTerminal"),
    ),
    props.onTogglePreview && action(
      "preview",
      t("Toggle development preview"),
      "browser localhost dev server website",
      Globe2,
      props.onTogglePreview,
      shortcutLabel("preview"),
    ),
    props.onOpenConfig && action(
      "config",
      props.showConfig ? t("Close agent configuration") : t("Open agent configuration"),
      "skills commands claude settings files",
      SlidersHorizontal,
      props.onOpenConfig,
    ),
    action("settings", t("Open CC-Copilot settings"), "preferences network", Settings, props.onOpenSettings),
    props.onCheckAgents && action(
      "check-agents",
      t("Check agent setup"),
      "install sign in login doctor environment agents cli",
      Stethoscope,
      props.onCheckAgents,
    ),
    action(
      "theme",
      t("Appearance preferences"),
      "theme font text size scale light dark oled width narrow wide",
      Palette,
      props.onOpenTheme,
      shortcutLabel("themeSelector"),
    ),
    action("expand", t("Expand all groups"), "conversation details", ChevronsDownUp, props.onExpandAll, shortcutLabel("expandAll")),
    action("expand-payloads", t("Expand all tool payloads"), "raw input result diff conversation details", ChevronsDownUp, props.onExpandToolPayloads, shortcutLabel("expandToolPayloads")),
    action("collapse", t("Collapse all"), "conversation groups payloads details", ChevronsUpDown, props.onCollapseAll),
    props.onKillAll && action(
      "kill-all",
      t("Kill all agent processes"),
      "stop terminate halt everything runaway",
      Skull,
      props.onKillAll,
    ),
    props.onOpenDevices && action(
      "manage-devices",
      t("Manage devices…"),
      "remote machines hub hosts edit rename remove switch",
      Settings2,
      () => props.onOpenDevices?.("manage"),
    ),
    props.onOpenDevices && action(
      "add-device",
      t("Add device…"),
      "remote machine hub host connect pair new",
      Server,
      () => props.onOpenDevices?.("add"),
    ),
  )

  const help = availableActions(
    helpAction(
      "documentation",
      t("Documentation"),
      "docs guide manual readme getting started learn how to",
      BookOpen,
      () => window.open(DOCUMENTATION_URL, "_blank", "noopener,noreferrer"),
    ),
    props.onOpenKeyboardShortcuts && helpAction(
      "keyboard-shortcuts",
      t("Keyboard shortcuts"),
      "keys hotkeys keybindings cheat sheet customize",
      Keyboard,
      props.onOpenKeyboardShortcuts,
    ),
  )

  const groups: PaletteGroup[] = [
    { value: "Navigation", items: navigation },
    ...(recentSessions.length > 0 ? [{ value: "Recent sessions", items: recentSessions }] : []),
    ...(projects.length > 0 ? [{ value: "Projects", items: projects }] : []),
    ...(devices.length > 0 ? [{ value: "Devices", items: devices }] : []),
    { value: "View", items: view },
    { value: "Tools", items: tools },
    { value: "Help & docs", items: help },
  ]

  function runAction(item: PaletteAction) {
    props.onOpenChange(false)
    item.run()
  }

  return (
    <CommandDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t("Command palette")}
      description={t("Search for a CC-Copilot action to run.")}
      className="max-w-xl"
    >
      <Command label={t("Search commands")} loop>
        <CommandInput
          aria-label={t("Search commands")}
          autoFocus
          placeholder={t("Search commands...")}
        />

        {props.loadingNavigation && (
          <div className="motion-enter flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground" role="status">
            <Spinner className="size-3.5" />
            {t("Loading projects and sessions...")}
          </div>
        )}

        <CommandList className="max-h-[min(26rem,60vh)]">
          <CommandEmpty>{t("No matching actions.")}</CommandEmpty>
          <RankedGroups groups={groups} onRun={runAction} />
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

/**
 * The groups, best match first. cmdk 1.1.1 sorts the items inside a group but
 * never moves the groups themselves, so a strong match in a late group (Help
 * for "help") sat below weak matches in the sessions above it.
 */
function RankedGroups({ groups, onRun }: { groups: PaletteGroup[]; onRun: (item: PaletteAction) => void }) {
  const { t } = useTranslation()
  const search = useCommandState((state) => state.search)
  const ranked = search
    ? groups
        .map((group) => ({ group, score: Math.max(0, ...group.items.map((item) => defaultFilter(item.value, search))) }))
        .sort((a, b) => b.score - a.score)
        .map(({ group }) => group)
    : groups

  return ranked.map((group) => (
    <CommandGroup key={group.value} heading={t(group.value)}>
      {group.items.map((item) => {
        const Icon = item.icon
        return (
          <CommandItem
            key={item.id}
            value={item.value}
            onSelect={() => onRun(item)}
          >
            <Icon aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{item.label}</span>
              {item.description && (
                <span className="block truncate text-xs text-muted-foreground">
                  {item.description}
                </span>
              )}
            </span>
            {item.shortcut && (
              <CommandShortcut>{item.shortcut}</CommandShortcut>
            )}
          </CommandItem>
        )
      })}
    </CommandGroup>
  ))
}
