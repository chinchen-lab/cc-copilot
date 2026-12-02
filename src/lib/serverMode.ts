// How this browser's own server runs (learned from the public /api/hello
// handshake) and whether the page is served to a remote browser — kept apart
// from fetch plumbing so modules like fileOpener can read it without
// depending on auth.ts.

export type ServerMode = "electron" | "standalone" | "dev"

const LOCAL_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "0:0:0:0:0:0:0:1",
])

let serverMode: ServerMode | null = null

export function parseServerMode(value: unknown): ServerMode | null {
  return value === "electron" || value === "standalone" || value === "dev" ? value : null
}

export function rememberServerMode(mode: ServerMode | null): void {
  serverMode = mode
}

export function getServerMode(): ServerMode | null {
  return serverMode
}

export function isStandaloneServer(): boolean {
  return serverMode === "standalone"
}

/** True when this browser tab is loaded from a non-loopback host (e.g. LAN/VPN/reverse proxy). */
export function isRemoteBrowserHost(): boolean {
  if (typeof window === "undefined") return false
  const hostname = window.location.hostname.toLowerCase()
  const host = hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname
  return host.length > 0 && !LOCAL_HOSTNAMES.has(host)
}
