import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { setLanguage } from "@/lib/i18n/language"
import { ToolResultPanel } from "../ToolCallResult"
import type { ElidedResult } from "../../../../shared/session/types"

const { fetchFullBody, copyToClipboard } = vi.hoisted(() => ({ fetchFullBody: vi.fn(), copyToClipboard: vi.fn(async () => true) }))
vi.mock("@/lib/toolResultBodies", async (original) => ({ ...await original<typeof import("@/lib/toolResultBodies")>(), fetchFullBody }))
vi.mock("@/lib/utils", async (original) => ({ ...await original<typeof import("@/lib/utils")>(), copyToClipboard }))
vi.mock("@/hooks/useIsDarkMode", () => ({ useIsDarkMode: () => true }))
vi.mock("@/lib/shiki", () => ({ getLangFromPath: () => null, highlightCode: vi.fn() }))

afterEach(() => { setLanguage("en"); vi.clearAllMocks() })
const resultRef: ElidedResult = { ref: "r1.locale.mac", bytes: 120_000, lines: 4_000, kind: "text", source: { dirName: "project", fileName: "s.jsonl" } }

it("translates partial-copy warnings and updates them when the language changes", async () => {
  fetchFullBody.mockResolvedValue({ text: "Settings {0}", total: 4_000, complete: false })
  setLanguage("zh-TW")
  render(<ToolResultPanel result="preview" resultRef={resultRef} />)
  fireEvent.click(screen.getByRole("button", { name: "複製結果" }))
  expect(await screen.findByText("已複製前 12 / 4,000 個字元：輸出過大，無法完整複製。")).toBeInTheDocument()
  expect(copyToClipboard).toHaveBeenCalledWith("Settings {0}")
  act(() => setLanguage("en"))
  expect(screen.getByText("Copied the first 12 of 4,000 characters: the output is too large to copy whole.")).toBeInTheDocument()
  expect(fetchFullBody).toHaveBeenCalledOnce()
})

it("keeps provider error text intact and translates the fallback for an unknown failure", async () => {
  fetchFullBody.mockRejectedValueOnce(new Error("Remote error {0}")).mockRejectedValueOnce(null)
  setLanguage("zh-TW")
  render(<ToolResultPanel result="Settings {0}" resultRef={resultRef} />)
  fireEvent.click(screen.getByRole("button", { name: "複製結果" }))
  expect(await screen.findByText("僅複製了儲存的預覽內容。Remote error {0}")).toBeInTheDocument()
  await waitFor(() => expect(copyToClipboard).toHaveBeenCalledWith("Settings {0}"))
  fireEvent.click(screen.getByRole("button", { name: "已複製結果" }))
  expect(await screen.findByText("僅複製了儲存的預覽內容。無法載入完整輸出。")).toBeInTheDocument()
  act(() => setLanguage("en"))
  expect(screen.getByText("Copied the saved preview only. The full output could not be loaded.")).toBeInTheDocument()
})
