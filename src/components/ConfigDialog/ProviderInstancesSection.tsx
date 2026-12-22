import { useState } from "react"
import { Check, ChevronDown, ChevronRight, Copy, Loader2, Plug, Plus, Trash2 } from "lucide-react"
import { useTranslation } from "@/hooks/useTranslation"
import { notifyProviderInstancesChanged, useProviderInstances } from "@/hooks/useProviderInstances"
import { authFetch } from "@/lib/auth"
import { copyToClipboard } from "@/lib/utils"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { descriptorFor } from "../../../shared/session/agent-descriptors"

interface ProviderInstancesSectionProps {
  disabled: boolean
}

function splitArgs(raw: string): string[] {
  const args: string[] = []
  let current = ""
  let quote: "'" | '"' | null = null
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!
    if (quote) {
      if (ch === quote) quote = null
      else current += ch
    } else if (ch === "'" || ch === '"') {
      quote = ch
    } else if (/\s/.test(ch)) {
      if (current) {
        args.push(current)
        current = ""
      }
    } else {
      current += ch
    }
  }
  if (current) args.push(current)
  return args
}

function describeRuntimeSummary(runtime: unknown): string {
  if (runtime && typeof runtime === "object") {
    const record = runtime as { agentInfo?: { name?: string; version?: string }; protocolVersion?: number }
    const name = record.agentInfo?.name
    const version = record.agentInfo?.version
    if (name) return version ? `${name} (${version})` : name
    if (record.protocolVersion !== undefined) return `ACP v${record.protocolVersion}`
  }
  return "Connected"
}

