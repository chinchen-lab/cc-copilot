import { useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { useTranslation } from "@/hooks/useTranslation"

export interface WorktreeSetupProposal { proposalId: string; command: string; timeoutMs: number }

/**
 * Cogpit's own confirmation of a setup command a plugin proposed. The plugin
 * frame cannot reach the save; only this dialog's Save does, after the user
 * trusts the exact command shown here.
 */
export function WorktreeSetupConfirmDialog({ pluginName, proposal, projectPath, save, onClose }: {
  pluginName: string
  proposal: WorktreeSetupProposal
  projectPath: string | null
  save: (proposalId: string, signal: AbortSignal) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const command = proposal.command.trim()
  const [trusted, setTrusted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const controller = useRef<AbortController | null>(null)
  const close = () => { controller.current?.abort(); onClose() }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto text-left">
        <DialogTitle>{command ? t("Trust this setup command?") : t("Disable worktree setup?")}</DialogTitle>
        <DialogDescription>
          {command
            ? t("{0} asks to run this command in every new worktree of this project, before the agent's first prompt.", { 0: pluginName })
            : t("{0} asks to stop running a setup command in new worktrees of this project.", { 0: pluginName })}
        </DialogDescription>
        {projectPath && <p className="break-all font-mono text-xs text-muted-foreground">{projectPath}</p>}
        {command && <>
          <pre aria-label={t("Setup command")} className="max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-lg border bg-muted p-3 font-mono text-xs">{proposal.command}</pre>
          <p className="text-xs text-muted-foreground">{t("Timeout: {0} min", { 0: Math.round(proposal.timeoutMs / 60_000) })}</p>
          <div className="rounded-lg border bg-muted/30 p-3">
            <label className="flex items-start gap-3 text-sm leading-relaxed" htmlFor={`${id}-trust`}>
              <Checkbox id={`${id}-trust`} className="mt-0.5 shrink-0" checked={trusted} onCheckedChange={setTrusted} />
              {t("I trust this command and the project code it runs in new worktrees.")}
            </label>
          </div>
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={close}>{t("Cancel")}</Button>
          <Button disabled={saving || (!!command && !trusted)} onClick={() => {
            controller.current?.abort()
            const current = controller.current = new AbortController()
            setSaving(true); setError(null)
            void save(proposal.proposalId, current.signal).then(() => { if (!current.signal.aborted) onClose() }, (failure: unknown) => {
              if (!current.signal.aborted) { setError(failure instanceof Error ? failure.message : t("Unable to save setup")); setSaving(false) }
            })
          }}>{saving ? t("Saving…") : command ? t("Save setup recipe") : t("Disable setup")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
