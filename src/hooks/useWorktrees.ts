import { useState, useEffect, useCallback, useRef } from "react"
import { authFetch } from "@/lib/auth"
import type { WorktreeInfo } from "../../shared/contracts/worktrees"

const POLL_INTERVAL = 30_000

interface WorktreeState {
  dirName: string | null
  worktrees: WorktreeInfo[]
  loading: boolean
  error: string | null
}

export function useWorktrees(dirName: string | null) {
  const [state, setState] = useState<WorktreeState>(() => ({
    dirName,
    worktrees: [],
    loading: dirName !== null,
    error: null,
  }))
  const requestSequence = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const inFlightRef = useRef(false)

  const fetchWorktrees = useCallback(async (options?: { background?: boolean }) => {
    if (!dirName) return
    // Do not stack overlapping background polls when a large repository's
    // worktree scan takes longer than the poll interval.
    if (options?.background && inFlightRef.current) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    inFlightRef.current = true
    const requestId = ++requestSequence.current
    setState((current) => {
      if (current.dirName === dirName && current.loading) return current
      return {
        dirName,
        worktrees: current.dirName === dirName ? current.worktrees : [],
        loading: true,
        error: current.dirName === dirName ? current.error : null,
      }
    })

    try {
      const res = await authFetch(`/api/worktrees/${encodeURIComponent(dirName)}`, {
        signal: controller.signal,
      })
      if (controller.signal.aborted || requestId !== requestSequence.current) return

      if (res.ok) {
        const worktrees = await res.json() as WorktreeInfo[]
        if (controller.signal.aborted || requestId !== requestSequence.current) return
        setState({ dirName, worktrees, loading: false, error: null })
        return
      }

      setState((current) => current.dirName === dirName
        ? { ...current, loading: false, error: "Failed to fetch worktrees" }
        : current)
    } catch (err) {
      if (controller.signal.aborted || requestId !== requestSequence.current) return
      setState((current) => current.dirName === dirName
        ? {
            ...current,
            loading: false,
            error: err instanceof Error ? err.message : "Unknown error",
          }
        : current)
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
        inFlightRef.current = false
      }
    }
  }, [dirName])

  const refetch = useCallback(() => fetchWorktrees(), [fetchWorktrees])

  useEffect(() => {
    if (!dirName) {
      abortRef.current?.abort()
      abortRef.current = null
      inFlightRef.current = false
      requestSequence.current += 1
      return
    }

    void fetchWorktrees()
    const interval = setInterval(() => void fetchWorktrees({ background: true }), POLL_INTERVAL)
    return () => {
      clearInterval(interval)
      abortRef.current?.abort()
      abortRef.current = null
      inFlightRef.current = false
      requestSequence.current += 1
    }
  }, [dirName, fetchWorktrees])

  const visibleState = state.dirName === dirName
    ? state
    : { dirName, worktrees: [], loading: dirName !== null, error: null }

  return {
    worktrees: visibleState.worktrees,
    loading: visibleState.loading,
    error: visibleState.error,
    refetch,
  }
}
