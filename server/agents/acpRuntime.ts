import { isSessionStarting } from "./runtimeTypes"
import { beforeFirstTurn } from "./startup"
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process"
import { appendFileSync, chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { Readable, Writable } from "node:stream"
import { randomUUID } from "node:crypto"
import { publishError, publishAgentProgress, publishTextDelta, completeMessage, clear as clearStream } from "../lib/streamBus"
import { resolveAgentCommand } from "../lib/binaryResolver"
import * as acp from "@agentclientprotocol/sdk"
import { descriptorFor, type ModelOption } from "../../shared/session/agent-descriptors"
import { acpStore } from "./acpStore"
import { pluginSkillContext } from "../plugins/skillContext"
import { AgentRuntimeError, reportSessionId, selectAvailableDecision, resolvedApproval, type AgentRuntime, type PendingApproval, type ApprovalDecision, type SendRequest, type TurnResult } from "./runtimeTypes"

interface PendingBlock { kind: "text" | "thinking"; text: string; messageId: string }
interface LiveSession { nativeId: string; cwd: string; filePath: string; running: boolean; fullAccess?: boolean; terminalWritten?: boolean; loading?: boolean; preparing?: AbortController; completion?: Promise<TurnResult>; configOptions?: acp.SessionConfigOption[]; pendingBlock?: PendingBlock }
interface Permission { approval: PendingApproval; options: acp.PermissionOption[]; resolve: (value: acp.RequestPermissionResponse) => void; timer: ReturnType<typeof setTimeout> }
const descriptor = descriptorFor("acp")
const sessions = new Map<string, LiveSession>()
const permissions = new Map<string, Permission>()
const sending = new Set<string>()
let connection: acp.ClientConnection | undefined
let child: ChildProcessWithoutNullStreams | undefined
let ready: Promise<acp.ClientConnection> | undefined
let initialization: acp.InitializeResponse | undefined
let modelCatalog: ModelOption[] | undefined
let catalogRequest: Promise<ModelOption[]> | undefined
let stopCatalogProbe: ((cause?: unknown) => void) | undefined
let generation = 0
let requests = 0
async function bounded<T>(promise: Promise<T>, milliseconds: number, onTimeout = lose): Promise<T> {
  const timer = setTimeout(() => onTimeout(error(504, "ACP request timed out; inspect provider history before retrying")), milliseconds)
  try { return await promise } finally { clearTimeout(timer) }
}
const error = (status: number, message: string) => new AgentRuntimeError(status, "ACP_ERROR", message)
function append(sessionId: string, value: object): void {
  const session = sessions.get(sessionId)
  if (!session) return
  appendFileSync(session.filePath, JSON.stringify({ ...value, sessionId, timestamp: new Date().toISOString(), uuid: randomUUID() }) + "\n", { mode: 0o600 })
}
function currentModelOf(session: LiveSession): string | undefined {
  const option = session.configOptions?.find((value) => value.category === "model" && value.type === "select")
  return option && option.type === "select" ? option.currentValue : undefined
}
function flushPendingBlock(sessionId: string, session: LiveSession): void {
  const block = session.pendingBlock
  if (!block) return
  session.pendingBlock = undefined
  if (block.text) {
    const model = currentModelOf(session)
    append(sessionId, {
      type: "assistant",
      message: {
        role: "assistant",
        ...(model ? { model } : {}),
        content: [block.kind === "thinking" ? { type: "thinking", thinking: block.text } : { type: "text", text: block.text }],
      },
    })
  }
  completeMessage(sessionId, block.messageId)
}
function finishPrompt(sessionId: string, session: LiveSession, result: string, isError: boolean): void {
  if (sessions.get(sessionId) !== session || session.terminalWritten) return
  session.terminalWritten = true
  flushPendingBlock(sessionId, session)
  clearStream(sessionId)
  const model = currentModelOf(session)
  append(sessionId, { type: "assistant", message: { role: "assistant", ...(model ? { model } : {}), content: [], stop_reason: "end_turn" } })
  append(sessionId, { type: "result", subtype: isError ? "error_during_execution" : "success", result })
}
function lose(cause: unknown): void {
  generation++
  for (const [id, session] of sessions) if (session.running) finishPrompt(id, session, String(cause), true)
  connection?.close(cause)
  connection = undefined
  ready = undefined
  initialization = undefined
  for (const pending of permissions.values()) { clearTimeout(pending.timer); pending.resolve({ outcome: { outcome: "cancelled" } }) }
  permissions.clear()
  sessions.clear()
  child?.kill()
  child = undefined
}
function spawnProvider() {
  const executable = process.env.COGPIT_PROVIDER_EXECUTABLE
  if (!executable) throw error(400, "Configure an ACP provider instance with its executable first")
  const args: unknown = JSON.parse(process.env.COGPIT_PROVIDER_ARGS || "[]")
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== "string")) throw error(400, "Invalid ACP arguments")
  const command = resolveAgentCommand(executable, args as string[])
  const processChild = spawn(command.command, command.args, { shell: false, ...command.spawnOptions, stdio: ["pipe", "pipe", "pipe"], env: process.env })
  let stderr = ""
  processChild.stderr.on("data", (chunk: Buffer) => { stderr = (stderr + chunk.toString()).slice(-8192) })
  const app = acp.client({ name: "cogpit" })
  const open = () => app.connect(acp.ndJsonStream(
    Writable.toWeb(processChild.stdin) as WritableStream<Uint8Array>,
    Readable.toWeb(processChild.stdout) as ReadableStream<Uint8Array>,
    { maxMessageBytes: 1024 * 1024 },
  ))
  return { processChild, app, open, exitError: () => error(502, stderr || "ACP process disconnected") }
}
async function initializeProvider(connected: acp.ClientConnection, onTimeout = lose): Promise<acp.InitializeResponse> {
  const initialized = await bounded(connected.agent.request("initialize", {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientInfo: { name: "cogpit", version: "1" },
    clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
  }), 15000, onTimeout)
  if (initialized.protocolVersion !== acp.PROTOCOL_VERSION) throw error(502, `Unsupported ACP protocol ${initialized.protocolVersion}`)
  return initialized
}
async function connect(): Promise<acp.ClientConnection> {
  if (ready) return ready
  if (connection && !connection.signal.aborted) return connection
  ready = (async () => {
    const currentGeneration = ++generation
    const { processChild, app, open, exitError } = spawnProvider()
    child = processChild
    processChild.on("error", (cause) => { if (generation === currentGeneration) lose(cause) })
    processChild.on("exit", () => { if (generation === currentGeneration) lose(exitError()) })
    app.onNotification("session/update", ({ params }) => {
      if (generation !== currentGeneration) return
      const entry = [...sessions].find(([, session]) => session.nativeId === params.sessionId)
      if (!entry) return
      const [id, session] = entry
      if (session.loading) return
      const update = params.update
      if (update.sessionUpdate === "config_option_update" && Array.isArray(update.configOptions)) {
        session.configOptions = update.configOptions
      }
      if (update.sessionUpdate === "tool_call_update") publishAgentProgress(id, update.toolCallId, update.title ?? update.status ?? "Working")
      append(id, { type: "acp_update", update })
      if ((update.sessionUpdate === "agent_message_chunk" || update.sessionUpdate === "agent_thought_chunk") && update.content.type === "text") {
        const kind = update.sessionUpdate === "agent_thought_chunk" ? "thinking" : "text"
        if (session.pendingBlock && session.pendingBlock.kind !== kind) flushPendingBlock(id, session)
        if (!session.pendingBlock) session.pendingBlock = { kind, text: "", messageId: randomUUID() }
        session.pendingBlock.text += update.content.text
        if (kind === "text") publishTextDelta(id, session.pendingBlock.messageId, update.content.text)
      }
      if (update.sessionUpdate === "tool_call") {
        flushPendingBlock(id, session)
        append(id, { type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: update.toolCallId, name: update.title || update.kind || "Tool", input: update.rawInput ?? {} }] } })
      }
      if (update.sessionUpdate === "tool_call_update" && (update.status === "completed" || update.status === "failed")) {
        flushPendingBlock(id, session)
        append(id, { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: update.toolCallId, content: JSON.stringify(update.rawOutput ?? update.content ?? []), is_error: update.status === "failed" }] } })
      }
    })
    app.onRequest("session/request_permission", ({ params, requestId, signal }) => {
      const entry = [...sessions].find(([, session]) => session.nativeId === params.sessionId)
      if (!entry || generation !== currentGeneration || permissions.size >= 64) return { outcome: { outcome: "cancelled" } }
      if (entry[1].fullAccess) {
        const option = params.options.find((value) => value.kind === "allow_once") ?? params.options.find((value) => value.kind === "allow_always")
        return option ? { outcome: { outcome: "selected", optionId: option.optionId } } : { outcome: { outcome: "cancelled" } }
      }
      const key = `${currentGeneration}:${JSON.stringify(requestId)}`
      const decisions: ApprovalDecision[] = params.options.flatMap((option) => option.kind === "allow_once" ? ["allow" as const] : option.kind === "allow_always" ? ["allow_always" as const] : ["deny" as const])
      return new Promise<acp.RequestPermissionResponse>((resolve) => {
        const cancel = () => { const pending = permissions.get(key); if (!pending) return; clearTimeout(pending.timer); permissions.delete(key); resolve({ outcome: { outcome: "cancelled" } }) }
        const timer = setTimeout(cancel, 15 * 60 * 1000)
        timer.unref()
        signal.addEventListener("abort", cancel, { once: true })
        permissions.set(key, { approval: { timestamp: Date.now(), sessionId: entry[0], requestId: key, toolUseId: params.toolCall.toolCallId, toolName: params.toolCall.title || "Tool", input: { value: params.toolCall.rawInput ?? {} }, availableDecisions: [...new Set(decisions)] }, options: params.options, resolve: (value) => { signal.removeEventListener("abort", cancel); resolve(value) }, timer })
      })
    })
    const connected = open()
    connection = connected
    void connected.closed.then(() => { if (generation === currentGeneration) lose(error(502, "ACP connection closed")) })
    initialization = await initializeProvider(connected)
    return connected
  })().catch((cause) => { lose(cause); throw cause })
  return ready
}
async function load(id: string, request: SendRequest): Promise<LiveSession> {
  const found = sessions.get(id)
  if (found) return found
  const connected = await connect()
  if (!initialization?.agentCapabilities?.loadSession) throw error(409, "This ACP provider cannot reload sessions. Start an explicit context handoff.")
  const filePath = request.filePath ?? await acpStore.findSessionFile(id)
  if (!filePath) throw error(404, "ACP transcript not found")
  const header = JSON.parse(readFileSync(filePath, "utf8").split("\n", 1)[0]!) as { nativeSessionId?: string; cwd?: string }
  if (!header.nativeSessionId || !header.cwd) throw error(400, "ACP transcript is missing its native binding")
  const session: LiveSession = { nativeId: header.nativeSessionId, cwd: header.cwd, filePath, running: false, loading: true }
  sessions.set(id, session)
  try { const loaded = await bounded(connected.agent.request("session/load", { sessionId: session.nativeId, cwd: session.cwd, mcpServers: [] }, { cancellationSignal: AbortSignal.timeout(30000) }), 30000); session.configOptions = loaded.configOptions ?? undefined; session.loading = false } catch (cause) { sessions.delete(id); throw cause }
  return session
}
function mapPermissionMode(mode: string): string {
  // Full access is a per-session client policy, not a process-wide CLI flag.
  if (mode === "bypassPermissions") return "default"
  return mode === "acceptEdits" ? "accept-edits" : mode
}
async function send(id: string, request: SendRequest) {
  if (isSessionStarting(id)) return { delivery: "busy" as const }
  if (request.onlyWhileRunning) return { delivery: "busy" as const }
  if (sending.has(id)) return { delivery: "busy" as const }
  sending.add(id)
  let started = false
  let preparation: { session: LiveSession; abort: AbortController } | undefined
  try {
    const session = await load(id, request)
    if (session.running) return { delivery: "busy" as const }
    if (requests >= 64) throw error(429, "ACP request limit reached")
    if (request.images?.length && !initialization?.agentCapabilities?.promptCapabilities?.image) throw error(400, "This ACP provider does not accept images")
    const thoughtOption = session.configOptions?.find((value) => value.category === "thought_level" && value.type === "select")
    const modeOption = session.configOptions?.find((value) => value.category === "mode" && value.type === "select")
    const requestedMode = request.permissions?.mode ? mapPermissionMode(request.permissions.mode) : undefined
    const modeOffered = Boolean(requestedMode && modeOption && selectOptions(modeOption).some((value) => value.value === requestedMode))
    const effortOffered = Boolean(request.effort && thoughtOption && selectOptions(thoughtOption).some((value) => value.value === request.effort))
    if ((request.effort && !effortOffered) || request.fastMode || request.ultracode || request.mcpConfig || request.contextWindowTokens || (request.permissions?.mode && !modeOffered && !["default", "manual", "auto", "bypassPermissions"].includes(request.permissions.mode)) || request.permissions?.allowedTools?.length || request.permissions?.disallowedTools?.length) throw error(400, "These settings are not supported by this ACP provider")
    const abort = new AbortController()
    preparation = { session, abort }
    session.preparing = abort; session.running = true; session.terminalWritten = true
    if (request.model) {
      const option = session.configOptions?.find((value) => value.category === "model" && value.type === "select")
      if (!option || option.type !== "select" || !selectOptions(option).some((value) => value.value === request.model)) throw error(400, "The ACP provider did not offer this model")
      const result = await bounded(connection!.agent.request("session/set_config_option", { sessionId: session.nativeId, configId: option.id, value: request.model }), 15000)
      session.configOptions = result.configOptions
    }
    if (request.effort && effortOffered) {
      const option = session.configOptions?.find((value) => value.category === "thought_level" && value.type === "select")
      if (option && option.type === "select" && option.currentValue !== request.effort) {
        const result = await bounded(connection!.agent.request("session/set_config_option", { sessionId: session.nativeId, configId: option.id, value: request.effort }), 15000)
        session.configOptions = result.configOptions
      }
    }
    if (requestedMode && modeOffered) {
      const option = session.configOptions?.find((value) => value.category === "mode" && value.type === "select")
      if (option && option.type === "select" && option.currentValue !== requestedMode) {
        const result = await bounded(connection!.agent.request("session/set_config_option", { sessionId: session.nativeId, configId: option.id, value: requestedMode }), 15000)
        session.configOptions = result.configOptions
      }
    }
    if (abort.signal.aborted || sessions.get(id) !== session || !connection) return { delivery: "busy" as const }
    const instructions = await pluginSkillContext(session.cwd)
    if (abort.signal.aborted || sessions.get(id) !== session || !connection) return { delivery: "busy" as const }
    if (requests >= 64) throw error(429, "ACP request limit reached")
    session.preparing = undefined; preparation = undefined
    if (request.permissions?.mode) session.fullAccess = request.permissions.mode === "bypassPermissions"
    session.terminalWritten = false
    requests++
    append(id, { type: "user", cwd: session.cwd, message: { role: "user", content: request.message ?? "" } })
    const prompt: acp.ContentBlock[] = [...instructions ? [{ type: "text" as const, text: instructions }] : [], { type: "text", text: request.message ?? "" }, ...(request.images ?? []).map((image) => ({ type: "image" as const, data: image.data, mimeType: image.mediaType }))]
    const completion: Promise<TurnResult> = connection!.agent.request("session/prompt", { sessionId: session.nativeId, prompt }).then((response) => {
      finishPrompt(id, session, response.stopReason, response.stopReason === "cancelled")
      return { isError: response.stopReason === "cancelled", message: response.stopReason }
    }, (cause: unknown) => { finishPrompt(id, session, String(cause), true); publishError(id, String(cause)); throw cause }).finally(() => { session.running = false; session.completion = undefined; requests--; sending.delete(id) })
    session.completion = completion
    started = true
    return { delivery: "started" as const, completion }
  } finally {
    if (!started) {
      if (preparation && preparation.session.preparing === preparation.abort) { preparation.session.preparing = undefined; preparation.session.running = false }
      sending.delete(id)
    }
  }
}
function selectOptions(option: acp.SessionConfigOption): acp.SessionConfigSelectOption[] {
  if (option.type !== "select") return []
  return option.options.flatMap((value) => "group" in value ? value.options : [value])
}
async function probeModelCatalog(): Promise<ModelOption[]> {
  // Catalogue discovery can stall while a provider starts or closes its
  // temporary session. Its connection only owns the probe.
  const { processChild, open, exitError } = spawnProvider()
  const probe = open()
  const stop = (cause?: unknown) => {
    probe.close(cause)
    if (!processChild.killed && processChild.exitCode === null && processChild.signalCode === null) processChild.kill()
  }
  stopCatalogProbe = stop
  processChild.on("error", stop)
  processChild.on("exit", () => stop(exitError()))
  try {
    const initialized = await initializeProvider(probe, stop)
    const session = await bounded(probe.agent.request("session/new", { cwd: process.cwd(), mcpServers: [] }), 30000, stop)
    const options = session.configOptions ?? []
    const model = options.find((option) => option.category === "model" && option.type === "select")
    const thought = options.find((option) => option.category === "thought_level" && option.type === "select")
    const fields = {
      inputModalities: initialized.agentCapabilities?.promptCapabilities?.image ? ["text", "image"] : ["text"],
      supportsEffort: thought?.type === "select",
      ...(thought?.type === "select" && {
        defaultReasoningEffort: thought.currentValue,
        supportedReasoningEfforts: selectOptions(thought).map((option) => ({
          value: option.value,
          label: option.name,
          ...(option.description ? { description: option.description } : {}),
        })),
      }),
    }
    if (initialized.agentCapabilities?.sessionCapabilities?.close) {
      // The catalogue is already complete. A cleanup failure only ends the probe.
      await bounded(probe.agent.request("session/close", { sessionId: session.sessionId }), 15000, stop).catch(() => {})
    }
    return [
      { value: "", label: "Provider default", resolvedModel: model?.type === "select" ? model.currentValue : undefined, ...fields },
      ...(model ? selectOptions(model).map((option) => ({ value: option.value, label: option.name, ...fields })) : []),
    ]
  } finally {
    if (stopCatalogProbe === stop) stopCatalogProbe = undefined
    stop()
  }
}
function discoverModelCatalog(): Promise<ModelOption[]> {
  if (catalogRequest) return catalogRequest
  const request = probeModelCatalog().then((models) => {
    if (catalogRequest === request) modelCatalog = models
    return models
  }).finally(() => { if (catalogRequest === request) catalogRequest = undefined })
  catalogRequest = request
  return request
}
async function respond(sessionId: string, requestId: string, decision: ApprovalDecision): Promise<boolean> {
  const pending = permissions.get(requestId)
  if (!pending || pending.approval.sessionId !== sessionId) return false
  const selected = selectAvailableDecision(pending.approval.availableDecisions, decision)
  if (!selected) throw error(400, "Permission decision is unavailable")
  const option = pending.options.find((value) => selected === "allow" ? value.kind === "allow_once" : selected === "allow_always" ? value.kind === "allow_always" : value.kind === "reject_once" || value.kind === "reject_always")
  if (!option) return false
  permissions.delete(requestId)
  clearTimeout(pending.timer)
  pending.resolve({ outcome: { outcome: "selected", optionId: option.optionId } })
  return true
}
export const acpRuntime: AgentRuntime = {
  kind: "acp", descriptor,
  async start(request) {
    request.signal?.throwIfAborted()
    const connected = await connect()
    const native = await bounded(connected.agent.request("session/new", { cwd: request.cwd, mcpServers: [] }, { cancellationSignal: AbortSignal.timeout(30000) }), 30000)
    const id = randomUUID()
    const dirName = descriptor.dirName.encode(request.cwd)
    const path = acpStore.transcriptPath(dirName, id)!
    mkdirSync(dirname(path.filePath), { recursive: true, mode: 0o700 })
    if (process.platform !== "win32") chmodSync(dirname(path.filePath), 0o700)
    writeFileSync(path.filePath, JSON.stringify({ type: "acp_session", sessionId: id, nativeSessionId: native.sessionId, cwd: request.cwd, timestamp: new Date().toISOString() }) + "\n", { mode: 0o600 })
    const liveSession: LiveSession = { nativeId: native.sessionId, cwd: request.cwd, filePath: path.filePath, running: false, fullAccess: request.permissions?.mode === "bypassPermissions", configOptions: native.configOptions ?? undefined }
    sessions.set(id, liveSession)
    reportSessionId(request, id)
    try { await beforeFirstTurn(request, { sessionId: id, cwd: request.cwd }) } catch (error) { sessions.delete(id); throw error }
    if (request.message || request.images?.length) { const outcome = await send(id, request); void outcome.completion?.catch(() => {}) }
    return { sessionId: id, dirName, cwd: request.cwd, ...path, initialContent: readFileSync(path.filePath, "utf8") }
  },
  send,
  async interrupt(id) {
    const session = sessions.get(id)
    session?.preparing?.abort()
    if (!session?.running || !connection) return false
    await connection.agent.notify("session/cancel", { sessionId: session.nativeId })
    if (session.completion) await bounded(session.completion, 15000)
    return true
  },
  async stop(id) { if (!sessions.has(id)) return false; await this.interrupt(id); sessions.delete(id); for (const [key, pending] of permissions) if (pending.approval.sessionId === id) { clearTimeout(pending.timer); pending.resolve({ outcome: { outcome: "cancelled" } }); permissions.delete(key) }; return true },
  async stopAll() { const ids = [...sessions.keys()]; for (const id of ids) await this.stop(id); return { stopped: ids.length, failed: 0 } },
  async deleteSession(id, filePath) { await this.stop(id); if (!acpStore.ownsPath(filePath)) throw error(403, "Transcript is outside this provider instance"); rmSync(filePath, { force: true }) },
  activity: (id) => ({ live: sessions.has(id) && Boolean(connection && !connection.signal.aborted), running: sessions.get(id)?.running ?? false, agentsRunning: false }),
  hasSession: (id) => sessions.has(id), listActive: () => [...sessions].filter(([, value]) => value.running).map(([sessionId]) => ({ sessionId })),
  listPendingApprovals: (id) => [...permissions.values()].map((value) => value.approval).filter((value) => !id || value.sessionId === id),
  respondToApproval: respond,
  async respondToAllApprovals(id, decision) { const values = this.listPendingApprovals(id); for (const value of values) if (!selectAvailableDecision(value.availableDecisions, decision)) throw error(400, "Permission decision is unavailable"); const resolved = []; for (const value of values) if (await respond(id, value.requestId, decision)) resolved.push(resolvedApproval(value)); return resolved },
  listPendingQuestions: () => [], answerQuestion: async () => null,
  async describeRuntime() { await connect(); return initialization },
  async listModels(forceRefresh = false) {
    // The unconfigured default runtime participates in the global catalog.
    if (!process.env.COGPIT_PROVIDER_EXECUTABLE) return null
    return forceRefresh || !modelCatalog ? discoverModelCatalog() : modelCatalog
  },
  liveUsageRecords: async () => [], fork: async () => { throw error(400, "ACP native fork is unsupported") },
  async shutdown() {
    const cause = error(503, "ACP runtime stopped")
    stopCatalogProbe?.(cause)
    catalogRequest = undefined
    modelCatalog = undefined
    lose(cause)
  },
}
