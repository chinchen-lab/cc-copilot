import { authUrl } from "@/lib/auth"
import { IMAGE_TYPES, VIDEO_TYPES } from "../../../shared/mediaTypes"

export const IMAGE_EXTENSIONS = new Set(Object.keys(IMAGE_TYPES))
export const VIDEO_EXTENSIONS = new Set(Object.keys(VIDEO_TYPES))

function hasExtensionIn(path: string | undefined, extensions: Set<string>): boolean {
  if (!path) return false
  const dot = path.lastIndexOf(".")
  return dot !== -1 && extensions.has(path.slice(dot).toLowerCase())
}

function hasImageExtension(path: string | undefined): boolean {
  return hasExtensionIn(path, IMAGE_EXTENSIONS)
}

export function hasVideoExtension(path: string | undefined): boolean {
  return hasExtensionIn(path, VIDEO_EXTENSIONS)
}

const WINDOWS_DRIVE_PATH = /^[a-z]:[\\/]/i

/**
 * The absolute filesystem path `src` names, or null for a web or data URL.
 * Markdown percent-encodes spaces and backslashes, and `remarkLocalPaths`
 * writes Windows paths as `/C:/…`, so both are undone here.
 */
export function localFilePath(src: string | undefined): string | null {
  if (!src || src.startsWith("//")) return null
  let path = src
  try {
    path = decodeURIComponent(src)
  } catch { /* a literal % in a raw path */ }
  if (path.startsWith("/") && WINDOWS_DRIVE_PATH.test(path.slice(1))) return path.slice(1)
  return path.startsWith("/") || WINDOWS_DRIVE_PATH.test(path) ? path : null
}

export function isLocalImagePath(src: string | undefined): src is string {
  return localFilePath(src) !== null && hasImageExtension(src)
}

export function isLocalVideoPath(src: string | undefined): src is string {
  return localFilePath(src) !== null && hasVideoExtension(src)
}

interface UrlNode {
  type: string
  value?: string
  url?: string
  children?: UrlNode[]
}

/**
 * Normalize local media and Windows paths before ReactMarkdown's URL filter.
 * File links keep their scheme for markdownUrlTransform; bare file URLs also
 * become links, since GFM only autolinks web and email addresses.
 */
export function remarkLocalPaths() {
  return (tree: UrlNode) => { rewriteUrls(tree) }
}

function rewriteUrls(node: UrlNode, autolink = true): void {
  if (typeof node.url === "string") node.url = markdownSafeLocalUrl(node.url, node.type)
  // Keep normalizing linked images, but never autolink inside a link's label.
  const linkText = autolink && node.type !== "link" && node.type !== "linkReference"
  if (!node.children) return
  node.children = node.children.flatMap((child) => {
    if (linkText && child.type === "text" && child.value) return linkFileUrls(child)
    rewriteUrls(child, linkText)
    return [child]
  })
}

function markdownSafeLocalUrl(url: string, type: string): string {
  if (/^file:\/\//i.test(url)) {
    try {
      const parsed = new URL(url)
      // Remote authorities are not files on this host; keep them for the URL filter to reject.
      return type === "image" && !parsed.hostname ? parsed.pathname + parsed.hash : url
    } catch {
      return url
    }
  }
  return /^[a-z]:(?:[\\/]|%5c)/i.test(url) ? `/${url}` : url
}

/** Split text only: code, link labels and real web URLs keep their original meaning. */
function linkFileUrls(node: UrlNode): UrlNode[] {
  const text = node.value!
  const nodes: UrlNode[] = []
  let offset = 0
  for (const match of text.matchAll(/file:\/\/\/[^\s<>`]+/gi)) {
    const start = match.index
    if (start > 0 && !/[\s(]/.test(text[start - 1])) continue
    let url = match[0].replace(/[.,;!?]+$/, "")
    // A parenthesis around a URL is punctuation; balanced ones may belong to a filename.
    const openParens = url.match(/\(/g)?.length ?? 0
    let closeParens = url.match(/\)/g)?.length ?? 0
    while (url.endsWith(")") && closeParens > openParens) { url = url.slice(0, -1); closeParens -= 1 }
    try {
      if (new URL(url).hostname) continue
    } catch { continue }
    if (start > offset) nodes.push({ type: "text", value: text.slice(offset, start) })
    nodes.push({ type: "link", url, children: [{ type: "text", value: url }] })
    offset = start + url.length
  }
  if (offset === 0) return [node]
  if (offset < text.length) nodes.push({ type: "text", value: text.slice(offset) })
  return nodes
}

/**
 * Rewrite local media paths to go through the API proxy. `authUrl` applies the
 * active device prefix and appends the auth token for remote clients, which
 * also routes the request to the active device via the hub proxy. Only the
 * proxy URL is wrapped; external/data URLs pass through untouched so the token
 * is never leaked to a third-party host.
 */
export function resolveMediaSrc(src: string | undefined): string | undefined {
  const path = localFilePath(src)
  if (path && (hasImageExtension(path) || hasVideoExtension(path))) {
    return authUrl(`/api/local-file?path=${encodeURIComponent(path)}`)
  }
  return src
}
