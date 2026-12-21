/**
 * Recovery for the `ENOTEMPTY` that wedges `npm install -g` updates.
 *
 * Before npm replaces a package it renames the old directory aside to
 * `.<name>-<hash>` next to it, and deletes that once the install is done. The
 * hash is a digest of the package's path, so it is the same name every time.
 * An install that is interrupted (killed, timed out, machine slept) leaves the
 * folder behind, and from then on every update fails at that rename with
 * `ENOTEMPTY` — exit code 217 on Linux, where npm exits with the errno (-39).
 * Removing the leftover folder is the whole fix.
 */
import { lstat, rm } from "node:fs/promises"
import { createHash } from "node:crypto"
import { basename, dirname, isAbsolute, join, normalize, resolve, sep } from "node:path"

const NPM_PACKAGE_NAME_RE = /^(?:@[a-z0-9~._-]+\/)?[a-z0-9~._-]+$/i

function isValidPackageName(packageName: string): boolean {
  if (!NPM_PACKAGE_NAME_RE.test(packageName)) return false
  return packageName.split("/").every((segment) => segment !== "." && segment !== "..")
}

function isInsideNodeModules(filePath: string): boolean {
  const segments = resolve(filePath).split(sep)
  const nmIndex = segments.lastIndexOf("node_modules")
  return nmIndex >= 0 && nmIndex < segments.length - 1
}

/** Where npm moves `from` aside while it replaces it; mirrors `@npmcli/arborist`'s `retire-path.js`. */
export function npmRetiredPath(from: string): string {
  const hash = createHash("sha1")
    .update(from)
    .digest("base64")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .slice(0, 8)
  return resolve(dirname(from), `.${basename(from)}-${hash}`)
}

/** Whether a failed npm run stopped at a rename onto a folder that is not empty. */
export function isNpmDirectoryNotEmptyFailure(output: string): boolean {
  return /\bENOTEMPTY\b/.test(output)
}

/**
 * The global package directories a binary can belong to: the one its realpath
 * sits in (`<prefix>/lib/node_modules/<pkg>/…`), on Windows where the binary is
 * a shim beside it (`<shim dir>/node_modules/<pkg>`), and on Unix when a broken
 * bin symlink leaves only `<prefix>/bin/<bin>` (`<prefix>/lib/node_modules/<pkg>`).
 */
export function npmPackageDirsForBinary(binaryPaths: readonly string[], packageName: string): string[] {
  if (!isValidPackageName(packageName)) return []
  const packagePath = packageName.split("/").join(sep)
  const marker = `${sep}node_modules${sep}${packagePath}`
  const dirs = new Set<string>()
  for (const rawPath of binaryPaths) {
    const path = normalize(rawPath)
    const index = path.indexOf(marker)
    const end = index + marker.length
    if (index >= 0 && (end === path.length || path[end] === sep)) dirs.add(path.slice(0, end))
    const binDir = dirname(path)
    dirs.add(join(binDir, "node_modules", packagePath))
    if (basename(binDir) === "bin") {
      dirs.add(join(dirname(binDir), "lib", "node_modules", packagePath))
    }
  }
  return [...dirs]
}

/** Retired folders npm named in its own error, kept only when absolute, inside `node_modules`, and matching npm's derivation. */
export function retiredPathsFromNpmOutput(output: string): string[] {
  const found = new Set<string>()
  for (const match of output.matchAll(/rename '(.+)' -> '(.+)'$/gm)) {
    const [, from, to] = match
    if (!isAbsolute(from) || !isAbsolute(to)) continue
    const resolvedTo = resolve(to)
    if (!isInsideNodeModules(from) || !isInsideNodeModules(resolvedTo)) continue
    if (npmRetiredPath(from) === resolvedTo) found.add(resolvedTo)
  }
  return [...found]
}

/**
 * Delete the leftover retired folders for a package, returning the ones
 * removed. Only real directories inside `node_modules` that npm itself would
 * have created are ever touched.
 */
export async function clearStaleNpmRetiredFolders(input: {
  packageName: string
  binaryPaths: readonly string[]
  output: string
}): Promise<string[]> {
  const candidates = new Set([
    ...npmPackageDirsForBinary(input.binaryPaths, input.packageName).map(npmRetiredPath),
    ...retiredPathsFromNpmOutput(input.output),
  ])
  const removed: string[] = []
  for (const path of candidates) {
    if (!isInsideNodeModules(path)) continue
    const stat = await lstat(path).catch(() => null)
    if (!stat?.isDirectory()) continue
    try {
      await rm(path, { recursive: true })
      removed.push(path)
    } catch {
      // Not ours to remove (permissions) or already gone; npm's own error explains the failure.
    }
  }
  return removed
}
