import { Laptop, LogOut, RefreshCw, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { useDevices } from "@/hooks/useDevices"
import { useTranslation } from "@/hooks/useTranslation"
import { LOCAL_DEVICE_ID, switchDevice } from "@/lib/device"
import { useIsRemoteDevice } from "@/contexts/DevicePaneContext"
import type { GateScreenProps } from "./contract"

/**
 * The whole app while the server keeps the caller out and no edition UI says
 * why. Check again hands back to the app, which asks the server afresh. On a
 * remote device the way out is back to this machine, since signing out would
 * end the hub's own session.
 */
export function DefaultGateScreen({ onRestored, onLogout }: GateScreenProps) {
  const { t } = useTranslation()
  const { activeDevice, activeDeviceId } = useDevices()
  const remote = useIsRemoteDevice()
  const server = remote ? activeDevice?.name ?? activeDeviceId : t("This server")

  return (
    <div className="dark flex h-dvh items-center justify-center bg-canvas text-foreground">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShieldAlert className="text-destructive" />
          </EmptyMedia>
          <EmptyTitle>{t("{0} isn’t available to your account right now", { 0: server })}</EmptyTitle>
          <EmptyDescription>{t("Its administrator can let you back in. Check again once they have.")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button size="sm" onClick={onRestored}>
            <RefreshCw data-icon="inline-start" />
            {t("Check again")}
          </Button>
          {remote ? (
            <Button variant="outline" size="sm" onClick={() => switchDevice(LOCAL_DEVICE_ID)}>
              <Laptop data-icon="inline-start" />
              {t("Switch to this machine")}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onLogout}>
              <LogOut data-icon="inline-start" />
              {t("Sign out")}
            </Button>
          )}
        </EmptyContent>
      </Empty>
    </div>
  )
}
