/**
 * Fit-to-width guardrails for sandboxed HTML and styled-Markdown preview iframes.
 * Keeps fixed-width pages, media, code blocks, and wide tables from overflowing
 * the narrow side panel while letting tables and `<pre>` scroll locally.
 */
export const PREVIEW_FIT_WIDTH_CSS = [
  "html, body { max-width: 100% !important; overflow-x: hidden !important; box-sizing: border-box; }",
  "body { overflow-wrap: anywhere; }",
  "*, *::before, *::after { box-sizing: border-box; }",
  "img, video, canvas, picture { max-width: 100% !important; height: auto; }",
  "svg { max-width: 100% !important; }",
  "pre { max-width: 100% !important; overflow-x: auto; }",
  "body > *, main, article, section, header, footer, div { max-width: 100%; }",
  "[data-cogpit-table-wrap] { max-width: 100%; overflow-x: auto; }",
].join("\n")

/** Wraps top-level tables in a horizontal-scroll container and appends fit-width CSS. */
export function applyPreviewFitWidth(doc: Document, css = PREVIEW_FIT_WIDTH_CSS): void {
  for (const table of [...doc.querySelectorAll("table")]) {
    if (table.closest("[data-cogpit-table-wrap]") || table.parentElement?.closest("table")) continue
    const wrapper = doc.createElement("div")
    wrapper.setAttribute("data-cogpit-table-wrap", "")
    table.replaceWith(wrapper)
    wrapper.appendChild(table)
  }
  const style = doc.createElement("style")
  style.setAttribute("data-cogpit-fit", "")
  style.textContent = css
  doc.head.append(style)
}
