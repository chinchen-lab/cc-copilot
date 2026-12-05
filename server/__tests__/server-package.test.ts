// @vitest-environment node
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { spawnSync } from "node:child_process"
import { afterEach, describe, expect, it, vi } from "vitest"
import { packageServer } from "../../scripts/lib/serverPackage"

const directories: string[] = []
afterEach(() => { for (const path of directories.splice(0)) rmSync(path, { recursive: true, force: true }) })

function copyBuildScripts(root: string) {
  for (const file of ["build-server.sh", "scripts/build-server.ts", "scripts/build-core.ts", "scripts/lib/serverPackage.ts", "scripts/lib/rustToolchain.ts", "scripts/lib/sourceFiles.ts", "server/core/binary.ts"]) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    copyFileSync(new URL(`../../${file}`, import.meta.url), join(root, file))
  }
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "server package "))
  directories.push(root)
  const write = (path: string, value: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), value)
  }
  write("package.json", JSON.stringify({ workspaces: ["packages/example"], patchedDependencies: { "example@1": "patches/example.patch" } }))
  for (const path of ["target/release/cogpit-core", "bun.lock", "dist/index.html", "server/standalone.ts", "server/agents/instanceWorker.ts", "shared/brand.json", "generated/runtime-plugin-seeds/index.json", "generated/view-kit/index.json", "packages/example/dist/index.js", "packages/example/package.json", "patches/example.patch", "docs/self-hosting.md", "LICENSE"]) write(path, "fixture")
  for (const path of [".env", "config.local.json", "server/.env.local", "server/config.local.json", "server/__tests__/secret.ts", "shared/node_modules/local/credentials", "server/something.test.ts"]) write(path, "must not ship")
  const bun = join(root, "fake-bun")
  write("fake-bun", '#!/bin/sh\nif [ "$1" = --version ]; then echo 1.4.3; else printf "%s\\n" "$@"; printf "cwd=%s\\n" "$PWD"; fi\n')
  chmodSync(bun, 0o755)
  return { root, bun, write }
}

