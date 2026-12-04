import { useEffect } from "react"
import { toast } from "sonner"
import { Toaster } from "@/components/ui/sonner"
import { useEditionUiUnavailable } from "@/edition/hooks"
import { useTranslation } from "@/hooks/useTranslation"
import { themeMode, type ThemeId } from "@/lib/themes"
import { descriptorFor } from "@/lib/agents"
import { agentNotInstalledIn } from "../../shared/session/agentFailures"

interface AppStatusToastsProps {
  activeError: string | null
  clearActiveError?: () => void
  modelFallbackNotice: string | null
  dismissModelFallbackNotice: () => void
  connectionLost: boolean
  theme: ThemeId
}

export function AppStatusToasts({
  activeError,
  clearActiveError,
  modelFallbackNotice,
  dismissModelFallbackNotice,
  connectionLost,
  theme,
}: AppStatusToastsProps) {
  const { t } = useTranslation()
  useEffect(() => {
    if (!activeError) {
      toast.dismiss("app-error")
      return
    }
    // A failed start is the user's work not happening, so it stays until they
    // dismiss it, with the next step attached when there is one.
    const [title, ...rest] = activeError.split("\n")
    const missing = agentNotInstalledIn(activeError)
    const installPage = missing ? descriptorFor(missing).cli.install?.page : null
    toast.error(title, {
      id: "app-error",
      description: rest.join("\n") || undefined,
      duration: Infinity,
      onDismiss: clearActiveError,
      ...(installPage ? { action: { label: t("How to install"), onClick: () => window.open(installPage, "_blank", "noopener,noreferrer") } } : {}),
    })
  }, [activeError, clearActiveError, t])

  useEffect(() => {
    if (!modelFallbackNotice) {
      toast.dismiss("model-fallback")
      return
    }
    toast.warning(modelFallbackNotice, {
      id: "model-fallback",
      duration: Infinity,
      onDismiss: dismissModelFallbackNotice,
    })
  }, [dismissModelFallbackNotice, modelFallbackNotice])

  useEffect(() => {
    if (!connectionLost) {
      toast.dismiss("session-connection")
      return
    }
    toast.warning(t("Connection lost"), {
      id: "session-connection",
      description: t("Reconnecting to the live session…"),
      duration: Infinity,
    })
  }, [connectionLost, t])

  const editionUiUnavailable = useEditionUiUnavailable()
  useEffect(() => {
    if (!editionUiUnavailable) return
    toast.info(t("This server offers features this build of CC-Copilot doesn’t include."), { id: "edition-ui-unavailable" })
  }, [editionUiUnavailable, t])

  return (
    <Toaster
      theme={themeMode(theme)}
      position="bottom-center"
      closeButton
      visibleToasts={3}
    />
  )
}
