import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { ProviderInstancesSection } from "../ProviderInstancesSection"

vi.mock("@/hooks/useProviderInstances", () => ({
  useProviderInstances: () => ({
    instances: [{ id: "custom", agent: "acp", label: "Custom agent", inheritHome: false, executable: "custom", args: [], setupCommand: "custom login" }],
    administer: false, refresh: vi.fn(),
  }),
  notifyProviderInstancesChanged: vi.fn(),
}))

afterEach(() => vi.unstubAllGlobals())

it("copies the login command in an HTTP browser without the Clipboard API", async () => {
  vi.stubGlobal("navigator", { clipboard: undefined })
  const copied: string[] = []
  document.execCommand = vi.fn(() => {
    copied.push(document.querySelector("textarea")!.value)
    return true
  })
  render(<ProviderInstancesSection disabled={false} />)
  fireEvent.click(screen.getByRole("button", { name: "Copy login command" }))
  await waitFor(() => expect(document.execCommand).toHaveBeenCalledWith("copy"))
  expect(copied).toEqual(["custom login"])
  expect(document.querySelector("textarea")).toBeNull()
})
