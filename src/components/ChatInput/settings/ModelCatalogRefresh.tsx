import { useTranslation } from "@/hooks/useTranslation"
import { useState } from "react"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { loadModelCatalog } from "@/hooks/useModelOptions"
import type { AgentKind } from "@/lib/agents"

/** Ask the installed providers again, bypassing both browser and server caches. */
export function ModelCatalogRefresh({ agentKind, instanceId = "default" }: { agentKind?: AgentKind; instanceId?: string }) {
  const { t } = useTranslation()
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    setFailed(false)
    try {
      if (agentKind && instanceId !== "default") await loadModelCatalog(true, agentKind, instanceId)
      else await loadModelCatalog(true)
    }
    catch { setFailed(true) }
    finally { setRefreshing(false) }
  }
  return (
    <span className="inline-flex items-center gap-1">
      {failed && <span role="alert" className="text-xs text-destructive">{t("Refresh failed. Try again.")}</span>}
      <Button type="button" variant="ghost" size="icon-xs" aria-label={t("Refresh models")} title={t("Refresh models from installed providers")} disabled={refreshing} onClick={() => void refresh()}>
        <RefreshCw className={refreshing ? "motion-safe:animate-spin" : undefined} />
      </Button>
    </span>
  )
}
