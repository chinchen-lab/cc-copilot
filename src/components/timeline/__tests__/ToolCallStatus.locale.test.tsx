import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import { setLanguage } from "@/lib/i18n/language"
import { makeToolCall } from "@/__tests__/fixtures"
import { ToolCallStatus } from "../ToolCallStatus"

afterEach(() => { cleanup(); setLanguage("en") })

it("translates the running status label", () => {
  setLanguage("zh-TW")
  render(<ToolCallStatus toolCall={makeToolCall({ result: null })} isAgentActive />)
  const status = screen.getByText("執行中")
  expect(status).toBeInTheDocument()
  expect(status).toHaveAttribute("data-tool-status", "running")
})
