// ── Renderer-side host path helpers ─────────────────────────────────────
//
// The renderer receives absolute host paths as opaque strings and has no
// node:path, so these compare and slice the string form. Paths can come from a
// Windows host even when the browser runs elsewhere, hence the drive-letter
// handling.

const WINDOWS_PATH = /^[a-z]:[\\/]/i

/** True when `path` is an absolute POSIX (`/…`) or Windows (`C:\…` / `C:/…`) host path. */
export function isAbsoluteHostPath(path: string): boolean {
  return (path.startsWith("/") && !path.startsWith("//")) || WINDOWS_PATH.test(path)
}

/**
 * Resolve a relative path against an absolute host directory, collapsing `.`
 * and `..` segments without stepping above the filesystem root or drive.
 */
export function resolveHostPath(baseDir: string, relativePath: string): string {
  const isWindows = WINDOWS_PATH.test(baseDir)
  const separator = isWindows && baseDir.includes("\\") ? "\\" : "/"
  const normalizedBase = baseDir.replace(/\\/g, "/").replace(/\/+$/, "")
  const drive = isWindows ? normalizedBase.slice(0, 2) : ""
  const baseBody = isWindows ? normalizedBase.slice(2) : normalizedBase
  const segments = baseBody.split("/").filter(Boolean)

  for (const part of relativePath.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue
    if (part === "..") segments.pop()
    else segments.push(part)
  }

  if (isWindows) {
    return `${drive}${separator}${segments.join(separator)}`
  }
  return `/${segments.join("/")}`
}

/** Collapse Windows separators and preserve the slash on filesystem roots. */
function normalize(path: string): string {
  const isWindows = WINDOWS_PATH.test(path)
  const unified = isWindows ? path.replace(/\\/g, "/") : path
  const trimmed = unified.replace(/\/+$/, "")
  if (isWindows && trimmed.length === 2) return `${trimmed}/`
  return trimmed || "/"
}

/** Windows paths compare case-insensitively; POSIX paths do not. */
function comparable(path: string): string {
  const normalized = normalize(path)
  return WINDOWS_PATH.test(path) ? normalized.toLowerCase() : normalized
}

/** The containing directory of `path`, or the path itself when it has none. */
export function parentDirectory(path: string): string {
  const normalized = normalize(path)
  const separator = normalized.lastIndexOf("/")
  if (separator < 0) return normalized
  if (separator === 2 && WINDOWS_PATH.test(normalized)) return normalized.slice(0, 3)
  return separator === 0 ? "/" : normalized.slice(0, separator)
}

/**
 * `path` expressed relative to `root` with "/" separators, or null when it
 * lives outside `root`. An empty string means the two are the same directory.
 */
export function relativePathWithin(root: string, path: string): string | null {
  const comparableRoot = comparable(root)
  const comparablePath = comparable(path)
  if (comparableRoot === comparablePath) return ""
  const prefix = comparableRoot.endsWith("/") ? comparableRoot : `${comparableRoot}/`
  if (!comparablePath.startsWith(prefix)) return null
  return normalize(path).slice(prefix.length)
}
