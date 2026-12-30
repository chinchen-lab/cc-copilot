import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useState } from "react"
import ReactMarkdown from "react-markdown"
import { GroupedFileCard } from "@/components/FileChangesPanel/GroupedFileCard"
import { ProjectFilesPanel } from "@/components/ProjectFilesPanel"
import { markdownComponents, markdownPlugins, markdownUrlTransform } from "@/components/timeline/markdown-components"
import { useProjectWorkspace } from "@/hooks/useProjectWorkspace"
import { __resetFileOpenerForTest, openFile, openFileInWorkspace, setBuiltInEditorEnabled } from "@/lib/fileOpener"
import readme from "../../../README.md?raw"

const mocks = vi.hoisted(() => ({ authFetch: vi.fn(), jsonFetch: vi.fn().mockResolvedValue({}) }))
vi.mock("@/lib/auth", () => ({ authFetch: mocks.authFetch, jsonFetch: mocks.jsonFetch, authUrl: (path: string) => path }))
vi.mock("@/hooks/useRevealNearViewport", () => ({ useRevealNearViewport: () => ({ ref: null, revealed: false }) }))

function jsonResponse(data: unknown, ok = true, status = ok ? 200 : 500) {
  return { ok, status, json: async () => data }
}

function getCodeLine(text: string) {
  return screen.getByText((_, element) => element?.textContent === text
    && !Array.from(element.children).some(child => child.textContent === text))
}

/** Mirror of the server's directory listing so tree requests see the same files as search. */
function treeResponse(files: string[], url: string) {
  const directory = new URL(url, "http://localhost").searchParams.get("dir") ?? ""
  const prefix = directory ? `${directory}/` : ""
  const names = new Map<string, "file" | "directory">()
  for (const file of files) {
    if (!file.startsWith(prefix)) continue
    const rest = file.slice(prefix.length)
    const slash = rest.indexOf("/")
    if (slash === -1) names.set(rest, "file")
    else names.set(rest.slice(0, slash), "directory")
  }
  const entries = [...names].map(([name, type]) => ({ name, type }))
  return jsonResponse({ entries, scanLimited: false })
}

const PROJECT_FILES = ["src/App.tsx", "README.md"]

