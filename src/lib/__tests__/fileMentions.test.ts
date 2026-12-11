import { describe, expect, it } from "vitest"
import { appendFileReference, findFileMention, replaceFileMention } from "@/lib/fileMentions"

describe("file mentions", () => {
  it("finds an at-mention at the end of a prompt", () => {
    expect(findFileMention("Please inspect @src/comp")).toEqual({
      start: 15,
      query: "src/comp",
    })
  })

  it("does not treat email addresses as file mentions", () => {
    expect(findFileMention("email dev@example.com")).toBeNull()
  })

  it("replaces only the active mention", () => {
    const text = "Compare @src/old"
    const mention = findFileMention(text)!
    expect(replaceFileMention(text, mention, "src/new.ts")).toBe("Compare @src/new.ts ")
  })

  it("adds files on their own lines without altering the draft or path", () => {
    expect(appendFileReference("", "README.md")).toBe("@README.md\n")
    const text = appendFileReference("Compare  \n", "docs/First Draft.md")
    expect(appendFileReference(text, "docs/final.md")).toBe("Compare  \n@docs/First Draft.md\n@docs/final.md\n")
  })
})
