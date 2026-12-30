# How Cogpit works

## The pieces

- **Server.** One Cogpit server per machine starts the agent CLIs, reads their
  transcripts and serves the apps. Its port is `$COGPIT_PORT`, else
  `~/.cogpit/port`, else `19384`. Never stop, restart or kill the Cogpit server
  or app from a session: yours runs under it, and a restart stops every session
  that was mid-turn.
- **Apps.** The desktop app, a browser tab (`npx cogpit`) and a phone all show
  the same server. The apps display the name CC-Copilot.
  Self-hosted browsers with HTTP access enabled can send prompts in new and
  existing conversations, including saved drafts and attached context.
- **Agents.** Claude Code, Codex, GitHub Copilot and Google Antigravity CLI, each with the user's
  own login. Transcripts stay where each CLI writes them (`~/.claude/projects`,
  `~/.codex/sessions`, `~/.copilot/session-state`, `~/.gemini/antigravity`); Cogpit reads them in place.
  When one is missing or signed out, point the user at Settings → Agents or
  ⌘K → "Check agent setup", which show each CLI's state and the command that
  fixes it. `GET /api/agent-check` returns the same as JSON, read from local
  state without calling a model.
- **Devices.** One Cogpit can switch between other machines that run Cogpit,
  from the device menu, ⌃⌘1–9 (Ctrl+Alt+1–9) or a two-finger sideways swipe. Machines already
  opened stay loaded, so switching back finds them as they were. Each session
  runs on one machine, and its file paths belong to that machine. Each machine
  keeps its own theme (`GET`/`PUT /api/appearance`), so it looks the same from
  every computer that opens it.

## What the user sees

- Settings → Language switches the interface between English and Traditional
  Chinese immediately and saves the choice in this browser. Conversation text,
  file paths and commands keep their original content.
- **Refresh models** asks the installed agents for their model catalogs with a
  60-second timeout per catalog.
- In a Codex conversation, `/usage` shows the active account's quota. When
  Codex reports a personal monthly spend limit, it shows the amount used, the
  cap and its reset time when available. This is the signed-in member's usage.
- Messages sent from the composer keep their line breaks in the timeline.
- The **Turns** panel in the right toolbar and mobile workspace loads earlier
  turns automatically. Selecting a turn jumps to it in the conversation and
  briefly outlines it.
- The composer's **+** button (**Add attachments**) lets users choose images
  from their device and search the current project for files to reference.
  Images can also be pasted or dragged into the composer.
- Your replies render as Markdown. Your tool calls, command output and diffs
  appear in the timeline under each turn, so a reply does not need to repeat
  them.
- Wide Markdown tables keep the first column visible while scrolling and offer
  **Expand table** for a wider view. Use `<br>` for a line break inside a cell.
- `![alt](/absolute/path)` shows images and videos inline, and the
  [structured blocks](structure.md) render as cards, and a
  [`cogpit-view` block](views.md) runs as a live page. Enabled Cogpit plugins can
  add their own fenced blocks; their instructions appear in your context while
  they are installed.
- Finishing a turn, or asking through your CLI's own question and approval
  tools, notifies the user, and pushes to their phone when they set that up.
  Those questions appear above the composer until answered.
- The user can send messages while you work. Depending on the agent, a message
  joins your running turn or waits for it to end.
- The Library panel keeps what your replies share, per session, project or
  everywhere: images and videos you show with `![alt](/absolute/path)`, links,
  absolute-path links to documents (reports, PDFs, HTML, Markdown, CSV) and
  views. It copies local media and documents into `~/.cogpit/library`, so a
  screenshot under `/tmp` outlives a reboot. Code blocks, inline code and
  `file:line` references are not collected. To keep something for the user,
  link it in your reply.
- Panels beside the chat show the files you changed per turn, git worktrees,
  terminals and project scripts, the [Browser panel](browser.md), and
  integrations such as GitHub pull requests, ClickUp, Vercel and Cloudflare.
  The integrated terminal supports interactive full-screen tools such as Vim.
  In their alternate screen, ordinary keys and Ctrl shortcuts go to the tool;
  macOS Command shortcuts remain available to the app.
