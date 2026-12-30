import { useEffect, useRef, useState } from "react"
import { AlertTriangle, Download, Maximize2, ZoomIn, ZoomOut } from "lucide-react"
import * as pdfjsLib from "pdfjs-dist"
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist/types/src/display/api"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/Spinner"
import { useTranslation } from "@/hooks/useTranslation"
import { authFetch } from "@/lib/auth"

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

const MIN_ZOOM = 0.5
const MAX_ZOOM = 2.5
const ZOOM_STEP = 0.25
/** Horizontal breathing room inside the scroll viewport so pages never touch the edge. */
const VIEWPORT_GUTTER_PX = 32
const MIN_FIT_WIDTH_PX = 200

interface PdfFilePreviewProps {
  cwd: string
  filePath: string
  reloadToken?: number
  onSize?: (bytes: number) => void
}

function PdfPageCanvas({
  doc,
  pageNumber,
  targetWidth,
  scrollRoot,
}: {
  doc: PDFDocumentProxy
  pageNumber: number
  targetWidth: number
  scrollRoot: HTMLElement | null
}) {
  const { t } = useTranslation()
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(pageNumber <= 3)
  const [aspectRatio, setAspectRatio] = useState(8.5 / 11)

  useEffect(() => {
    const host = hostRef.current
    if (!host || typeof IntersectionObserver === "undefined") {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true)
      },
      { root: scrollRoot, rootMargin: "400px 0px" },
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [scrollRoot])

  useEffect(() => {
    if (!visible || targetWidth <= 0) return
    let cancelled = false
    let renderTask: RenderTask | null = null
    let pageRef: PDFPageProxy | null = null

    void doc.getPage(pageNumber).then(async (page) => {
      if (cancelled) return
      pageRef = page
      const unscaled = page.getViewport({ scale: 1 })
      if (unscaled.width > 0 && unscaled.height > 0) {
        setAspectRatio(unscaled.width / unscaled.height)
      }
      const scale = targetWidth / Math.max(unscaled.width, 1)
      const viewport = page.getViewport({ scale })
      const canvas = canvasRef.current
      if (!canvas || cancelled) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(viewport.width * dpr))
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr))
      canvas.style.width = `${viewport.width}px`
      canvas.style.height = `${viewport.height}px`

      const context = canvas.getContext("2d")
      if (!context) return
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      renderTask = page.render({ canvas, canvasContext: context, viewport })
      try {
        await renderTask.promise
      } catch (error) {
        if (!cancelled && (error as { name?: string })?.name !== "RenderingCancelledException") {
          throw error
        }
      }
    }).catch(() => {
      // Page render was cancelled during resize, zoom, or navigation.
    })

    return () => {
      cancelled = true
      renderTask?.cancel()
      pageRef?.cleanup()
    }
  }, [doc, pageNumber, targetWidth, visible])

  const placeholderHeight = Math.max(120, Math.round(targetWidth / Math.max(aspectRatio, 0.2)))

  return (
    <div
      ref={hostRef}
      data-pdf-page={pageNumber}
      style={{ width: `${targetWidth}px`, minHeight: `${placeholderHeight}px` }}
      className="mx-auto shrink-0 overflow-hidden rounded-sm bg-white shadow-sm ring-1 ring-border/60"
    >
      <canvas
        ref={canvasRef}
        aria-label={t("PDF page {0}", { "0": pageNumber })}
        className="block max-w-full"
      />
    </div>
  )
}

