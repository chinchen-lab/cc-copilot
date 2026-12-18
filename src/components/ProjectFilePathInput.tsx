import { useEffect, useId, useMemo, useState } from "react"
import { CornerDownLeft, Folder } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useTranslation } from "@/hooks/useTranslation"
import { authFetch } from "@/lib/auth"
import { isAbsoluteHostPath, resolveHostPath } from "@/lib/paths"
import type { ProjectTreeEntry } from "../../shared/contracts/projectTools"

/** Completes one directory at a time, including paths outside the project. */
export function ProjectFilePathInput({ cwd, onOpen }: { cwd: string; onOpen: (path: string) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const [value, setValue] = useState("")
  const [focused, setFocused] = useState(false)
  const [index, setIndex] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<{ directory: string; entries: ProjectTreeEntry[] } | null>(null)
  const normalized = value.replace(/\\/g, "/")
  const slash = normalized.lastIndexOf("/")
  const prefix = normalized.slice(0, slash + 1)
  const fragment = normalized.slice(slash + 1)
  const directory = isAbsoluteHostPath(prefix) ? prefix : resolveHostPath(cwd, prefix)

  const hasValue = value !== ""
  useEffect(() => {
    if (!focused || !hasValue) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      void authFetch(`/api/project-files/tree?cwd=${encodeURIComponent(directory)}&dir=&includeIgnored=1`, { signal: controller.signal })
        .then(async response => {
          if (!response.ok) return
          const data = await response.json() as { entries: ProjectTreeEntry[] }
          if (!controller.signal.aborted) setLoaded({ directory, entries: data.entries })
        }).catch(() => undefined)
    }, 100)
    return () => { clearTimeout(timer); controller.abort() }
  }, [directory, focused, hasValue])

  const suggestions = useMemo(() => {
    if (loaded?.directory !== directory) return []
    const exact = loaded.entries.find(entry => entry.name === fragment)
    const prefix = fragment.toLowerCase()
    return [
      ...(exact ? [exact] : []),
      ...loaded.entries.filter(entry => entry !== exact && entry.name.toLowerCase().startsWith(prefix)),
    ].slice(0, 30)
  }, [loaded, directory, fragment])
  const expanded = focused && value !== "" && suggestions.length > 0
  const selectedIndex = Math.min(index ?? 0, suggestions.length - 1)
  useEffect(() => {
    if (expanded) document.getElementById(`${id}-${selectedIndex}`)?.scrollIntoView?.({ block: "nearest" })
  }, [expanded, id, selectedIndex])
  function choose(entry: ProjectTreeEntry) {
    const next = `${prefix}${entry.name}${entry.type === "directory" ? "/" : ""}`
    setValue(next)
    setIndex(null)
    if (entry.type === "file") {
      setFocused(false)
      onOpen(isAbsoluteHostPath(next) ? next : resolveHostPath(cwd, next))
    }
  }
  function submit() {
    if (!value) return
    setFocused(false)
    onOpen(isAbsoluteHostPath(value) ? value : resolveHostPath(cwd, value))
  }
  return <div className="relative min-w-0 flex-1">
    <Input
      role="combobox"
      aria-label={t("Open file by path")}
      aria-expanded={expanded}
      aria-controls={expanded ? id : undefined}
      aria-autocomplete="list"
      aria-activedescendant={expanded ? `${id}-${selectedIndex}` : undefined}
      placeholder={t("Enter a file path…")}
      className="h-8 font-mono text-xs"
      value={value}
      spellCheck={false}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={event => { setValue(event.target.value); setIndex(null); setFocused(true) }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if (event.key === "Escape") { event.stopPropagation(); setFocused(false) }
        else if (expanded && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          event.preventDefault()
          setIndex((selectedIndex + (event.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length)
        } else if (expanded && event.key === "Tab" && !event.shiftKey) {
          const entry = suggestions[selectedIndex]
          const next = `${prefix}${entry.name}${entry.type === "directory" ? "/" : ""}`
          if (next === value) return
          event.preventDefault()
          setValue(next)
          setIndex(null)
        } else if (event.key === "Enter") {
          event.preventDefault()
          const selected = expanded ? suggestions[selectedIndex] : undefined
          if (selected && (index !== null || (selected.name === fragment && selected.type === "directory"))) choose(selected)
          else submit()
        }
      }}
    />
    {expanded && <div id={id} role="listbox" aria-label={t("Path suggestions")} className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-md border bg-popover p-1 shadow-md">
      {suggestions.map((entry, i) => <Button key={entry.name} id={`${id}-${i}`} role="option" tabIndex={-1} aria-selected={i === selectedIndex} variant={i === selectedIndex ? "secondary" : "ghost"} size="sm" className="w-full justify-start font-mono text-xs" onMouseDown={event => event.preventDefault()} onClick={() => choose(entry)}>
        {entry.type === "directory" ? <Folder /> : <CornerDownLeft />}{entry.name}{entry.type === "directory" && "/"}
      </Button>)}
    </div>}
  </div>
}
