import { useTranslation } from "@/hooks/useTranslation"
import { memo } from "react"
import {
  Search,
  ChevronsDownUp,
  ChevronsUpDown,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { SessionCostPanel } from "@/components/stats/SessionCostPanel"
import { ErrorLog } from "@/components/stats/ErrorLog"
import { BackgroundServers } from "@/components/stats/BackgroundServers"
import type { DiscoveredTask } from "@/hooks/useProcessPanel"
import { AgentsPanel } from "@/components/stats/AgentsPanel"
import { TurnNavigator } from "@/components/stats/TurnNavigator"
import { ToolCallIndex } from "@/components/stats/ToolCallIndex"
import type { BgAgent } from "@/hooks/useBackgroundAgents"
import { useAppContext } from "@/contexts/AppContext"
import { useSessionContext, useSessionControls } from "@/contexts/SessionContext"
import { useCapability } from "@/hooks/useCapability"
import { useHasPanelStripChrome } from "@/components/workspace-panels/PanelChromeContext"

// ── Props ──────────────────────────────────────────────────────────────────

interface StatsPanelProps {
  onJumpToTurn?: (turnIndex: number, toolCallId?: string) => void
  onToggleServer?: (id: string, outputPath: string, title: string) => void
  onServersChanged?: (servers: DiscoveredTask[]) => void
  searchInputRef?: React.RefObject<HTMLInputElement | null>
  /** Called when user clicks a background agent to open its session */
  onLoadSession?: (dirName: string, fileName: string) => void
  /** Background agents from useBackgroundAgents (passed from App to avoid double-polling) */
  backgroundAgents?: BgAgent[]
  onClose?: () => void
}

// ── Search Header ──────────────────────────────────────────────────────────

interface SearchHeaderProps {
  searchInputRef?: React.RefObject<HTMLInputElement | null>
  onClose?: () => void
}

function SearchHeader({ searchInputRef, onClose }: SearchHeaderProps): React.JSX.Element {
  const { t } = useTranslation()
  const { state: { searchQuery, expandAll }, dispatch, isMobile } = useAppContext()
  const { actions: { handleToggleExpandAll } } = useSessionControls()
  const hasPanelStripChrome = useHasPanelStripChrome()
  return (
    <div className="sticky top-0 border-b bg-popover px-3 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-foreground">{t("Session details")}</span>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            onClick={handleToggleExpandAll}
            aria-label={expandAll ? t("Collapse all") : t("Expand all")}
          >
            {expandAll ? (
              <ChevronsDownUp data-icon="inline-start" />
            ) : (
              <ChevronsUpDown data-icon="inline-start" />
            )}
          </Button>
          {onClose && !hasPanelStripChrome && !isMobile && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              onClick={onClose}
              aria-label={t("Close {0}", { 0: t("Session details") })}
            >
              <X data-icon="inline-start" />
            </Button>
          )}
        </div>
      </div>
      <InputGroup>
        <InputGroupInput
          ref={searchInputRef}
          type="text"
          value={searchQuery ?? ""}
          onChange={(e) => dispatch({ type: "SET_SEARCH_QUERY", value: e.target.value })}
          placeholder={t("Search conversation")}
          aria-label={t("Search conversation")}
        />
        <InputGroupAddon align="inline-start">
          <Search />
        </InputGroupAddon>
      </InputGroup>
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────

export const StatsPanel = memo(function StatsPanel({
  onJumpToTurn,
  onToggleServer,
  onServersChanged,
  searchInputRef,
  onLoadSession,
  backgroundAgents,
  onClose,
}: StatsPanelProps) {
  const { t } = useTranslation()
  const { isMobile } = useAppContext()
  const { session: sessionOrNull, sessionSource, permissions } = useSessionContext()
  const canKillAny = useCapability("killAny")
  const session = sessionOrNull!
  const { turns } = session
  const costRevision = [
    session.stats.totalInputTokens,
    session.stats.totalOutputTokens,
    session.stats.totalCacheCreationTokens,
    session.stats.totalCacheReadTokens,
    turns.length,
  ].join(":")

  return (
    <aside className={cn(
      "h-full min-h-0 shrink-0 overflow-y-auto bg-canvas",
      isMobile ? "mobile-scroll w-full flex-1" : "w-full",
    )}>
      {searchInputRef && (
        <SearchHeader
          searchInputRef={searchInputRef}
          onClose={onClose}
        />
      )}

      <Tabs defaultValue="activity" className={cn(isMobile ? "p-4" : "p-3")}>
        <TabsList variant="line" className="grid w-full grid-cols-4">
          <TabsTrigger value="activity">{t("Activity")}</TabsTrigger>
          <TabsTrigger value="agents">{t("Agents")}</TabsTrigger>
          <TabsTrigger value="cost">{t("Cost")}</TabsTrigger>
          <TabsTrigger value="issues">{t("Issues")}</TabsTrigger>
        </TabsList>
        <TabsContent value="activity" className="flex flex-col gap-6 pt-3">
          <TurnNavigator turns={turns} onJumpToTurn={onJumpToTurn} />
          <ToolCallIndex turns={turns} onJumpToTurn={onJumpToTurn} />
        </TabsContent>
        <TabsContent value="agents" className="flex flex-col gap-6 pt-3">
          <BackgroundServers
            cwd={session.cwd}
            sessionId={session.sessionId}
            turns={turns}
            canStop={canKillAny && permissions.stop}
            onToggleServer={onToggleServer}
            onServersChanged={onServersChanged}
          />
          <AgentsPanel
            session={session}
            sessionSource={sessionSource}
            bgAgents={backgroundAgents ?? []}
            canStop={permissions.stop}
            onLoadSession={onLoadSession}
          />
        </TabsContent>
        <TabsContent value="cost" className="pt-3">
          <SessionCostPanel
            dirName={sessionSource?.dirName ?? null}
            fileName={sessionSource?.fileName ?? null}
            revision={costRevision}
          />
        </TabsContent>
        <TabsContent value="issues" className="flex flex-col gap-6 pt-3">
          <ErrorLog turns={turns} onJumpToTurn={onJumpToTurn} />
        </TabsContent>
      </Tabs>
    </aside>
  )
})
