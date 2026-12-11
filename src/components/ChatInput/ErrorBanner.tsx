import { useTranslation } from "@/hooks/useTranslation"
import { useState } from "react"
import { copyToClipboard } from "@/lib/utils"
import { Copy, Check, AlertCircle, ExternalLink, SquareTerminal, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { descriptorFor, type AgentKind } from "@/lib/agents"
import { agentConfigInvalidIn, agentNotInstalledIn, agentSignedOutTitle, agentTerminalCommandIn, classifyAgentFailure } from "../../../shared/session/agentFailures"
import { RestoreConfigAction } from "./RestoreConfigAction"

/**
 * Inline send error shown under the composer. The preview is a single
 * truncated line; clicking it opens the full verbose error (including the
 * CLI's captured stderr) in a copyable dialog so failures can actually be
 * diagnosed instead of just reading "Claude Code process exited with code 1".
 */
export function ErrorBanner({ error, agentKind, instanceId = null, onContinueInTerminal }: {
  error: string
  agentKind: AgentKind
  /** The account instance the session runs under; null for the default account, the only one whose config file a restore reaches. */
  instanceId?: string | null
  /** Carries the session on in the terminal panel, for a failure whose fix is the agent's own terminal. */
  onContinueInTerminal?: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [copied, setCopied] = useState<"error" | "command" | null>(null)

  if (dismissed) return null

  // A missing login reads the same for every agent, whatever words its CLI used.
  const signedOut = classifyAgentFailure(error).reason === "not_signed_in"
  const firstLine = signedOut ? agentSignedOutTitle(agentKind) : error.split("\n")[0]
  const hasMore = error.includes("\n") || error !== firstLine
  const missing = agentNotInstalledIn(error)
  const installPage = missing ? descriptorFor(missing).cli.install?.page : null
  const invalidConfig = agentConfigInvalidIn(error)
  const terminalCommand = agentTerminalCommandIn(error)

  const copy = async (what: "error" | "command", text: string) => {
    if (!await copyToClipboard(text)) return
    setCopied(what)
    setTimeout(() => setCopied(null), 1500)
  }

  return (
    <>
      <div
        role="alert"
        className="motion-enter mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-destructive/25 bg-destructive/5 px-1.5 py-1"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(true)}
          title={t("Click to view the full error")}
          className="min-w-0 flex-1 justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <AlertCircle data-icon="inline-start" />
          <span className="truncate">{firstLine}</span>
          {hasMore && <span className="shrink-0 opacity-75">{t("(details)")}</span>}
        </Button>
        {installPage && (
          <Button
            variant="outline"
            size="xs"
            render={<a href={installPage} target="_blank" rel="noopener noreferrer" />}
            nativeButton={false}
          >
            <ExternalLink data-icon="inline-start" />
            {t("How to install")}
          </Button>
        )}
        {invalidConfig?.backupPath && instanceId === null && <RestoreConfigAction path={invalidConfig.path} backupPath={invalidConfig.backupPath} />}
        {onContinueInTerminal && (
          <Button variant="outline" size="xs" onClick={onContinueInTerminal}>
            <SquareTerminal data-icon="inline-start" />
            {t("Continue in terminal")}
          </Button>
        )}
        {terminalCommand !== null && (
          <Button variant="outline" size="xs" onClick={() => copy("command", terminalCommand)}>
            {copied === "command" ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {copied === "command" ? t("Copied") : t("Copy command")}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => setDismissed(true)}
          className="shrink-0 text-destructive/80 hover:bg-destructive/10 hover:text-destructive"
          title={t("Dismiss error")}
          aria-label={t("Dismiss error")}
        >
          <X data-icon="icon" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="size-4" />
              {t("Error details")}
            </DialogTitle>
            <DialogDescription>
              {t("The full output from the failed request, including the underlying process stderr.")}
            </DialogDescription>
          </DialogHeader>

          <pre className="max-h-[50vh] select-text overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-3 font-mono text-xs text-destructive">
            {error}
          </pre>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copy("error", error)}
            >
              {copied === "error" ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
              {copied === "error" ? t("Copied") : t("Copy")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
