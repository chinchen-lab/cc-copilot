import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react"

export type PanelCloseGuard = (proceed: () => void) => void

interface PanelChromeContextValue {
  hasStripChrome: boolean
  registerCloseGuard?: (panelId: string, guard: PanelCloseGuard | null) => void
}

const DEFAULT_VALUE: PanelChromeContextValue = { hasStripChrome: false }
const PanelChromeContext = createContext<PanelChromeContextValue>(DEFAULT_VALUE)

export function PanelChromeProvider({
  value,
  registerCloseGuard,
  children,
}: {
  value: boolean
  registerCloseGuard?: (panelId: string, guard: PanelCloseGuard | null) => void
  children: ReactNode
}) {
  const contextValue = useMemo(
    () => ({ hasStripChrome: value, registerCloseGuard }),
    [value, registerCloseGuard],
  )
  return <PanelChromeContext.Provider value={contextValue}>{children}</PanelChromeContext.Provider>
}

export function useHasPanelStripChrome(): boolean {
  return useContext(PanelChromeContext).hasStripChrome
}

/**
 * Lets a panel (e.g. ProjectFilesPanel with unsaved edits) intercept closing
 * triggered from the unified side-panel strip or top-bar controls.
 */
export function usePanelCloseGuard(panelId: string, guard: PanelCloseGuard | null): void {
  const { registerCloseGuard } = useContext(PanelChromeContext)
  useEffect(() => {
    if (!registerCloseGuard) return
    registerCloseGuard(panelId, guard)
    return () => registerCloseGuard(panelId, null)
  }, [registerCloseGuard, panelId, guard])
}
