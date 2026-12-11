import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { PermissionPicker } from "../PermissionPicker"
import { QUIET_CHIPS } from "../PickerShell"

describe("PermissionPicker", () => {
  it("keeps Full access and Plan labels visible even inside quiet active-session chips", () => {
    const { rerender } = render(
      <div data-quiet="" className={QUIET_CHIPS}>
        <PermissionPicker agentKind="claude" mode="bypassPermissions" onChange={vi.fn()} isNewSession={false} />
      </div>,
    )

    const fullAccessTrigger = screen.getByRole("button", { name: "Permissions: Full access" })
    expect(screen.getByText("Full access")).not.toHaveClass("group-data-quiet/chips:sr-only")
    expect(fullAccessTrigger).not.toHaveClass("text-warning", "bg-warning/10")

    rerender(
      <div data-quiet="" className={QUIET_CHIPS}>
        <PermissionPicker agentKind="claude" mode="plan" onChange={vi.fn()} isNewSession={false} />
      </div>,
    )

    const planTrigger = screen.getByRole("button", { name: "Permissions: Plan" })
    expect(screen.getByText("Plan")).not.toHaveClass("group-data-quiet/chips:sr-only")
    expect(planTrigger).not.toHaveClass("text-info", "bg-info/10")

    rerender(
      <div data-quiet="" className={QUIET_CHIPS}>
        <PermissionPicker agentKind="claude" mode="default" onChange={vi.fn()} isNewSession={false} />
      </div>,
    )

    expect(screen.getByText("Ask")).toHaveClass("group-data-quiet/chips:sr-only")
  })
})