export default function PdfFilePreview({ cwd, filePath, reloadToken = 0, onSize }: PdfFilePreviewProps) {
  const { t } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const blobRef = useRef<Blob | null>(null)
  const onSizeRef = useRef(onSize)
  onSizeRef.current = onSize

  const setViewportEl = (element: HTMLDivElement | null) => {
    scrollRef.current = element
    setScrollRoot(element)
  }

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const update = () => setContainerWidth(element.clientWidth)
    update()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [scrollRoot])

  useEffect(() => {
    const controller = new AbortController()
    let loadingTask: PDFDocumentLoadingTask | null = null
    setLoading(true)
    setError(null)
    setDoc(null)
    setNumPages(0)
    blobRef.current = null

    void (async () => {
      try {
        const response = await authFetch(
          `/api/project-file?cwd=${encodeURIComponent(cwd)}&path=${encodeURIComponent(filePath)}&raw=1`,
          { signal: controller.signal },
        )
        if (!response.ok) {
          const payload = await response.json().catch(() => null) as { error?: unknown } | null
          throw new Error(typeof payload?.error === "string" ? payload.error : "Unable to open PDF")
        }
        const buffer = await response.arrayBuffer()
        if (controller.signal.aborted) return
        blobRef.current = new Blob([buffer], { type: "application/pdf" })
        onSizeRef.current?.(buffer.byteLength)
        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) })
        const nextDoc = await loadingTask.promise
        if (controller.signal.aborted) {
          void loadingTask.destroy()
          return
        }
        setDoc(nextDoc)
        setNumPages(nextDoc.numPages)
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Unable to open PDF")
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()

    return () => {
      controller.abort()
      void loadingTask?.destroy()
    }
  }, [cwd, filePath, reloadToken])

  const fitWidth = Math.max(MIN_FIT_WIDTH_PX, (containerWidth || 640) - VIEWPORT_GUTTER_PX)
  const pageWidth = Math.round(fitWidth * zoom)
  const fileName = filePath.split("/").at(-1) ?? "document.pdf"

  function downloadPdf() {
    const blob = blobRef.current
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = fileName
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div aria-label={t("Preview of {0}", { "0": filePath })} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1.5 border-b bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
        <span>{numPages > 0 ? t("{0} pages", { "0": numPages }) : t("PDF preview")}</span>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!doc || zoom <= MIN_ZOOM}
          onClick={() => setZoom((current) => Math.max(MIN_ZOOM, Number((current - ZOOM_STEP).toFixed(2))))}
          aria-label={t("Zoom out")}
          title={t("Zoom out")}
        >
          <ZoomOut />
        </Button>
        <Button
          variant="ghost"
          size="xs"
          disabled={!doc}
          onClick={() => setZoom(1)}
          aria-label={t("Fit width")}
          title={t("Fit width")}
          className="min-w-14 tabular-nums"
        >
          {zoom === 1 ? t("Fit") : `${Math.round(zoom * 100)}%`}
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!doc || zoom >= MAX_ZOOM}
          onClick={() => setZoom((current) => Math.min(MAX_ZOOM, Number((current + ZOOM_STEP).toFixed(2))))}
          aria-label={t("Zoom in")}
          title={t("Zoom in")}
        >
          <ZoomIn />
        </Button>
        {zoom !== 1 && (
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={!doc}
            onClick={() => setZoom(1)}
            aria-label={t("Reset zoom to fit width")}
            title={t("Fit width")}
          >
            <Maximize2 />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!doc}
          onClick={downloadPdf}
          aria-label={t("Download PDF")}
          title={t("Download PDF")}
        >
          <Download />
        </Button>
      </div>

      <div
        ref={setViewportEl}
        className={cnPdfViewport(zoom)}
      >
        {loading ? (
          <div className="flex size-full items-center justify-center gap-2 text-xs text-muted-foreground" role="status">
            <Spinner />
            {t("Loading PDF…")}
          </div>
        ) : error ? (
          <Empty className="rounded-none">
            <EmptyHeader>
              <EmptyMedia variant="icon"><AlertTriangle /></EmptyMedia>
              <EmptyTitle>{t("Could not preview PDF")}</EmptyTitle>
              <EmptyDescription>{error}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : doc ? (
          <div className="flex flex-col items-center gap-3 p-4">
            {Array.from({ length: numPages }, (_, index) => (
              <PdfPageCanvas
                key={`${filePath}:${reloadToken}:${index + 1}`}
                doc={doc}
                pageNumber={index + 1}
                targetWidth={pageWidth}
                scrollRoot={scrollRoot}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function cnPdfViewport(zoom: number): string {
  return zoom > 1
    ? "min-h-0 min-w-0 flex-1 overflow-auto bg-muted/20"
    : "min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-muted/20"
}