describe("ProjectFilesPanel", () => {
  beforeEach(() => {
    localStorage.clear()
    mocks.jsonFetch.mockClear()
    mocks.authFetch.mockReset()
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/git-status")) {
        return Promise.resolve(jsonResponse({
          isRepository: true,
          branch: "main",
          upstream: "origin/main",
          ahead: 1,
          behind: 0,
          files: [{ path: "src/App.tsx", indexStatus: " ", workTreeStatus: "M" }],
        }))
      }
      if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(PROJECT_FILES, url))
      if (url.startsWith("/api/project-files")) {
        return Promise.resolve(jsonResponse({ files: PROJECT_FILES, totalMatches: 2, scanLimited: false }))
      }
      if (url.startsWith("/api/project-file?") && !init?.method) {
        const content = url.includes("README") ? "# Cogpit\n\nSome *docs*.\n" : "const value = 1\n"
        return Promise.resolve(jsonResponse({ content, mtimeMs: 10, size: content.length }))
      }
      if (url.startsWith("/api/git-diff")) {
        return Promise.resolve(jsonResponse({
          path: "src/App.tsx",
          original: "const value = 1\n",
          current: "const value = 2\n",
          binary: false,
          tooLarge: false,
        }))
      }
      if (url === "/api/project-file" && init?.method === "PUT") {
        return Promise.resolve(jsonResponse({ ok: true, mtimeMs: 20, size: 16 }))
      }
      throw new Error(`Unexpected request: ${url}`)
    })
  })

  it("shows ignored files in the tree and search only when enabled and remembers the choice", async () => {
    const user = userEvent.setup()
    const fetch = mocks.authFetch.getMockImplementation()!
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
      const files = [...PROJECT_FILES, ...(url.includes("includeIgnored=1") ? ["generated.log"] : [])]
      if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(files, url))
      if (url.startsWith("/api/project-files?")) {
        const query = new URL(url, "http://localhost").searchParams.get("q") ?? ""
        const matches = files.filter(file => file.includes(query))
        return Promise.resolve(jsonResponse({ files: matches, totalMatches: matches.length, scanLimited: false }))
      }
      return fetch(url, init)
    })
    const view = render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
    await screen.findByRole("button", { name: /README\.md/ })
    const toggle = screen.getByRole("switch", { name: "Show ignored files" })
    expect(toggle).not.toBeChecked()
    expect(screen.queryByRole("button", { name: "generated.log" })).not.toBeInTheDocument()
    await user.click(toggle)
    expect(await screen.findByRole("button", { name: "generated.log" })).toBeInTheDocument()
    await user.type(screen.getByRole("textbox", { name: "Search project files" }), "generated")
    await waitFor(() => expect(mocks.authFetch.mock.calls.some(([url]) => String(url).includes("q=generated&") && String(url).includes("includeIgnored=1"))).toBe(true))
    await screen.findByRole("button", { name: "generated.log" })
    await user.click(toggle)
    await waitFor(() => expect(screen.queryByRole("button", { name: "generated.log" })).not.toBeInTheDocument())
    await user.click(toggle)
    await screen.findByRole("button", { name: "generated.log" })
    view.unmount()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
    expect(screen.getByRole("switch", { name: "Show ignored files" })).toBeChecked()
    expect(await screen.findByRole("button", { name: "generated.log" })).toBeInTheDocument()
  })

  it("keeps unsaved editor contents while toggling ignored files", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
    await user.click(await screen.findByRole("button", { name: "src" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))
    const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
    fireEvent.change(editor, { target: { value: "unsaved draft" } })
    const toggle = screen.getByRole("switch", { name: "Show ignored files" })
    await user.click(toggle)
    await user.click(toggle)
    expect(editor).toHaveValue("unsaved draft")
    expect(screen.getByText("Unsaved")).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("defers git status, tree, and openRequest fetches while inactive and aborts git status on unmount", async () => {
    let statusSignal: AbortSignal | undefined
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/git-status")) {
        statusSignal = init?.signal ?? undefined
        return new Promise(() => {})
      }
      if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(PROJECT_FILES, url))
      if (url.startsWith("/api/project-file?")) {
        return Promise.resolve(jsonResponse({ content: "const value = 1\n", mtimeMs: 10, size: 16 }))
      }
      throw new Error(`Unexpected request: ${url}`)
    })

    const view = render(
      <ProjectFilesPanel
        cwd="/workspace/huge"
        active={false}
        openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }}
        onClose={vi.fn()}
      />,
    )
    expect(mocks.authFetch).not.toHaveBeenCalled()

    view.rerender(
      <ProjectFilesPanel
        cwd="/workspace/huge"
        active
        openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }}
        onClose={vi.fn()}
      />,
    )
    await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
    expect(statusSignal).toBeDefined()
    expect(statusSignal?.aborted).toBe(false)

    view.unmount()
    expect(statusSignal?.aborted).toBe(true)
  })

  it("virtualizes large changed-file lists without mounting every row", async () => {
    const user = userEvent.setup()
    const manyChanges = Array.from({ length: 500 }, (_, i) => ({
      path: `src/file-${i}.ts`,
      indexStatus: " ",
      workTreeStatus: "M",
    }))
    mocks.authFetch.mockImplementation((url: string) => {
      if (url.startsWith("/api/git-status")) {
        return Promise.resolve(jsonResponse({ isRepository: true, branch: "main", files: manyChanges }))
      }
      if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(PROJECT_FILES, url))
      throw new Error(`Unexpected request: ${url}`)
    })

    render(<ProjectFilesPanel cwd="/workspace/huge" onClose={vi.fn()} />)
    await user.click(await screen.findByRole("button", { name: "Changes" }))
    await waitFor(() => expect(screen.queryAllByRole("button", { name: /file-/ }).length).toBeLessThan(100))
  })

  it("finds literal text in edited source, navigates both directions and wraps", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }} />)
    const editor = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Editing src/App.tsx" })
    fireEvent.change(editor, { target: { value: "a.b\nA.B\naXb" } })
    editor.focus()
    const globalFind = vi.fn()
    window.addEventListener("keydown", globalFind)
    await user.keyboard("{Control>}f{/Control}")
    window.removeEventListener("keydown", globalFind)
    expect(globalFind.mock.calls.some(([event]) => event.key === "f")).toBe(false)
    const search = screen.getByRole("textbox", { name: "Find in file" })
    await user.type(search, "a.b")
    expect(screen.getByText("1 / 2")).toBeInTheDocument()
    expect(editor.selectionStart).toBe(0)
    expect(editor.selectionEnd).toBe(3)
    expect(document.querySelector("mark")).toHaveTextContent("a.b")
    expect(search).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(editor.selectionStart).toBe(4)
    await user.keyboard("{Enter}")
    expect(editor.selectionStart).toBe(0)
    await user.keyboard("{Shift>}{Enter}{/Shift}")
    expect(editor.selectionStart).toBe(4)
    await user.clear(search)
    await user.type(search, "absent")
    expect(screen.getByText("No matches")).toBeInTheDocument()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("textbox", { name: "Find in file" })).not.toBeInTheDocument()
    expect(editor).toHaveFocus()
    expect(editor).toHaveValue("a.b\nA.B\naXb")
  })

  it("opens source search from a Markdown preview", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "README.md", mode: "edit", token: 1 }} />)
    await screen.findByLabelText("Preview of README.md")
    await user.click(screen.getByRole("button", { name: "Find in file" }))
    await user.type(await screen.findByRole("textbox", { name: "Find in file" }), "docs")
    const editor = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Editing README.md" })
    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe("docs")
  })

  it("focuses search when the editor is loaded from a cold diff view", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "src/App.tsx", mode: "diff", token: 1 }} />)
    await waitFor(() => expect(getCodeLine("const value = 2")).toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Find in file" }))
    expect(await screen.findByRole("textbox", { name: "Find in file" })).toHaveFocus()
  })

  it("selects the right text in a CRLF file and supports keyboard activation of the search controls", async () => {
    const fetch = mocks.authFetch.getMockImplementation()!
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => url.startsWith("/api/project-file?")
      ? Promise.resolve(jsonResponse({ content: "one\r\ntwo\r\ntarget", mtimeMs: 1, size: 16 }))
      : fetch(url, init))
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }} />)
    const editor = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Editing src/App.tsx" })
    await user.click(screen.getByRole("button", { name: "Find in file" }))
    await user.type(screen.getByRole("textbox", { name: "Find in file" }), "target")
    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe("target")
    expect(document.querySelector("mark")).toHaveTextContent("target")
    screen.getByRole("button", { name: "Close file search" }).focus()
    await user.keyboard("{Enter}")
    expect(screen.queryByRole("textbox", { name: "Find in file" })).not.toBeInTheDocument()
  })

  it.each(["edit", "diff"] as const)("ignores a delayed %s response when another file has been opened", async mode => {
    let resolveOld!: (data: ReturnType<typeof jsonResponse>) => void
    const pending = new Promise<ReturnType<typeof jsonResponse>>((resolve) => { resolveOld = resolve })
    const fetch = mocks.authFetch.getMockImplementation()!
    const oldEndpoint = mode === "diff" ? "/api/git-diff?" : "/api/project-file?"
    const oldRead = vi.fn<(signal?: AbortSignal | null) => Promise<ReturnType<typeof jsonResponse>>>(() => pending)
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) =>
      url.startsWith(oldEndpoint) && url.includes("old.ts") ? oldRead(init?.signal) : fetch(url, init))
    const { rerender } = render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "old.ts", mode, token: 1 }} />)
    await waitFor(() => expect(oldRead).toHaveBeenCalled())
    rerender(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "src/App.tsx", mode, token: 2 }} />)
    expect(oldRead).toHaveBeenCalledWith(expect.objectContaining({ aborted: true }))
    const editor = () => screen.getByRole("textbox", { name: "Editing src/App.tsx" })
    if (mode === "edit") await waitFor(() => expect(editor()).toHaveValue("const value = 1\n"))
    else await waitFor(() => expect(getCodeLine("const value = 2")).toBeInTheDocument())

    await act(async () => resolveOld(jsonResponse({
      path: "old.ts", content: "old content", mtimeMs: 10, size: 11,
      original: "", current: "old content", binary: false, tooLarge: false,
    })))
    if (mode === "edit") expect(editor()).toHaveValue("const value = 1\n")
    else expect(getCodeLine("const value = 2")).toBeInTheDocument()
  })

  it("uses the pre-rename path in a routed diff once git status arrives", async () => {
    let finishStatus!: (data: ReturnType<typeof jsonResponse>) => void
    const status = new Promise<ReturnType<typeof jsonResponse>>((resolve) => { finishStatus = resolve })
    const fetch = mocks.authFetch.getMockImplementation()!
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) =>
      url.startsWith("/api/git-status?") ? status : fetch(url, init))
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "src/App.tsx", mode: "diff", token: 1 }} />)
    await waitFor(() => expect(mocks.authFetch.mock.calls.some(([url]) =>
      String(url).startsWith("/api/git-diff?") && !String(url).includes("originalPath="),
    )).toBe(true))

    await act(async () => finishStatus(jsonResponse({
      isRepository: true,
      files: [{ path: "src/App.tsx", originalPath: "src/Old.tsx", indexStatus: "R", workTreeStatus: " " }],
    })))
    await waitFor(() => expect(mocks.authFetch.mock.calls.some(([url]) =>
      String(url).startsWith("/api/git-diff?") && String(url).includes("originalPath=src%2FOld.tsx"),
    )).toBe(true))
  })

  it("guards opening a typed absolute path inside the project when edits are unsaved", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()}
      openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }} />)
    const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
    fireEvent.change(editor, { target: { value: "unsaved" } })
    const path = screen.getByRole("combobox", { name: "Open file by path" })
    fireEvent.change(path, { target: { value: "/workspace/cogpit/README.md" } })
    fireEvent.keyDown(path, { key: "Enter" })
    await user.click(await screen.findByRole("button", { name: "Keep editing" }))
    expect(editor).toHaveValue("unsaved")
    fireEvent.keyDown(path, { key: "Enter" })
    await user.click(await screen.findByRole("button", { name: "Discard changes" }))
    expect(await screen.findByLabelText("Preview of README.md")).toBeInTheDocument()
  })

  it("numbers source lines, including blank lines, and updates as the file changes", async () => {
    render(
      <ProjectFilesPanel
        cwd="/workspace/cogpit"
        onClose={vi.fn()}
        openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }}
      />,
    )

    const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
    expect(editor).toHaveAttribute("wrap", "off")
    expect(screen.getByText("1 2").parentElement).toHaveAttribute("aria-hidden", "true")

    fireEvent.change(editor, { target: { value: "const value = 1\n\nexport { value }" } })
    expect(screen.getByText("1 2 3").textContent).toBe("1\n2\n3")

    fireEvent.change(editor, { target: { value: "" } })
    expect(screen.queryByText("1 2 3")).not.toBeInTheDocument()
    expect(screen.getByText("1")).toBeInTheDocument()
  })

  it("searches, opens, edits, and saves project files", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    expect(await screen.findByText("main")).toBeInTheDocument()
    expect(screen.getByText("↑ 1")).toBeInTheDocument()
    await user.type(screen.getByRole("textbox", { name: "Search project files" }), "app")
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))

    const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
    fireEvent.change(editor, { target: { value: "const value = 2\n" } })
    expect(screen.getByText("Unsaved")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument())
    const saveCall = mocks.authFetch.mock.calls.find((call) => call[0] === "/api/project-file")
    expect(JSON.parse(saveCall?.[1]?.body as string)).toEqual({
      cwd: "/workspace/cogpit",
      path: "src/App.tsx",
      content: "const value = 2\n",
      expectedMtimeMs: 10,
    })
  })

  it("keeps unsaved edits when browsing files on a phone and reopening the same file", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
    await user.click(await screen.findByRole("button", { name: "src" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))
    fireEvent.change(await screen.findByRole("textbox", { name: "Editing src/App.tsx" }), { target: { value: "unsaved draft" } })
    await user.click(screen.getByRole("button", { name: "Back to file browser" }))
    await user.click(screen.getByRole("button", { name: /App\.tsx/ }))
    expect(screen.getByRole("textbox", { name: "Editing src/App.tsx" })).toHaveValue("unsaved draft")
    expect(screen.getByText("Unsaved")).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("keeps conflict errors visible without marking the edit saved", async () => {
    const user = userEvent.setup()
    mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
      if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(["src/App.tsx"], url))
      if (url.startsWith("/api/project-file?") && !init?.method) {
        return Promise.resolve(jsonResponse({ content: "one", mtimeMs: 10, size: 3 }))
      }
      return Promise.resolve(jsonResponse({ error: "File changed on disk. Reload it before saving." }, false, 409))
    })
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.click(await screen.findByRole("button", { name: "src" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))
    fireEvent.change(await screen.findByRole("textbox", { name: "Editing src/App.tsx" }), { target: { value: "two" } })
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("File changed on disk")
    expect(screen.getByText("Unsaved")).toBeInTheDocument()
  })

  it("asks before discarding edits to switch files or close the workspace", async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={onClose} />)

    await user.click(await screen.findByRole("button", { name: "src" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))
    fireEvent.change(await screen.findByRole("textbox", { name: "Editing src/App.tsx" }), {
      target: { value: "const value = 2\n" },
    })

    await user.click(screen.getByRole("button", { name: /README\.md/ }))
    expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeInTheDocument()
    expect(screen.getByLabelText("Editing src/App.tsx")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Keep editing" }))

    await user.click(screen.getByRole("button", { name: /README\.md/ }))
    await user.click(await screen.findByRole("button", { name: "Discard changes" }))
    await screen.findByLabelText("Preview of README.md")
    await user.click(screen.getByRole("button", { name: "Edit" }))
    const readmeEditor = await screen.findByRole("textbox", { name: "Editing README.md" })
    fireEvent.change(readmeEditor, { target: { value: "changed readme" } })

    await user.click(screen.getByRole("button", { name: "Close project files" }))
    expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Discard changes" }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(readmeEditor).toHaveValue("# Cogpit\n\nSome *docs*.\n")
  })

  it("filters the browser to whole-worktree changes", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.click(await screen.findByRole("button", { name: "Changes" }))

    expect(screen.getByRole("button", { name: /App\.tsx/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /README\.md/ })).not.toBeInTheDocument()
    expect(screen.getByText("M")).toHaveAttribute("title", "Modified")
  })

  it("diffs a changed file against the last commit", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.click(await screen.findByRole("button", { name: "Changes" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))

    await waitFor(() => {
      expect(getCodeLine("const value = 1")).toBeInTheDocument()
      expect(getCodeLine("const value = 2")).toBeInTheDocument()
    })
    expect(screen.getByText("+1")).toBeInTheDocument()
    expect(screen.getByText("-1")).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: "Editing src/App.tsx" })).not.toBeInTheDocument()
  })

  it("opens the editor for a changed file on request", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.click(await screen.findByRole("button", { name: "Changes" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))
    await waitFor(() => expect(getCodeLine("const value = 2")).toBeInTheDocument())
    await user.click(screen.getByRole("button", { name: "Edit" }))

    expect(await screen.findByRole("textbox", { name: "Editing src/App.tsx" })).toHaveValue("const value = 1\n")
  })

  it("opens unchanged files without diffing them", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.click(await screen.findByRole("button", { name: /README\.md/ }))

    expect(await screen.findByLabelText("Preview of README.md")).toBeInTheDocument()
    expect(mocks.authFetch.mock.calls.some((call) => String(call[0]).startsWith("/api/git-diff"))).toBe(false)
  })

  describe("HTML files", () => {
    const markup = '<link rel="stylesheet" href="theme.css"><h1>Report</h1><img src="../mark.svg"><script>bad()</script>'

    beforeEach(() => {
      mocks.authFetch.mockImplementation(async (url: string, init?: { method?: string }) => {
        if (url.startsWith("/api/git-status")) return jsonResponse({ isRepository: true, files: [{ path: "docs/report.html", indexStatus: " ", workTreeStatus: "M" }] })
        if (url.startsWith("/api/project-files/tree")) return treeResponse(["docs/report.html", "docs/theme.css", "mark.svg"], url)
        if (url.startsWith("/api/git-diff?")) return jsonResponse({ path: "docs/report.html", original: "<h1>Old</h1>", current: markup, binary: false, tooLarge: false })
        if (url.includes("theme.css")) return jsonResponse({ content: "h1 { color: blue }", mtimeMs: 1, size: 17 })
        if (url.startsWith("/api/project-file?")) return jsonResponse({ content: markup, mtimeMs: 10, size: markup.length })
        if (url.startsWith("/api/local-file?")) return { ok: true, headers: new Headers({ "content-type": "image/svg+xml" }), blob: async () => new Blob(["<svg/>"], { type: "image/svg+xml" }) }
        if (init?.method === "PUT") return jsonResponse({ ok: true, mtimeMs: 20, size: 16 })
        throw new Error(`Unexpected request: ${url}`)
      })
    })

    it("previews local assets in an isolated frame and saves only the edited source", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} />)
      await user.click(await screen.findByRole("button", { name: "docs" }))
      await user.click(await screen.findByRole("button", { name: /report\.html/ }))
      const title = "Preview of docs/report.html"
      const frame = await screen.findByTitle(title)
      expect(frame).toHaveAttribute("sandbox", "")
      expect(frame).toHaveAttribute("referrerpolicy", "no-referrer")
      const html = frame.getAttribute("srcdoc")!
      expect(html).toContain("<h1>Report</h1>")
      expect(html).toContain("data:image/svg+xml")
      expect(html).toContain("h1 { color: blue }")
      expect(html).toContain("default-src 'none'")
      expect(html).toContain("data-cogpit-fit")
      expect(html).not.toContain("bad()")
      expect(mocks.authFetch.mock.calls.map(([url]) => decodeURIComponent(url))).toContain("/api/local-file?path=/repo/mark.svg")
      await user.click(screen.getByRole("button", { name: "Edit" }))
      const editor = await screen.findByRole("textbox", { name: "Editing docs/report.html" })
      expect(editor).toHaveValue(markup)
      const edited = "<h2>Draft</h2>"
      fireEvent.change(editor, { target: { value: edited } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      expect((await screen.findByTitle(title)).getAttribute("srcdoc")).toContain(edited)
      expect(screen.getByText("Unsaved")).toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "Save" }))
      await screen.findByText("Saved")
      expect(JSON.parse(mocks.authFetch.mock.calls.find(([url]) => url === "/api/project-file")![1].body).content).toBe(edited)
    })

    it("wraps wide HTML tables and injects fit-width styles so previews do not overflow", async () => {
      const user = userEvent.setup()
      const wideMarkup = '<div style="width: 1200px"><table><tr><td>Col 1</td><td>Col 2</td></tr></table></div>'
      render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} openRequest={{ file: "docs/report.html", mode: "edit", line: 1, token: 2 }} />)
      const editor = await screen.findByRole("textbox", { name: "Editing docs/report.html" })
      fireEvent.change(editor, { target: { value: wideMarkup } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      const html = (await screen.findByTitle("Preview of docs/report.html")).getAttribute("srcdoc")!
      expect(html).toContain("data-cogpit-table-wrap")
      expect(html).toContain("overflow-x: hidden !important")
    })

    it("opens PDF files directly in preview without fetching text source or showing Edit/Save", async () => {
      const user = userEvent.setup()
      const onAddToPrompt = vi.fn()
      mocks.authFetch.mockImplementation(async (url: string) => {
        if (url.startsWith("/api/git-status")) return jsonResponse({ isRepository: true, files: [] })
        if (url.startsWith("/api/project-files/tree")) return treeResponse(["docs/manual.pdf"], url)
        if (url.startsWith("/api/project-file?") && url.includes("raw=1")) {
          return { ok: false, json: async () => ({ error: "Preview stub" }) }
        }
        throw new Error(`Unexpected request: ${url}`)
      })

      render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} onAddToPrompt={onAddToPrompt} />)
      await user.click(await screen.findByRole("button", { name: "docs" }))
      await user.click(await screen.findByRole("button", { name: /manual\.pdf/ }))

      expect(await screen.findByLabelText("Preview of docs/manual.pdf")).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Find in file" })).not.toBeInTheDocument()
      expect(mocks.authFetch.mock.calls.some(([url]) => String(url).startsWith("/api/project-file?") && !String(url).includes("raw=1"))).toBe(false)

      await user.click(screen.getByRole("button", { name: "Reference file in prompt" }))
      expect(onAddToPrompt).toHaveBeenCalledWith({ path: "docs/manual.pdf" })
    })

    it("opens line targets in source and ignores external or out-of-project assets", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} openRequest={{ file: "index.HTM", mode: "edit", line: 1, token: 1 }} />)
      const editor = await screen.findByRole("textbox", { name: "Editing index.HTM" })
      fireEvent.change(editor, { target: { value: '<meta http-equiv="refresh" content="0; url=https://example.org"><img src="../secret.png"><img src="https://example.org/photo.jpg"><link rel="stylesheet" href="%2e%2e/out.css"><p>OK</p>' } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      const html = (await screen.findByTitle("Preview of index.HTM")).getAttribute("srcdoc")!
      expect(html).toContain("<p>OK</p>")
      expect(html).not.toMatch(/refresh|example\.org|secret.png|out.css/)
      expect(mocks.authFetch.mock.calls.some(([url]) => /secret|example\.org|out.css/.test(url))).toBe(false)
    })

    it("keeps text readable when a stylesheet is missing and skips oversized images", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} openRequest={{ file: "page.html", mode: "edit", line: 1, token: 1 }} />)
      const editor = await screen.findByRole("textbox", { name: "Editing page.html" })
      const blob = vi.fn()
      mocks.authFetch.mockImplementation(async (url: string) => {
        if (url.startsWith("/api/local-file?")) {
          return { ok: true, headers: new Headers({ "content-type": "image/png", "content-length": "48000000" }), blob }
        }
        throw new Error("Missing stylesheet")
      })
      fireEvent.change(editor, { target: { value: '<link rel="stylesheet" href="missing.css"><img src="large.png"><p>Readable</p>' } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      expect((await screen.findByTitle("Preview of page.html")).getAttribute("srcdoc")).toContain("<p>Readable</p>")
      expect(blob).not.toHaveBeenCalled()
    })

    it("loads an HTML preview when switching from a diff", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} openRequest={{ file: "docs/report.html", mode: "diff", token: 1 }} />)
      await user.click(await screen.findByRole("button", { name: "Preview" }))
      expect((await screen.findByTitle("Preview of docs/report.html")).getAttribute("srcdoc")).toContain("<h1>Report</h1>")
    })

    it("previews HTML over self-hosted HTTP without secure-context Web Crypto", async () => {
      const getRandomValues = crypto.getRandomValues.bind(crypto)
      vi.stubGlobal("crypto", { getRandomValues })
      try {
        render(<ProjectFilesPanel cwd="/repo" onClose={vi.fn()} openRequest={{ file: "docs/report.html", mode: "edit", token: 1 }} />)
        const frame = await screen.findByTitle("Preview of docs/report.html")
        expect(frame.getAttribute("srcdoc")).toContain("<h1>Report</h1>")
        expect(frame.getAttribute("srcdoc")).toContain("h1 { color: blue }")
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it("sanitizes SVG xlink links, accepts case-insensitive stylesheet rel, and tolerates malformed stylesheet JSON", async () => {
      const user = userEvent.setup()
      mocks.authFetch.mockImplementation(async (url: string) => {
        if (url.startsWith("/api/git-status")) return jsonResponse({ isRepository: false, files: [] })
        if (url.startsWith("/api/project-files/tree")) return treeResponse(["page.html", "theme.css", "bad.css", "img/logo.png"], url)
        if (url.includes("theme.css")) return jsonResponse({ content: "p { font-weight: bold }", mtimeMs: 1, size: 23 })
        if (url.includes("bad.css")) return jsonResponse({})
        if (url.startsWith("/api/project-file?")) return jsonResponse({ content: "", mtimeMs: 10, size: 0 })
        if (url.startsWith("/api/local-file?")) return { ok: true, headers: new Headers({ "content-type": "image/png" }), blob: async () => new Blob(["png"], { type: "image/png" }) }
        throw new Error(`Unexpected request: ${url}`)
      })
      render(<ProjectFilesPanel cwd={"C:\\repo"} onClose={vi.fn()} openRequest={{ file: "page.html", mode: "edit", line: 1, token: 1 }} />)
      const editor = await screen.findByRole("textbox", { name: "Editing page.html" })
      fireEvent.change(editor, {
        target: {
          value: '<link rel="Stylesheet" href="/theme.css"><link rel="stylesheet" href="bad.css"><a href="#top">Top</a><a href="https://evil.example">Ext</a><svg><a xlink:href="https://evil.example/svg"><text>Bad</text></a><a xlink:href="#ok"><text>Ok</text></a></svg><img src="img/logo.png"><p>Safe</p>',
        },
      })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      const html = (await screen.findByTitle("Preview of page.html")).getAttribute("srcdoc")!
      expect(html).toContain("p { font-weight: bold }")
      expect(html).toContain('href="#top"')
      expect(html).toContain('href="#ok"')
      expect(html).not.toContain("evil.example")
      expect(html).toContain("data:image/png")
      expect(mocks.authFetch.mock.calls.map(([url]) => decodeURIComponent(url))).toContain("/api/local-file?path=C:\\repo\\img\\logo.png")
    })
  })

  describe("markdown files", () => {
    it("renders the real README's HTML title, aligned paragraphs and Markdown images", async () => {
      const user = userEvent.setup()
      const fetch = mocks.authFetch.getMockImplementation()!
      mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith("/api/project-file?") && !init?.method) return Promise.resolve(jsonResponse({ content: readme, mtimeMs: 10, size: readme.length }))
        return fetch(url, init)
      })
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
      await user.click(await screen.findByRole("button", { name: /README\.md/ }))

      const frame = await screen.findByTitle<HTMLIFrameElement>("Styled preview of README.md")
      const document = new DOMParser().parseFromString(frame.srcdoc, "text/html")
      expect(document.querySelector("h1")?.textContent).toBe("Cogpit")
      expect(document.querySelector("h1")?.getAttribute("align")).toBe("center")
      expect(document.querySelector('p[align="center"] strong')?.textContent).toBe("Your coding agents, in one workspace.")
      expect(document.querySelector("h2")?.textContent).toBe("Keep the work in view")
      expect(document.querySelector("img")?.getAttribute("src")).toBe("/api/local-file?path=%2Fworkspace%2Fcogpit%2Fdocs%2Fimages%2Fcogpit-shared-browser.png")
      expect(document.querySelector("table")).not.toBeNull()
      expect(document.querySelector("script")).toBeNull()
    })

    it("uses an isolated CSS preview and keeps source edits when switching modes", async () => {
      const user = userEvent.setup()
      const fetch = mocks.authFetch.getMockImplementation()!
      const content = '<style>h1 { color: red }</style>\n\n# Styled document\n\n<div class="card" style="color: blue">Card</div>'
      mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith("/api/project-file?") && !init?.method) return Promise.resolve(jsonResponse({ content, mtimeMs: 10, size: content.length }))
        return fetch(url, init)
      })
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
      await user.click(await screen.findByRole("button", { name: /README\.md/ }))
      const frame = await screen.findByTitle<HTMLIFrameElement>("Styled preview of README.md")
      expect(frame).toHaveAttribute("sandbox", "allow-same-origin")
      expect(frame.srcdoc).toContain("h1 { color: red }")
      expect(frame.srcdoc).toContain('class="card"')
      await user.click(screen.getByRole("button", { name: "Edit" }))
      fireEvent.change(await screen.findByRole("textbox", { name: "Editing README.md" }), { target: { value: content.replace("red", "green") } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      expect(await screen.findByTitle("Styled preview of README.md")).toHaveAttribute("srcdoc", expect.stringContaining("h1 { color: green }"))
      expect(screen.getByText("Unsaved")).toBeInTheDocument()
    })

    it("previews Marp slides and preserves source edits when switching modes", async () => {
      const user = userEvent.setup()
      const fetch = mocks.authFetch.getMockImplementation()!
      const content = "---\nmarp: true\ntheme: gaia\npaginate: true\n---\n# First slide\n\n---\n# Second slide"
      mocks.authFetch.mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith("/api/project-file?") && !init?.method) {
          return Promise.resolve(jsonResponse({ content, mtimeMs: 10, size: content.length }))
        }
        return fetch(url, init)
      })
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)
      await user.click(await screen.findByRole("button", { name: /README\.md/ }))

      const frame = await screen.findByTitle<HTMLIFrameElement>("Slides of README.md")
      expect(frame).toHaveAttribute("sandbox", "allow-same-origin")
      const document = new DOMParser().parseFromString(frame.srcdoc, "text/html")
      expect(document.querySelectorAll("svg[data-marpit-svg]")).toHaveLength(2)
      expect(document.querySelector("section")?.getAttribute("data-theme")).toBe("gaia")

      await user.click(screen.getByRole("button", { name: "Edit" }))
      const editor = await screen.findByRole("textbox", { name: "Editing README.md" })
      expect(editor).toHaveValue(content)
      fireEvent.change(editor, { target: { value: content.replace("First slide", "Edited slide") } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      expect(await screen.findByTitle("Slides of README.md")).toHaveAttribute("srcdoc", expect.stringContaining("Edited slide"))
      expect(screen.getByText("Unsaved")).toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: "Edit" }))
      fireEvent.change(await screen.findByRole("textbox", { name: "Editing README.md" }), { target: { value: "# Ordinary document" } })
      await user.click(screen.getByRole("button", { name: "Preview" }))
      expect(screen.getByRole("heading", { name: "Ordinary document" })).toBeInTheDocument()
      expect(screen.queryByTitle("Slides of README.md")).not.toBeInTheDocument()
    })

    it("renders markdown by default and switches to the raw source for editing", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

      await user.click(await screen.findByRole("button", { name: /README\.md/ }))

      const preview = await screen.findByLabelText("Preview of README.md")
      expect(preview.querySelector("h1")).toHaveTextContent("Cogpit")
      expect(preview.querySelector("em")).toHaveTextContent("docs")
      expect(screen.queryByRole("textbox", { name: "Editing README.md" })).not.toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: "Edit" }))
      const editor = await screen.findByRole("textbox", { name: "Editing README.md" })
      expect(editor).toHaveValue("# Cogpit\n\nSome *docs*.\n")
      fireEvent.change(editor, { target: { value: "# Renamed\n" } })

      await user.click(screen.getByRole("button", { name: "Preview" }))
      expect((await screen.findByLabelText("Preview of README.md")).querySelector("h1")).toHaveTextContent("Renamed")
      expect(screen.getByText("Unsaved")).toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: "Save" }))
      await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument())
    })

    it("resolves relative images against the file's directory", async () => {
      const user = userEvent.setup()
      mocks.authFetch.mockImplementation((url: string) => {
        if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
        if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(["docs/guide.md"], url))
        if (url.startsWith("/api/project-file?")) {
          const content = "![shot](./img/shot.png) ![up](../top.png) ![web](https://x.test/a.png)\n"
          return Promise.resolve(jsonResponse({ content, mtimeMs: 1, size: content.length }))
        }
        throw new Error(`Unexpected request: ${url}`)
      })
      render(<ProjectFilesPanel cwd="/workspace/cogpit/" onClose={vi.fn()} />)

      await user.click(await screen.findByRole("button", { name: "docs" }))
      await user.click(await screen.findByRole("button", { name: /guide\.md/ }))

      const preview = await screen.findByLabelText("Preview of docs/guide.md")
      const sources = [...preview.querySelectorAll("img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? ""))
      expect(sources[0]).toContain("path=/workspace/cogpit/docs/img/shot.png")
      expect(sources[1]).toContain("path=/workspace/cogpit/top.png")
      expect(sources[2]).toBe("https://x.test/a.png")
    })

    it("opens the source directly when a line is requested", async () => {
      render(
        <ProjectFilesPanel
          cwd="/workspace/cogpit"
          onClose={vi.fn()}
          openRequest={{ file: "README.md", mode: "edit", line: 3, token: 1 }}
        />,
      )

      expect(await screen.findByRole("textbox", { name: "Editing README.md" })).toBeInTheDocument()
      expect(screen.queryByLabelText("Preview of README.md")).not.toBeInTheDocument()
    })

    it("does not offer a preview for other file types", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

      await user.click(await screen.findByRole("button", { name: "src" }))
      await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))

      expect(await screen.findByRole("textbox", { name: "Editing src/App.tsx" })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Preview" })).not.toBeInTheDocument()
    })
  })

  describe("file tree", () => {
    it("shows folders collapsed and lists their files on demand", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

      const folder = await screen.findByRole("button", { name: "src" })
      expect(folder).toHaveAttribute("aria-expanded", "false")
      expect(screen.getByRole("button", { name: /README\.md/ })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /App\.tsx/ })).not.toBeInTheDocument()

      await user.click(folder)
      expect(folder).toHaveAttribute("aria-expanded", "true")
      expect(await screen.findByRole("button", { name: /App\.tsx/ })).toHaveTextContent("M")

      await user.click(folder)
      expect(screen.queryByRole("button", { name: /App\.tsx/ })).not.toBeInTheDocument()
    })

    it("loads nested folders one level at a time", async () => {
      const user = userEvent.setup()
      const files = ["packages/app/src/index.ts", "packages/app/src/lib/util.ts"]
      mocks.authFetch.mockImplementation((url: string) => {
        if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
        if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(files, url))
        if (url.startsWith("/api/project-file?")) return Promise.resolve(jsonResponse({ content: "export {}\n", mtimeMs: 1, size: 10 }))
        throw new Error(`Unexpected request: ${url}`)
      })
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

      await user.click(await screen.findByRole("button", { name: "packages" }))
      await user.click(await screen.findByRole("button", { name: "app" }))
      await user.click(await screen.findByRole("button", { name: "src" }))
      await user.click(await screen.findByRole("button", { name: /index\.ts/ }))

      expect(await screen.findByRole("textbox", { name: "Editing packages/app/src/index.ts" })).toBeInTheDocument()
      expect(mocks.authFetch.mock.calls.some((call) => String(call[0]).includes("dir=packages%2Fapp%2Fsrc"))).toBe(true)
    })

    it("expands the folders leading to a file opened from elsewhere", async () => {
      render(
        <ProjectFilesPanel
          cwd="/workspace/cogpit"
          onClose={vi.fn()}
          openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }}
        />,
      )

      expect(await screen.findByRole("button", { name: /App\.tsx/ })).toHaveAttribute("aria-current", "true")
      expect(screen.getByRole("button", { name: "src" })).toHaveAttribute("aria-expanded", "true")
    })

    it("warns when the listing was cut short", async () => {
      mocks.authFetch.mockImplementation((url: string) => {
        if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
        if (url.startsWith("/api/project-files/tree")) {
          return Promise.resolve(jsonResponse({ entries: [{ name: "README.md", type: "file" }], scanLimited: true }))
        }
        throw new Error(`Unexpected request: ${url}`)
      })
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

      expect(await screen.findByText("This project is too large to scan completely.")).toBeInTheDocument()
    })

    it("switches to the flat ranked list while filtering", async () => {
      const user = userEvent.setup()
      render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

      await screen.findByRole("button", { name: "src" })
      await user.type(screen.getByRole("textbox", { name: "Search project files" }), "app")

      expect(await screen.findByRole("button", { name: /App\.tsx/ })).toHaveTextContent("src")
      expect(screen.queryByRole("button", { name: "src" })).not.toBeInTheDocument()
    })
  })

  it("reports how many matches the result limit hid", async () => {
    const user = userEvent.setup()
    mocks.authFetch.mockImplementation((url: string) => {
      if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
      if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(PROJECT_FILES, url))
      return Promise.resolve(jsonResponse({ files: PROJECT_FILES, totalMatches: 42, scanLimited: false }))
    })
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.type(await screen.findByRole("textbox", { name: "Search project files" }), "a")
    expect(await screen.findByText(/Showing 2 of 42 matches/)).toBeInTheDocument()
  })

  it("keeps quiet when every match is on screen", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await user.type(await screen.findByRole("textbox", { name: "Search project files" }), "a")
    await screen.findByRole("button", { name: /App\.tsx/ })
    expect(screen.queryByText(/matches/)).not.toBeInTheDocument()
  })

  it("bypasses the server listing cache when refreshed", async () => {
    const user = userEvent.setup()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} />)

    await screen.findByRole("button", { name: /README\.md/ })
    const listCallsBefore = mocks.authFetch.mock.calls.filter((call) => String(call[0]).includes("refresh=1"))
    expect(listCallsBefore).toHaveLength(0)

    await user.click(screen.getByRole("button", { name: "Refresh files and git status" }))

    await waitFor(() => {
      expect(mocks.authFetch.mock.calls.some((call) => String(call[0]).includes("refresh=1"))).toBe(true)
    })
    expect(mocks.authFetch.mock.calls.filter((call) => String(call[0]).startsWith("/api/git-status"))).toHaveLength(2)
  })

  it("sends selected file lines back to the composer context", async () => {
    const user = userEvent.setup()
    const onAddToPrompt = vi.fn()
    render(<ProjectFilesPanel cwd="/workspace/cogpit" onClose={vi.fn()} onAddToPrompt={onAddToPrompt} />)

    await user.click(await screen.findByRole("button", { name: "src" }))
    await user.click(await screen.findByRole("button", { name: /App\.tsx/ }))
    const editor = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Editing src/App.tsx" })
    editor.setSelectionRange(0, 11)
    fireEvent.select(editor)
    await user.click(screen.getByRole("button", { name: "Add selected lines to prompt" }))
    await user.type(screen.getByRole("textbox", { name: "Review comment" }), "Use a clearer name")
    await user.click(screen.getByRole("button", { name: "Add to prompt" }))

    expect(onAddToPrompt).toHaveBeenCalledWith({
      path: "src/App.tsx",
      text: "const value",
      startLine: 1,
      endLine: 1,
      comment: "Use a clearer name",
    })
  })

  describe("routed open requests", () => {
    it.each([
      ["Open file in editor", "/api/project-file?"],
      ["View git diff", "/api/git-diff?"],
    ])("opens %s inside the browser even with the external editor preference", async (action, endpoint) => {
      function Workspace() {
        const [activeWorkspacePanel, openWorkspacePanel] = useState<string | null>(null)
        const project = useProjectWorkspace({
          sessionId: null, sessionCwd: "/workspace/cogpit", pendingPath: null, sessionDirName: null,
          pendingDirName: null, dashboardProject: null, supportsFileWorkspace: true, activeWorkspacePanel,
          openWorkspacePanel, closeWorkspacePanel: () => openWorkspacePanel(null),
        })
        const root = project.projectFilesRoot
        return <>
          <GroupedFileCard
            defaultOpen={false}
            diffMode="net"
            file={{
              filePath: "/workspace/cogpit/src/App.tsx", shortPath: "src/App.tsx", editCount: 1, turnRange: [0, 0],
              opTypes: ["Edit"], netOriginal: "", netCurrent: "", addCount: 1, delCount: 1, subAgentId: null,
              edits: [], netStartLine: 1,
            }}
          />
          {project.showProjectFiles && root && <ProjectFilesPanel
            cwd={root} onClose={() => openWorkspacePanel(null)}
            navigationRef={project.projectFilesNavigationRef} openRequest={project.projectFilesRequest}
          />}
        </>
      }

      setBuiltInEditorEnabled(false)
      try {
        render(<Workspace />)
        const actionButton = screen.getByRole("button", { name: action })
        const expandButton = screen.getByRole("button", { name: "View session file diff" })
        expect(actionButton.parentElement).toBe(expandButton.parentElement)
        expect(actionButton.parentElement).not.toHaveClass("pointer-fine:opacity-0")
        fireEvent.click(actionButton)
        await waitFor(() => expect(mocks.authFetch.mock.calls.some(([url]) =>
          String(url).startsWith(endpoint) && String(url).includes("path=src%2FApp.tsx"),
        )).toBe(true))
        expect(mocks.jsonFetch).not.toHaveBeenCalled()
        if (endpoint === "/api/project-file?") {
          expect(await screen.findByRole("textbox", { name: "Editing src/App.tsx" })).toBeInTheDocument()
        } else {
          await waitFor(() => expect(getCodeLine("const value = 2")).toBeInTheDocument())
          expect(screen.queryByRole("textbox", { name: "Editing src/App.tsx" })).not.toBeInTheDocument()
        }
      } finally {
        __resetFileOpenerForTest()
      }
    })

    it("opens typed paths outside the project through the workspace navigation guard", async () => {
      function Workspace() {
        const [activeWorkspacePanel, openWorkspacePanel] = useState<string | null>(null)
        const project = useProjectWorkspace({
          sessionId: null, sessionCwd: "/workspace/cogpit", pendingPath: null, sessionDirName: null,
          pendingDirName: null, dashboardProject: null, supportsFileWorkspace: true, activeWorkspacePanel,
          openWorkspacePanel, closeWorkspacePanel: () => openWorkspacePanel(null),
        })
        return project.showProjectFiles && project.projectFilesRoot && <ProjectFilesPanel key={project.projectFilesRoot}
          cwd={project.projectFilesRoot} onClose={() => openWorkspacePanel(null)}
          navigationRef={project.projectFilesNavigationRef} openRequest={project.projectFilesRequest} />
      }
      const user = userEvent.setup()
      render(<Workspace />)
      act(() => openFileInWorkspace("/workspace/cogpit/src/App.tsx"))
      const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
      fireEvent.change(editor, { target: { value: "unsaved" } })
      const input = screen.getByRole("combobox", { name: "Open file by path" })
      fireEvent.change(input, { target: { value: "/outside/config.ts" } })
      fireEvent.keyDown(input, { key: "Enter" })
      await user.click(await screen.findByRole("button", { name: "Keep editing" }))
      expect(editor).toHaveValue("unsaved")
      fireEvent.keyDown(input, { key: "Enter" })
      await user.click(await screen.findByRole("button", { name: "Discard changes" }))
      expect(await screen.findByRole("textbox", { name: "Editing config.ts" })).toBeInTheDocument()
      const request = mocks.authFetch.mock.calls.map(([url]) => String(url)).find(url => url.includes("path=config.ts"))!
      expect(new URL(request, "http://localhost").searchParams.get("cwd")).toBe("/outside")
    })

    it("keeps unsaved edits until a cross-root markdown link is confirmed", async () => {
      function Workspace() {
        const [activeWorkspacePanel, openWorkspacePanel] = useState<string | null>(null)
        const project = useProjectWorkspace({
          sessionId: null, sessionCwd: "/workspace/cogpit", pendingPath: null, sessionDirName: null,
          pendingDirName: null, dashboardProject: null, supportsFileWorkspace: true, activeWorkspacePanel,
          openWorkspacePanel, closeWorkspacePanel: () => openWorkspacePanel(null),
        })
        const root = project.projectFilesRoot
        return (
          <>
            <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
              {"[Outside file](file:///workspace/other/outside.ts)"}
            </ReactMarkdown>
            {project.showProjectFiles && root && (
              <ProjectFilesPanel key={root} cwd={root} onClose={() => openWorkspacePanel(null)}
                navigationRef={project.projectFilesNavigationRef} openRequest={project.projectFilesRequest} />
            )}
          </>
        )
      }

      setBuiltInEditorEnabled(true)
      try {
        const user = userEvent.setup()
        render(<Workspace />)
        act(() => openFile("/workspace/cogpit/src/App.tsx"))
        const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
        fireEvent.change(editor, { target: { value: "unsaved edits" } })

        await user.click(screen.getByRole("link", { name: "Outside file" }))
        await user.click(await screen.findByRole("button", { name: "Keep editing" }))
        expect(editor).toHaveValue("unsaved edits")
        expect(screen.queryByRole("textbox", { name: "Editing outside.ts" })).toBeNull()

        await user.click(screen.getByRole("link", { name: "Outside file" }))
        await user.click(await screen.findByRole("button", { name: "Discard changes" }))
        expect(await screen.findByRole("textbox", { name: "Editing outside.ts" })).toBeInTheDocument()
      } finally {
        __resetFileOpenerForTest()
      }
    })

    it.each([
      ["file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md", undefined],
      ["file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md#L42", 42],
      ["file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md:42", 42],
      ["file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md#L42-L45", 42],
    ] as const)("opens the real reply URL %s in the project files panel at its location", async (href, line) => {
      const source = Array.from({ length: 60 }, (_, index) => `Line ${index + 1}`).join("\n")
      mocks.authFetch.mockImplementation((url: string) => {
        if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
        if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(["SKILL.md"], url))
        if (url.startsWith("/api/project-file?")) return Promise.resolve(jsonResponse({ content: source, mtimeMs: 10, size: source.length }))
        throw new Error(`Unexpected request: ${url}`)
      })
      function Workspace() {
        const [activeWorkspacePanel, openWorkspacePanel] = useState<string | null>(null)
        const project = useProjectWorkspace({
          sessionId: null, sessionCwd: "/Users/chingcheng/Desktop/cc-copilot", pendingPath: null, sessionDirName: null,
          pendingDirName: null, dashboardProject: null, supportsFileWorkspace: true, activeWorkspacePanel,
          openWorkspacePanel, closeWorkspacePanel: () => openWorkspacePanel(null),
        })
        return <>
          <ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{href}</ReactMarkdown>
          {project.showProjectFiles && project.projectFilesRoot && <ProjectFilesPanel key={project.projectFilesRoot}
            cwd={project.projectFilesRoot} onClose={() => openWorkspacePanel(null)}
            navigationRef={project.projectFilesNavigationRef} openRequest={project.projectFilesRequest} />}
        </>
      }
      setBuiltInEditorEnabled(false)
      try {
        render(<Workspace />)
        fireEvent.click(screen.getByRole("link", { name: href }))
        if (line) {
          const editor = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Editing SKILL.md" })
          await waitFor(() => expect(editor.selectionStart).toBe(source.split("\n").slice(0, line - 1).join("\n").length + 1))
        } else {
          expect(await screen.findByLabelText("Preview of SKILL.md")).toBeInTheDocument()
        }
        const request = mocks.authFetch.mock.calls.map(([url]) => String(url)).find(url => url.startsWith("/api/project-file?"))!
        const params = new URL(request, "http://localhost").searchParams
        expect(params.get("cwd")).toBe("/Users/chingcheng/.codex/skills/.system/review-agent")
        expect(params.get("path")).toBe("SKILL.md")
      } finally { __resetFileOpenerForTest() }
    })

    it("opens the requested file with the caret on the requested line", async () => {
      mocks.authFetch.mockImplementation((url: string) => {
        if (url.startsWith("/api/git-status")) return Promise.resolve(jsonResponse({ isRepository: false, files: [] }))
        if (url.startsWith("/api/project-files/tree")) return Promise.resolve(treeResponse(["src/App.tsx"], url))
        if (url.startsWith("/api/project-file?")) {
          return Promise.resolve(jsonResponse({ content: "one\ntwo\nthree\n", mtimeMs: 10, size: 14 }))
        }
        throw new Error(`Unexpected request: ${url}`)
      })
      render(
        <ProjectFilesPanel
          cwd="/workspace/cogpit"
          onClose={vi.fn()}
          openRequest={{ file: "src/App.tsx", mode: "edit", line: 3, token: 1 }}
        />,
      )

      const editor = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Editing src/App.tsx" })
      await waitFor(() => expect(editor.selectionStart).toBe("one\ntwo\n".length))
    })

    it("opens the requested file straight into its diff", async () => {
      render(
        <ProjectFilesPanel
          cwd="/workspace/cogpit"
          onClose={vi.fn()}
          openRequest={{ file: "src/App.tsx", mode: "diff", token: 1 }}
        />,
      )

      await waitFor(() => {
        expect(mocks.authFetch.mock.calls.some((call) => String(call[0]).startsWith("/api/git-diff"))).toBe(true)
      })
      expect(screen.queryByRole("textbox", { name: "Editing src/App.tsx" })).toBeNull()
    })

    it("guards a routed open behind unsaved changes", async () => {
      const user = userEvent.setup()
      const { rerender } = render(
        <ProjectFilesPanel
          cwd="/workspace/cogpit"
          onClose={vi.fn()}
          openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }}
        />,
      )

      const editor = await screen.findByRole("textbox", { name: "Editing src/App.tsx" })
      fireEvent.change(editor, { target: { value: "const value = 2\n" } })
      expect(screen.getByText("Unsaved")).toBeInTheDocument()

      rerender(
        <ProjectFilesPanel
          cwd="/workspace/cogpit"
          onClose={vi.fn()}
          openRequest={{ file: "README.md", mode: "edit", token: 2 }}
        />,
      )

      expect(await screen.findByText("Discard unsaved changes?")).toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "Discard changes" }))
      expect(await screen.findByLabelText("Preview of README.md")).toBeInTheDocument()
    })

    it("applies a routed open request reliably under React StrictMode", async () => {
      const { StrictMode } = await import("react")
      render(
        <StrictMode>
          <ProjectFilesPanel
            cwd="/workspace/cogpit"
            onClose={vi.fn()}
            openRequest={{ file: "src/App.tsx", mode: "edit", token: 1 }}
          />
        </StrictMode>,
      )

      expect(await screen.findByRole("textbox", { name: "Editing src/App.tsx" })).toBeInTheDocument()
    })
  })
})
