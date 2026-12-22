# Using Cogpit

[Install Cogpit](../README.md#get-started), then select a project and a session. Cogpit reads existing CLI history and connects to the agent runtime when you start or continue work. New to coding agents? [Your first session](first-session.md) walks through it step by step.

## Mission Control

Mission Control is the first screen: start a task in any project folder, answer what your sessions are waiting on, and find your sessions. Until a new install has its first session, it leads with a **Get started** checklist that ticks itself as an agent is ready, a folder is chosen and a task is sent; dismiss it at any time. The box holds the choices for the next session: its folder, its access and its model. **Choose a folder** goes straight to the folder browser; once there is a folder, its name opens your projects, with the folder browser at their foot. A server can name the folder people start in, so they can type straight away. Type a path there, `~/code/app` included, or browse to it. Cogpit warns before you choose your whole home folder or the top of a disk, because the agent can then reach everything in it. Choosing the folder only selects it; the first message starts the session. Press `Cmd+Enter` or `Ctrl+Enter` to choose the folder shown.

## Simple view

**Simple view** in the ⋯ menu keeps what it takes to ask for something and read the answer: it names the rail's buttons and puts away worktrees, session details, scheduled tasks, speed and context controls, goals and the server monitor. Someone who signs in to a server they do not run starts with it. The choice is kept per account in the browser.

## Agent support

Start sessions with Claude Code, OpenAI Codex, GitHub Copilot CLI, or Google Antigravity CLI. Model options come from the installed CLIs. Cogpit shows reasoning effort, image input, and speed controls when the selected provider and model support them.

| Control | Claude Code | OpenAI Codex | GitHub Copilot CLI | Antigravity CLI |
| --- | --- | --- | --- | --- |
| Start and resume sessions | Yes | Yes | Yes | Sessions started in Cogpit |
| Model selection | Yes | Yes | Yes | Yes, with thinking level |
| Approvals and questions | Yes | Yes | Yes | Yes |
| Branch and rewind | Cogpit history controls | Cogpit history controls | Native fork and rewind | No |
| Redo | Yes | Yes | No | No |
| Goals | Native goal lifecycle | Goals with optional token budgets | No | No |
| Guest session sharing | Yes | No | No | No |
| MCP server selector | Yes | No | No | No |

Codex uses a persistent app-server connection for native threads, turns, steering, interruption, goals, and approvals. Older installations can use a legacy CLI fallback. If a requested Codex model is unavailable, Cogpit reports the fallback and retries with the provider default.

Antigravity runs Google's `agy` CLI (1.5 or newer) as an Agent Client Protocol server, `agy acp`. Install it with `curl -fsSL https://antigravity.google/cli/install.sh | bash` (on Windows, `irm https://antigravity.google/cli/install.ps1 | iex`), then sign in once with `agy acp --login`: it prints a Google link and asks for the code that page shows. Cogpit keeps its own transcript of each Antigravity session in `~/.gemini/antigravity-cli/cogpit-sessions`, named by the agent's conversation id, so `agy --conversation <id>` opens the same conversation in a terminal. Conversations started in the `agy` terminal app are not listed. The access chip maps onto the agent's modes: **Ask**, **Plan** and **Accept Edits** select the agent's own mode, and **Full access** keeps its default mode while Cogpit allows each request. A multiple-choice question the agent asks always reaches you, whatever the access level. Models, and each model's thinking levels, come from your Google account before any session starts: Cogpit reads them from one empty Antigravity conversation of its own, which it reuses.

Copilot discovery reads events from `~/.copilot/session-state`. It does not import VS Code Copilot Chat history. Copilot timelines include recorded nested agent activity, file changes, pull request links, and available usage data. Cogpit does not expose Copilot goals, workflows, or MCP editing. You can browse its instructions, settings, and skills in the configuration editor.

## Sessions and conversation history

The Mission Control home shows **Your projects** above **Your sessions**. Search
projects by name or path, then select one to browse its complete session history
before opening a conversation. Project cards show their paths and session counts,
including older projects outside the recent-session list. Use **Mission Control**
above the history to return home, or **All projects** to open the full browser.

The desktop header keeps **Home**, the session menu, **Browser**, the **Crew** icon (amber for blocked members, green for running work, blue for unread results), up to three pinned tool shortcuts (defaulting to **File changes** with its count once a session modifies files), an active-tool pill when an unpinned tool is open, and the grouped **Tools** menu (with live alert indicators, counts, keyboard shortcut hints, and pin buttons) on one line above the conversation. Session-independent tools (**Browser**, **Library**, **Status**, **Scheduled tasks**) stay reachable on **Home** too. While a side panel is open, a compact tab strip at the top of the panel switches between tools in one click and hosts Expand/Restore and Close. Every available panel is also reachable from the command palette (`⌘K`). Use the sidebar button beside **Home** to hide or show session history.

The sidebar and mobile Sessions tab list sessions newest first without date dividers. Each row shows the title and age; hover a row for the full first and latest prompts, or expand **Crew** to see the sessions it started. Pick a project at the top to narrow the list to that project and see how many sessions in other projects are waiting for you. **New** starts a session in the focused project or the current project; the arrow beside it lists recent projects and lets you browse folders. "Load older sessions" at the end fetches beyond the newest ones. Search by project, prompt, title, branch, or pull request (`#157`, a project name plus `#157`, or a GitHub pull request URL).

Opening, switching, or starting a chat automatically focuses the sidebar on that chat's project. Worktree sessions use their parent project's group. You can still choose **All projects** or another project in the scope picker: background refreshes preserve that choice until you navigate to another chat. With no chat open, the sidebar keeps its remembered scope for that device.

On desktop, the left sidebar starts expanded in project and conversation views;
the Mission Control home hides it. Click **Home** in the header to return home.
Right workspace panels start collapsed until you select **Browser**, **Crew**,
or a tool from the **Tools** menu; a saved panel preference is restored on later visits.
Opening a conversation with a crew does not automatically expand the Crew panel.

Archive a finished session to keep the sidebar short: hover a row and use the archive button, or right-click it. Focus the sidebar on a project and right-click its name at the top to archive every idle session in that project at once. Archiving only hides the session from the list; the transcript is untouched, and the toast offers Undo. **Show archived** in **Session list options** lists archived sessions again, dimmed with an archive mark, and a search always looks through them. Archived sessions come back on their own when they get new activity, including a message sent from Cogpit. Sessions with no activity for two weeks are archived automatically; restoring one keeps it listed until you archive it again. The archive is stored on the server, so every device sees the same list.

The timeline contains messages, expandable thinking blocks, tool calls, diffs, and compaction markers. Images and videos that an agent references with markdown image syntax render inline: images open in a zoomable viewer, and `mp4`, `m4v`, `webm` and `mov` files play with controls. Local files are served by the Cogpit server, so they show up on remote devices too. Expand a command to inspect its output. Adjacent shell calls share a card, and failures stay attached to the command that produced them.

Work stays expanded while a turn is live. Completed turns fold behind a duration row. Each turn has a separate file summary. Cogpit virtualizes long transcripts so you can scroll through large sessions.

Open **Turns** in the **Tools** menu or mobile workspace to list a conversation's turns. Earlier turns load automatically while the panel is open. Select a prompt in the list to jump to its turn, which is briefly outlined in the timeline.

Claude token streaming is on by default. For standalone deployments, set `CC_COPILOT_UI_STREAM_PARTIAL=0`, `false`, `off`, or `no` before launching to disable partial messages while keeping completed session updates. The existing `COGPIT_STREAM_PARTIAL` name remains supported, including in the desktop app.

## Messages, models, and permissions

Press **Enter** to send a message or **Shift+Enter** for a new line. When using a Chinese, Japanese, or Korean input method, Enter confirms the candidate without sending; a subsequent ordinary Enter sends the committed text. This also applies to the first-message composer on the home screen and queued-message editing. Crew chat uses **Cmd+Enter** or **Ctrl+Enter** to send and ignores those shortcuts while composing text.

After adding a newline, use the expand button in the input's upper-right corner
to edit a long prompt in a larger window. Enter adds newlines there; **Done**,
Escape, or closing the window keeps your edits and returns to the original input
without sending. This is available in chats and the home screen's first message.

The model chip beside Send opens the provider, model, reasoning effort, and available speed controls. It offers the agents that are installed and signed in, and **Set up another** shows the rest. You can switch provider until a session's first message, and what you typed stays; a running session keeps its own, so its chip shows models only. If an agent turns out to be signed out, **Continue with** another one sends it your message instead. You can change several settings before clicking outside to close it. Image drag-and-drop and paste appear for models that accept images. Slash command suggestions include supported built-in commands and project skills and commands. Claude sessions offer `/output-style` to list output styles or switch to one.

In Codex and Copilot conversations, type `/` to find installed user and project skills. Shared `.agents/skills` directories are included; Copilot also reads project `.github/skills`. Codex includes `.system` skills and custom prompts from its configured `prompts` directory as `/prompts:name`. Selecting a skill sends a native skill input to Codex or attaches its instructions for Copilot. Interactive terminal menus such as `/model` use the workspace controls instead.

`/usage` in Codex and Copilot opens the account usage dialog and refreshes quota directly. It does not send a prompt or start a model turn.

Use **Refresh models** beside the model list (or in the mobile session controls)
after a CLI upgrade or when a newly available model is missing. It bypasses the
browser and server catalog caches and asks the installed CLIs again. Models and
reasoning levels come from the CLI on the server running Cogpit; Copilot reasoning
controls appear only when the selected model advertises supported levels. Copilot
catalog queries use a fresh CLI process, so a running conversation does not keep
the model list tied to a pre-upgrade CLI process.

On capable Claude models, Ultracode turns on standing multi-agent orchestration for the current session, at whichever effort you pick. It is off until you enable it and does not carry into another session.

The access chip beside the model chip, on Mission Control too, sets what the agent may do without asking. A new install starts in each agent's ask-first mode: **Ask** for Claude Code and Copilot, **Workspace** for Codex. Installs from before this change keep **Full access**, which lets the agent act without asking; it is shown in amber, and Cogpit explains it the first time you choose it. Choose a more restrictive profile to require approvals or limit operations. With **Full access**, Claude Code still stops Bash commands it cannot check for a dangerous `rm`. Cogpit allows the ones that remove nothing and sends the others back to the agent to rewrite with a clear target; it asks you only when the target is `/`, your home or the working folder, or when the agent repeats the command unchanged. Native approval requests show the command or operation and the decisions the runtime accepts. Codex requests from nested subagents also appear in the composer.

For Claude sessions, the MCP selector lets you filter available servers and enable or disable them for the session. Other CLIs use their own configuration.

## Goals and subagents

Set a persistent goal above the composer to track progress, token usage, elapsed time, and available evaluator feedback. Codex goals can use token budgets and pause or resume controls. Claude goals follow Claude Code's native lifecycle.

The session details panel shows recorded subagent status, task, duration, and tool count when the provider exposes them. Agent activity also stays attached to the parent conversation. Available transcript inspection differs by CLI.

## File changes, branching, and rewind

The file changes panel offers a combined diff for the session or a chronological view of individual edits. Filter by turn and group changes by subagent. You can open files in your editor or inspect their git diffs.

A file edit marked "Awaiting review" is a proposal. Its proposed change and result remain in the timeline, but it stays out of applied file summaries and undo. When Claude reports structured file diffs for a shell command, they appear under the command and in file summaries. The command shows any count of omitted file diffs; summaries cover the reported diffs only. Shell diffs do not add undo support for those commands.

Claude Code and Codex sessions use Cogpit's history graph and file-operation reversal for undo, redo, and branches. Copilot uses native fork and rewind, with optional file restoration and no redo. Review the restoration controls before rewinding work.

The Worktrees panel in the **Tools** menu lists active git worktrees, whether they have uncommitted changes, commits ahead, and linked sessions. It also offers PR creation and cleanup controls.

## Browser, terminal, and file editor

The [Browser panel](browser.md) shows the browser your agent is using. Select the same browser and tab to watch it work or interact with the page yourself. The shared default browser retains logins. Named browsers keep separate profiles, and subagents use private temporary browsers.

On desktop, terminals and discovered project scripts share the bottom process panel. Select terminal output to add it to the chat composer. In light mode, terminals use a pale gray-blue background (`#E8EDF3`), dark text (`#263445`), a slate cursor (`#334155`), and darker ANSI colors so prompts and output stay readable. Terminal dividers use `#D7DEE7`.

Claude Code's experimental Code Mode runs only in its own interactive terminal, and needs Opus 5.5, Sonnet 5.5 or a later model. Enable **Configuration → Start Claude Code sessions in Code Mode** and a new Claude session opens in the process panel instead: type and answer prompts there, and the chat shows the transcript as it is written. The first launch asks you to turn Code Mode on in that terminal. A Code Mode session's composer offers its terminal, or **Continue in terminal** once it has stopped; a phone says to continue from a computer. The setting is per machine. It applies to your default account's sessions, not to a provider-account instance, and is not offered where the server signs accounts in. Code Mode sessions cannot take attached images or start in a new worktree.

The project file editor reads and writes files within the project, checks modification times to avoid overwriting concurrent edits, and previews supported content. Use `@` in the composer to mention a file.

In **Project files → All files**, turn on **Show ignored files** to browse and search generated files excluded by Git ignore rules. The browser remembers this choice per host and account. Folders still load only when expanded; Git metadata and symbolic links stay hidden. **Changes** continues to show Git's changed files.

File links in agent replies open in the right-side **Project files** panel, including `file:///` URLs, absolute paths and links outside the project. A `:42` or `#L42` location opens the source at that line; links without a location open Markdown in preview. Bare `file:///` URLs also become clickable. HTTP and HTTPS links continue opening in the browser.

Enable **Configuration → Open files in Cogpit** to route file-change cards and other open-in-editor actions to the built-in editor as well. On remote devices, it reads the file through the hub proxy.

## Usage and process monitoring

Session analytics show available input, output, cache, and context usage, plus tool counts, errors, and duration. Cost estimates use published model prices. If a GPT model has no published USD price, Cogpit leaves cost unavailable. Account plan, credit, and rate-limit data appears where the provider exposes it.

The header performance monitor shows CPU, memory, event-loop, stream, and API activity. The desktop app also breaks down Electron process usage. It polls while open.

The process leak monitor flags suspected orphaned agents, browsers, and scripts, with CPU usage, age, and severity. It scans every agent process on the machine, so its header badge appears only once you have a session. On macOS and Linux, Cogpit automatically cleans up orphaned agent session trees only after they are at least 30 minutes old and appear in two consecutive sweeps. Review and clean up other suspected leaks from the monitor.

## Notifications

Cogpit raises notifications when an agent finishes or needs an answer, including sessions started in a terminal. The notification inbox persists in `~/.cogpit/notifications.json`. Read it with `GET /api/notifications`.

In **Settings → General**, **Enable notifications** controls desktop alerts and push notifications from the selected host. **Desktop notifications** can disable desktop alerts while keeping push enabled. Both default to on; changes apply when saved without restarting. Notification history is kept even when alerts are disabled. These are host settings shared by its clients and require permission to change server configuration.

Desktop notifications use the Cogpit icon and open the relevant session when clicked. They are suppressed when the window is focused and already showing that session. A headless server falls back to `osascript` on macOS. Other headless systems use push notifications.

### Phone push with ntfy

Phone push goes through [ntfy](https://ntfy.sh) when the desktop is unattended: no window, a locked or suspended screen, or 120 seconds without system keyboard or mouse input. Headless servers count as unattended.

Create `~/.cogpit/push.json` with permissions `0600`. Keep the topic private because anyone who knows it can read its notifications.

```json
{ "topic": "your-private-topic", "publicUrl": "https://cogpit.example.com" }
```

| Key | Standalone environment override | Default | Purpose |
| --- | --- | --- | --- |
| `topic` | `CC_COPILOT_UI_NTFY_TOPIC` | Unset | Enables push. Topic must use `[-_A-Za-z0-9]` and be at most 64 characters. |
| `ntfyUrl` | `CC_COPILOT_UI_NTFY_URL` | `https://ntfy.sh` | ntfy server URL. Self-hosted servers work too. |
| `token` | `CC_COPILOT_UI_NTFY_TOKEN` | Unset | Bearer token for a protected topic. |
| `publicUrl` | `CC_COPILOT_UI_PUBLIC_URL` | Unset | Reachable Cogpit URL for notification links. Without it, pushes have no click target. |

Changes to `push.json` take effect without restarting. Restart a standalone service after changing its environment. Legacy `COGPIT_NTFY_*` and `COGPIT_PUBLIC_URL` names remain supported; standalone startup gives the corresponding `CC_COPILOT_UI_*` value precedence. The desktop app uses the legacy names or the config file. No agent notification hooks are required.

## Remote access and multiple devices

Enable Network Access in the desktop app or run a standalone server to connect from another device. The standalone server defaults to HTTP for a trusted private network or VPN. A non-loopback bind requires a network password of at least 6 characters. Use `--https` to require HTTPS browser sessions behind a TLS reverse proxy; the desktop app retains its HTTPS requirement. The [self-hosting guide](self-hosting.md) covers portable builds, forwarding headers, password policy, and session expiry.

The device switcher shows one machine at a time. Use `Ctrl+Cmd+1–9` (`Ctrl+Alt+1–9` on Windows and Linux) to select a machine, `Ctrl+Cmd+0` or `Ctrl+Alt+0` to cycle, or swipe sideways with two fingers on the trackpad wherever nothing on screen scrolls sideways. The machines slide past with dots that show where you are; the machine you land on answers as soon as you let go, and a new swipe catches a slide midway. Turn the swipe off under **Appearance**. Up to five machines you opened stay loaded in the background, so switching back finds each one as you left it: the open session, its scroll position and your drafts.

Each machine keeps its own theme. Choosing one under **Appearance** sets it on the machine on screen, so every computer that opens that machine shows it the same way. A machine running an older Cogpit keeps the choice on your computer only. In team edition, members see the machine's theme and can choose another for themselves; only admins change it for everyone.

Under **Devices → Add device**, enter the address of a Cogpit app with Network Access enabled or a headless server. Use its network password for personal edition, or a username and password for team edition. Cogpit checks connectivity, authentication, bootstrap state, and version differences. The hub proxies traffic to the selected device.

To run a headless box from source:

```bash
CC_COPILOT_UI_PASSWORD='replace-with-your-password' CC_COPILOT_UI_PORT=19384 bun server/standalone.ts
```

Build the web app first with `bun run build:web`, or use [`./build-server.sh`](self-hosting.md#build-a-portable-server-on-rhel-9) to package the runtime and application together. Open `http://<server-ip>:19384`. For HTTPS, add `--https` and configure the TLS proxy separately. Local-only actions such as revealing a folder or opening an external terminal are hidden when viewing a remote machine.

Claude Code and Codex sessions can be shared with a guest through a passphrase-protected link, including sessions on a hub device. The guest gets access to that session. Manage active shares in **Configuration → Network**.

## Configuration, integrations, and shortcuts

**Settings** uses three category tabs: **General** for language, text size and
preferred apps; **Agents** for configuration paths, executables and accounts; and
**Network & sharing** for remote access, passwords and shared sessions. Switching
tabs keeps unsaved edits, and **Save** applies changes across categories. Display
preferences apply and save automatically in this browser. Network settings are
hidden when viewing a remote device or without permission to change server settings.

**Agent files** in the rail beside the workspace browses and edits the installed CLIs' instruction files, settings, and skills at global and project scope. Commands, agents, themes, and MCP configuration appear for CLIs that support them. Cogpit writes changes to disk when you save.

GitHub, ClickUp, Vercel, and Cloudflare panels are read-only integrations. GitHub uses your authenticated `gh` CLI for Actions, pull requests, and issues. ClickUp uses a personal API token and supports a linked list per project. Vercel uses CLI 50.5.1 or newer and the project linked at the exact session root. Cloudflare uses Wrangler 4.65.0 or newer and the nearest Wrangler configuration in the workspace. The [plugin guide](plugins.md) covers setup, installation from signed `.cogpit-plugin` files, and the SDK for building custom panels. Runtime plugins can be installed through Plugins → Install from file without rebuilding Cogpit.

Press `Cmd+K` to open the command palette. Press `?` to see and change keyboard shortcuts, with conflict detection. **Help & docs** in the ⋯ menu and the command palette (and the **Help** menu in the desktop app) link to this documentation, the shortcuts and the issue tracker. Cogpit includes Layered Black, Layered Light, Default Dark, Deep OLED, and Light themes.

Browser sessions without a saved preference default to the white light theme. The moon/sun button in the top-right toolbar switches light and dark mode on desktop browsers and phones. The choice is saved in that browser and restored on reload; existing saved preferences are preserved. The Electron desktop app keeps its dark default. Use **Appearance** in the command palette for the full theme list and chat width settings.

Open **Appearance preferences** from the command palette, or open the general
settings, to adjust **Text size** from 75% to 150% in 5% steps. The default is
100%; at a standard browser font setting, chat text is 14px, secondary labels
are generally 12px, and terminals use 12px. The setting scales interface text,
code and terminals together, applies immediately, and is saved automatically in
this browser. Use the reset button to return to 100%. The preference stays the
same when switching projects or devices, and does not change other browsers.

Choose **Language → 繁體中文** in general settings or Appearance preferences to
switch the interface to Traditional Chinese. **English** remains the default.
The change applies immediately and is saved in this browser, without saving the
server configuration or reloading the page. Prompts, conversation content, project
names, filenames and model names keep their original text.
