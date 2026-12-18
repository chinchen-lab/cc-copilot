/**
 * Shared Shiki highlighter singleton.
 *
 * Uses shiki/core with the JavaScript regex engine (no WASM) and
 * two themes; each language is loaded only when first requested.
 * All themes and languages are dynamically imported to keep the
 * initial bundle small.
 */
import {
  createHighlighterCore,
  type HighlighterCore,
  type ThemedToken,
} from "shiki/core"
import { createJavaScriptRegexEngine, defaultJavaScriptRegexConstructor } from "shiki/engine/javascript"

/**
 * ES2018 (`u` flag) instead of the newest target (`v` flag): it compiles faster (a little in V8, ~5x in
 * JavaScriptCore) and is closer to Oniguruma's output, except that it reads `\p{print}` and `\p{graph}`
 * as ASCII only, which would end YAML comments at the first non-ASCII character.
 */
const regexConstructor = (pattern: string): RegExp =>
  defaultJavaScriptRegexConstructor(pattern, { target: /\\[pP]\{(?:print|graph)\}/i.test(pattern) ? "auto" : "ES2018" })


let highlighterPromise: Promise<HighlighterCore> | null = null
const loadedLangs = new Set<string>()
const loadingLangs = new Map<string, Promise<void>>()

/** On-demand language loaders — only fetched when actually needed. */
const LANG_IMPORT_MAP: Record<string, () => Promise<{ default: unknown }>> = {
  typescript: () => import("@shikijs/langs/typescript"),
  tsx: () => import("@shikijs/langs/tsx"),
  javascript: () => import("@shikijs/langs/javascript"),
  jsx: () => import("@shikijs/langs/jsx"),
  json: () => import("@shikijs/langs/json"),
  css: () => import("@shikijs/langs/css"),
  html: () => import("@shikijs/langs/html"),
  python: () => import("@shikijs/langs/python"),
  bash: () => import("@shikijs/langs/bash"),
  yaml: () => import("@shikijs/langs/yaml"),
  markdown: () => import("@shikijs/langs/markdown"),
  rust: () => import("@shikijs/langs/rust"),
  go: () => import("@shikijs/langs/go"),
  toml: () => import("@shikijs/langs/toml"),
  sql: () => import("@shikijs/langs/sql"),
  c: () => import("@shikijs/langs/c"),
  cpp: () => import("@shikijs/langs/cpp"),
  java: () => import("@shikijs/langs/java"),
  ruby: () => import("@shikijs/langs/ruby"),
  swift: () => import("@shikijs/langs/swift"),
  kotlin: () => import("@shikijs/langs/kotlin"),
  php: () => import("@shikijs/langs/php"),
  vue: () => import("@shikijs/langs/vue"),
  svelte: () => import("@shikijs/langs/svelte"),
  scss: () => import("@shikijs/langs/scss"),
}

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      // Avoid compiling unrelated grammars before the first file can be colored.
      const [themeDark, themeLight] = await Promise.all([
        import("@shikijs/themes/github-dark").then(m => m.default),
        import("@shikijs/themes/github-light").then(m => m.default),
      ])
      const hl = await createHighlighterCore({
        themes: [themeDark, themeLight],
        langs: [],
        engine: createJavaScriptRegexEngine({ regexConstructor }),
      })
      return hl
    })()
  }
  return highlighterPromise
}

async function ensureLang(
  hl: HighlighterCore,
  lang: string,
): Promise<void> {
  if (loadedLangs.has(lang)) return
  if (loadingLangs.has(lang)) return loadingLangs.get(lang)!
  const importFn = LANG_IMPORT_MAP[lang]
  if (!importFn) return
  const promise = importFn()
    .then(async (mod) => {
      await hl.loadLanguage(mod.default as Parameters<HighlighterCore["loadLanguage"]>[0])
      loadedLangs.add(lang)
    })
    .finally(() => loadingLangs.delete(lang))
  loadingLangs.set(lang, promise)
  await promise
}

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: "typescript", cts: "typescript", mts: "typescript",
  js: "javascript", cjs: "javascript", mjs: "javascript",
  md: "markdown", yml: "yaml", py: "python",
  sh: "bash", shell: "bash", shellscript: "bash", zsh: "bash",
}

export async function tokenize(code: string, lang: string, isDark: boolean): Promise<ThemedToken[][] | null> {
  lang = LANGUAGE_ALIASES[lang] ?? lang
  const hl = await getHighlighter()
  await ensureLang(hl, lang)
  if (!hl.getLoadedLanguages().includes(lang)) return null
  return hl.codeToTokens(code, { lang, theme: isDark ? "github-dark" : "github-light" }).tokens
}
