// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, normalize, resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  clearStaleNpmRetiredFolders,
  isNpmDirectoryNotEmptyFailure,
  npmPackageDirsForBinary,
  npmRetiredPath,
  retiredPathsFromNpmOutput,
} from "../../lib/npmRetiredFolders"

let root: string
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "npm-retired-")) })
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("npmRetiredPath", () => {
  it("names the folder the way npm's arborist does", () => {
    // Value computed with @npmcli/arborist/lib/retire-path.js.
    expect(npmRetiredPath("/usr/lib/node_modules/@openai/codex")).toBe(
      resolve("/usr/lib/node_modules/@openai/.codex-XCNbUSl9"),
    )
  })
})

describe("isNpmDirectoryNotEmptyFailure", () => {
  it("recognises npm's ENOTEMPTY error only", () => {
    expect(isNpmDirectoryNotEmptyFailure("npm error code ENOTEMPTY\nnpm error errno -39")).toBe(true)
    expect(isNpmDirectoryNotEmptyFailure("npm error code EACCES")).toBe(false)
  })
})

describe("npmPackageDirsForBinary", () => {
  it("finds the package directory from the binary's realpath and Unix bin sibling", () => {
    expect(npmPackageDirsForBinary(
      ["/usr/bin/codex", "/usr/lib/node_modules/@openai/codex/bin/codex.js"],
      "@openai/codex",
    )).toContain(normalize("/usr/lib/node_modules/@openai/codex"))

    expect(npmPackageDirsForBinary(
      ["/opt/node/bin/codex"],
      "@openai/codex",
    )).toContain(normalize("/opt/node/lib/node_modules/@openai/codex"))
  })

  it("does not match a package whose name only starts the same", () => {
    expect(npmPackageDirsForBinary(["/usr/lib/node_modules/@openai/codex-sdk/x.js"], "@openai/codex"))
      .not.toContain(normalize("/usr/lib/node_modules/@openai/codex"))
  })

  it("rejects empty or traversal package names", () => {
    expect(npmPackageDirsForBinary(["/usr/bin/codex"], "")).toEqual([])
    expect(npmPackageDirsForBinary(["/usr/bin/codex"], "..")).toEqual([])
    expect(npmPackageDirsForBinary(["/usr/bin/codex"], "@scope/..")).toEqual([])
  })
})

describe("retiredPathsFromNpmOutput", () => {
  it("accepts only absolute node_modules retired paths matching npm's derivation", () => {
    const from = "/usr/lib/node_modules/@github/copilot"
    const apostrophe = "/Users/O'Brien/lib/node_modules/@github/copilot"
    const outside = "/tmp/anything"
    const traversal = "/tmp/node_modules/../anything"
    const output = [
      `npm error ENOTEMPTY: directory not empty, rename '${from}' -> '${npmRetiredPath(from)}'`,
      `npm error ENOTEMPTY: directory not empty, rename '${apostrophe}' -> '${npmRetiredPath(apostrophe)}'`,
      `npm error ENOTEMPTY: directory not empty, rename '${from}' -> '/home/me'`,
      `npm error ENOTEMPTY: directory not empty, rename 'foo' -> '${npmRetiredPath("foo")}'`,
      `npm error ENOTEMPTY: directory not empty, rename '${outside}' -> '${npmRetiredPath(outside)}'`,
      `npm error ENOTEMPTY: directory not empty, rename '${traversal}' -> '${npmRetiredPath(traversal)}'`,
    ].join("\n")
    expect(retiredPathsFromNpmOutput(output)).toEqual([
      npmRetiredPath(from),
      npmRetiredPath(apostrophe),
    ])
  })
})

describe("clearStaleNpmRetiredFolders", () => {
  it("removes the leftover folder beside the installed package and nothing else", async () => {
    const pkg = join(root, "lib", "node_modules", "@openai", "codex")
    mkdirSync(join(pkg, "bin"), { recursive: true })
    writeFileSync(join(pkg, "bin", "codex.js"), "")
    const retired = npmRetiredPath(pkg)
    mkdirSync(join(retired, "bin"), { recursive: true })
    writeFileSync(join(retired, "bin", "codex.js"), "")

    const removed = await clearStaleNpmRetiredFolders({
      packageName: "@openai/codex",
      binaryPaths: [join(pkg, "bin", "codex.js")],
      output: "",
    })

    expect(removed).toEqual([retired])
    expect(existsSync(retired)).toBe(false)
    expect(existsSync(join(pkg, "bin", "codex.js"))).toBe(true)
  })

  it("removes a leftover folder discovered only via npm error output", async () => {
    const dep = join(root, "lib", "node_modules", "@openai", "codex", "node_modules", "ws")
    const retired = npmRetiredPath(dep)
    mkdirSync(retired, { recursive: true })
    writeFileSync(join(retired, "index.js"), "")

    const removed = await clearStaleNpmRetiredFolders({
      packageName: "@openai/codex",
      binaryPaths: [],
      output: `npm error ENOTEMPTY: directory not empty, rename '${dep}' -> '${retired}'`,
    })

    expect(removed).toEqual([retired])
    expect(existsSync(retired)).toBe(false)
  })

  it("never deletes regular files or symlinks at a retired path", async () => {
    const pkg = join(root, "lib", "node_modules", "file-pkg")
    const fileRetired = npmRetiredPath(pkg)
    mkdirSync(join(root, "lib", "node_modules"), { recursive: true })
    writeFileSync(fileRetired, "not a directory")

    const targetDir = join(root, "victim")
    mkdirSync(targetDir, { recursive: true })
    const linkPkg = join(root, "lib", "node_modules", "link-pkg")
    const linkRetired = npmRetiredPath(linkPkg)
    symlinkSync(targetDir, linkRetired)

    const removed = await clearStaleNpmRetiredFolders({
      packageName: "file-pkg",
      binaryPaths: [join(pkg, "bin.js")],
      output: `npm error ENOTEMPTY: directory not empty, rename '${linkPkg}' -> '${linkRetired}'`,
    })

    expect(removed).toEqual([])
    expect(existsSync(fileRetired)).toBe(true)
    expect(existsSync(targetDir)).toBe(true)
  })

  it("reports nothing when there is no leftover folder", async () => {
    expect(await clearStaleNpmRetiredFolders({ packageName: "@openai/codex", binaryPaths: [join(root, "codex")], output: "" }))
      .toEqual([])
  })
})
