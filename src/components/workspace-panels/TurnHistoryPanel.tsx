import { useEffect } from "react"
import { X } from "lucide-react"
import { useAppContext } from "@/contexts/AppContext"
import { useSessionContext } from "@/contexts/SessionContext"
import { useTranslation } from "@/hooks/useTranslation"
import { turnKeysOf } from "@/lib/timelineScroll/turnKeys"
import { TurnNavigator } from "@/components/stats/TurnNavigator"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/Spinner"
import type { WorkspacePanelProps } from "@/plugin-api"
import { useBuiltInPanelServices } from "./BuiltInPanelServices"
import { useHasPanelStripChrome } from "./PanelChromeContext"

export function TurnHistoryPanel({ active, context, closePanel }: WorkspacePanelProps) {
  const { session, sessionChangeKey, historyPaging } = useSessionContext()
  const { state, dispatch, isMobile } = useAppContext()
  const { revealConversation } = useBuiltInPanelServices()
  const hasPanelStripChrome = useHasPanelStripChrome()
  const { t } = useTranslation()
  const { ready = true, hasMore = false, isLoadingOlder = false, historyBytes, loadFailed, loadMore, retry } = historyPaging ?? {}
  const current = session !== null && sessionChangeKey === context.sessionChangeKey
  const remaining = historyBytes?.remaining

  useEffect(() => {
    if (active && current && ready && hasMore && !isLoadingOlder && !loadFailed) void loadMore?.()
    // A page may advance the byte cursor without adding a turn.
  }, [active, current, ready, hasMore, isLoadingOlder, loadFailed, loadMore, remaining])

  if (!session || !current) return null

  const loading = !ready || (hasMore && !loadFailed)
  const { turns } = session

  function jumpToTurn(index: number) {
    const key = turnKeysOf(turns)[index]
    if (key === undefined) return
    if (state.searchQuery) dispatch({ type: "SET_SEARCH_QUERY", value: "" })
    revealConversation?.()
    if (isMobile) dispatch({ type: "SET_MOBILE_TAB", tab: "chat" })
    dispatch({ type: "JUMP_TO_TURN", key, sessionChangeKey })
  }

  return (
    <aside aria-label={t("Turns")} className="flex h-full min-h-0 flex-col">
      {!isMobile && (
        <header className="flex shrink-0 items-center gap-2 border-b px-3 py-3">
          <h2 className="text-sm font-medium">{t("Turns")}</h2>
          {!loading && !hasMore && <span className="text-xs tabular-nums text-muted-foreground">{turns.length}</span>}
          {!hasPanelStripChrome && (
            <Button variant="ghost" size="icon-sm" className="ml-auto" onClick={closePanel} aria-label={t("Close {0}", { 0: t("Turns") })}>
              <X data-icon="inline-start" />
            </Button>
          )}
        </header>
      )}
      {loading && (
        <div role="status" className="flex shrink-0 items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
          <Spinner />
          {t("Loading older turns…")}
        </div>
      )}
      {hasMore && loadFailed && (
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2 text-xs text-muted-foreground">
          <span role="status">{t("Could not load older turns")}</span>
          <Button variant="outline" size="xs" onClick={retry}>{t("Retry")}</Button>
        </div>
      )}
      {turns.length > 0 ? (
        <TurnNavigator key={sessionChangeKey} turns={turns} onJumpToTurn={jumpToTurn} standalone showTurnNumbers={ready && !hasMore} />
      ) : !loading && !hasMore && (
        <p className="px-3 py-3 text-sm text-muted-foreground">{t("No conversation yet")}</p>
      )}
    </aside>
  )
}