describe("portable server package", () => {
  it.skipIf(process.platform === "win32").each([false, true])("builds with Bun and finds Cargo outside PATH (custom CARGO_HOME=%s)", (customCargoHome) => {
    const { root, write } = fixture()
    const runtime = spawnSync("bun", ["-p", "process.execPath"], { encoding: "utf8" })
    expect(runtime.status).toBe(0)
    const bun = runtime.stdout.trim()
    write("package.json", JSON.stringify({
      name: "server-build-fixture", private: true, type: "module", workspaces: ["packages/example"],
      dependencies: { example: "workspace:*" },
      scripts: { "build:web": "bun run build:plugins && vite build", "build:plugins": "fixture-plugin-build", "build:core": "bun scripts/build-core.ts" },
    }))
    write("packages/example/package.json", JSON.stringify({
      name: "example", version: "1.0.0", type: "module",
      bin: { "fixture-plugin-build": "fixture-plugin-build.js", vite: "vite.js" },
    }))
    rmSync(join(root, "bun.lock"))
    copyBuildScripts(root)
    // Both nested plugin builds and Vite normally run through /usr/bin/env node.
    for (const tool of ["fixture-plugin-build", "vite"]) {
      write(`packages/example/${tool}.js`, `#!/usr/bin/env node
import { writeFileSync } from "node:fs"
import { createZstdDecompress } from "node:zlib"
if (!process.versions.bun) throw new Error("Build tool must use Bun")
createZstdDecompress().destroy()
writeFileSync(${JSON.stringify(join(root, `${tool}.runtime`))}, process.versions.bun)
`)
      chmodSync(join(root, "packages/example", `${tool}.js`), 0o755)
    }
    write("bin/node", '#!/bin/sh\necho "Unsupported system Node was invoked" >&2\nexit 99\n')
    chmodSync(join(root, "bin/node"), 0o755)
    symlinkSync(bun, join(root, "bin/bun"))
    // GNU tar starts gzip through PATH; BSD tar handles compression itself.
    for (const tool of ["dirname", "tar", "gzip"]) symlinkSync(`/usr/bin/${tool}`, join(root, "bin", tool))
    const cargoHome = join(root, customCargoHome ? "custom rust" : "home/.cargo")
    write(`${customCargoHome ? "custom rust" : "home/.cargo"}/bin/cargo`, `#!/bin/sh
printf '%s\\n' "$@" > "${join(root, "cargo.args")}"
/bin/mkdir -p "$CARGO_TARGET_DIR/release"
printf 'built core' > "$CARGO_TARGET_DIR/release/cogpit-core"
`)
    chmodSync(join(cargoHome, "bin/cargo"), 0o755)
    rmSync(join(root, "target/release/cogpit-core"))
    mkdirSync(join(root, "tmp"))
    const env = {
      ...process.env, HOME: join(root, "home"), CARGO_HOME: customCargoHome ? cargoHome : undefined,
      PATH: join(root, "bin"),
      CARGO_TARGET_DIR: customCargoHome ? "custom target" : join(root, "custom target"),
      TMPDIR: join(root, "tmp"), BUN_INSTALL_CACHE_DIR: join(root, "cache"),
    }
    const install = spawnSync(bun, ["install", "--ignore-scripts"], { cwd: root, env, encoding: "utf8" })
    expect(install.status, install.stdout + install.stderr).toBe(0)
    const build = spawnSync("/bin/sh", [join(root, "build-server.sh")], { cwd: tmpdir(), env, encoding: "utf8", timeout: 30_000 })
    expect(build.status, build.stdout + build.stderr).toBe(0)
    for (const tool of ["fixture-plugin-build", "vite"]) expect(readFileSync(join(root, `${tool}.runtime`), "utf8")).toBeTruthy()
    expect(readFileSync(join(root, "cargo.args"), "utf8").trim().split("\n")).toEqual(["build", "--locked", "-p", "cogpit-core", "--release"])
    expect(readFileSync(join(root, `release/cc-copilot-${process.platform}-${process.arch}/bin/cogpit-core`), "utf8")).toBe("built core")
    expect(existsSync(join(root, `release/cc-copilot-${process.platform}-${process.arch}.tar.gz`))).toBe(true)
  }, 40_000)

  it.skipIf(process.platform === "win32")("fails before installing dependencies or building the web app when Cargo is absent", () => {
    const { root } = fixture()
    copyBuildScripts(root)
    const runtime = spawnSync("bun", ["-p", "process.execPath"], { encoding: "utf8" })
    expect(runtime.status).toBe(0)
    const env = { ...process.env, CARGO_HOME: join(root, "missing rust"), PATH: "" }
    const build = spawnSync(runtime.stdout.trim(), ["scripts/build-server.ts"], { cwd: root, env, encoding: "utf8" })
    expect(build.status).toBe(1)
    expect(build.stderr).toContain("cargo was not found")
    expect(build.stderr).toContain("CARGO_HOME")
    expect(build.stdout).not.toContain("bun install")
    expect(existsSync(join(root, "node_modules"))).toBe(false)
    expect(existsSync(join(root, "release"))).toBe(false)
  })

  it("ships runtime assets and workers, excludes private files, and installs locked production dependencies", () => {
    const { root, bun } = fixture()
    const run = vi.fn()
    const output = packageServer({ root, bun, platform: "linux", arch: "x64", run })
    expect(run).toHaveBeenCalledWith(bun, ["install", "--production", "--frozen-lockfile", "--ignore-scripts"], expect.stringMatching(/[\\/]app$/))
    for (const path of ["server/agents/instanceWorker.ts", "dist/index.html", "generated/runtime-plugin-seeds/index.json", "generated/view-kit/index.json", "packages/example/dist/index.js", "patches/example.patch"]) expect(existsSync(join(output, "app", path))).toBe(true)
    for (const path of [".env", "config.local.json", "server/.env.local", "server/config.local.json", "server/__tests__", "shared/node_modules", "server/something.test.ts"]) expect(existsSync(join(output, "app", path))).toBe(false)
    expect(readFileSync(join(output, "bin/cogpit-core"), "utf8")).toBe("fixture")
    expect(JSON.parse(readFileSync(join(output, "build-info.json"), "utf8"))).toMatchObject({ platform: "linux", arch: "x64" })
    if (process.platform !== "win32") {
      const start = spawnSync(join(output, "CC-Copilot"), ["--https"], { cwd: tmpdir(), encoding: "utf8" })
      expect(start.status).toBe(0)
      expect(start.stdout.split("\n")).toContain(join(output, "app/server/standalone.ts"))
      expect(start.stdout.split("\n")).toContain("--https")
      expect(start.stdout.split("\n")).toContain("--core-bin")
      expect(start.stdout.split("\n")).toContain(join(output, "bin/cogpit-core"))
      expect(start.stdout).toContain(`cwd=${realpathSync(tmpdir())}`)
    }
  })

  it("keeps the previous package if dependency installation fails", () => {
    const { root, bun, write } = fixture()
    write("release/cc-copilot-linux-x64/previous", "usable")
    expect(() => packageServer({ root, bun, platform: "linux", arch: "x64", run: () => { throw new Error("install failed") } })).toThrow("install failed")
    expect(readFileSync(join(root, "release/cc-copilot-linux-x64/previous"), "utf8")).toBe("usable")
  })
})
