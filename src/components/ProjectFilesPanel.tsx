import { useTranslation } from "@/hooks/useTranslation"
import { lazy, Suspense, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react"
import { AlertTriangle, ArrowLeft, FileCode2, FolderTree, GitBranch, MessageSquarePlus, RefreshCw, Save, Search, X } from "lucide-react"
import { Virtualizer } from "virtua"
import { HtmlFilePreview } from "@/components/HtmlFilePreview"
import ReactMarkdown from "react-markdown"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { LineCounts } from "@/components/shared/ChangeCounts"
import { FileSearch } from "@/components/shared/FileSearch"
import { ProjectFilePathInput } from "@/components/ProjectFilePathInput"
import { HighlightedEditor } from "@/components/shared/HighlightedEditor"
import { EditDiffView } from "@/components/timeline/EditDiffView"
import { LocalImage } from "@/components/timeline/LocalImage"
import { MarkdownLinkBaseDirContext, markdownComponents, markdownPlugins, markdownUrlTransform } from "@/components/timeline/markdown-components"
import { parentDirectory, relativePathWithin, resolveHostPath } from "@/lib/paths"
import { ProjectFileTree, type FileStatusMark } from "@/components/ProjectFileTree"
import { Spinner } from "@/components/ui/Spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { authFetch } from "@/lib/auth"
import { openFileInWorkspace, type BuiltInEditorRequest, type ProjectFilesNavigationGuard } from "@/lib/fileOpener"
import { fileTypeIcon } from "@/lib/fileTypeColors"
import { matchesKeybinding } from "@/lib/keybindings"
import { cn } from "@/lib/utils"
import type { ProjectPromptContext } from "@/plugin-api"
import { BUILT_IN_WORKSPACE_PANEL_IDS } from "@/plugins/builtInPanelIds"
import { useHasPanelStripChrome, usePanelCloseGuard } from "@/components/workspace-panels/PanelChromeContext"
import { parseProjectFilesResponse } from "@/hooks/useProjectFileSuggestions"
import { useLocalStorage } from "@/hooks/useLocalStorage"
import { deviceScopedKey } from "@/lib/device"
import type { GitStatusFile } from "../../shared/contracts/projectTools"
import { diffLineCount } from "../../shared/diff-utils"
import { needsHtmlMarkdownPreview, isMarpMarkdown, resolveMarkdownImage } from "@/lib/projectMarkdown"

const MarpPreview = lazy(() => import("@/components/MarpPreview"))
const PdfFilePreview = lazy(() => import("@/components/PdfFilePreview"))
const StyledMarkdownPreview = lazy(() => import("@/components/StyledMarkdownPreview"))

interface ProjectFilesPanelProps {
  cwd: string
  active?: boolean
  onClose: () => void
  onAddToPrompt?: (context: ProjectPromptContext) => void
  /** An "open this file" instruction routed here by {@link openFile}. */
  openRequest?: BuiltInEditorRequest | null
  navigationRef?: Ref<ProjectFilesNavigationGuard>
}

interface ProjectFileData {
  content: string
  mtimeMs: number
  size: number
}

/** HEAD-vs-working-tree contents for one file; null sides mean "absent there". */
interface GitFileDiff {
  path: string
  original: string | null
  current: string | null
  binary: boolean
  tooLarge: boolean
}

interface GitStatusData {
  isRepository: boolean
  branch?: string | null
  upstream?: string | null
  ahead?: number
  behind?: number
  detached?: boolean
  files: GitStatusFile[]
}

type ViewMode = "edit" | "diff" | "preview"

/** A file to show in the right pane, and how to show it. */
interface OpenTarget {
  path: string
  mode: "edit" | "diff"
  /** 1-based line to place the caret on once the file loads. */
  line?: number
}

interface PendingDiscard {
  destination?: string
  proceed: () => void
}

/** Porcelain status letters, keyed by the most significant of the two columns. */
const GIT_STATUS_STYLES: Record<string, { label: string; className: string }> = {
  "?": { label: "Untracked", className: "text-info" },
  A: { label: "Added", className: "text-success" },
  M: { label: "Modified", className: "text-warning" },
  D: { label: "Deleted", className: "text-destructive" },
  R: { label: "Renamed", className: "text-info" },
  C: { label: "Copied", className: "text-info" },
  U: { label: "Conflicted", className: "text-destructive" },
}

function gitStatusStyle(file: GitStatusFile) {
  const significant = file.workTreeStatus.trim() || file.indexStatus.trim()
  return GIT_STATUS_STYLES[significant] ?? { label: "Changed", className: "text-muted-foreground" }
}

/** The two porcelain columns as one badge, `?` for untracked. */
function gitStatusCode(file: GitStatusFile): string {
  return `${file.indexStatus}${file.workTreeStatus}`.trim() || "?"
}

function previewKind(path: string | null) {
  if (path && /\.html?$/i.test(path)) return "html"
  if (path && /\.(md|mdx|markdown)$/i.test(path)) return "markdown"
  if (path && /\.pdf$/i.test(path)) return "pdf"
  return null
}

async function responseError(response: Response, fallback: string): Promise<string> {
  try {
    const data: unknown = await response.json()
    if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
      return (data as { error: string }).error
    }
  } catch {
    // Use the fallback for malformed error responses.
  }
  return fallback
}

