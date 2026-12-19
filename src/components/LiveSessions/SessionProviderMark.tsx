import type { CSSProperties } from "react"
import { agentKindForDirName } from "@/lib/agents"
import { agentIcon, agentMarkColor, agentShortName } from "@/lib/agents/presentation"
import { cn } from "@/lib/utils"
import { STATUS_DOT } from "./statusDot"

interface SessionProviderMarkProps {
  dirName: string
  /** Optional live/attention status dot pinned to the corner of the mark. */
  dot?: keyof typeof STATUS_DOT | null
  /** Explicit dot classes when the caller maps its own state (e.g. attention strip or crew fold). */
  dotClassName?: string
  /** Set when the mark is not already inside a richer tooltip, so hover names the provider. */
  showTitle?: boolean
  className?: string
  iconClassName?: string
}

/**
 * The session's provider mark in its brand colour (when it has one), with an
 * optional status dot pinned to its bottom-right corner.
 */
export function SessionProviderMark({
  dirName,
  dot,
  dotClassName,
  showTitle = false,
  className,
  iconClassName,
}: SessionProviderMarkProps) {
  const kind = agentKindForDirName(dirName)
  const Icon = agentIcon(kind)
  const brand = agentMarkColor(kind)
  const resolvedDotClass = dotClassName ?? (dot ? STATUS_DOT[dot] : null)

  return (
    <span
      data-session-provider={kind}
      title={showTitle ? agentShortName(kind) : undefined}
      aria-hidden="true"
      style={brand ? ({ "--mark": brand } as CSSProperties) : undefined}
      className={cn(
        "relative flex size-3.5 shrink-0 items-center justify-center",
        brand ? "text-[var(--mark)]" : "text-muted-foreground",
        className,
      )}
    >
      <Icon className={cn("size-3.5", iconClassName)} />
      {resolvedDotClass && (
        <span
          data-status-dot={dot ?? undefined}
          className={cn(
            "absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full ring-1 ring-background",
            resolvedDotClass,
          )}
        />
      )}
    </span>
  )
}
