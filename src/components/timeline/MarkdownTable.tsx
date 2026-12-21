import { useEffect, useRef, useState, type ReactNode } from "react"
import { Maximize2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useTranslation } from "@/hooks/useTranslation"
import { cn } from "@/lib/utils"

function TableViewport({ children, expanded = false, onOverflowChange }: {
  children: ReactNode
  expanded?: boolean
  onOverflowChange?: (overflowing: boolean) => void
}) {
  const { t } = useTranslation()
  const viewportRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const [overflowing, setOverflowing] = useState(false)

  useEffect(() => {
    const viewport = viewportRef.current
    const table = tableRef.current
    if (!viewport || !table) return

    const measure = () => {
      const overflow = viewport.scrollWidth > viewport.clientWidth + 1
      setOverflowing(overflow)
      onOverflowChange?.(overflow)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(table)
    return () => observer.disconnect()
  }, [onOverflowChange])

  return (
    <div
      ref={viewportRef}
      data-festive-table-viewport=""
      role={overflowing || expanded ? "region" : undefined}
      aria-label={overflowing || expanded ? t("Table contents") : undefined}
      tabIndex={overflowing || expanded ? 0 : undefined}
      className={cn(
        "min-w-0 rounded-lg border border-border/60 bg-canvas focus-visible:outline-ring focus-visible:outline-offset-2",
        expanded ? "min-h-0 overflow-auto" : "overflow-x-auto",
      )}
    >
      <table
        ref={tableRef}
        data-slot="table"
        data-pinned-column={overflowing ? "first" : undefined}
        className={cn(
          "w-full border-separate border-spacing-0 text-sm [&_tbody_tr:last-child_td]:border-b-0",
          overflowing && "[&_tr>*:first-child]:sticky [&_tr>*:first-child]:start-0 [&_tr>*:first-child]:z-10 [&_tr>*:first-child]:border-e [&_tbody_td:first-child]:bg-canvas [&_tbody_tr:nth-child(even)>td:first-child]:bg-[color-mix(in_oklab,var(--muted)_20%,var(--canvas))]",
          expanded && "[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-20 [&_thead_th:first-child]:z-30",
        )}
      >
        {children}
      </table>
    </div>
  )
}

export function MarkdownTable({ children }: { children?: ReactNode }) {
  const { t } = useTranslation()
  const [overflowing, setOverflowing] = useState(false)

  return (
    <Dialog>
      <div className="my-3 min-w-0">
        {overflowing && (
          <div className="mb-1.5 flex justify-end">
            <DialogTrigger render={<Button type="button" size="xs" variant="outline" />}>
              <Maximize2 data-icon="inline-start" />
              {t("Expand table")}
            </DialogTrigger>
          </div>
        )}
        <TableViewport onOverflowChange={setOverflowing}>{children}</TableViewport>
      </div>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-3 p-4 sm:max-w-[calc(100vw-2rem)]">
        <DialogTitle className="min-h-7 shrink-0 pr-10 text-base leading-7">{t("Table")}</DialogTitle>
        <TableViewport expanded>{children}</TableViewport>
      </DialogContent>
    </Dialog>
  )
}
