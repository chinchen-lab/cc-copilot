import type { MouseEvent } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTranslation } from "@/hooks/useTranslation"
import { cn } from "@/lib/utils"

/** Hover- and focus-revealed kill action shared by session rows, cards, and attention items. */
export function KillProcessButton({
  pid,
  disabled,
  onKill,
  className,
}: {
  pid: number
  disabled: boolean
  onKill: (pid: number, event: MouseEvent) => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      onClick={(event) => onKill(pid, event)}
      disabled={disabled}
      className={cn(
        "text-destructive pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100",
        className,
      )}
      title={t("Kill PID {0}", { "0": pid })}
      aria-label={t("Kill process {0}", { "0": pid })}
    >
      <X data-icon="inline-start" />
    </Button>
  )
}
