import { useState } from "react"
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  Check,
  Globe,
  Keyboard,
  PartyPopper,
  Puzzle,
  Search,
  Settings,
  Skull,
  SlidersHorizontal,
  Sparkle,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PowerMonitor } from "@/components/PowerMonitor"
import { UsageCostDialog } from "@/components/UsageCostDialog"
import { useAppContext } from "@/contexts/AppContext"
import { useCapability } from "@/hooks/useCapability"
import { useCogpitUpdate } from "@/hooks/useCogpitUpdate"
import { useCan } from "@/hooks/useCapability"
import { useTranslation } from "@/hooks/useTranslation"
import { useNewYearSeasonYear, useNewYearThemeEnabled } from "@/lib/newYearTheme"
import { shortcutLabel } from "@/lib/keybindings"
import { useSimpleView } from "@/lib/simpleView"
import { copyToClipboard } from "@/lib/utils"
import { DOCUMENTATION_URL } from "../../shared/helpLinks"

interface AppMenuProps {
  killing: boolean
  onKillAll: () => void
  onOpenSettings: () => void
  onOpenCommandPalette: () => void
  onOpenKeyboardShortcuts: () => void
  onOpenPlugins: () => void
  onOpenAgentFiles: () => void
  /** Opened from outside the menu, by the leak indicator. */
  monitorOpen: boolean
  onMonitorOpenChange: (open: boolean) => void
}

/** Everything about the app rather than the open session, behind one button. */
export function AppMenu({
  killing,
  onKillAll,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenKeyboardShortcuts,
  onOpenPlugins,
  onOpenAgentFiles,
  monitorOpen,
  onMonitorOpenChange,
}: AppMenuProps) {
  const { t } = useTranslation()
  const can = useCan()
  const { config: { networkUrl } } = useAppContext()
  const canViewUsage = useCapability("viewUsage")
  const { update } = useCogpitUpdate()
  const [usageOpen, setUsageOpen] = useState(false)
  const [simple, setSimple] = useSimpleView()
  const newYearSeasonYear = useNewYearSeasonYear()
  const [newYearTheme, setNewYearTheme] = useNewYearThemeEnabled()

  function handleCopyNetworkUrl(): void {
    if (!networkUrl) return
    void copyToClipboard(networkUrl).then((ok) => {
      if (ok) toast.success(t("Copied network URL"))
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label={t("Settings and more")} title={t("Settings and more")} className="rounded-md" />}
        >
          <Settings data-icon="inline-start" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" sideOffset={6} className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={onOpenCommandPalette}>
              <Search />
              {t("Search and commands")}
              <span className="ml-auto pl-2 font-mono text-[11px] text-muted-foreground">
                {shortcutLabel("commandPalette")}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenSettings}>
              <Settings />
              {t("Settings")}
            </DropdownMenuItem>
            {can("configWrite") && (
              <>
                <DropdownMenuItem onClick={onOpenPlugins}>
                  <Puzzle />
                  {t("Plugins")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onOpenAgentFiles}>
                  <SlidersHorizontal />
                  {t("Agent files")}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem role="menuitemcheckbox" aria-checked={simple} onClick={() => setSimple(!simple)}>
              <Sparkle />
              {t("Simple view")}
              {simple && <Check className="ml-auto" />}
            </DropdownMenuItem>
            {newYearSeasonYear !== null && (
              <DropdownMenuItem
                role="menuitemcheckbox"
                aria-checked={newYearTheme}
                onClick={() => setNewYearTheme(!newYearTheme)}
              >
                <PartyPopper />
                {t("{0} New Year theme", { 0: newYearSeasonYear })}
                {newYearTheme && <Check className="ml-auto" />}
              </DropdownMenuItem>
            )}
            {canViewUsage && (
              <DropdownMenuItem onClick={() => setUsageOpen(true)}>
                <ChartColumn />
                {t("Usage & cost…")}
              </DropdownMenuItem>
            )}
            {!simple && (
              <DropdownMenuItem onClick={() => onMonitorOpenChange(true)}>
                <Activity />
                {t("Server monitor…")}
              </DropdownMenuItem>
            )}
            {networkUrl && (
              <DropdownMenuItem onClick={handleCopyNetworkUrl}>
                <Globe className="text-success" />
                {t("Copy network URL")}
                <span className="ml-auto truncate pl-2 font-mono text-[11px] text-muted-foreground">
                  {networkUrl}
                </span>
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("Help & docs")}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => window.open(DOCUMENTATION_URL, "_blank", "noopener,noreferrer")}>
              <BookOpen />
              {t("Documentation")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenKeyboardShortcuts}>
              <Keyboard />
              {t("Keyboard shortcuts")}
            </DropdownMenuItem>
            {update.status === "available" && (
              <DropdownMenuItem onClick={() => window.open(update.url, "_blank", "noopener,noreferrer")}>
                <ArrowUpRight />
                {t("CC-Copilot v{0} release notes", { 0: update.version })}
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          {can("killAny") && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem variant="destructive" onClick={onKillAll} disabled={killing}>
                  <Skull />
                  {killing ? t("Stopping processes…") : t("Stop all agent processes")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {canViewUsage && <UsageCostDialog open={usageOpen} onOpenChange={setUsageOpen} />}
      <PowerMonitor open={monitorOpen} onOpenChange={onMonitorOpenChange} />
    </>
  )
}
