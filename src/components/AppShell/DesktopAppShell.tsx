import { useState } from "react"
import { DesktopOverlays } from "./DesktopOverlays"
import { DesktopWorkspace } from "./DesktopWorkspace"
import type { DesktopAppShellProps, DesktopPanelBridge } from "./desktopTypes"

/** Desktop-only application composition: workspace and global overlays. */
export function DesktopAppShell({
  navigation,
  sessionView,
  project,
  chrome,
}: DesktopAppShellProps) {
  const [panelBridge, setPanelBridge] = useState<DesktopPanelBridge | null>(null)

  return (
    <div className="flex h-dvh flex-col bg-canvas text-foreground">
      {chrome.backgroundServers}

      <DesktopWorkspace
        navigation={navigation}
        sessionView={sessionView}
        project={project}
        chrome={chrome}
        onPanelBridgeChange={setPanelBridge}
      />

      <DesktopOverlays
        navigation={navigation}
        project={project}
        chrome={chrome}
        panelBridge={panelBridge}
        hostedInShell
      />
    </div>
  )
}
