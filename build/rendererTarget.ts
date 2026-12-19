// Lowering xterm 6's logical assignments below ES2021 during minification
// deletes a local in requestMode, freezing Vim's display on its first DECRQM.
// Keep both renderer builds above that boundary: https://github.com/xtermjs/xterm.js/issues/5800
export const RENDERER_BUILD_TARGET = "es2021"