export function ProviderInstancesSection({ disabled }: ProviderInstancesSectionProps) {
  const { t } = useTranslation()
  const { instances, administer, refresh } = useProviderInstances()
  const [open, setOpen] = useState(true)
  const [label, setLabel] = useState("")
  const [executable, setExecutable] = useState("")
  const [argsText, setArgsText] = useState("acp")
  const [inheritHome, setInheritHome] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const canEdit = !disabled && administer
  const summary = instances.length === 0
    ? t("None configured")
    : t("{0} configured", { "0": String(instances.length) })

  function applyAgyPreset(turbo = false) {
    setLabel(turbo ? "Antigravity Turbo (agy)" : "Antigravity (agy)")
    setExecutable("agy")
    setArgsText(turbo ? "acp --dangerously-skip-permissions" : "acp")
    setInheritHome(true)
    setError(null)
  }

  async function handleCreate() {
    if (!label.trim() || !executable.trim()) return
    setCreating(true)
    setError(null)
    try {
      const response = await authFetch("/api/provider-instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          agent: "acp",
          label: label.trim(),
          executable: executable.trim(),
          args: splitArgs(argsText),
          inheritHome,
        }),
      })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || "Failed to add ACP agent")
      setLabel("")
      setExecutable("")
      setArgsText("acp")
      refresh()
      notifyProviderInstancesChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to add ACP agent")
    } finally {
      setCreating(false)
    }
  }

  async function handleTest(instanceId: string) {
    setTestingId(instanceId)
    setError(null)
    try {
      const response = await authFetch("/api/provider-instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "runtime", instanceId }),
      })
      const data = await response.json() as { runtime?: unknown; error?: string }
      if (!response.ok) throw new Error(data.error || "Connection test failed")
      setTestResults((prev) => ({
        ...prev,
        [instanceId]: { ok: true, message: describeRuntimeSummary(data.runtime) },
      }))
    } catch (cause) {
      setTestResults((prev) => ({
        ...prev,
        [instanceId]: { ok: false, message: cause instanceof Error ? cause.message : "Connection test failed" },
      }))
    } finally {
      setTestingId(null)
    }
  }

  async function handleRemove(instanceId: string) {
    setRemovingId(instanceId)
    setError(null)
    try {
      const response = await authFetch("/api/provider-instances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", instanceId }),
      })
      const data = await response.json() as { error?: string }
      if (!response.ok) throw new Error(data.error || "Failed to remove agent")
      refresh()
      notifyProviderInstancesChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to remove agent")
    } finally {
      setRemovingId(null)
    }
  }

  async function handleCopySetup(instanceId: string, command: string) {
    if (!await copyToClipboard(command)) return
    setCopiedId(instanceId)
    setTimeout(() => setCopiedId((current) => current === instanceId ? null : current), 1500)
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-2">
      <CollapsibleTrigger
        render={
          <Button type="button" variant="ghost" className="h-auto w-full justify-between px-0 font-medium hover:bg-transparent">
            <span className="inline-flex items-center gap-2">
              <Plug className="size-4 text-muted-foreground" />
              <span>{t("ACP & custom agents")}</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-normal text-muted-foreground">
              <span className="truncate">{summary}</span>
              {open ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
            </span>
          </Button>
        }
      />

      <CollapsibleContent className="flex flex-col gap-3">
        <FieldDescription>
          {t("Connect any Agent Client Protocol (ACP) CLI such as Antigravity (agy) and pick it when starting a new session.")}
        </FieldDescription>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {instances.length > 0 && (
          <div className="flex flex-col gap-2">
            {instances.map((instance) => {
              const result = testResults[instance.id]
              const commandDisplay = [instance.executable, ...(instance.args ?? [])].filter(Boolean).join(" ")
              return (
                <div key={instance.id} className="flex flex-col gap-2 rounded-lg border bg-card/50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{instance.label}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {descriptorFor(instance.agent).displayName}
                        </Badge>
                        {instance.inheritHome && (
                          <Badge variant="outline" className="text-[10px]">
                            {t("Host login")}
                          </Badge>
                        )}
                      </div>
                      {commandDisplay && (
                        <p className="mt-1 truncate font-mono text-xs text-muted-foreground" title={commandDisplay}>
                          {commandDisplay}
                        </p>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={testingId === instance.id || removingId === instance.id}
                          onClick={() => void handleTest(instance.id)}
                        >
                          {testingId === instance.id && <Loader2 data-icon="inline-start" className="size-3 animate-spin" />}
                          {t("Test")}
                        </Button>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("Remove {0}", { "0": instance.label })}
                          disabled={removingId === instance.id}
                          onClick={() => void handleRemove(instance.id)}
                        >
                          {removingId === instance.id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                        </Button>
                      </div>
                    )}
                  </div>

                  {result && (
                    <p className={result.ok ? "text-xs text-success" : "text-xs text-destructive"}>
                      {result.message}
                    </p>
                  )}

                  {!instance.inheritHome && instance.setupCommand && (
                    <div className="flex items-center gap-1.5 rounded bg-muted/60 px-2 py-1">
                      <code className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                        {instance.setupCommand}
                      </code>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t("Copy login command")}
                        onClick={() => handleCopySetup(instance.id, instance.setupCommand!)}
                      >
                        {copiedId === instance.id ? <Check className="size-3" /> : <Copy className="size-3" />}
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {canEdit && (
          <div className="flex flex-col gap-3 rounded-lg border border-dashed p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">{t("Add ACP agent")}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button type="button" size="xs" variant="secondary" onClick={() => applyAgyPreset(false)}>
                  {t("Preset: agy (Antigravity)")}
                </Button>
                <Button type="button" size="xs" variant="secondary" onClick={() => applyAgyPreset(true)}>
                  {t("Preset: agy Turbo")}
                </Button>
              </div>
            </div>

            <Field>
              <FieldLabel htmlFor="acp-label">{t("Display name")}</FieldLabel>
              <Input
                id="acp-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Antigravity (agy)"
                disabled={creating}
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="acp-executable">{t("Executable")}</FieldLabel>
                <Input
                  id="acp-executable"
                  value={executable}
                  onChange={(e) => setExecutable(e.target.value)}
                  placeholder="agy"
                  disabled={creating}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="acp-args">{t("Arguments")}</FieldLabel>
                <Input
                  id="acp-args"
                  value={argsText}
                  onChange={(e) => setArgsText(e.target.value)}
                  placeholder="acp"
                  disabled={creating}
                />
              </Field>
            </div>

            <Field orientation="horizontal">
              <Checkbox
                id="acp-inherit-home"
                checked={inheritHome}
                onCheckedChange={(checked) => setInheritHome(checked === true)}
                disabled={creating}
              />
              <FieldContent>
                <FieldLabel htmlFor="acp-inherit-home">{t("Use current user login")}</FieldLabel>
                <FieldDescription>
                  {t("Reuse this computer’s existing CLI authentication instead of creating an isolated home directory.")}
                </FieldDescription>
              </FieldContent>
            </Field>

            <div>
              <Button
                type="button"
                size="sm"
                disabled={creating || !label.trim() || !executable.trim()}
                onClick={() => void handleCreate()}
              >
                {creating ? <Loader2 data-icon="inline-start" className="size-3.5 animate-spin" /> : <Plus data-icon="inline-start" className="size-3.5" />}
                {t("Add ACP agent")}
              </Button>
            </div>
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
