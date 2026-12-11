import { useTranslation } from "@/hooks/useTranslation"
import { useId, useState } from "react"
import { ClipboardList, Shield, ShieldAlert } from "lucide-react"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { FULL_ACCESS_MODE, type PermissionMode } from "@/lib/permissions"
import type { AgentKind } from "@/lib/agents"
import { getPermissionModeOptions } from "./permissionOptions"
import { CHIP_LABEL, PickerChip, PickerList, PickerOption, PickerPanel, PickerSectionLabel, pickerSideFor } from "./PickerShell"

interface PermissionPickerProps {
  agentKind: AgentKind
  mode: PermissionMode
  onChange: (mode: PermissionMode) => void
  autoAvailable?: boolean
  isNewSession: boolean
}

export function PermissionPicker({
  agentKind,
  mode,
  onChange,
  autoAvailable = false,
  isNewSession,
}: PermissionPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const options = getPermissionModeOptions(agentKind, autoAvailable)
  const current = options.find((option) => option.value === mode) ?? options[0]
  const labelId = useId()
  const fullAccess = current.value === FULL_ACCESS_MODE
  const planMode = current.value === "plan"
  // High-impact modes stay visibly labeled even when an active session collapses chips to icons.
  const keepLabelVisible = fullAccess || planMode

  return (
    <Popover modal={false} open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<PickerChip aria-label={t("Permissions: {0}", { "0": t(current.label) })} title={t("Permissions: {0}", { "0": t(current.label) })} />}>
        {fullAccess
          ? <ShieldAlert data-icon="inline-start" />
          : planMode
            ? <ClipboardList data-icon="inline-start" />
            : <Shield data-icon="inline-start" />}
        <span className={keepLabelVisible ? "truncate" : CHIP_LABEL}>{t(current.label)}</span>
      </PopoverTrigger>
      <PickerPanel side={pickerSideFor(isNewSession)} aria-label={t("Permissions")} className="w-80">
        <div className="p-1.5">
          <PickerSectionLabel id={labelId}>{t("Permissions")}</PickerSectionLabel>
          <PickerList
            value={mode}
            onValueChange={(next) => {
              onChange(next)
              setOpen(false)
            }}
            aria-labelledby={labelId}
          >
            {options.map((option) => (
              <PickerOption
                key={option.value}
                value={option.value}
                title={t(option.label)}
                description={option.description}
                icon={option.value === FULL_ACCESS_MODE ? ShieldAlert : undefined}
                warning={option.value === FULL_ACCESS_MODE}
              />
            ))}
          </PickerList>
        </div>
      </PickerPanel>
    </Popover>
  )
}
