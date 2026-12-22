import { useTranslation } from "@/hooks/useTranslation"
import { memo } from "react"
import { ChristmasSidebarTree } from "@/components/ChristmasDecor"
import { LiveSessions } from "@/components/LiveSessions"
import { cn } from "@/lib/utils"
import type { SessionBrowserProps } from "./types"

export const SessionBrowser = memo(function SessionBrowser({
  activeSessionKey,
  activeProject,
  onSelectSession,
  onOpenQuoteSource,
  onNewSession,
  onNewFolder,
  onNewInStartFolder,
  defaultAgentKind,
  creatingSession,
  isMobile,
  onDuplicateSession,
  onDeleteSession,
  pendingSession,
  liveSessionsRefreshRef,
  onPrefetchSession,
}: SessionBrowserProps): React.ReactElement {
  const { t } = useTranslation()
  return (
    <aside
      data-festive-sidebar-surface=""
      className={cn(
        "relative flex h-full max-w-full shrink-0 flex-col overflow-hidden bg-sidebar",
        isMobile ? "w-full" : "w-80",
      )}
      aria-label={t("Session browser")}
    >
      <ChristmasSidebarTree />
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <LiveSessions
          activeSessionKey={activeSessionKey}
          activeProject={activeProject}
          onSelectSession={onSelectSession}
          onOpenQuoteSource={onOpenQuoteSource}
          onNewSession={onNewSession}
          onNewFolder={onNewFolder}
          onNewInStartFolder={onNewInStartFolder}
          defaultAgentKind={defaultAgentKind}
          creatingSession={creatingSession}
          onDuplicateSession={onDuplicateSession}
          onDeleteSession={onDeleteSession}
          pendingSession={pendingSession}
          refreshRef={liveSessionsRefreshRef}
          onPrefetchSession={onPrefetchSession}
        />
      </div>
    </aside>
  )
})
