import { runInNewContext } from "node:vm"
import { resolve } from "node:path"
import type { Terminal } from "@xterm/xterm"
import { JSDOM } from "jsdom"
import { build, loadConfigFromFile, resolveConfig, type UserConfig } from "vite"
import { expect, it } from "vitest"

it.each(["web", "desktop"])("keeps Vim mode queries and subsequent output working in the minified %s renderer", async (platform) => {
  const loaded = await loadConfigFromFile(
    { command: "build", mode: "production" },
    resolve(platform === "web" ? "vite.config.ts" : "electron.vite.config.ts"),
  )
  const renderer = platform === "web" ? loaded!.config : (loaded!.config as { renderer: UserConfig }).renderer
  const config = await resolveConfig({ configFile: false, build: renderer.build }, "build")
  // Build the installed ESM dependency through Rollup and Vite's final
  // minifier. Mocked xterm tests and vite dev never exercise this failure.
  const result = await build({
    configFile: false,
    logLevel: "silent",
    plugins: [{
      name: "terminal-regression-entry",
      resolveId: id => id === "virtual:terminal-regression" ? id : null,
      load: id => id === "virtual:terminal-regression"
        ? 'import { Terminal } from "@xterm/xterm"; globalThis.Terminal = Terminal;'
        : null,
    }],
    build: {
      target: config.build.target,
      minify: config.build.minify,
      write: false,
      rollupOptions: { input: "virtual:terminal-regression" },
    },
  })
  if (!("output" in result)) throw new Error("Expected one terminal bundle")
  const chunk = result.output.find(output => output.type === "chunk")
  if (!chunk) throw new Error("Missing terminal bundle")

  const dom = new JSDOM("")
  dom.window.HTMLCanvasElement.prototype.getContext = () => null
  // Use a plain VM global: jsdom's Window proxy permits undeclared assignments
  // that a real ESM bundle rejects, hiding the minifier's ReferenceError.
  const context = {
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, console, performance,
    Terminal: undefined as unknown as new (options: { cursorBlink: boolean }) => Terminal,
  }
  let terminal: Terminal | undefined
  try {
    runInNewContext(`"use strict";\n${chunk.code}`, context)
    terminal = new context.Terminal({ cursorBlink: true })
    const replies: string[] = []
    terminal.onData(data => replies.push(data))
    // User input makes xterm parse the next write synchronously, so a thrown
    // parser error fails here instead of leaving an async write callback stuck.
    terminal.input("i", true)
    replies.length = 0
    terminal.write("\x1b[?12$pVIM_READY")
    expect(replies).toEqual(["\x1b[?12;1$y"])
    expect(terminal.buffer.active.getLine(0)?.translateToString(true)).toBe("VIM_READY")
    terminal.input("j", true)
    terminal.write("_STILL_UPDATING")
    expect(terminal.buffer.active.getLine(0)?.translateToString(true)).toBe("VIM_READY_STILL_UPDATING")
  } finally {
    terminal?.dispose()
    dom.window.close()
  }
}, 30_000)
