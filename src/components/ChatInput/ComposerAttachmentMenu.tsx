import { useRef, useState, type RefObject } from "react"
import { FileText, ImagePlus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useCapability } from "@/hooks/useCapability"
import { useProjectFileSuggestions } from "@/hooks/useProjectFileSuggestions"
import { useTranslation } from "@/hooks/useTranslation"
import { cn } from "@/lib/utils"

interface ComposerAttachmentMenuProps {
  allowImages: boolean
  projectCwd?: string | null
  onPickImages: (files: File[]) => void
  onReferenceFile: (path: string) => void
  messageRef: RefObject<HTMLTextAreaElement | null>
  className?: string
}

export function ComposerAttachmentMenu({ allowImages, projectCwd, onPickImages, onReferenceFile, messageRef, className }: ComposerAttachmentMenuProps) {
  const { t } = useTranslation()
  const canBrowseFiles = useCapability("hostFiles") && Boolean(projectCwd)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const fileSelected = useRef(false)
  const [filePickerOpen, setFilePickerOpen] = useState(false)
  const [query, setQuery] = useState("")
  const { files, loading } = useProjectFileSuggestions(projectCwd, query, filePickerOpen && canBrowseFiles)

  if (!allowImages && !canBrowseFiles) return null

  return (
    <>
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        disabled={!allowImages}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? [])
          event.currentTarget.value = ""
          if (files.length) onPickImages(files)
        }}
      />
      <DropdownMenu modal={false}>
        <Tooltip>
          <TooltipTrigger
            render={
              <DropdownMenuTrigger
                aria-label={t("Add attachments")}
                render={
                  <Button
                    ref={triggerRef}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className={cn("rounded-full bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground", className)}
                  />
                }
              />
            }
          >
            <Plus aria-hidden="true" data-icon="icon" />
          </TooltipTrigger>
          <TooltipContent>{t("Add attachments")}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent side="top" sideOffset={8} className="w-68 max-w-[calc(100vw-1.5rem)] p-1.5" finalFocus={() => filePickerOpen ? false : triggerRef.current}>
          <DropdownMenuItem className="items-start gap-2.5 px-2 py-2" disabled={!allowImages} onClick={() => imageInput.current?.click()}>
            <ImagePlus data-icon="inline-start" className="mt-0.5 text-muted-foreground" />
            <span className="grid gap-0.5">
              <span className="font-medium">{t("Add images")}</span>
              <span className="text-xs text-muted-foreground">{t(allowImages ? "Choose, paste, or drop images" : "The selected model does not accept images.")}</span>
            </span>
          </DropdownMenuItem>
          {canBrowseFiles && (
            <DropdownMenuItem className="items-start gap-2.5 px-2 py-2" onClick={() => {
              fileSelected.current = false
              setQuery("")
              setFilePickerOpen(true)
            }}>
              <FileText data-icon="inline-start" className="mt-0.5 text-muted-foreground" />
              <span className="grid gap-0.5">
                <span className="font-medium">{t("Reference project files")}</span>
                <span className="text-xs text-muted-foreground">{t("Search files in the current project")}</span>
              </span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={filePickerOpen && canBrowseFiles} onOpenChange={setFilePickerOpen}>
        <DialogContent
          className="gap-2 p-4"
          initialFocus={searchInput}
          finalFocus={() => {
            if (!fileSelected.current) return triggerRef.current
            const message = messageRef.current
            message?.setSelectionRange(message.value.length, message.value.length)
            return message
          }}
        >
          <DialogTitle className="pr-9 text-base leading-7">{t("Reference project files")}</DialogTitle>
          <Command shouldFilter={false}>
            <CommandInput ref={searchInput} placeholder={t("Search project files")} aria-label={t("Search project files")} value={query} onValueChange={setQuery} />
            <CommandList label={t("Project files")}>
              <CommandEmpty>{loading ? t("Loading project files") : query ? t("No files matching “{0}”", { 0: query }) : t("No project files found")}</CommandEmpty>
              {files.map((path) => (
                <CommandItem key={path} value={path} onSelect={() => {
                  fileSelected.current = true
                  onReferenceFile(path)
                  setFilePickerOpen(false)
                }}>
                  <FileText data-icon="inline-start" className="text-muted-foreground" />
                  <span className="min-w-0 break-all font-mono text-xs">{path}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  )
}
