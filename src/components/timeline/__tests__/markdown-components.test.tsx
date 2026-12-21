import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import ReactMarkdown from "react-markdown"
import { authUrl, jsonFetch } from "@/lib/auth"
import {
  MarkdownLinkBaseDirContext,
  markdownComponents,
  markdownPlugins,
  markdownUrlTransform,
  parseLocalFileHref,
  preprocessMediaPaths,
} from "../markdown-components"
import { __resetCapabilitiesForTest, setMe } from "@/lib/capabilities"
import { __resetFileOpenerForTest, registerBuiltInFileOpener, setBuiltInEditorEnabled } from "@/lib/fileOpener"
import { rememberServerMode } from "@/lib/serverMode"
import { NO_CAPABILITIES } from "../../../../shared/contracts/identity"

vi.mock("@/lib/auth", () => ({
  jsonFetch: vi.fn().mockResolvedValue({ ok: true }),
  // Identity by default; real authUrl applies the device prefix + token.
  authUrl: vi.fn((url: string) => url),
}))

const mockedAuthUrl = vi.mocked(authUrl)

afterEach(() => {
  __resetCapabilitiesForTest()
  __resetFileOpenerForTest()
})

describe("Markdown tables", () => {
  const markdown = "| Name | Notes | Date | Change |\n| - | - | - | -: |\n| First | This description can wrap over multiple lines. | 2026-12-11 | 12% |"

  it("renders HTML break tags as line breaks inside a cell", () => {
    const source = [
      "| 判斷 | 做法 |",
      "| --- | --- |",
      "| 處理方式 | • 自己處理：「我會做、現場安全」<br>• 請人接手：「先停下來，把狀況告訴主管或同事」<br>• 立刻停工：「有危險！停手、退開、馬上說」 |",
    ].join("\n")
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins}>{source}</ReactMarkdown>)

    const cell = screen.getByRole("cell", { name: /自己處理/ })
    expect(cell.querySelectorAll("br")).toHaveLength(2)
    expect(cell).not.toHaveTextContent("<br>")
    expect(cell).toHaveTextContent("• 立刻停工：「有危險！停手、退開、馬上說」")
  })

  it("accepts break tag variants and preserves literal examples", () => {
    const source = [
      "| Example |",
      "| --- |",
      "| **One<BR />Two**<br/>Three |",
      "| `<br>` &lt;br&gt; <br class=\"example\"> |",
      "",
      "Before<br>After",
    ].join("\n")
    const { container } = render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins}>{source}</ReactMarkdown>)

    const rendered = screen.getByRole("cell", { name: /One\s+Two\s+Three/ })
    expect(rendered.querySelectorAll("br")).toHaveLength(2)
    expect(rendered.querySelector("strong br")).toBeInTheDocument()
    const literal = screen.getByRole("cell", { name: /example/ })
    expect(literal.querySelector("code")).toHaveTextContent("<br>")
    expect(literal).toHaveTextContent('<br class="example">')
    expect(literal.querySelector("br")).toBeNull()
    expect(container.querySelector("p")).toHaveTextContent("Before<br>After")
  })

  it("wraps prose and keeps short dates and numbers on one line", () => {
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins}>{markdown}</ReactMarkdown>)

    expect(screen.getByRole("cell", { name: /This description/ })).toHaveClass("whitespace-normal")
    expect(screen.getByRole("cell", { name: "2026-12-11" })).toHaveClass("whitespace-nowrap")
    expect(screen.getByRole("cell", { name: "12%" })).toHaveStyle({ textAlign: "right" })
    expect(screen.queryByRole("button", { name: "Expand table" })).not.toBeInTheDocument()
  })

  it("pins and expands an overflowing table, and removes the controls once it fits", async () => {
    let remeasure: (() => void) | undefined
    const widths = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400)
    const viewportWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300)
    vi.stubGlobal("ResizeObserver", class {
      constructor(measure: () => void) { remeasure ??= measure }
      observe() {}
      disconnect() {}
    })

    try {
      render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins}>{markdown}</ReactMarkdown>)

      const embedded = screen.getByRole("region", { name: "Table contents" })
      expect(within(embedded).getByRole("table")).toHaveAttribute("data-pinned-column", "first")
      expect(embedded).toHaveAttribute("tabindex", "0")

      fireEvent.click(screen.getByRole("button", { name: "Expand table" }))
      const expanded = await screen.findByRole("dialog", { name: "Table" })
      expect(within(expanded).getAllByRole("columnheader")).toHaveLength(4)
      expect(within(expanded).getByRole("cell", { name: "12%" })).toBeInTheDocument()
      fireEvent.click(within(expanded).getByRole("button", { name: "Close" }))

      viewportWidth.mockReturnValue(450)
      act(() => remeasure?.())
      expect(screen.queryByRole("button", { name: "Expand table" })).not.toBeInTheDocument()
      expect(within(embedded).getByRole("table")).not.toHaveAttribute("data-pinned-column")
    } finally {
      widths.mockRestore()
      viewportWidth.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it("marks both inline and expanded table viewports for festive theme styling", async () => {
    const widths = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(400)
    const viewportWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300)
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      disconnect() {}
    })

    try {
      const view = render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins}>{markdown}</ReactMarkdown>)
      expect(view.container.querySelector("[data-festive-table-viewport]")).toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: "Expand table" }))
      const expanded = await screen.findByRole("dialog", { name: "Table" })
      expect(expanded.querySelector("[data-festive-table-viewport]")).toBeInTheDocument()
      fireEvent.click(within(expanded).getByRole("button", { name: "Close" }))
    } finally {
      widths.mockRestore()
      viewportWidth.mockRestore()
      vi.unstubAllGlobals()
    }
  })
})

