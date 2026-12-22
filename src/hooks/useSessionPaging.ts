import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { authFetch } from "@/lib/auth"
import { sessionCache } from "@/lib/sessionCache"
import { joinLinePage } from "@/lib/sessionLoader"
import { prependTurns } from "@/lib/timelinePaging"
import type { HistoryBytes } from "@/lib/timelineScroll/controller"
import { RESULT_PROJECTION } from "../../shared/contracts/toolResults"
import { agentKindForDirName, formatFor } from "../../shared/session/agents"
import { linesBeforeFirstTurn } from "../../shared/session/pageCuts"
import type { Turn } from "../../shared/session/types"
import type { SessionView } from "../../shared/session/sessionDigest"

interface BeforeResponse {
  headerLines: string[]
  lines: string[]
  byteOffset: number
  hasMore: boolean
  /** Set by servers that honour `unit=turns`: the page holds whole turns. */
  unit?: "turns"
  /** A turn too large for one page: this page starts partway into it. */
  cutTurn?: boolean
}

interface UseSessionPagingOpts {
  dirName: string | null
  fileName: string | null
  /** Bumped by the reducer on every session (re)load; resyncs paging state from the cache. */
  sessionChangeKey: number
  workerParse: (text: string) => Promise<SessionView>
  /** Receives every turn loaded above the live window, oldest first. */
  onOlderTurns: (olderTurns: Turn[]) => void
}

/** Number of complete records requested per older page (the server guarantees a minimum). */
const PAGE_COUNT = 30

const NO_HISTORY: HistoryBytes = { remaining: 0, loaded: 0 }

/** After a page fails, paging waits this long before trying again, doubling per failure up to the cap. */
const RETRY_MS = 1_000
const MAX_RETRY_MS = 30_000

/** Transcript bytes before the paging cursor, and between it and the live end. */
function historyBytesOf(entry: { nextByteOffset: number; hasMore: boolean; source: { watchOffset?: number } } | undefined): HistoryBytes {
  if (!entry?.hasMore) return NO_HISTORY
  return { remaining: entry.nextByteOffset, loaded: Math.max(0, (entry.source.watchOffset ?? 0) - entry.nextByteOffset) }
}

/**
 * Pages older session content in via `?before=<byteOffset>&count=N&unit=turns`.
 * Servers that predate `unit=turns` ignore it and answer with line pages.
 *
 * `hasMore`/`isLoadingOlder` are real React state (reactive), while the byte
 * cursor and the pages it has already consumed live together in the shared
 * `sessionCache` entry — so prefetch, search hydration, and re-opens all agree
 * on both where paging left off and what it found there. When to page is the
 * timeline scroll engine's decision; this hook only fetches.
 */
