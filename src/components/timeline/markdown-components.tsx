import { createContext, useContext } from "react"
import { defaultUrlTransform, type Components, type Options } from "react-markdown"
import remarkGfm from "remark-gfm"
import { useSessionContextOptional } from "@/contexts/SessionContext"
import { openFileInWorkspace } from "@/lib/fileOpener"
import { relativePathWithin, resolveHostPath } from "@/lib/paths"
import { MarkdownCodeBlock } from "./MarkdownCodeBlock"
import { MarkdownTable } from "./MarkdownTable"
import { LocalImage } from "./LocalImage"
import { LocalVideo } from "./LocalVideo"
import { IMAGE_EXTENSIONS, VIDEO_EXTENSIONS, hasVideoExtension, localFilePath, remarkLocalPaths } from "./localMedia"
import { useCapability } from "@/hooks/useCapability"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface LocalFileTarget {
  path: string
  line?: number
  column?: number
}

/** Optional base directory for resolving relative Markdown file links (e.g. the previewed file's folder). */
export const MarkdownLinkBaseDirContext = createContext<string | null>(null)

const WINDOWS_DRIVE_RE = /^\/?[a-z]:[\\/]/i
const URI_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i
const RELATIVE_FILE_WITH_LINE_RE = /^[^/\\?#:\s]+:\d+(?::\d+|-\d+)?(?:#.*)?$/
const RESERVED_URI_SCHEME_RE = /^(?:about|blob|data|file|javascript|sms|tel|vbscript):/i
const LINE_FRAGMENT_RE = /#L(\d+)(?:C(\d+))?(?:-L?\d+(?:C\d+)?)?$/i
const LINE_SUFFIX_RE = /:(\d+)(?::(\d+)|-\d+)?$/
const RESERVED_APP_PREFIXES = /^\/(?:api|hub|shared|d|preview|team|assets)(?:\/|$)/i
const SESSION_DIR_PREFIX_RE = /^\/(?:-|[^/]+__)/

function isRelativeFileWithLine(url: string): boolean {
  return RELATIVE_FILE_WITH_LINE_RE.test(url)
    && !RESERVED_URI_SCHEME_RE.test(url)
    && !defaultUrlTransform(url)
}

function extractSameOriginFilePath(raw: string, baseDir?: string | null): string | null {
  if (typeof window === "undefined" || !baseDir) return null
  if (!/^https?:\/\//i.test(raw)) return null
  try {
    const parsed = new URL(raw)
    if (parsed.origin !== window.location.origin || parsed.search) return null
    const pathname = parsed.pathname
    if (!LINE_FRAGMENT_RE.test(parsed.hash) && !LINE_SUFFIX_RE.test(pathname)) return null
    if (!pathname || pathname === "/" || RESERVED_APP_PREFIXES.test(pathname) || SESSION_DIR_PREFIX_RE.test(pathname)) {
      return null
    }
    const decoded = decodeURIComponent(pathname.replace(LINE_SUFFIX_RE, ""))
    const hostPath = WINDOWS_DRIVE_RE.test(decoded) && decoded.startsWith("/") ? decoded.slice(1) : decoded
    if (!relativePathWithin(baseDir, hostPath)) return null
    return `${pathname}${parsed.hash}`
  } catch {
    return null
  }
}

function toFileHref(target: LocalFileTarget): string {
  const isDrivePath = WINDOWS_DRIVE_RE.test(target.path)
  const normalized = isDrivePath ? target.path.replace(/\\/g, "/") : target.path
  const leading = normalized.startsWith("/") ? normalized : `/${normalized}`
  const encoded = leading.split("/").map((segment, index) =>
    isDrivePath && index === 1 ? segment : encodeURIComponent(segment)).join("/")
  const location = target.line
    ? `#L${target.line}${target.column ? `C${target.column}` : ""}`
    : ""
  return `file://${encoded}${location}`
}

/**
 * Parse a local filesystem link (absolute POSIX/Windows paths, `file://` URLs,
 * same-origin host-path URLs, or — when `baseDir` is known — relative paths),
 * including optional `:line[:column]` / `:line-end` or `#Lx[Cy][-Lz[Cw]]` locations.
 */
export function parseLocalFileHref(
  href: string | undefined,
  baseDir?: string | null,
): LocalFileTarget | null {
  if (!href) return null

  let target = href.trim()
  if (!target || target.startsWith("#") || target.startsWith("//")) return null

  if (target.toLowerCase().startsWith("file://")) {
    try {
      const fileUrl = new URL(target)
      if (fileUrl.hostname) return null
      target = `${fileUrl.pathname}${fileUrl.hash}`
    } catch {
      return null
    }
  } else {
    const sameOriginTarget = extractSameOriginFilePath(target, baseDir)
    if (sameOriginTarget) target = sameOriginTarget
  }

  const isPosixPath = target.startsWith("/") && !target.startsWith("//")
  const isWindowsPath = WINDOWS_DRIVE_RE.test(target)
  const hasNonFileScheme = URI_SCHEME_RE.test(target) && !isRelativeFileWithLine(target)
  const isRelativePath = !isPosixPath
    && !isWindowsPath
    && Boolean(baseDir)
    && !target.includes("?")
    && !hasNonFileScheme

  if (!isPosixPath && !isWindowsPath && !isRelativePath) return null
  let line: number | undefined
  let column: number | undefined

  const fragmentLocation = target.match(LINE_FRAGMENT_RE)
  if (fragmentLocation) {
    line = Number(fragmentLocation[1])
    column = fragmentLocation[2] ? Number(fragmentLocation[2]) : undefined
    target = target.slice(0, -fragmentLocation[0].length)
  } else {
    const hashIndex = target.indexOf("#")
    if (hashIndex !== -1) target = target.slice(0, hashIndex)

    const suffixLocation = target.match(LINE_SUFFIX_RE)
    if (suffixLocation) {
      line = Number(suffixLocation[1])
      column = suffixLocation[2] ? Number(suffixLocation[2]) : undefined
      target = target.slice(0, -suffixLocation[0].length)
    }
  }

  if (!target) return null

  if (isRelativePath && baseDir) {
    try {
      target = decodeURIComponent(target)
    } catch {
      return null
    }
    return { path: resolveHostPath(baseDir, target), line, column }
  }

  const path = localFilePath(target)
  return path ? { path, line, column } : null
}

/**
 * Canonicalize explicit file links and disambiguate bare file references
 * before passing web and relative links through ReactMarkdown's URL filter.
 */
export function markdownUrlTransform(url: string, key?: string): string {
  if (key === "href") {
    if (/^file:\/\//i.test(url) && parseLocalFileHref(url)) return url
    if (WINDOWS_DRIVE_RE.test(url)) {
      const target = parseLocalFileHref(url)
      if (target) return toFileHref(target)
    }
    if (isRelativeFileWithLine(url)) return defaultUrlTransform(`./${url}`)
  }
  return defaultUrlTransform(url)
}

/**
 * Opens filesystem links beside the reply in the built-in file workspace
 * and web URLs in the default browser (Electron intercepts
 * window.open for external navigation).
 */
function ExternalLink({
  href,
  children,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const canAccessHostFiles = useCapability("hostFiles")
  const explicitBaseDir = useContext(MarkdownLinkBaseDirContext)
  const sessionCtx = useSessionContextOptional()
  const baseDir = explicitBaseDir ?? sessionCtx?.session?.cwd ?? null
  const fileTarget = parseLocalFileHref(href, baseDir)

  if (fileTarget && !canAccessHostFiles) {
    return <span className="text-muted-foreground" title={href}>{children}</span>
  }

  const resolvedHref = fileTarget ? toFileHref(fileTarget) : defaultUrlTransform(href ?? "")
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!resolvedHref) return

    e.preventDefault()
    if (fileTarget) {
      openFileInWorkspace(fileTarget.path, {
        line: fileTarget.line,
        column: fileTarget.column,
      })
    } else {
      window.open(resolvedHref, "_blank", "noopener,noreferrer")
    }
  }

  const title = fileTarget
    ? `${fileTarget.path}${fileTarget.line ? `:${fileTarget.line}${fileTarget.column ? `:${fileTarget.column}` : ""}` : ""}`
    : href

  return (
    <a
      href={resolvedHref || undefined}
      onClick={handleClick}
      className="text-primary underline decoration-primary/30 hover:decoration-primary/60 cursor-pointer transition-colors"
      title={title}
      {...props}
    >
      {children}
    </a>
  )
}

/**
 * Matches an absolute image or video path standing alone on a line, such as
 * /tmp/screenshot.png or C:\Users\me\shot.png, that is not already wrapped in
 * markdown media syntax.
 */
const MEDIA_EXT_PATTERN = [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS].map(e => e.slice(1)).join("|")
const BARE_MEDIA_PATH_RE = new RegExp(`^([ \\t]*)((?:\\/|[a-z]:[\\\\/])[^\\s]+\\.(?:${MEDIA_EXT_PATTERN}))[ \\t]*$`, "gim")

/**
 * Converts bare media file paths into markdown image syntax so they render inline.
 * e.g. "/tmp/screenshot.png" becomes "![/tmp/screenshot.png](/tmp/screenshot.png)"
 */
export function preprocessMediaPaths(text: string): string {
  return text.replace(BARE_MEDIA_PATH_RE, (_match, indent, path) => `${indent}![${path}](${path})`)
}

/** Markdown has one media syntax; the extension decides whether it plays or displays. */
function MarkdownMedia({ src, alt }: { src?: string; alt?: string }): React.ReactElement {
  return hasVideoExtension(src) ? <LocalVideo src={src} alt={alt} /> : <LocalImage src={src} alt={alt} />
}

const compactTableValue = /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|[+−-]?\d[\d,.]*%?)$/

export const markdownComponents: Components = {
  // ── Code ───────────────────────────────────────────────────────────────────
  code: MarkdownCodeBlock,

  pre({ children }) {
    // react-markdown wraps code blocks in <pre><code>. We handle all
    // styling inside MarkdownCodeBlock, so the <pre> wrapper should be transparent.
    return <>{children}</>
  },

  // ── Links (Electron-aware) ────────────────────────────────────────────────
  a: ExternalLink,

  // ── Headings ───────────────────────────────────────────────────────────────
  h1({ children }) {
    return (
      <h1 className="text-xl font-semibold mt-6 mb-3 pb-2 border-b border-border/40 text-foreground first:mt-0">
        {children}
      </h1>
    )
  },
  h2({ children }) {
    return (
      <h2 className="text-lg font-semibold mt-5 mb-2 pb-1.5 border-b border-border/30 text-foreground first:mt-0">
        {children}
      </h2>
    )
  },
  h3({ children }) {
    return (
      <h3 className="text-base font-semibold mt-4 mb-2 text-foreground first:mt-0">
        {children}
      </h3>
    )
  },
  h4({ children }) {
    return (
      <h4 className="text-sm font-semibold mt-3 mb-1.5 text-foreground first:mt-0">
        {children}
      </h4>
    )
  },
  h5({ children }) {
    return (
      <h5 className="text-sm font-medium mt-3 mb-1 text-foreground first:mt-0">
        {children}
      </h5>
    )
  },
  h6({ children }) {
    return (
      <h6 className="text-xs font-medium mt-3 mb-1 text-muted-foreground first:mt-0">
        {children}
      </h6>
    )
  },

  // ── Paragraph ──────────────────────────────────────────────────────────────
  p({ children }) {
    return (
      <p className="my-1.5 leading-[1.55] text-foreground/90 first:mt-0 last:mb-0 md:my-2 md:leading-relaxed">
        {children}
      </p>
    )
  },

  // ── Blockquote ─────────────────────────────────────────────────────────────
  blockquote({ children }) {
    return (
      <blockquote className="my-2 rounded-r-md border-l-2 border-border bg-muted/30 py-1.5 pl-3 pr-2.5 text-foreground/80 [&>p]:my-1 md:my-3 md:py-2 md:pl-4 md:pr-3">
        {children}
      </blockquote>
    )
  },

  // ── Lists ──────────────────────────────────────────────────────────────────
  ul({ children }) {
    return (
      <ul className="my-1.5 flex list-disc flex-col gap-0.5 pl-5 marker:text-muted-foreground/50 [&_ol]:my-1 [&_ul]:my-1 md:my-2 md:gap-1 md:pl-6">
        {children}
      </ul>
    )
  },
  ol({ children }) {
    return (
      <ol className="my-1.5 flex list-decimal flex-col gap-0.5 pl-5 marker:text-muted-foreground/50 [&_ol]:my-1 [&_ul]:my-1 md:my-2 md:gap-1 md:pl-6">
        {children}
      </ol>
    )
  },
  li({ children }) {
    return (
      <li className="pl-1 leading-[1.55] text-foreground/90 md:leading-relaxed">
        {children}
      </li>
    )
  },

  // ── Horizontal Rule ────────────────────────────────────────────────────────
  hr() {
    return <Separator className="my-4" />
  },

  // ── Table (GitHub-style) ───────────────────────────────────────────────────
  table: MarkdownTable,
  thead({ children }) {
    return (
      <TableHeader className="bg-muted/50">
        {children}
      </TableHeader>
    )
  },
  tbody({ children }) {
    return <TableBody>{children}</TableBody>
  },
  tr({ children }) {
    return (
      <TableRow className="even:bg-muted/20">
        {children}
      </TableRow>
    )
  },
  th({ children, style }) {
    return (
      <TableHead scope="col" style={style} className="h-9 min-w-24 max-w-72 border-b bg-[color-mix(in_oklab,var(--muted)_75%,var(--canvas))] px-3 py-2 text-xs font-medium whitespace-normal text-muted-foreground [overflow-wrap:anywhere]">
        {children}
      </TableHead>
    )
  },
  td({ children, style }) {
    const compact = typeof children === "string" && children.length <= 24 && compactTableValue.test(children.trim())
    return (
      <TableCell style={style} className={cn("min-w-24 max-w-72 border-b px-3 py-2 align-top text-foreground/90", compact ? "whitespace-nowrap tabular-nums" : "whitespace-normal [overflow-wrap:anywhere]")}>
        {children}
      </TableCell>
    )
  },

  // ── Inline styles ──────────────────────────────────────────────────────────
  strong({ children }) {
    return <strong className="font-semibold text-foreground">{children}</strong>
  },
  em({ children }) {
    return <em className="italic text-foreground/90">{children}</em>
  },
  del({ children }) {
    return <del className="line-through text-muted-foreground">{children}</del>
  },

  // ── Images and videos ──────────────────────────────────────────────────────
  img: MarkdownMedia,

  // ── Task list items (GFM checkboxes) ───────────────────────────────────────
  input({ checked, ...rest }) {
    return (
      <input
        type="checkbox"
        checked={checked}
        readOnly
        className="mr-2 rounded border-border accent-primary"
        {...rest}
      />
    )
  },
}

interface MarkdownNode {
  type: string
  value?: string
  children?: MarkdownNode[]
}

/** A table cell stays on one source line, so Markdown authors use a bare <br> for a visible break. */
function remarkTableLineBreaks() {
  function visit(node: MarkdownNode, insideCell = false): void {
    const inCell = insideCell || node.type === "tableCell"
    node.children?.forEach((child, index, siblings) => {
      if (inCell && child.type === "html" && /^<br[ \t]*\/?>$/i.test(child.value ?? "")) {
        siblings[index] = { type: "break" }
      } else {
        visit(child, inCell)
      }
    })
  }

  return (tree: MarkdownNode) => visit(tree)
}

export const markdownPlugins: NonNullable<Options["remarkPlugins"]> = [remarkGfm, remarkLocalPaths, remarkTableLineBreaks]