describe("markdown file links", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("parses encoded absolute paths, file:// URLs, line ranges, and relative paths", () => {
    expect(parseLocalFileHref("/Users/me/My%20Project/src/app.ts:42:7")).toEqual({
      path: "/Users/me/My Project/src/app.ts",
      line: 42,
      column: 7,
    })
    expect(parseLocalFileHref("/Users/me/project/src/app.ts#L12C3")).toEqual({
      path: "/Users/me/project/src/app.ts",
      line: 12,
      column: 3,
    })
    expect(parseLocalFileHref("file:///Users/me/project/src/app.ts#L12-L20")).toEqual({
      path: "/Users/me/project/src/app.ts",
      line: 12,
      column: undefined,
    })
    expect(parseLocalFileHref("file:///C:/repo/src/app.ts#L12C3-L20C5")).toEqual({
      path: "C:/repo/src/app.ts",
      line: 12,
      column: 3,
    })
    expect(parseLocalFileHref("/Users/me/project/src/app.ts:10-20")).toEqual({
      path: "/Users/me/project/src/app.ts",
      line: 10,
      column: undefined,
    })
    expect(parseLocalFileHref("/Users/me/project/docs/guide.md#install")).toEqual({
      path: "/Users/me/project/docs/guide.md",
      line: undefined,
      column: undefined,
    })
    expect(parseLocalFileHref("src/app.ts:42", "/Users/me/project")).toEqual({
      path: "/Users/me/project/src/app.ts",
      line: 42,
      column: undefined,
    })
    expect(parseLocalFileHref("README.md:10", "/Users/me/project")).toEqual({
      path: "/Users/me/project/README.md",
      line: 10,
      column: undefined,
    })
    expect(parseLocalFileHref("./usage.md#overview", "/Users/me/project/docs")).toEqual({
      path: "/Users/me/project/docs/usage.md",
      line: undefined,
      column: undefined,
    })
  })

  it("parses Windows paths, including the /C:/ form markdown links arrive in", () => {
    expect(parseLocalFileHref(String.raw`C:\repo\src\app.ts:42`)).toEqual({
      path: String.raw`C:\repo\src\app.ts`,
      line: 42,
      column: undefined,
    })
    expect(parseLocalFileHref("/C:%5Crepo%5Csrc%5Capp.ts#L3")).toEqual({
      path: String.raw`C:\repo\src\app.ts`,
      line: 3,
      column: undefined,
    })
  })

  it("does not treat web URLs, anchors, or unsafe schemes as local files", () => {
    expect(parseLocalFileHref("https://example.com/src/app.ts:42")).toBeNull()
    expect(parseLocalFileHref("https://example.com/src/app.ts:42", "/repo")).toBeNull()
    expect(parseLocalFileHref("mailto:dev@example.com", "/repo")).toBeNull()
    expect(parseLocalFileHref("javascript:alert(1)", "/repo")).toBeNull()
    expect(parseLocalFileHref("data:text/html,hi", "/repo")).toBeNull()
    expect(parseLocalFileHref("foo.bar:alert(1)", "/repo")).toBeNull()
    expect(parseLocalFileHref("#section", "/repo")).toBeNull()
    expect(parseLocalFileHref("//example.com/app.ts", "/repo")).toBeNull()
  })

  it("preserves file:// and Windows/colon file links in markdownUrlTransform while stripping unsafe schemes", () => {
    expect(markdownUrlTransform("file:///Users/me/project/src/app.ts#L12-L20", "href")).toBe(
      "file:///Users/me/project/src/app.ts#L12-L20",
    )
    expect(markdownUrlTransform("C:/repo/src/app.ts:42", "href")).toBe("file:///C:/repo/src/app.ts#L42")
    expect(markdownUrlTransform("README.md:10", "href")).toBe("./README.md:10")
    expect(markdownUrlTransform("javascript:alert(1)", "href")).toBe("")
    expect(markdownUrlTransform("data:text/html,hi", "href")).toBe("")
    expect(markdownUrlTransform("foo.bar:alert(1)", "href")).toBe("")
    expect(markdownUrlTransform("example:guide.txt:12", "href")).toBe("")
    expect(markdownUrlTransform("https://example.com/docs", "href")).toBe("https://example.com/docs")
  })

  it("prevents unknown URI schemes from reaching browser navigation without a base directory", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null)
    try {
      render(
        <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
          {"[Guide](example:guide.txt:12)"}
        </ReactMarkdown>,
      )
      fireEvent.click(screen.getByText("Guide"))
      expect(open).not.toHaveBeenCalled()
      expect(screen.queryByRole("link", { name: "Guide" })).not.toBeInTheDocument()
    } finally {
      open.mockRestore()
    }
  })

  it.each(["Dockerfile", "建置說明"])("opens an extensionless file reference to %s", (filename) => {
    render(
      <MarkdownLinkBaseDirContext.Provider value="/repo">
        <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
          {`[Build](${filename}:12)`}
        </ReactMarkdown>
      </MarkdownLinkBaseDirContext.Provider>,
    )
    fireEvent.click(screen.getByRole("link", { name: "Build" }))
    expect(jsonFetch).toHaveBeenCalledWith("/api/open-in-editor", {
      path: `/repo/${filename}`, mode: "file", line: 12, column: undefined,
    })
  })

  it("opens file:// links directly in the right-side file workspace on self-hosted standalone", () => {
    const opener = vi.fn(() => true)
    registerBuiltInFileOpener(opener)
    rememberServerMode("standalone")

    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"[Open app.ts](file:///Users/me/project/src/app.ts#L12-L20)"}
      </ReactMarkdown>,
    )

    fireEvent.click(screen.getByRole("link", { name: "Open app.ts" }))

    expect(opener).toHaveBeenCalledWith({
      kind: "file",
      path: "/Users/me/project/src/app.ts",
      line: 12,
      column: undefined,
    })
    expect(jsonFetch).not.toHaveBeenCalled()
  })

  it.each(["markdown", "autolink", "bare"])("opens the real skill file URL from a %s reply in the workspace despite the external editor preference", (format) => {
    const href = "file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md#L42"
    const opener = vi.fn(() => true)
    registerBuiltInFileOpener(opener)
    setBuiltInEditorEnabled(false)
    const text = format === "markdown" ? `[Review skill](${href})` : format === "autolink" ? `<${href}>` : href
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{text}</ReactMarkdown>)
    fireEvent.click(screen.getByRole("link"))
    expect(opener).toHaveBeenCalledExactlyOnceWith({
      kind: "file", path: "/Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md", line: 42, column: undefined,
    })
    expect(jsonFetch).not.toHaveBeenCalled()
  })

  it.each([
    ["See file:///tmp/SKILL.md#L42.", "file:///tmp/SKILL.md#L42"],
    ["See (file:///tmp/SKILL.md#L42).", "file:///tmp/SKILL.md#L42"],
    ["file:///tmp/My%20Skills/skill(1)", "file:///tmp/My%20Skills/skill(1)"],
  ])("autolinks a bare file URL without capturing surrounding punctuation: %s", (text, href) => {
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{text}</ReactMarkdown>)
    expect(screen.getByRole("link")).toHaveAttribute("href", href)
  })

  it.each(["`file:///tmp/SKILL.md#L42`", "```text\nfile:///tmp/SKILL.md#L42\n```"])("keeps a file URL in code as code", (text) => {
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{text}</ReactMarkdown>)
    expect(screen.queryByRole("link")).toBeNull()
  })

  it.each([
    "[file:///tmp/SKILL.md#L42](https://example.com/skills)",
    "[file:///tmp/SKILL.md#L42][skill]\n\n[skill]: https://example.com/skills",
  ])("does not autolink the file URL used as a real web link's label", (text) => {
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{text}</ReactMarkdown>)
    expect(screen.getAllByRole("link")).toHaveLength(1)
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://example.com/skills")
  })

  it.each([
    "https://github.com/openai/codex/blob/main/README.md#L42",
    "http://192.168.1.10:19384/docs/SKILL.md:42",
    "https://example.com/file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md#L42",
    "https://example.com/docs?next=file:///Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md#L42",
    `${window.location.origin}/docs/SKILL.md#L42`,
  ])("keeps the real web URL %s in the browser with the complete Markdown plugin pipeline", (href) => {
    const opener = vi.fn(() => true)
    registerBuiltInFileOpener(opener)
    const open = vi.spyOn(window, "open").mockReturnValue(null)
    try {
      render(<MarkdownLinkBaseDirContext.Provider value="/Users/chingcheng/Desktop/cc-copilot">
        <ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{href}</ReactMarkdown>
      </MarkdownLinkBaseDirContext.Provider>)
      const link = screen.getByRole("link")
      expect(link).toHaveAttribute("href", href)
      fireEvent.click(link)
      expect(open).toHaveBeenCalledExactlyOnceWith(href, "_blank", "noopener,noreferrer")
      expect(opener).not.toHaveBeenCalled()
      expect(jsonFetch).not.toHaveBeenCalled()
    } finally { open.mockRestore() }
  })

  it("does not turn remote file authorities into local paths through remarkLocalPaths", () => {
    const opener = vi.fn(() => true)
    registerBuiltInFileOpener(opener)
    rememberServerMode("standalone")
    render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>
      {"[Remote](file://remote.example/Users/chingcheng/.codex/skills/.system/review-agent/SKILL.md#L42)"}
    </ReactMarkdown>)
    fireEvent.click(screen.getByText("Remote"))
    expect(opener).not.toHaveBeenCalled()
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("resolves relative markdown links against MarkdownLinkBaseDirContext", () => {
    const opener = vi.fn(() => true)
    registerBuiltInFileOpener(opener)
    rememberServerMode("standalone")

    render(
      <MarkdownLinkBaseDirContext.Provider value="/Users/me/project/docs">
        <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
          {"[Usage](usage.md#overview) and [App](../src/app.ts:42)"}
        </ReactMarkdown>
      </MarkdownLinkBaseDirContext.Provider>,
    )

    fireEvent.click(screen.getByRole("link", { name: "Usage" }))
    expect(opener).toHaveBeenLastCalledWith({
      kind: "file",
      path: "/Users/me/project/docs/usage.md",
      line: undefined,
      column: undefined,
    })

    fireEvent.click(screen.getByRole("link", { name: "App" }))
    expect(opener).toHaveBeenLastCalledWith({
      kind: "file",
      path: "/Users/me/project/src/app.ts",
      line: 42,
      column: undefined,
    })
  })

  it("renders local file links with file:// href instead of origin-prefixed paths and handles same-origin file URLs", () => {
    const opener = vi.fn(() => true)
    registerBuiltInFileOpener(opener)
    rememberServerMode("standalone")

    const origin = window.location.origin
    const cwd = "/Users/chingcheng/Desktop/special-ed-source"
    const sameOriginFileUrl = `${origin}${cwd}/src/features/metro/MetroAudio.ts#L18`

    expect(parseLocalFileHref(sameOriginFileUrl, cwd)).toEqual({
      path: "/Users/chingcheng/Desktop/special-ed-source/src/features/metro/MetroAudio.ts",
      line: 18,
      column: undefined,
    })
    expect(parseLocalFileHref(`${origin}/api/config#L1`, "/")).toBeNull()
    expect(parseLocalFileHref(`${origin}/shared/sess-1#L1`, "/")).toBeNull()
    expect(parseLocalFileHref(`${origin}/-Users-foo/sess-1#L1`, "/")).toBeNull()
    expect(parseLocalFileHref("https://other-host.example/Users/me/file.ts")).toBeNull()

    render(
      <MarkdownLinkBaseDirContext.Provider value={cwd}>
        <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
          {`[MetroAudio](${cwd}/src/features/metro/MetroAudio.ts) and [FullUrl](${sameOriginFileUrl})`}
        </ReactMarkdown>
      </MarkdownLinkBaseDirContext.Provider>,
    )

    const rootRelativeLink = screen.getByRole("link", { name: "MetroAudio" })
    expect(rootRelativeLink.getAttribute("href")).toBe(
      "file:///Users/chingcheng/Desktop/special-ed-source/src/features/metro/MetroAudio.ts",
    )

    fireEvent.click(screen.getByRole("link", { name: "FullUrl" }))
    expect(opener).toHaveBeenCalledWith({
      kind: "file",
      path: "/Users/chingcheng/Desktop/special-ed-source/src/features/metro/MetroAudio.ts",
      line: 18,
      column: undefined,
    })
    expect(jsonFetch).not.toHaveBeenCalled()
  })

  it("opens an absolute markdown file link in the configured editor", () => {
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"[Open app.ts](/Users/me/My%20Project/src/app.ts:42:7)"}
      </ReactMarkdown>,
    )

    fireEvent.click(screen.getByRole("link", { name: "Open app.ts" }))

    expect(jsonFetch).toHaveBeenCalledWith("/api/open-in-editor", {
      path: "/Users/me/My Project/src/app.ts",
      mode: "file",
      line: 42,
      column: 7,
    })
  })

  it.each([
    "https://example.com/docs",
    `${window.location.origin}/docs/getting-started`,
    `${window.location.origin}/docs/example.ts#L18`,
    `${window.location.origin}/repo/docs/getting-started`,
  ])("continues opening the web link %s in the browser", (href) => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null)
    render(
      <MarkdownLinkBaseDirContext.Provider value="/repo">
        <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
          {`[Open docs](${href})`}
        </ReactMarkdown>
      </MarkdownLinkBaseDirContext.Provider>,
    )

    fireEvent.click(screen.getByRole("link", { name: "Open docs" }))

    expect(open).toHaveBeenCalledWith(href, "_blank", "noopener,noreferrer")
    expect(jsonFetch).not.toHaveBeenCalled()
    open.mockRestore()
  })

  it("renders local file paths without a dead editor link for members", () => {
    setMe({
      authenticated: true,
      edition: "team",
      user: { id: "u_member", username: "member", displayName: "Member" },
      capabilities: NO_CAPABILITIES,
    })
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"[Open app.ts](/Users/me/project/app.ts)"}
      </ReactMarkdown>,
    )

    expect(screen.queryByRole("link", { name: "Open app.ts" })).not.toBeInTheDocument()
    expect(screen.getByText("Open app.ts")).toBeInTheDocument()
    expect(jsonFetch).not.toHaveBeenCalled()
  })
})