export function useSessionPaging({
  dirName,
  fileName,
  sessionChangeKey,
  workerParse,
  onOlderTurns,
}: UseSessionPagingOpts) {
  const [readyIdentity, setReadyIdentity] = useState("")
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [historyBytes, setHistoryBytes] = useState<HistoryBytes>(NO_HISTORY)
  // Identity of the session the state above belongs to; guards against a
  // mid-flight session switch prepending turns into the wrong session.
  const identityRef = useRef("")
  const flightRef = useRef<symbol | null>(null)
  // A failed page (offline, an expired token, a dropped device) holds paging
  // off until `at`; without it every commit would ask for the page again.
  const retryRef = useRef<{ at: number; delay: number } | null>(null)

  const identity = `${dirName ?? ""}::${fileName ?? ""}::${sessionChangeKey}`

  useEffect(() => {
    identityRef.current = identity
    flightRef.current = null
    retryRef.current = null
    setIsLoadingOlder(false)
    setLoadFailed(false)
    const cached = dirName && fileName ? sessionCache.get(dirName, fileName) : undefined
    setHasMore(cached?.hasMore ?? false)
    setHistoryBytes(historyBytesOf(cached))
    // Re-attach history paged in before this session was last closed. The
    // cached byte cursor already sits past those pages, so without this they
    // would be an unreachable gap in the transcript.
    if (cached && cached.olderTurns.length > 0) onOlderTurns(cached.olderTurns)
    setReadyIdentity(identity)
  }, [identity, dirName, fileName, sessionChangeKey, onOlderTurns])

  const loadMore = useCallback(async (): Promise<number> => {
    const key = `${dirName}::${fileName}::${sessionChangeKey}`
    if (!dirName || !fileName || identityRef.current !== key || flightRef.current) return 0
    if (retryRef.current && Date.now() < retryRef.current.at) return 0
    const cached = sessionCache.get(dirName, fileName)
    if (!cached?.hasMore) {
      setHasMore(false)
      setHistoryBytes(NO_HISTORY)
      // A page banked while another session was open may still need attaching.
      if (cached && cached.olderTurns.length > 0) onOlderTurns(cached.olderTurns)
      return 0
    }
    const { nextByteOffset, source, olderTurns, cursorOnTurn } = cached

    const flight = Symbol("paging-flight")
    const failed = () => {
      if (identityRef.current !== key || flightRef.current !== flight) return
      const delay = retryRef.current ? Math.min(retryRef.current.delay * 2, MAX_RETRY_MS) : RETRY_MS
      retryRef.current = { at: Date.now() + delay, delay }
      setLoadFailed(true)
    }
    flightRef.current = flight
    setIsLoadingOlder(true)
    setLoadFailed(false)
    try {
      const res = await authFetch(
        `/api/sessions/${encodeURIComponent(dirName)}/${encodeURIComponent(fileName)}?before=${nextByteOffset}&count=${PAGE_COUNT}&unit=turns&projection=${RESULT_PROJECTION}`,
        { priority: "auto" },
      )
      if (!res.ok) {
        failed()
        return 0
      }

      const data: BeforeResponse = await res.json()
      const hasMore = data.lines.length > 0 && data.hasMore
      if (hasMore && data.byteOffset >= nextByteOffset) {
        failed()
        return 0
      }

      // A turn page's header holds only the lines before its first turn; an
      // older server's line page sends the file's first lines (see `joinLinePage`).
      const byTurns = data.unit === "turns"
      let parsedTurns: Turn[] | undefined
      if (data.lines.length > 0) {
        const pageLines = byTurns
          ? [...data.headerLines, ...data.lines]
          : joinLinePage(
            data.headerLines,
            linesBeforeFirstTurn(formatFor(agentKindForDirName(dirName)), data.headerLines),
            data.lines,
            data.hasMore,
          )
        parsedTurns = (await workerParse(pageLines.join("\n"))).turns
      }

      // Reopening a cached session can start another request at the same
      // cursor. Bank a late page only if its load and cursor are still current.
      const current = sessionCache.get(dirName, fileName)
      if (!current || current.source.loadId !== source.loadId) return 0
      const onScreen = identityRef.current === key
      if (!current.hasMore || current.nextByteOffset !== nextByteOffset) {
        if (onScreen) {
          setHasMore(current.hasMore)
          setHistoryBytes(historyBytesOf(current))
          onOlderTurns(current.olderTurns)
        }
        return 0
      }

      const page = { hasMore, nextByteOffset: data.byteOffset, cursorOnTurn: byTurns && !data.cutTurn }
      const history = parsedTurns && prependTurns(olderTurns, parsedTurns, source.agentKind, { stitch: !cursorOnTurn })
      sessionCache.update(dirName, fileName, source.loadId, history ? { ...page, olderTurns: history } : page)
      if (!onScreen) return 0
      retryRef.current = null
      setHistoryBytes(historyBytesOf({ ...page, source }))
      if (history) onOlderTurns(history)
      setHasMore(hasMore)
      return parsedTurns?.length ?? 0
    } catch {
      failed()
      return 0
    } finally {
      if (flightRef.current === flight) {
        flightRef.current = null
        if (identityRef.current === key) setIsLoadingOlder(false)
      }
    }
  }, [dirName, fileName, sessionChangeKey, workerParse, onOlderTurns])

  const retry = useCallback(() => {
    retryRef.current = null
    void loadMore()
  }, [loadMore])

  const ready = readyIdentity === identity
  return useMemo(() => ({
    loadMore, retry, hasMore, isLoadingOlder, loadFailed, historyBytes, ready,
  }), [loadMore, retry, hasMore, isLoadingOlder, loadFailed, historyBytes, ready])
}