function displayBytes(value: number): string {
  if (value < 1024) return `${value} B`
  return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`
}

/** Character offset of the start of `line` (1-based) within `text`. */
function offsetOfLine(text: string, line: number): number {
  let offset = 0
  for (let current = 1; current < line; current += 1) {
    const next = text.indexOf("\n", offset)
    if (next < 0) return offset
    offset = next + 1
  }
  return offset
}

export function ProjectFilesPanel({
  cwd,
  active = true,
  onClose,
  onAddToPrompt,
  openRequest,
  navigationRef,
}: ProjectFilesPanelProps) {
  const { t } = useTranslation()
  const ignoredToggleId = useId()
  const [storedIncludeIgnored, setIncludeIgnored] = useLocalStorage<boolean>(deviceScopedKey("project-files-show-ignored"), false)
  const includeIgnored = storedIncludeIgnored === true
  const panelRef = useRef<HTMLElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const pendingFocusRef = useRef<{ line?: number } | null>(null)
  const fileReadRef = useRef<AbortController | null>(null)
  const diffReadRef = useRef<AbortController | null>(null)
  const gitStatusReadRef = useRef<AbortController | null>(null)
  const diffTargetRef = useRef<{ path: string; originalPath?: string } | null>(null)
  const selectionRevisionRef = useRef(0)
  // KeepAlive mounts this panel while hidden on session switches; wait until
  // it is actually shown before starting git status and directory reads.
  const [activatedCwd, setActivatedCwd] = useState<string | null>(active ? cwd : null)
  const activated = active || activatedCwd === cwd
  useEffect(() => {
    if (active && activatedCwd !== cwd) setActivatedCwd(cwd)
  }, [active, activatedCwd, cwd])
  const [searchMatch, setSearchMatch] = useState<{ start: number; end: number } | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [files, setFiles] = useState<string[]>([])
  const [filesLoading, setFilesLoading] = useState(true)
  const [filesError, setFilesError] = useState<string | null>(null)
  const [totalMatches, setTotalMatches] = useState(0)
  const [scanLimited, setScanLimited] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const skipListCacheRef = useRef(false)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [mobileBrowse, setMobileBrowse] = useState(true)
  const [content, setContent] = useState("")
  const [savedContent, setSavedContent] = useState("")
  const [mtimeMs, setMtimeMs] = useState<number | null>(null)
  const [size, setSize] = useState(0)
  const [pdfReloadToken, setPdfReloadToken] = useState(0)
  const [pdfSize, setPdfSize] = useState<number | null>(null)
  const [fileLoading, setFileLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const [fileScope, setFileScope] = useState<"all" | "changes">("all")
  const [gitStatus, setGitStatus] = useState<GitStatusData | null>(null)
  const [gitLoading, setGitLoading] = useState(false)
  const [gitError, setGitError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>("edit")
  const [diff, setDiff] = useState<GitFileDiff | null>(null)
  const [diffLoading, setDiffLoading] = useState(false)
  const [diffError, setDiffError] = useState<string | null>(null)
  const [selectedExcerpt, setSelectedExcerpt] = useState<Omit<ProjectPromptContext, "path"> | null>(null)
  const [reviewDraft, setReviewDraft] = useState<Omit<ProjectPromptContext, "path"> | null>(null)
  const [reviewComment, setReviewComment] = useState("")
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null)
  const hasPanelStripChrome = useHasPanelStripChrome()
  const dirty = selectedPath !== null && content !== savedContent
  useImperativeHandle(navigationRef, () => (target, proceed) => {
    if (dirty && target.root !== cwd) {
      const destination = target.file ? resolveHostPath(target.root, target.file) : target.root
      setPendingDiscard({ destination, proceed })
      return
    }
    proceed()
  }, [cwd, dirty])
  const changedFiles = useMemo(() => new Map(
    (gitStatus?.files ?? []).flatMap((file) => [
      [file.path, file] as const,
      ...(file.originalPath ? [[file.originalPath, file] as const] : []),
    ]),
  ), [gitStatus?.files])

  const loadGitStatus = useCallback(async (refresh = false) => {
    gitStatusReadRef.current?.abort()
    const controller = new AbortController()
    gitStatusReadRef.current = controller
    setGitLoading(true)
    setGitError(null)
    try {
      const response = await authFetch(
        `/api/git-status?cwd=${encodeURIComponent(cwd)}${refresh ? "&refresh=1" : ""}`,
        { signal: controller.signal },
      )
      if (!response.ok) throw new Error(await responseError(response, "Unable to read git status"))
      const data = await response.json() as GitStatusData
      if (controller.signal.aborted) return
      setGitStatus(data)
      if (!data.isRepository) setFileScope("all")
    } catch (error) {
      if (controller.signal.aborted) return
      setGitStatus(null)
      setFileScope("all")
      setGitError(error instanceof Error ? error.message : "Unable to read git status")
    } finally {
      if (gitStatusReadRef.current === controller) {
        gitStatusReadRef.current = null
        setGitLoading(false)
      }
    }
  }, [cwd])

  useEffect(() => {
    if (!activated) return
    void loadGitStatus()
    return () => {
      gitStatusReadRef.current?.abort()
      gitStatusReadRef.current = null
    }
  }, [activated, loadGitStatus])

  const showTree = fileScope === "all" && query.trim() === ""

  useEffect(() => {
    if (!activated || showTree) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setFilesLoading(true)
      setFilesError(null)
      // The server caches listings for 30s; an explicit refresh must see files
      // created or deleted since then.
      const skipCache = skipListCacheRef.current
      skipListCacheRef.current = false
      try {
        const response = await authFetch(
          `/api/project-files?cwd=${encodeURIComponent(cwd)}&q=${encodeURIComponent(query)}&limit=100${skipCache ? "&refresh=1" : ""}${includeIgnored ? "&includeIgnored=1" : ""}`,
          { priority: "high", signal: controller.signal },
        )
        if (!response.ok) throw new Error(await responseError(response, "Unable to list project files"))
        const data: unknown = await response.json()
        if (controller.signal.aborted) return
        const listed = parseProjectFilesResponse(data)
        const total = (data as { totalMatches?: unknown }).totalMatches
        setFiles(listed)
        setTotalMatches(typeof total === "number" ? total : listed.length)
        setScanLimited((data as { scanLimited?: unknown }).scanLimited === true)
      } catch (error) {
        if (!controller.signal.aborted) {
          setFiles([])
          setFilesError(error instanceof Error ? error.message : "Unable to list project files")
        }
      } finally {
        if (!controller.signal.aborted) setFilesLoading(false)
      }
    }, 120)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [activated, cwd, query, reloadToken, showTree, includeIgnored])

  const appliedRequestRef = useRef(0)
  const cancelFileReads = useCallback(() => {
    fileReadRef.current?.abort()
    diffReadRef.current?.abort()
    diffTargetRef.current = null
    pendingFocusRef.current = null
    selectionRevisionRef.current += 1
  }, [])

  useEffect(() => {
    appliedRequestRef.current = 0
    setSelectedPath(null)
    setContent("")
    setSavedContent("")
    setMtimeMs(null)
    setPdfSize(null)
    setFileError(null)
    setSelectedExcerpt(null)
    setViewMode("edit")
    setDiff(null)
    setDiffError(null)
    setFileLoading(false)
    setDiffLoading(false)
    setSaving(false)
    setGitStatus(null)
    setGitLoading(false)
    setGitError(null)
    setFiles([])
    setFilesError(null)
    setPendingDiscard(null)
    return cancelFileReads
  }, [cwd, cancelFileReads])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  /**
   * Focus the editor, optionally placing the caret on `line`. The selection is
   * set while the textarea is blurred because browsers only scroll a caret into
   * view when focus lands on an existing selection.
   */
  const focusEditorAt = useCallback((line?: number) => {
    const editor = editorRef.current
    if (!editor) return
    if (!line || line < 1) {
      editor.focus()
      return
    }
    // Textareas normalize line endings, even when the file was read as CRLF.
    const offset = offsetOfLine(editor.value, line)
    editor.blur()
    editor.setSelectionRange(offset, offset)
    editor.focus()
  }, [])

  /**
   * Apply a queued focus once the editor exists. loadFile cannot do this
   * itself — it queues before the textarea is rendered at all, since the
   * element is gated on the setFileLoading(false) that comes after it.
   */
  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!active || !pending || !editorRef.current) return
    pendingFocusRef.current = null
    if (!searchOpen) focusEditorAt(pending.line)
  })

  const loadFile = useCallback(async (path: string, line?: number) => {
    fileReadRef.current?.abort()
    const controller = new AbortController()
    fileReadRef.current = controller
    setFileLoading(true)
    setFileError(null)
    setSavedNotice(false)
    setSelectedExcerpt(null)
    try {
      const response = await authFetch(
        `/api/project-file?cwd=${encodeURIComponent(cwd)}&path=${encodeURIComponent(path)}`,
        { priority: "high", signal: controller.signal },
      )
      if (!response.ok) throw new Error(await responseError(response, "Unable to open file"))
      const data = await response.json() as ProjectFileData
      if (controller.signal.aborted) return
      setContent(data.content)
      setSavedContent(data.content)
      setMtimeMs(data.mtimeMs)
      setSize(data.size)
      pendingFocusRef.current = { line }
    } catch (error) {
      if (controller.signal.aborted) return
      setContent("")
      setSavedContent("")
      setMtimeMs(null)
      setFileError(error instanceof Error ? error.message : "Unable to open file")
    } finally {
      if (!controller.signal.aborted) setFileLoading(false)
    }
  }, [cwd])

  const loadDiff = useCallback(async (path: string, originalPath?: string) => {
    diffReadRef.current?.abort()
    const controller = new AbortController()
    diffReadRef.current = controller
    diffTargetRef.current = { path, originalPath }
    setDiffLoading(true)
    setDiffError(null)
    setDiff(null)
    try {
      const renamedFrom = originalPath ? `&originalPath=${encodeURIComponent(originalPath)}` : ""
      const response = await authFetch(
        `/api/git-diff?cwd=${encodeURIComponent(cwd)}&path=${encodeURIComponent(path)}${renamedFrom}`,
        { priority: "high", signal: controller.signal },
      )
      if (!response.ok) throw new Error(await responseError(response, "Unable to diff file"))
      const data = await response.json() as GitFileDiff
      if (!controller.signal.aborted) setDiff(data)
    } catch (error) {
      if (!controller.signal.aborted) setDiffError(error instanceof Error ? error.message : "Unable to diff file")
    } finally {
      if (!controller.signal.aborted) setDiffLoading(false)
    }
  }, [cwd])

  const openFile = useCallback(({ path, mode, line }: OpenTarget) => {
    cancelFileReads()
    setFileLoading(false)
    setDiffLoading(false)
    setDiff(null)
    setDiffError(null)
    setSaving(false)
    setSearchOpen(false)
    setSelectedPath(path)
    setMobileBrowse(false)
    if (mode === "edit") {
      const kind = previewKind(path)
      if (kind === "pdf") {
        setViewMode("preview")
        setContent("")
        setSavedContent("")
        setMtimeMs(null)
        setPdfSize(null)
        setFileError(null)
        setSavedNotice(false)
        setSelectedExcerpt(null)
        return
      }
      // A line target always opens the source.
      setViewMode(kind && !line ? "preview" : "edit")
      void loadFile(path, line)
      return
    }
    setViewMode(mode)
    // The editor is loaded lazily on the first switch to edit, so clear whatever
    // the previously opened file left behind.
    setContent("")
    setSavedContent("")
    setMtimeMs(null)
    setPdfSize(null)
    setFileError(null)
    setSavedNotice(false)
    setSelectedExcerpt(null)
    void loadDiff(path, changedFiles.get(path)?.originalPath)
  }, [cancelFileReads, changedFiles, loadDiff, loadFile])

  /** Route a file through the unsaved-changes guard before opening it. */
  const requestOpen = useCallback((target: OpenTarget) => {
    if (dirty) {
      setPendingDiscard({ destination: target.path, proceed: () => openFile(target) })
      return
    }
    openFile(target)
  }, [dirty, openFile])

  const selectFile = useCallback((path: string) => {
    if (path === selectedPath) {
      setMobileBrowse(false)
      return
    }
    const mode = fileScope === "changes" && changedFiles.has(path) ? "diff" : "edit"
    requestOpen({ path, mode })
  }, [changedFiles, fileScope, requestOpen, selectedPath])

  // An open request routed here from elsewhere in the app (a file-change card,
  // a markdown link, the git diff button). The token guards against re-applying
  // the same request when unrelated state changes.
  useEffect(() => {
    if (!activated || !openRequest || openRequest.token === appliedRequestRef.current) return
    appliedRequestRef.current = openRequest.token
    requestOpen({ path: openRequest.file, mode: openRequest.mode, line: openRequest.line })
  }, [activated, openRequest, requestOpen])

  // A routed diff can start before git status arrives. Use the old path as
  // soon as status identifies a rename, superseding the incomplete diff.
  const selectedOriginalPath = selectedPath ? changedFiles.get(selectedPath)?.originalPath : undefined
  useEffect(() => {
    const request = diffTargetRef.current
    if (viewMode === "diff" && selectedPath && request?.path === selectedPath && request.originalPath !== selectedOriginalPath) {
      void loadDiff(selectedPath, selectedOriginalPath)
    }
  }, [viewMode, selectedPath, selectedOriginalPath, loadDiff])

  const showDiff = useCallback(() => {
    if (!selectedPath || viewMode === "diff") return
    setViewMode("diff")
    if ((diff?.path !== selectedPath && !diffLoading) || diffTargetRef.current?.originalPath !== selectedOriginalPath) {
      void loadDiff(selectedPath, selectedOriginalPath)
    }
  }, [diff?.path, diffLoading, loadDiff, selectedOriginalPath, selectedPath, viewMode])

  const showContent = useCallback((mode: "edit" | "preview") => {
    if (!selectedPath || viewMode === mode) return
    if (previewKind(selectedPath) === "pdf") {
      if (mode === "preview") setViewMode("preview")
      return
    }
    setViewMode(mode)
    if (mtimeMs === null && !fileLoading) void loadFile(selectedPath)
  }, [fileLoading, loadFile, mtimeMs, selectedPath, viewMode])

  const openSearch = useCallback(() => {
    if (!selectedPath || previewKind(selectedPath) === "pdf") return
    showContent("edit")
    setSearchOpen(true)
    const input = panelRef.current?.querySelector<HTMLInputElement>("[data-file-search]")
    input?.focus()
    input?.select()
  }, [selectedPath, showContent])

  const reloadSelected = useCallback(() => {
    if (!selectedPath) return
    if (viewMode === "diff") {
      void loadDiff(selectedPath, changedFiles.get(selectedPath)?.originalPath)
      return
    }
    if (previewKind(selectedPath) === "pdf") {
      setPdfReloadToken((token) => token + 1)
      return
    }
    void loadFile(selectedPath)
  }, [changedFiles, loadDiff, loadFile, selectedPath, viewMode])

  const refreshAll = useCallback(() => {
    skipListCacheRef.current = true
    setReloadToken((token) => token + 1)
    void loadGitStatus(true)
    if (viewMode === "diff") reloadSelected()
  }, [loadGitStatus, reloadSelected, viewMode])

  const saveFile = useCallback(async () => {
    if (!selectedPath || mtimeMs === null || !dirty || saving) return
    const revision = selectionRevisionRef.current
    setSaving(true)
    setFileError(null)
    setSavedNotice(false)
    try {
      const response = await authFetch("/api/project-file", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cwd, path: selectedPath, content, expectedMtimeMs: mtimeMs }),
      })
      if (!response.ok) throw new Error(await responseError(response, "Unable to save file"))
      const data = await response.json() as { mtimeMs: number; size: number }
      if (selectionRevisionRef.current !== revision) return
      setSavedContent(content)
      setMtimeMs(data.mtimeMs)
      setSize(data.size)
      setSavedNotice(true)
      setDiff(null)
      void loadGitStatus(true)
    } catch (error) {
      if (selectionRevisionRef.current === revision) setFileError(error instanceof Error ? error.message : "Unable to save file")
    } finally {
      if (selectionRevisionRef.current === revision) setSaving(false)
    }
  }, [content, cwd, dirty, loadGitStatus, mtimeMs, saving, selectedPath])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!active || !panelRef.current?.contains(document.activeElement)) return
      if (matchesKeybinding("projectFileSave", event)) {
        event.preventDefault()
        void saveFile()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [active, saveFile])

  const closePanel = useCallback(() => {
    if (dirty) {
      setPendingDiscard({ proceed: onClose })
      return
    }
    onClose()
  }, [dirty, onClose])

  const closeGuard = useCallback((proceed: () => void) => {
    if (dirty) {
      setPendingDiscard({ proceed })
      return
    }
    proceed()
  }, [dirty])
  usePanelCloseGuard(BUILT_IN_WORKSPACE_PANEL_IDS.projectFiles, active ? closeGuard : null)

  const confirmDiscard = useCallback(() => {
    if (!pendingDiscard) return
    setPendingDiscard(null)
    setContent(savedContent)
    setSelectedExcerpt(null)
    pendingDiscard.proceed()
  }, [pendingDiscard, savedContent])

  const handleEditorKeyDown = useCallback((event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Tab") return
    event.preventDefault()
    const target = event.currentTarget
    const start = target.selectionStart
    const end = target.selectionEnd
    const next = `${target.value.slice(0, start)}  ${target.value.slice(end)}`
    setContent(next)
    setSavedNotice(false)
    setSelectedExcerpt(null)
    requestAnimationFrame(() => {
      target.selectionStart = start + 2
      target.selectionEnd = start + 2
    })
  }, [])

  const captureEditorSelection = useCallback((event: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const target = event.currentTarget
    if (target.selectionStart === target.selectionEnd) {
      setSelectedExcerpt(null)
      return
    }
    const text = target.value.slice(target.selectionStart, target.selectionEnd)
    const startLine = target.value.slice(0, target.selectionStart).split("\n").length
    const endLine = startLine + text.split("\n").length - 1
    setSelectedExcerpt({ text, startLine, endLine })
  }, [])

  const selectedName = useMemo(() => selectedPath?.split("/").at(-1) ?? null, [selectedPath])
  const selectedGitFile = selectedPath ? changedFiles.get(selectedPath) : undefined
  const preview = previewKind(selectedPath)
  const selectedIsPdf = preview === "pdf"
  const selectedIsMarkdown = preview === "markdown"
  const selectedIsMarp = useMemo(() => selectedIsMarkdown && isMarpMarkdown(content), [selectedIsMarkdown, content])
  const selectedNeedsHtmlPreview = useMemo(() => viewMode === "preview" && selectedIsMarkdown && !selectedIsMarp && needsHtmlMarkdownPreview(content), [viewMode, selectedIsMarkdown, selectedIsMarp, content])
  const fileStatusMark = useCallback((path: string): FileStatusMark | null => {
    const file = changedFiles.get(path)
    return file ? { code: gitStatusCode(file), ...gitStatusStyle(file) } : null
  }, [changedFiles])
  const previewBaseDir = useMemo(
    () => (selectedPath ? parentDirectory(resolveHostPath(cwd, selectedPath)) : cwd),
    [cwd, selectedPath],
  )
  const previewComponents = useMemo(() => ({
    ...markdownComponents,
    img: (props: React.ImgHTMLAttributes<HTMLImageElement>) => (
      <LocalImage src={resolveMarkdownImage(props.src, cwd, selectedPath ?? "")} alt={props.alt} />
    ),
  }), [cwd, selectedPath])
  const diffCounts = useMemo(
    () => (diff && !diff.binary && !diff.tooLarge ? diffLineCount(diff.original ?? "", diff.current ?? "") : null),
    [diff],
  )
  const matchedFiles = useMemo(() => {
    if (fileScope === "all") return files
    const normalizedQuery = query.trim().toLowerCase()
    const seen = new Set<string>()
    const unique: string[] = []
    for (const file of gitStatus?.files ?? []) {
      if (seen.has(file.path)) continue
      seen.add(file.path)
      if (!normalizedQuery || file.path.toLowerCase().includes(normalizedQuery)) {
        unique.push(file.path)
      }
    }
    return unique.sort((a, b) => a.localeCompare(b))
  }, [fileScope, files, gitStatus?.files, query])
  // The open file is always listed, even when the active filter or the capped
  // first page of results would otherwise leave it out.
  const displayedFiles = useMemo(
    () => (selectedPath && !matchedFiles.includes(selectedPath)
      ? [selectedPath, ...matchedFiles]
      : matchedFiles),
    [matchedFiles, selectedPath],
  )
  const listLoading = fileScope === "changes" ? gitLoading : filesLoading
  const listError = fileScope === "changes" ? gitError : filesError
  // Git status is only fetched on mount, refresh, and save — never while typing —
  // so it tracks an in-flight refresh without flickering on every keystroke.
  const refreshing = gitLoading

  return (
    <aside
      ref={panelRef}
      aria-label={t("Project files")}
      onKeyDownCapture={(event) => {
        if (!active || !selectedPath || event.nativeEvent.isComposing || event.shiftKey || event.altKey) return
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
          event.preventDefault()
          event.stopPropagation()
          openSearch()
        }
      }}
      className="relative flex size-full min-h-0 flex-col bg-canvas"
    >
      <div className="flex h-10 shrink-0 items-center gap-2 px-3">
        <FolderTree data-icon="inline-start" aria-hidden="true" className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-medium">{t("Project files")}</h2>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground" title={cwd}>
          {cwd}
        </span>
        {!hasPanelStripChrome && (
          <Button variant="ghost" size="icon-sm" onClick={closePanel} aria-label={t("Close project files")}>
            <X data-icon="inline-start" />
          </Button>
        )}
      </div>

      <Separator />

      {gitStatus?.isRepository && (
        <>
          <div className="flex h-8 shrink-0 items-center gap-2 px-3 text-xs text-muted-foreground">
            <GitBranch data-icon="inline-start" aria-hidden="true" className="size-3.5" />
            <span className="max-w-40 truncate font-mono text-foreground" title={gitStatus.branch ?? t("Detached HEAD")}>
              {gitStatus.branch ?? t("detached HEAD")}
            </span>
            {gitStatus.upstream && <span className="truncate">{t("tracks {0}", { "0": gitStatus.upstream })}</span>}
            {(gitStatus.ahead ?? 0) > 0 && <Badge variant="outline">↑ {gitStatus.ahead}</Badge>}
            {(gitStatus.behind ?? 0) > 0 && <Badge variant="outline">↓ {gitStatus.behind}</Badge>}
            <span className="flex-1" />
            <span>{t("{0} changed", { "0": gitStatus.files.length })}</span>
          </div>
          <Separator />
        </>
      )}

      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <ProjectFilePathInput cwd={cwd} onOpen={(absolutePath) => {
          const relative = relativePathWithin(cwd, absolutePath)
          if (relative) requestOpen({ path: relative, mode: "edit" })
          else openFileInWorkspace(absolutePath)
        }} />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1">
        <section aria-label={t("File browser")} className={cn("min-h-0 shrink-0 flex-col md:flex md:w-56", selectedPath && !mobileBrowse ? "hidden" : "flex w-full")}>
          <div className="flex flex-col gap-2 p-2">
            <div className="flex items-center gap-1">
              <InputGroup className="min-w-0 flex-1">
                <InputGroupAddon>
                  <Search data-icon="inline-start" />
                </InputGroupAddon>
                <InputGroupInput
                  aria-label={t("Search project files")}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("Filter files…")}
                  spellCheck={false}
                />
              </InputGroup>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={refreshAll}
                aria-label={t("Refresh files and git status")}
                title={t("Refresh files and git status")}
              >
                <RefreshCw data-icon="inline-start" className={refreshing ? "animate-spin" : undefined} />
              </Button>
            </div>
            {fileScope === "all" && <label htmlFor={ignoredToggleId} className="flex cursor-pointer items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
              {t("Show ignored files")}
              <Switch id={ignoredToggleId} size="sm" checked={includeIgnored} onCheckedChange={setIncludeIgnored} />
            </label>}
            {gitStatus?.isRepository && (
              <ToggleGroup
                aria-label={t("File scope")}
                value={[fileScope]}
                onValueChange={(values) => {
                  const next = values[0]
                  if (next === "all" || next === "changes") setFileScope(next)
                }}
                variant="outline"
                size="sm"
                spacing={0}
                className="w-full"
              >
                <ToggleGroupItem value="all" className="flex-1">{t("All files")}</ToggleGroupItem>
                <ToggleGroupItem value="changes" className="flex-1">{t("Changes")}</ToggleGroupItem>
              </ToggleGroup>
            )}
          </div>
          <Separator />
          {showTree ? (
            <ProjectFileTree
              cwd={cwd}
              selectedPath={selectedPath}
              onSelect={selectFile}
              fileStatus={fileStatusMark}
              reloadToken={reloadToken}
              includeIgnored={includeIgnored}
              enabled={activated}
            />
          ) : (
            (() => {
              const renderFlatFileRow = (path: string) => {
                const name = path.split("/").at(-1) ?? path
                const directory = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ""
                const status = fileStatusMark(path)
                const FileIcon = fileTypeIcon(path)
                return (
                  <Button
                    key={path}
                    variant={selectedPath === path ? "secondary" : "ghost"}
                    size="sm"
                    className="h-auto w-full justify-start rounded-none px-2 py-1.5 text-left"
                    onClick={() => selectFile(path)}
                    title={path}
                  >
                    <FileIcon data-icon="inline-start" className="text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs">{name}</span>
                      {directory && <span className="block truncate font-mono text-xs text-muted-foreground">{directory}</span>}
                    </span>
                    {status && (
                      <Badge variant="outline" className={cn("font-mono", status.className)} title={status.label}>
                        {status.code}
                      </Badge>
                    )}
                  </Button>
                )
              }
              if (!listLoading && !listError && displayedFiles.length > 100) {
                return (
                  <div className="min-h-0 flex-1 overflow-auto py-1">
                    <Virtualizer data={displayedFiles} itemSize={44}>
                      {renderFlatFileRow}
                    </Virtualizer>
                    {fileScope === "all" && (totalMatches > matchedFiles.length || scanLimited) && (
                      <p className="px-3 py-2 text-xs text-muted-foreground">
                        {totalMatches > matchedFiles.length
                          && t("Showing {0} of {1} matches. Type to narrow the list. ", { "0": matchedFiles.length, "1": totalMatches })}
                        {scanLimited && t("This project is too large to scan completely.")}
                      </p>
                    )}
                  </div>
                )
              }
              return (
                <ScrollArea className="min-h-0 flex-1">
                  {listLoading ? (
                    <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground" role="status">
                      <Spinner />
                      {t("Loading files…")}
                    </div>
                  ) : listError ? (
                    <Empty className="min-h-48 rounded-none p-4">
                      <EmptyHeader>
                        <EmptyMedia variant="icon"><AlertTriangle /></EmptyMedia>
                        <EmptyTitle>{t("Could not load files")}</EmptyTitle>
                        <EmptyDescription>{listError}</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : displayedFiles.length === 0 ? (
                    <Empty className="min-h-48 rounded-none p-4">
                      <EmptyHeader>
                        <EmptyMedia variant="icon"><FolderTree /></EmptyMedia>
                        <EmptyTitle>{fileScope === "changes" ? t("No working-tree changes") : t("No matching files")}</EmptyTitle>
                        <EmptyDescription>
                          {fileScope === "changes" ? t("This project has no changed files matching the filter.") : t("Try a different path or filename.")}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <div className="flex flex-col py-1">
                      {displayedFiles.map(renderFlatFileRow)}
                      {fileScope === "all" && (totalMatches > matchedFiles.length || scanLimited) && (
                        <p className="px-3 py-2 text-xs text-muted-foreground">
                          {totalMatches > matchedFiles.length
                            && t("Showing {0} of {1} matches. Type to narrow the list. ", { "0": matchedFiles.length, "1": totalMatches })}
                          {scanLimited && t("This project is too large to scan completely.")}
                        </p>
                      )}
                    </div>
                  )}
                </ScrollArea>
              )
            })()
          )}
        </section>

        <Separator orientation="vertical" className="hidden md:block" />

        <section aria-label={t("File editor")} className={cn("min-h-0 min-w-0 flex-1 flex-col md:flex", selectedPath && !mobileBrowse ? "flex" : "hidden")}>
          {selectedPath ? (
            <>
              <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-2 px-3 py-1 md:flex-nowrap">
                <Button variant="ghost" size="icon-lg" className="md:hidden" onClick={() => setMobileBrowse(true)} aria-label={t("Back to file browser")}>
                  <ArrowLeft data-icon="inline-start" />
                </Button>
                <div className="min-w-0 flex-1 basis-[calc(100%-3.25rem)] md:basis-auto">
                  <p className="truncate text-xs font-medium" title={selectedPath}>{selectedName}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{selectedPath}</p>
                </div>
                {(selectedGitFile || viewMode === "diff" || (preview && !selectedIsPdf)) && (
                  <ToggleGroup
                    aria-label={t("File view")}
                    value={[viewMode]}
                    onValueChange={(values) => {
                      if (values[0] === "diff") showDiff()
                      else if (values[0] === "edit" || values[0] === "preview") showContent(values[0])
                    }}
                    variant="outline"
                    size="sm"
                    spacing={0}
                  >
                    {(selectedGitFile || viewMode === "diff") && <ToggleGroupItem value="diff">{t("Diff")}</ToggleGroupItem>}
                    {preview && <ToggleGroupItem value="preview">{t("Preview")}</ToggleGroupItem>}
                    {!selectedIsPdf && <ToggleGroupItem value="edit">{t("Edit")}</ToggleGroupItem>}
                  </ToggleGroup>
                )}
                {viewMode === "diff" && selectedGitFile && (
                  <Badge variant="outline" className={gitStatusStyle(selectedGitFile).className}>
                    {gitStatusStyle(selectedGitFile).label}
                  </Badge>
                )}
                {viewMode === "diff" && diffCounts && <LineCounts add={diffCounts.add} del={diffCounts.del} />}
                {viewMode !== "diff" && dirty && <Badge variant="outline">{t("Unsaved")}</Badge>}
                {viewMode !== "diff" && !dirty && savedNotice && <Badge variant="secondary">{t("Saved")}</Badge>}
                {viewMode !== "diff" && (selectedIsPdf ? pdfSize !== null : mtimeMs !== null) && (
                  <span className="hidden text-xs text-muted-foreground md:inline">{displayBytes(selectedIsPdf ? pdfSize! : size)}</span>
                )}
                {!selectedIsPdf && (
                  <Button variant="ghost" size="icon-sm" aria-label={t("Find in file")} title={t("Find in file")} onClick={openSearch}>
                    <Search />
                  </Button>
                )}
                {onAddToPrompt && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={viewMode === "diff" ? diffLoading || diff === null : selectedIsPdf ? false : fileLoading || mtimeMs === null}
                    onClick={() => {
                      if (selectedExcerpt) {
                        setReviewComment("")
                        setReviewDraft(selectedExcerpt)
                      } else {
                        onAddToPrompt({ path: selectedPath })
                      }
                    }}
                    aria-label={selectedExcerpt ? t("Add selected lines to prompt") : t("Reference file in prompt")}
                    title={selectedExcerpt ? t("Add selected lines to prompt") : t("Reference file in prompt")}
                  >
                    <MessageSquarePlus data-icon="inline-start" />
                    {selectedExcerpt ? t("Add selection") : t("Reference")}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={viewMode === "diff" ? diffLoading : fileLoading || saving}
                  onClick={reloadSelected}
                  aria-label={viewMode === "diff" ? t("Reload diff") : t("Reload file")}
                  title={viewMode === "diff" ? t("Reload diff") : t("Reload file")}
                >
                  <RefreshCw data-icon="inline-start" />
                </Button>
                {viewMode !== "diff" && !selectedIsPdf && (
                  <Button size="sm" disabled={!dirty || fileLoading || saving || mtimeMs === null} onClick={() => void saveFile()}>
                    {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" />}
                    {saving ? t("Saving…") : t("Save")}
                  </Button>
                )}
              </div>
              <Separator />
              {searchOpen && viewMode === "edit" && !fileLoading && mtimeMs !== null && (
                <FileSearch content={content} editorRef={editorRef} onMatchChange={setSearchMatch} onClose={() => setSearchOpen(false)} />
              )}
              {viewMode !== "diff" && fileError && (
                <div role="alert" className="flex items-center gap-2 px-3 py-2 text-xs text-destructive">
                  <AlertTriangle data-icon="inline-start" aria-hidden="true" className="size-4 shrink-0" />
                  <span>{fileError}</span>
                </div>
              )}
              {viewMode === "diff" ? (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {diffLoading ? (
                    <div className="flex size-full items-center justify-center gap-2 text-xs text-muted-foreground" role="status">
                      <Spinner />
                      {t("Loading diff…")}
                    </div>
                  ) : diffError ? (
                    <Empty className="rounded-none">
                      <EmptyHeader>
                        <EmptyMedia variant="icon"><AlertTriangle /></EmptyMedia>
                        <EmptyTitle>{t("Could not diff this file")}</EmptyTitle>
                        <EmptyDescription>{diffError}</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : diff === null ? null : diff.binary || diff.tooLarge ? (
                    <Empty className="rounded-none">
                      <EmptyHeader>
                        <EmptyMedia variant="icon"><FileCode2 /></EmptyMedia>
                        <EmptyTitle>{diff.binary ? t("Binary file") : t("File is too large to diff")}</EmptyTitle>
                        <EmptyDescription>
                          {diff.binary
                            ? t("Git tracks this change, but there is no text diff to show.")
                            : t("Review this change in your editor instead.")}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : diff.original === diff.current ? (
                    <Empty className="rounded-none">
                      <EmptyHeader>
                        <EmptyMedia variant="icon"><FileCode2 /></EmptyMedia>
                        <EmptyTitle>{t("No content changes")}</EmptyTitle>
                        <EmptyDescription>{t("This file matches the last commit — only its mode or index entry differs.")}</EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <div className="min-h-0 flex-1 overflow-auto">
                      <EditDiffView
                        oldString={diff.original ?? ""}
                        newString={diff.current ?? ""}
                        filePath={selectedPath}
                        compact={false}
                        hideHeader
                      />
                    </div>
                  )}
                </div>
              ) : (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {fileLoading && (
                  <div className="flex size-full items-center justify-center gap-2 text-xs text-muted-foreground" role="status">
                    <Spinner />
                    {t("Opening file…")}
                  </div>
                )}
                {viewMode === "preview" && preview === "pdf" && (
                  <Suspense fallback={<div role="status" className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground"><Spinner />{t("Loading PDF…")}</div>}>
                    <PdfFilePreview
                      key={`${cwd}\0${selectedPath}`}
                      cwd={cwd}
                      filePath={selectedPath}
                      reloadToken={pdfReloadToken}
                      onSize={setPdfSize}
                    />
                  </Suspense>
                )}
                {!fileLoading && mtimeMs !== null && viewMode === "preview" && preview === "html" && (
                  <HtmlFilePreview key={`${cwd}\0${selectedPath}`} cwd={cwd} file={selectedPath} content={content} />
                )}
                {!fileLoading && mtimeMs !== null && viewMode === "preview" && preview === "markdown" && (
                  <div
                    aria-label={t("Preview of {0}", { "0": selectedPath })}
                    className={cn(
                      "min-h-0 min-w-0 flex-1",
                      selectedIsMarp || selectedNeedsHtmlPreview
                        ? "flex flex-col"
                        : "overflow-x-hidden overflow-y-auto break-words [overflow-wrap:anywhere] px-6 py-4 text-sm",
                    )}
                  >
                    {selectedIsMarp ? (
                      <Suspense fallback={<div role="status" className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground"><Spinner />{t("Loading slides…")}</div>}>
                        <MarpPreview content={content} cwd={cwd} filePath={selectedPath} />
                      </Suspense>
                    ) : selectedNeedsHtmlPreview ? (
                      <Suspense fallback={<div role="status" className="flex flex-1 items-center justify-center"><Spinner /></div>}>
                        <StyledMarkdownPreview content={content} cwd={cwd} filePath={selectedPath} />
                      </Suspense>
                    ) : (
                      <div className="min-w-0 max-w-full">
                        <MarkdownLinkBaseDirContext.Provider value={previewBaseDir}>
                          <ReactMarkdown components={previewComponents} remarkPlugins={markdownPlugins} urlTransform={markdownUrlTransform}>{content}</ReactMarkdown>
                        </MarkdownLinkBaseDirContext.Provider>
                      </div>
                    )}
                  </div>
                )}
                {!fileLoading && mtimeMs !== null && viewMode === "edit" && (
                  <HighlightedEditor
                    textareaRef={editorRef}
                    ariaLabel={`Editing ${selectedPath}`}
                    filePath={selectedPath}
                    showLineNumbers
                    searchMatch={searchOpen ? searchMatch : null}
                    value={content}
                    readOnly={false}
                    onChange={(next) => {
                      setContent(next)
                      setSavedNotice(false)
                      setSelectedExcerpt(null)
                    }}
                    onKeyDown={handleEditorKeyDown}
                    onSelect={captureEditorSelection}
                  />
                )}
              </div>
              )}
            </>
          ) : (
            <Empty className="rounded-none">
              <EmptyHeader>
                <EmptyMedia variant="icon"><FileCode2 /></EmptyMedia>
                <EmptyTitle>{t("Select a file")}</EmptyTitle>
                <EmptyDescription>{t("Browse or filter project files, then open one to inspect and edit it.")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      </div>

      <Dialog
        open={reviewDraft !== null}
        onOpenChange={(open) => {
          if (!open) setReviewDraft(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Comment on selected lines")}</DialogTitle>
            <DialogDescription>
              {t("Add a review instruction for ")}{selectedPath} {t(" lines ")}{reviewDraft?.startLine}-{reviewDraft?.endLine}.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              const comment = reviewComment.trim()
              if (!selectedPath || !reviewDraft || !comment || !onAddToPrompt) return
              onAddToPrompt({ path: selectedPath, ...reviewDraft, comment })
              setReviewDraft(null)
              setReviewComment("")
            }}
          >
            <Textarea
              autoFocus
              aria-label={t("Review comment")}
              value={reviewComment}
              onChange={(event) => setReviewComment(event.target.value)}
              placeholder={t("Describe the change you want…")}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && reviewComment.trim()) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReviewDraft(null)}>{t("Cancel")}</Button>
              <Button type="submit" disabled={!reviewComment.trim()}>
                <MessageSquarePlus data-icon="inline-start" />
                {t("Add to prompt")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingDiscard !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingDiscard(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Discard unsaved changes?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDiscard?.destination
                ? t("Your edits to {0} will be lost when you open {1}.", { "0": selectedName ?? "this file", "1": pendingDiscard.destination })
                : t("Your edits to {0} will be lost when you close the file workspace.", { "0": selectedName ?? "this file" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm">{t("Keep editing")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" size="sm" onClick={confirmDiscard}>
              {t("Discard changes")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}
