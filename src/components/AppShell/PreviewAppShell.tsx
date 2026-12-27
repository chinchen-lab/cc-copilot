import type { ReactNode, RefObject } from "react"
import { CircleAlert, Loader2 } from "lucide-react"
import { ChatArea } from "@/components/ChatArea"
import { SessionInputFooter } from "@/components/AppShell/SessionInputFooter"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { useAppContext } from "@/contexts/AppContext"
import { useOpenSession } from "@/contexts/SessionContext"
import { useTranslation } from "@/hooks/useTranslation"
import { useSyncNewYearDocument } from "@/lib/newYearTheme"

interface PreviewAppShellProps {
  sessionId: string
  loadError: string | null
  searchInputRef: RefObject<HTMLInputElement | null>
  activeComposer: ReactNode
  hasMoreTurns: boolean
  isLoadingOlderTurns: boolean
  onLoadMoreTurns: () => void
}

/** Session-only local surface used by `cogpit preview <session-id>`. */
export function PreviewAppShell({
  sessionId,
  loadError,
  searchInputRef,
  activeComposer,
  hasMoreTurns,
  isLoadingOlderTurns,
  onLoadMoreTurns,
}: PreviewAppShellProps) {
  const { t } = useTranslation()
  const { isMobile } = useAppContext()
  useSyncNewYearDocument()
  const hasSession = useOpenSession((open) => open !== null)

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas text-foreground">
      {hasSession ? (
        <main className="relative flex min-h-0 flex-1 flex-col">
          <ChatArea
            searchInputRef={searchInputRef}
            hasMore={hasMoreTurns}
            isLoadingOlder={isLoadingOlderTurns}
            onLoadMore={onLoadMoreTurns}
          />
          {isMobile ? (
            activeComposer
          ) : (
            <SessionInputFooter floating>{activeComposer}</SessionInputFooter>
          )}
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 items-center justify-center p-6">
          <Empty className="max-w-md">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {loadError ? <CircleAlert /> : <Loader2 className="animate-spin" />}
              </EmptyMedia>
              <EmptyTitle>{loadError ? t("Unable to open session") : t("Opening session")}</EmptyTitle>
              <EmptyDescription>
                {loadError ?? t("Looking for {0} in your local Claude, Codex, and Copilot history.", { 0: sessionId })}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </main>
      )}
    </div>
  )
}
