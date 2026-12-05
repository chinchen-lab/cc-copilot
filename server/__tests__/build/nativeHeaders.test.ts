// @vitest-environment node
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { create } from "tar"
import { expect, it } from "vitest"

const run = promisify(execFile)
const require = createRequire(import.meta.url)
const version = "22.16.0"
const header = "/* fixture Node header */\n"
const digest = (data: Uint8Array) => createHash("sha256").update(data).digest("hex")

it.each([false, true])("installs downloaded native headers with tar 8 and verifies checksums (corrupt=%s)", async (corrupt) => {
  const root = await mkdtemp(join(tmpdir(), "native headers "))
  const requests: string[] = []
  const server = createServer()
  try {
    const archiveName = `node-v${version}-headers.tar.gz`
    const source = join(root, `node-v${version}`)
    await mkdir(join(source, "include/node"), { recursive: true })
    await writeFile(join(source, "include/node/node.h"), header)
    await writeFile(join(source, "include/node/ignored.txt"), "not a header")
    const archivePath = join(root, archiveName)
    // Windows Server 2025 lstat returns dev=0 while handle.stat returns the volume serial;
    // follow skips tar 8's lstat-vs-open dev check, and strict fails fast on any pack warning.
    await create({ file: archivePath, cwd: root, gzip: true, follow: true, strict: true }, [`node-v${version}`])
    const archive = await readFile(archivePath)
    const library = Buffer.from("fixture Windows library")
    const sums = [
      `${corrupt ? "0".repeat(64) : digest(archive)}  ${archiveName}`,
      `${digest(library)}  win-x64/node.lib`,
    ].join("\n")
    server.on("request", (request, response) => {
      requests.push(request.url!)
      if (request.url === `/v${version}/${archiveName}`) response.end(archive)
      else if (request.url === `/v${version}/SHASUMS256.txt`) response.end(sums)
      else if (request.url === `/v${version}/win-x64/node.lib`) response.end(library)
      else { response.statusCode = 404; response.end() }
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const address = server.address() as { port: number }
    const devdir = join(root, "headers")
    const install = run(process.execPath, [require.resolve("node-gyp/bin/node-gyp.js"), "install", `--target=${version}`,
      `--devdir=${devdir}`, `--dist-url=http://127.0.0.1:${address.port}`, "--target_arch=x64"], { timeout: 20_000 })
    if (corrupt) {
      await expect(install).rejects.toThrow(/checksum/)
      await expect(readFile(join(devdir, version, "installVersion"))).rejects.toThrow()
    } else {
      await install
      expect(await readFile(join(devdir, version, "include/node/node.h"), "utf8")).toBe(header)
      expect(await readFile(join(devdir, version, "installVersion"), "utf8")).toBe("11\n")
      await expect(readFile(join(devdir, version, "include/node/ignored.txt"))).rejects.toThrow()
    }
    expect(requests).toContain(`/v${version}/${archiveName}`)
    expect(requests).toContain(`/v${version}/SHASUMS256.txt`)
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
}, 30_000)
