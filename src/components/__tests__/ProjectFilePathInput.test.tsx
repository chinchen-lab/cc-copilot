import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ProjectFilePathInput } from "../ProjectFilePathInput"

const { authFetch } = vi.hoisted(() => ({ authFetch: vi.fn() }))
vi.mock("@/lib/auth", () => ({ authFetch }))
const response = (entries: { name: string; type: string }[]) => ({ ok: true, json: async () => ({ entries }) })
beforeEach(() => {
  authFetch.mockReset()
  authFetch.mockImplementation(async (url: string) => response(new URL(url, "http://localhost").searchParams.get("cwd") === "/workspace/src"
    ? [{ name: "App.tsx", type: "file" }] : [{ name: "src", type: "directory" }, { name: "README.md", type: "file" }]))
})
describe("project file path completion", () => {
  it("completes directories and files with Tab, then opens with Enter", async () => {
    const user = userEvent.setup(), onOpen = vi.fn()
    render(<ProjectFilePathInput cwd="/workspace" onOpen={onOpen} />)
    const input = screen.getByRole("combobox")
    await user.type(input, "s")
    await screen.findByRole("option", { name: "src/" })
    await user.keyboard("{Tab}")
    expect(input).toHaveValue("src/")
    expect(onOpen).not.toHaveBeenCalled()
    await user.type(input, "A")
    await screen.findByRole("option", { name: "App.tsx" })
    await user.keyboard("{Tab}")
    expect(input).toHaveValue("src/App.tsx")
    await user.keyboard("{Enter}")
    expect(onOpen).toHaveBeenCalledWith("/workspace/src/App.tsx")
  })
  it.each(["/elsewhere/file.ts", "../elsewhere/file.ts", "C:\\elsewhere\\file.ts"])("opens typed paths even without a suggestion: %s", async path => {
    authFetch.mockResolvedValue(response([]))
    const onOpen = vi.fn()
    render(<ProjectFilePathInput cwd="/workspace" onOpen={onOpen} />)
    const input = screen.getByRole("combobox")
    fireEvent.change(input, { target: { value: path } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(onOpen).toHaveBeenCalledWith(path.startsWith("..") ? "/elsewhere/file.ts" : path)
  })
  it("uses arrow keys to choose a completion and Escape to dismiss", async () => {
    const user = userEvent.setup(), onOpen = vi.fn()
    render(<ProjectFilePathInput cwd="/workspace" onOpen={onOpen} />)
    const input = screen.getByRole("combobox")
    await user.type(input, "./")
    await screen.findByRole("option", { name: "README.md" })
    await user.keyboard("{ArrowDown}{Enter}")
    expect(onOpen).toHaveBeenCalledWith("/workspace/README.md")
    await user.type(input, "x")
    await user.keyboard("{Escape}")
    expect(input).toHaveAttribute("aria-expanded", "false")
  })
  it("prefers an exact filename over an earlier directory with the same prefix", async () => {
    authFetch.mockResolvedValue(response([
      { name: "report.md-old", type: "directory" },
      { name: "report.md", type: "file" },
    ]))
    const user = userEvent.setup()
    const onOpen = vi.fn()
    render(<ProjectFilePathInput cwd="/workspace" onOpen={onOpen} />)
    await user.type(screen.getByRole("combobox"), "report.md")
    await screen.findByRole("option", { name: "report.md" })
    await user.keyboard("{Enter}")
    expect(onOpen).toHaveBeenCalledExactlyOnceWith("/workspace/report.md")
  })
  it("opens the typed path when the listing only contains longer names", async () => {
    authFetch.mockResolvedValue(response([{ name: "report.md", type: "file" }]))
    const user = userEvent.setup()
    const onOpen = vi.fn()
    render(<ProjectFilePathInput cwd="/workspace" onOpen={onOpen} />)
    await user.type(screen.getByRole("combobox"), "report")
    await screen.findByRole("option", { name: "report.md" })
    await user.keyboard("{Enter}")
    expect(onOpen).toHaveBeenCalledExactlyOnceWith("/workspace/report")
  })
  it("ignores results from a directory left behind", async () => {
    let resolve!: (data: ReturnType<typeof response>) => void
    authFetch.mockReturnValueOnce(new Promise(done => { resolve = done })).mockResolvedValue(response([{ name: "new.ts", type: "file" }]))
    const user = userEvent.setup()
    render(<ProjectFilePathInput cwd="/workspace" onOpen={vi.fn()} />)
    const input = screen.getByRole("combobox")
    await user.type(input, "s")
    await waitFor(() => expect(authFetch).toHaveBeenCalledTimes(1))
    await user.clear(input)
    await user.type(input, "/other/n")
    await screen.findByRole("option", { name: "new.ts" })
    resolve(response([{ name: "stale.ts", type: "file" }]))
    await waitFor(() => expect(screen.queryByRole("option", { name: "stale.ts" })).not.toBeInTheDocument())
    expect(screen.getByRole("option", { name: "new.ts" })).toBeInTheDocument()
  })
})
