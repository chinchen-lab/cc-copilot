import { describe, it, expect, vi, beforeEach } from "vitest"
import { renderHook, act } from "@testing-library/react"
import { useProcessPanel } from "../useProcessPanel"
import type { ProcessEntry } from "../useProcessPanel"

describe("useProcessPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns initial state with empty map", () => {
    const { result } = renderHook(() => useProcessPanel(null))
    expect(result.current.processes.size).toBe(0)
    expect(result.current.activeProcessId).toBe(null)
    expect(result.current.collapsed).toBe(true)
    expect(typeof result.current.toggleCollapse).toBe("function")
    expect(typeof result.current.addProcess).toBe("function")
    expect(typeof result.current.removeProcess).toBe("function")
    expect(typeof result.current.handleServersChanged).toBe("function")
    expect(typeof result.current.handleToggleServer).toBe("function")
  })

  it("toggleCollapse toggles collapsed state", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    expect(result.current.collapsed).toBe(true)

    act(() => {
      result.current.toggleCollapse()
    })
    expect(result.current.collapsed).toBe(false)

    act(() => {
      result.current.toggleCollapse()
    })
    expect(result.current.collapsed).toBe(true)
  })

  it("addProcess adds entry, sets it active, and uncollapses", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    const entry: ProcessEntry = {
      id: "proc_1",
      name: "dev",
      type: "script",
      status: "running",
    }

    act(() => {
      result.current.addProcess(entry)
    })

    expect(result.current.processes.size).toBe(1)
    expect(result.current.processes.get("proc_1")).toEqual(entry)
    expect(result.current.activeProcessId).toBe("proc_1")
    expect(result.current.collapsed).toBe(false)
  })

  it("opens a session on the terminal started for it, once the session opens", () => {
    const { result, rerender } = renderHook(({ id }) => useProcessPanel(id), { initialProps: { id: null as string | null } })
    const terminal: ProcessEntry = { id: "pty_cm", name: "Claude Code · Code Mode", type: "terminal", status: "running", sessionId: "new-1" }

    act(() => { result.current.addProcess(terminal) })
    rerender({ id: "new-1" })

    expect(result.current.activeProcessId).toBe("pty_cm")
    expect(result.current.collapsed).toBe(false)
  })

  it("removeProcess removes entry and switches active to remaining", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.addProcess({ id: "p1", name: "dev", type: "script", status: "running" })
    })
    act(() => {
      result.current.addProcess({ id: "p2", name: "build", type: "script", status: "running" })
    })

    expect(result.current.activeProcessId).toBe("p2")

    act(() => {
      result.current.removeProcess("p2")
    })

    expect(result.current.processes.size).toBe(1)
    expect(result.current.processes.has("p2")).toBe(false)
  })

  it("setActive changes active process and uncollapses", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.addProcess({ id: "p1", name: "dev", type: "script", status: "running" })
    })
    act(() => {
      result.current.addProcess({ id: "p2", name: "build", type: "script", status: "running" })
    })

    // Collapse first
    act(() => {
      result.current.toggleCollapse()
    })
    expect(result.current.collapsed).toBe(true)

    act(() => {
      result.current.setActive("p1")
    })

    expect(result.current.activeProcessId).toBe("p1")
    expect(result.current.collapsed).toBe(false)
  })

  it("updateProcessStatus updates a process status", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.addProcess({ id: "p1", name: "dev", type: "script", status: "running" })
    })

    act(() => {
      result.current.updateProcessStatus("p1", "stopped")
    })

    expect(result.current.processes.get("p1")?.status).toBe("stopped")
  })

  it("handleServersChanged adds task entries", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.handleServersChanged([
        { id: "s1", outputPath: "/out/s1", title: "Server 1", status: "running" as const },
        { id: "s2", outputPath: "/out/s2", title: "Server 2", status: "running" as const },
      ])
    })

    expect(result.current.processes.size).toBe(2)
    const s1 = result.current.processes.get("s1")
    expect(s1?.type).toBe("task")
    expect(s1?.name).toBe("Server 1")
    expect(s1?.outputPath).toBe("/out/s1")
  })

  it("preserves unknown and completed command status as discovery updates", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))
    const task = { id: "build", outputPath: "/out/build", title: "Build" }
    act(() => result.current.handleServersChanged([{ ...task, status: "running" }]))
    act(() => result.current.handleServersChanged([{ ...task, status: "unknown" }]))
    expect(result.current.processes.get("build")?.status).toBe("unknown")
    act(() => result.current.handleServersChanged([{ ...task, status: "completed" }]))
    expect(result.current.processes.get("build")?.status).toBe("completed")
    act(() => result.current.handleToggleServer("build", task.outputPath, task.title))
    expect(result.current.processes.get("build")?.status).toBe("completed")
  })

  it.each(["completed", "stopped", "errored", "unknown", undefined] as const)(
    "does not automatically open a discovered task with status %s",
    (status) => {
      const { result } = renderHook(() => useProcessPanel("session-1"))
      act(() => result.current.handleServersChanged([
        { id: "build", outputPath: "/out/build", title: "Build", status },
      ]))
      expect(result.current.processes.size).toBe(0)
      expect(result.current.activeProcessId).toBeNull()
      expect(result.current.collapsed).toBe(true)
    },
  )

  it("keeps a closed task hidden through status changes, missing polls and session switches", () => {
    const { result, rerender } = renderHook(
      ({ sessionId }) => useProcessPanel(sessionId),
      { initialProps: { sessionId: "session-1" } },
    )
    const task = { id: "build", outputPath: "/out/build", title: "Build", status: "running" as const }
    act(() => result.current.handleServersChanged([task]))
    act(() => result.current.removeProcess(task.id))
    act(() => result.current.handleServersChanged([{ ...task, title: "New output" }]))
    expect(result.current.processes.has(task.id)).toBe(false)
    act(() => result.current.handleServersChanged([{ ...task, status: "completed" }]))
    expect(result.current.processes.has(task.id)).toBe(false)
    act(() => result.current.handleServersChanged([]))
    rerender({ sessionId: "session-2" })
    act(() => result.current.handleServersChanged([task]))
    rerender({ sessionId: "session-1" })
    act(() => result.current.handleServersChanged([task]))
    expect(result.current.processes.has(task.id)).toBe(false)
  })

  it("lets the user reopen completed output and close it again without discovery undoing either action", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))
    const task = { id: "build", outputPath: "/out/build", title: "Build", status: "completed" as const }
    act(() => result.current.handleServersChanged([task]))
    act(() => result.current.handleToggleServer(task.id, task.outputPath, task.title))
    expect(result.current.processes.get(task.id)?.status).toBe("completed")
    expect(result.current.activeProcessId).toBe(task.id)
    expect(result.current.collapsed).toBe(false)
    act(() => result.current.removeProcess(task.id))
    act(() => result.current.handleServersChanged([task]))
    expect(result.current.processes.has(task.id)).toBe(false)
    act(() => result.current.handleToggleServer(task.id, task.outputPath, task.title))
    act(() => result.current.handleServersChanged([task]))
    expect(result.current.processes.get(task.id)?.status).toBe("completed")
  })

  it("does not hide a new running task that reuses a closed task's id with another output path", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))
    const task = { id: "build", outputPath: "/out/session-1/build", title: "Build", status: "running" as const }
    act(() => result.current.handleServersChanged([task]))
    act(() => result.current.removeProcess(task.id))
    act(() => result.current.handleServersChanged([{ ...task, outputPath: "/out/session-2/build" }]))
    expect(result.current.processes.get(task.id)?.outputPath).toBe("/out/session-2/build")
  })

  it("lets the user reopen a dismissed running task and keeps it as the task completes", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))
    const task = { id: "build", outputPath: "/out/build", title: "Build", status: "running" as const }
    act(() => result.current.handleServersChanged([task]))
    act(() => result.current.removeProcess(task.id))
    act(() => result.current.handleToggleServer(task.id, task.outputPath, task.title))
    expect(result.current.processes.get(task.id)?.status).toBe("running")
    act(() => result.current.handleServersChanged([{ ...task, status: "completed" }]))
    expect(result.current.processes.get(task.id)?.status).toBe("completed")
  })

  it("handleServersChanged removes old task entries not in new list", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.handleServersChanged([
        { id: "s1", outputPath: "/out/s1", title: "Server 1", status: "running" as const },
        { id: "s2", outputPath: "/out/s2", title: "Server 2", status: "running" as const },
      ])
    })

    act(() => {
      result.current.handleServersChanged([
        { id: "s1", outputPath: "/out/s1", title: "Server 1", status: "running" as const },
      ])
    })

    expect(result.current.processes.size).toBe(1)
    expect(result.current.processes.has("s2")).toBe(false)
  })

  it("handleServersChanged does not remove script entries", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.addProcess({ id: "p1", name: "dev", type: "script", status: "running" })
    })

    act(() => {
      result.current.handleServersChanged([
        { id: "s1", outputPath: "/out/s1", title: "Server 1", status: "running" as const },
      ])
    })

    expect(result.current.processes.size).toBe(2)
    expect(result.current.processes.has("p1")).toBe(true)
    expect(result.current.processes.has("s1")).toBe(true)
  })

  it("handleServersChanged does not trigger update when data is identical", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    const servers = [{ id: "s1", outputPath: "/out/s1", title: "Server 1", status: "running" as const }]

    act(() => {
      result.current.handleServersChanged(servers)
    })

    const mapRef = result.current.processes

    act(() => {
      result.current.handleServersChanged([...servers])
    })

    expect(result.current.processes).toBe(mapRef)
  })

  it("handleToggleServer adds a task entry and sets it active", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.handleToggleServer("s1", "/out/s1", "Server 1")
    })

    expect(result.current.processes.has("s1")).toBe(true)
    expect(result.current.processes.get("s1")?.type).toBe("task")
    expect(result.current.activeProcessId).toBe("s1")
    expect(result.current.collapsed).toBe(false)
  })

  it("handleToggleServer collapses when toggling already-active process", () => {
    const { result } = renderHook(() => useProcessPanel("session-1"))

    act(() => {
      result.current.handleToggleServer("s1", "/out/s1", "Server 1")
    })

    expect(result.current.collapsed).toBe(false)

    act(() => {
      result.current.handleToggleServer("s1")
    })

    expect(result.current.collapsed).toBe(true)
  })

  it("saves and restores state when switching sessions", () => {
    const { result, rerender } = renderHook(
      (props: { sessionId: string | null }) => useProcessPanel(props.sessionId),
      { initialProps: { sessionId: "session-A" as string | null } }
    )

    act(() => {
      result.current.addProcess({ id: "p1", name: "dev", type: "script", status: "running" })
    })

    expect(result.current.activeProcessId).toBe("p1")
    expect(result.current.collapsed).toBe(false)

    // Switch to session B
    rerender({ sessionId: "session-B" })

    expect(result.current.activeProcessId).toBe(null)
    expect(result.current.collapsed).toBe(true)

    // Switch back to session A
    rerender({ sessionId: "session-A" })

    expect(result.current.activeProcessId).toBe("p1")
    expect(result.current.collapsed).toBe(false)
  })

  it("resets state when switching to null session", () => {
    const { result, rerender } = renderHook(
      (props: { sessionId: string | null }) => useProcessPanel(props.sessionId),
      { initialProps: { sessionId: "session-A" as string | null } }
    )

    act(() => {
      result.current.addProcess({ id: "p1", name: "dev", type: "script", status: "running" })
    })

    rerender({ sessionId: null })

    expect(result.current.activeProcessId).toBe(null)
    expect(result.current.collapsed).toBe(true)
  })

  it("does not save state if prevSessionId was null", () => {
    const { result, rerender } = renderHook(
      (props: { sessionId: string | null }) => useProcessPanel(props.sessionId),
      { initialProps: { sessionId: null as string | null } }
    )

    rerender({ sessionId: "session-A" })

    expect(result.current.activeProcessId).toBe(null)
    expect(result.current.collapsed).toBe(true)
  })
})