describe("markdown images", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedAuthUrl.mockImplementation((url: string) => url)
  })

  it("routes local image paths through authUrl (device prefix + token)", () => {
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![shot](/tmp/screenshot.png)"}
      </ReactMarkdown>,
    )

    const img = screen.getByRole("img", { name: "shot" }) as HTMLImageElement
    // authUrl wraps the /api/local-file proxy URL.
    expect(mockedAuthUrl).toHaveBeenCalledWith(
      "/api/local-file?path=%2Ftmp%2Fscreenshot.png"
    )
    expect(img.getAttribute("src")).toBe(
      "/api/local-file?path=%2Ftmp%2Fscreenshot.png"
    )
  })

  it.each([
    ["a Windows path", String.raw`![shot](C:\Users\me\shot.png)`, String.raw`C:\Users\me\shot.png`],
    ["a Windows path with forward slashes", "![shot](C:/Users/me/shot.png)", "C:/Users/me/shot.png"],
    ["a Windows path with spaces", String.raw`![shot](<C:\Users\John Doe\shot.png>)`, String.raw`C:\Users\John Doe\shot.png`],
    ["a Windows file URL", "![shot](file:///C:/Users/me/shot.png)", "C:/Users/me/shot.png"],
    ["a POSIX file URL", "![shot](file:///tmp/my%20shot.png)", "/tmp/my shot.png"],
    ["a POSIX path with spaces", "![shot](</tmp/my shot.png>)", "/tmp/my shot.png"],
  ])("routes %s through the local file proxy", (_label, markdown, path) => {
    render(
      <ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>
        {markdown}
      </ReactMarkdown>,
    )

    const img = screen.getByRole("img", { name: "shot" }) as HTMLImageElement
    expect(img.getAttribute("src")).toBe(`/api/local-file?path=${encodeURIComponent(path)}`)
  })

  it("keeps a file image inside a real web hyperlink working", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null)
    try {
      render(<ReactMarkdown components={markdownComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>
        {"[![shot](file:///tmp/screenshot.png)](https://example.com/docs)"}
      </ReactMarkdown>)
      expect(screen.getByRole("img", { name: "shot" })).toHaveAttribute("src", "/api/local-file?path=%2Ftmp%2Fscreenshot.png")
      fireEvent.click(screen.getByRole("link", { name: "shot" }))
      expect(open).toHaveBeenCalledExactlyOnceWith("https://example.com/docs", "_blank", "noopener,noreferrer")
    } finally { open.mockRestore() }
  })

  it("does not request a local image proxy for members", () => {
    setMe({
      authenticated: true,
      edition: "team",
      user: { id: "u_member", username: "member", displayName: "Member" },
      capabilities: NO_CAPABILITIES,
    })
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![shot](/tmp/screenshot.png)"}
      </ReactMarkdown>,
    )

    expect(screen.queryByRole("img", { name: "shot" })).not.toBeInTheDocument()
    expect(screen.getByText("shot")).toBeInTheDocument()
    expect(mockedAuthUrl).not.toHaveBeenCalled()
  })

  it("does not route external/data image URLs through authUrl (no token leak)", () => {
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![remote](https://cdn.example.com/pic.png)"}
      </ReactMarkdown>,
    )

    const img = screen.getByRole("img", { name: "remote" }) as HTMLImageElement
    expect(mockedAuthUrl).not.toHaveBeenCalled()
    expect(img.getAttribute("src")).toBe("https://cdn.example.com/pic.png")
  })

  it("replaces a failed image with readable fallback text", () => {
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![missing diagram](/tmp/missing.png)"}
      </ReactMarkdown>,
    )

    fireEvent.error(screen.getByRole("img", { name: "missing diagram" }))

    expect(screen.queryByRole("img", { name: "missing diagram" })).not.toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent("Image unavailable: missing diagram")
  })

  it("opens markdown images in the shared contained viewer", () => {
    render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![architecture](https://cdn.example.com/architecture.png)"}
      </ReactMarkdown>,
    )

    fireEvent.click(screen.getByRole("button", { name: "Open architecture" }))

    expect(screen.getByRole("dialog", { name: "Image viewer" })).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "architecture" })).toBeInTheDocument()
  })
})

