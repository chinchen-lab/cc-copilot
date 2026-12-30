import { describe, expect, it, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const mocks = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getDocument: vi.fn(),
  renderCalls: [] as Array<{ width: number; height: number; scale: number }>,
}))

vi.mock("@/lib/auth", () => ({
  authFetch: (...args: unknown[]) => mocks.authFetch(...args),
}))

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "/mock-pdf.worker.mjs",
}))

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: (...args: unknown[]) => mocks.getDocument(...args),
}))

import PdfFilePreview from "../PdfFilePreview"

function makeFakePdf(numPages = 2, pageWidth = 600, pageHeight = 800) {
  const destroy = vi.fn().mockResolvedValue(undefined)
  const doc = {
    numPages,
    destroy,
    getPage: vi.fn(async () => ({
      getViewport: ({ scale }: { scale: number }) => ({
        width: pageWidth * scale,
        height: pageHeight * scale,
        scale,
      }),
      render: ({ viewport }: { viewport: { width: number; height: number; scale: number } }) => {
        mocks.renderCalls.push(viewport)
        return { promise: Promise.resolve(), cancel: vi.fn() }
      },
      cleanup: vi.fn(),
    })),
  }
  return doc
}

describe("PdfFilePreview", () => {
  beforeEach(() => {
    mocks.authFetch.mockReset()
    mocks.getDocument.mockReset()
    mocks.renderCalls.length = 0
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
  })

  it("loads a project PDF via raw=1, fits pages to container width, and supports zoom controls", async () => {
    const user = userEvent.setup()
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    const onSize = vi.fn()
    mocks.authFetch.mockResolvedValue({
      ok: true,
      arrayBuffer: async () => bytes.buffer,
    })
    mocks.getDocument.mockReturnValue({
      promise: Promise.resolve(makeFakePdf(2, 800, 1000)),
      destroy: vi.fn().mockResolvedValue(undefined),
    })

    render(<PdfFilePreview cwd="/repo" filePath="docs/spec.pdf" onSize={onSize} />)

    expect(await screen.findByText("2 pages")).toBeInTheDocument()
    expect(onSize).toHaveBeenCalledWith(4)
    expect(mocks.authFetch).toHaveBeenCalledWith(
      "/api/project-file?cwd=%2Frepo&path=docs%2Fspec.pdf&raw=1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(mocks.getDocument).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array) }))
    await waitFor(() => expect(mocks.renderCalls.length).toBeGreaterThanOrEqual(2))

    const initialWidth = mocks.renderCalls[0].width
    expect(screen.getByRole("button", { name: "Fit width" })).toHaveTextContent("Fit")

    await user.click(screen.getByRole("button", { name: "Zoom in" }))
    expect(screen.getByRole("button", { name: "Fit width" })).toHaveTextContent("125%")
    await waitFor(() => expect(mocks.renderCalls.at(-1)!.width).toBeGreaterThan(initialWidth))

    await user.click(screen.getByRole("button", { name: "Reset zoom to fit width" }))
    expect(screen.getByRole("button", { name: "Fit width" })).toHaveTextContent("Fit")
  })

  it("shows an error alert when the PDF endpoint fails", async () => {
    mocks.authFetch.mockResolvedValue({
      ok: false,
      json: async () => ({ error: "PDF file is larger than 50 MB" }),
    })

    render(<PdfFilePreview cwd="/repo" filePath="docs/huge.pdf" />)

    expect(await screen.findByText("Could not preview PDF")).toBeInTheDocument()
    expect(screen.getByText("PDF file is larger than 50 MB")).toBeInTheDocument()
  })
})
