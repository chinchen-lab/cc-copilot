import { afterEach, describe, expect, it, vi } from "vitest"
import { translate } from "../i18n"
import { zhTW } from "../i18n/zh-TW"
import { agentZhTW } from "../agents/uiMessages"
import { applyLanguage, getLanguage, LANGUAGE_KEY, readSavedLanguage, setLanguage, subscribeLanguage } from "../i18n/language"

afterEach(() => {
  vi.restoreAllMocks()
  setLanguage("en")
  localStorage.removeItem(LANGUAGE_KEY)
})

describe("interface language", () => {
  it("preserves every interpolation placeholder in both translation dictionaries", () => {
    const slots = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
    for (const dictionary of [zhTW, agentZhTW]) {
      for (const [source, translated] of Object.entries(dictionary)) {
        expect(slots(translated), source).toEqual(slots(source))
      }
    }
  })

  it("defaults to English and only restores supported saved languages", () => {
    localStorage.removeItem(LANGUAGE_KEY)
    expect(readSavedLanguage()).toBe("en")
    localStorage.setItem(LANGUAGE_KEY, "zh-TW")
    expect(readSavedLanguage()).toBe("zh-TW")
    for (const value of ["", "zh-CN", "unknown", "null"]) {
      localStorage.setItem(LANGUAGE_KEY, value)
      expect(readSavedLanguage()).toBe("en")
    }
  })

  it("persists changes, updates document language and notifies subscribers", () => {
    const listener = vi.fn()
    const unsubscribe = subscribeLanguage(listener)
    setLanguage("zh-TW")
    expect(getLanguage()).toBe("zh-TW")
    expect(readSavedLanguage()).toBe("zh-TW")
    expect(document.documentElement.lang).toBe("zh-TW")
    expect(listener).toHaveBeenCalledOnce()
    unsubscribe()
    setLanguage("en")
    expect(listener).toHaveBeenCalledOnce()
    expect(document.documentElement.lang).toBe("en")
  })

  it("still applies changes when browser storage is unavailable", () => {
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("blocked") })
    expect(() => setLanguage("zh-TW")).not.toThrow()
    expect(getLanguage()).toBe("zh-TW")
    expect(document.documentElement.lang).toBe("zh-TW")
    vi.spyOn(localStorage, "getItem").mockImplementation(() => { throw new Error("blocked") })
    expect(readSavedLanguage()).toBe("en")
    applyLanguage("en")
    expect(document.documentElement.lang).toBe("en")
  })

  it("translates UI messages with interpolation while retaining English fallback and JSX spacing", () => {
    for (const [source, translated] of [["Config", "設定"], ["Plugin", "外掛"], ["Plugins", "外掛"], ["Browser", "瀏覽器"], ["Running", "執行中"], ["Archive session", "封存對話"]]) {
      expect(translate(source, undefined, "zh-TW")).toBe(translated)
      expect(translate(source, undefined, "en")).toBe(source)
    }
    expect(translate("CC-Copilot detects ", undefined, "zh-TW")).toBe("CC-Copilot 會自動偵測 ")
    expect(translate("Settings", undefined, "zh-TW")).toBe("設定")
    expect(translate(" Settings ", undefined, "zh-TW")).toBe(" 設定 ")
    expect(translate("Describe the task for {0}", { "0": "Billing {1}" }, "zh-TW")).toContain("Billing {1}")
    expect(translate("Unknown {count}", { count: 0 }, "zh-TW")).toBe("Unknown 0")
    expect(translate("Missing {count}", {}, "zh-TW")).toBe("Missing {count}")
    expect(translate("Settings", undefined, "en")).toBe("Settings")
    expect(translate("/work/my-project", undefined, "zh-TW")).toBe("/work/my-project")
    expect(translate("constructor", undefined, "zh-TW")).toBe("constructor")
    expect(translate("Light", undefined, "zh-TW")).toBe("輕量")
    expect(translate("Light", undefined, "zh-TW", "theme")).toBe("淺色")
    expect(translate("Light", undefined, "en", "theme")).toBe("Light")
  })

  it("translates app menu and merged upstream UI labels in zh-TW", () => {
    for (const [source, translated] of [
      ["Search and commands", "搜尋與指令"],
      ["Settings", "設定"],
      ["Plugins", "外掛"],
      ["Agent files", "代理檔案"],
      ["Simple view", "簡易檢視"],
      ["Usage & cost…", "用量與費用…"],
      ["Server monitor…", "伺服器監視器…"],
      ["Copy network URL", "複製網路網址"],
      ["Help & docs", "說明與文件"],
      ["Documentation", "說明文件"],
      ["Keyboard shortcuts", "鍵盤快捷鍵"],
      ["Stop all agent processes", "停止所有代理程序"],
      ["Library", "收藏庫"],
      ["Status", "狀態"],
      ["Automations", "自動化任務"],
      ["Agent setup", "代理設定"],
      ["Search by meaning", "語意搜尋"],
      ["Slack links", "Slack 連結"],
    ]) {
      expect(translate(source, undefined, "zh-TW")).toBe(translated)
      expect(translate(source, undefined, "en")).toBe(source)
    }
    expect(translate("Looking for {0} in your local Claude, Codex, and Copilot history.", { 0: "abc" }, "zh-TW"))
      .toBe("正在本機 Claude、Codex 與 Copilot 歷史記錄中尋找 abc。")
    expect(translate("CC-Copilot v{0} release notes", { 0: "3.7.0" }, "en"))
      .toBe("CC-Copilot v3.7.0 release notes")
    expect(translate("CC-Copilot v{0} release notes", { 0: "3.7.0" }, "zh-TW"))
      .toBe("CC-Copilot v3.7.0 版本說明")
    expect(translate("{0} New Year theme", { 0: 2027 }, "en"))
      .toBe("2027 New Year theme")
    expect(translate("{0} New Year theme", { 0: 2027 }, "zh-TW"))
      .toBe("2027 新年節慶樣式")
  })

  it("translates the full and compact follow-up placeholders in Traditional Chinese", () => {
    expect(translate("Add to what it's working on… (Enter to send)", undefined, "zh-TW")).toBe("後續跟進⋯（Enter 傳送）")
    expect(translate("Steer…", undefined, "zh-TW")).toBe("後續跟進⋯")
  })
})