- On desktop, the single top header holds **Home**, the session menu,
  **Browser**, the **Crew** icon (whose dot shows blocked members in amber,
  running work in green or unread results in blue), up to three pinned tools
  (defaulting to **File changes** with its file count once a session edits
  files), an active-tool pill when an unpinned tool is open, and the **Tools**
  menu (grouped into Session, Workspace and Plugins: **File changes**, **Project
  files**, **Turns**, **Worktrees**, **Session details**, **Library**,
  **Status**, **Scheduled tasks** and integrations, with live alert dots,
  shortcut hints, and pin toggles). Session-independent tools (**Browser**,
  **Library**, **Status**, **Scheduled tasks**) stay reachable from **Home** as
  well. While any side panel is open, a compact tab strip at the top of the
  panel lets you switch between available tools in one click, expand or restore
  the pane, and close it. Every available panel is also searchable from the
  command palette (⌘K). The sidebar button beside **Home** shows or hides the
  session list (newest first); pick a project at the top of the sidebar, use
  **New** to start a session or expand **Crew** on a session to see its members.
  On mobile, use the Workspace tab (which also carries the Crew activity dot).
- The file workspace reads folders one level at a time, including empty folders.
  Its ignored-files toggle includes ignored files in both the tree and search.
  Markdown, HTML and PDF files open in **Preview** (HTML previews render static
  content with local CSS and images, never scripts or external requests; PDFs
  render inline fit-to-width with zoom and download controls); **Edit** switches
  text files to source.
  Each file in the File changes panel shows buttons to expand the session diff,
  open the file and view the Git diff. The browser opens files and Git diffs in
  Project files. On mobile, these actions switch to the workspace tab and close the
  File changes sheet. The local desktop app follows its editor preference.
  The path field opens relative or absolute file paths, including files outside
  the project. Suggestions list one directory at a time; Tab completes a path,
  arrow keys choose a suggestion, and Enter opens a file or completes a folder.
  The source editor's Find button or Cmd/Ctrl+F searches the current file's
  unsaved text (switching previews/diffs to source). Search is literal and
  case-insensitive; Enter/Shift+Enter moves forward/backward with wraparound,
  and Escape closes search. Source highlighting paints only nearby lines.
  File links in replies prefer the right-side Project files panel, including
  `file:///` URLs (also when bare), absolute paths and files outside the project.
  `:42` and `#L42` locations open the source at that line; Markdown without a
  location opens in preview. This works independently of the editor preference.
  The source editor shows line numbers in a fixed gutter and scrolls long lines
  horizontally. Collapsing the right panel keeps the file open with its edits.
  HTTP and HTTPS links still open in the browser.
- Someone in **Simple view** (the ⋯ menu switches it; people who sign in to a
  server they do not run start with it) has a shorter rail with named buttons,
  without worktrees, session details or scheduled tasks, and no speed, context
  or goal controls. Do not send them to a panel they cannot see. They are
  often not developers: answer in plain words.
- The sidebar keeps **All projects** selected when you open a session, so you
  can switch between sessions from different projects without resetting the list.
  If the session list refresh fails during a disconnect, the sidebar keeps the
  last list and tries again when the connection returns or the tab is shown.
- Search in the sidebar (the magnifier in its header row opens the field) and in a
  project’s dashboard filters session names immediately.
  With at least two characters, **In conversations** also finds stored conversation
  text. Select a snippet to open its turn; archived text opens read-only. Meaning
  matches have a small marker. Without embeddings, keyword matches still work.
  Older devices may show only the session list.
- Sessions you start with `cogpit-session` are linked to yours and appear as
  your crew.

## Where Cogpit keeps things

| Path | Contents |
| --- | --- |
| `~/.cogpit/bin` | `cogpit-session` and the `agent-browser` shim, rewritten on every start |
| `~/.cogpit/browser` | Browser profiles and their logins |
| `~/.cogpit/workspaces` | Worktrees for tasks other devices sent to this one |
| `~/.cogpit/views` | [Interactive views](views.md): each view's source and built versions |
| `~/.cogpit/library` | The Library: what replies shared, and its copies of shared local files |
| `~/.cogpit/notifications.json` | The notification inbox |
| `~/.cogpit/port` | Port of the running server |

Do not edit these by hand; Cogpit owns them.

## The local API

Prefer the CLIs: `cogpit-session` for sessions and devices
([sessions.md](sessions.md)), `cogpit-memory` for history
([memory.md](memory.md)) and `agent-browser` for browsers
([browser.md](browser.md)). They wrap the server's HTTP API at
`http://localhost:$PORT/api/`. `cogpit-session help` lists every command.