describe("markdown videos", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedAuthUrl.mockImplementation((url: string) => url)
  })

  it("renders a local video path as an inline player through the proxy", () => {
    const { container } = render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![checkout flow](/tmp/checkout.mp4)"}
      </ReactMarkdown>,
    )

    const video = container.querySelector("video")
    expect(video).not.toBeNull()
    expect(video).toHaveAttribute("src", "/api/local-file?path=%2Ftmp%2Fcheckout.mp4")
    expect(video).toHaveAttribute("controls")
    expect(video).toHaveAttribute("aria-label", "checkout flow")
    expect(mockedAuthUrl).toHaveBeenCalledWith("/api/local-file?path=%2Ftmp%2Fcheckout.mp4")
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })

  it("does not route external video URLs through authUrl", () => {
    const { container } = render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![demo](https://cdn.example.com/demo.webm)"}
      </ReactMarkdown>,
    )

    expect(container.querySelector("video")).toHaveAttribute("src", "https://cdn.example.com/demo.webm")
    expect(mockedAuthUrl).not.toHaveBeenCalled()
  })

  it("does not request a local video for members", () => {
    setMe({
      authenticated: true,
      edition: "team",
      user: { id: "u_member", username: "member", displayName: "Member" },
      capabilities: NO_CAPABILITIES,
    })
    const { container } = render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![checkout flow](/tmp/checkout.mp4)"}
      </ReactMarkdown>,
    )

    expect(container.querySelector("video")).toBeNull()
    expect(screen.getByText("checkout flow")).toBeInTheDocument()
    expect(mockedAuthUrl).not.toHaveBeenCalled()
  })

  it("replaces a failed video with readable fallback text", () => {
    const { container } = render(
      <ReactMarkdown components={markdownComponents} urlTransform={markdownUrlTransform}>
        {"![missing clip](/tmp/missing.mov)"}
      </ReactMarkdown>,
    )

    fireEvent.error(container.querySelector("video") as HTMLVideoElement)

    expect(container.querySelector("video")).toBeNull()
    expect(screen.getByRole("status")).toHaveTextContent("Video unavailable: missing clip")
  })
})

describe("preprocessMediaPaths", () => {
  it("promotes bare image and video paths on their own line to markdown media", () => {
    expect(preprocessMediaPaths("Result:\n/tmp/shot.PNG\n  /tmp/run.mp4  \nnot /tmp/inline.mp4 here")).toBe(
      "Result:\n![/tmp/shot.PNG](/tmp/shot.PNG)\n  ![/tmp/run.mp4](/tmp/run.mp4)\nnot /tmp/inline.mp4 here",
    )
  })

  it("promotes bare Windows media paths", () => {
    expect(preprocessMediaPaths(String.raw`C:\Users\me\shot.png`)).toBe(
      String.raw`![C:\Users\me\shot.png](C:\Users\me\shot.png)`,
    )
  })

  it("leaves paths that are already markdown or have other extensions alone", () => {
    const text = "![x](/tmp/a.png)\n/tmp/notes.md\n/tmp/archive.zip"
    expect(preprocessMediaPaths(text)).toBe(text)
  })
})
