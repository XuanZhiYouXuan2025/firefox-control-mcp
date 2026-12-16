/**
 * Minimal, dependency-free Marionette client (Firefox remote protocol, wire version 3).
 *
 * Framing: `<byteLength>:<json>` in both directions. Every command packet is a
 * JSON array `[0, id, "Command:Name", {params}]`; a reply is `[0, id, error, result]`.
 * The server greets with a JSON object before the first command.
 */
import { Socket } from 'node:net'

export interface MarionetteGreeting {
  applicationType?: string
  marionetteProtocol?: number
  [key: string]: unknown
}

export interface MarionetteSession {
  sessionId?: string
  capabilities?: Record<string, unknown>
}

interface Pending {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export function marionettePort(): number {
  const raw =
    process.env.FIREFOX_MARIONETTE_PORT ??
    process.env.DSH_BROWSER_MARIONETTE_PORT ??
    process.env.DSH_MARIONETTE_PORT ??
    '2828'
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 2828
}

export function marionetteHost(): string {
  return process.env.FIREFOX_MARIONETTE_HOST ?? '127.0.0.1'
}

function errorText(error: unknown, payload: unknown): string {
  const code =
    typeof error === 'string'
      ? error
      : (() => {
          try { return JSON.stringify(error) } catch { return String(error) }
        })()
  const detail =
    payload && typeof payload === 'object' && 'message' in (payload as Record<string, unknown>)
      ? (payload as Record<string, unknown>).message
      : undefined
  if (detail === undefined) return code
  return code + ': ' + (typeof detail === 'string' ? detail : (() => { try { return JSON.stringify(detail) } catch { return String(detail) } })())
}

export class MarionetteClient {
  readonly #socket: Socket
  #buffer: Buffer = Buffer.alloc(0)
  #nextId = 1
  #pending = new Map<number, Pending>()
  #closed = false
  #greeting: MarionetteGreeting | null = null
  #greetResolve!: (greeting: MarionetteGreeting) => void
  #greetReject!: (error: Error) => void
  #greetPromise: Promise<MarionetteGreeting>
  #session: MarionetteSession | null = null

  private constructor(socket: Socket) {
    this.#socket = socket
    this.#greetPromise = new Promise<MarionetteGreeting>((resolve, reject) => {
      this.#greetResolve = resolve
      this.#greetReject = reject
    })
    // Avoid unhandled rejection when the caller fails before awaiting the greeting.
    this.#greetPromise.catch(() => undefined)
    socket.on('data', (chunk: Buffer) => this.#onData(chunk))
    socket.on('error', (error: Error) => this.#failAll(error))
    socket.on('close', () => {
      this.#closed = true
      this.#failAll(new Error('marionette connection closed'))
    })
  }

  static async connect(options: { port?: number; host?: string; timeoutMs?: number } = {}): Promise<MarionetteClient> {
    const port = options.port ?? marionettePort()
    const host = options.host ?? marionetteHost()
    const timeoutMs = options.timeoutMs ?? 10000
    const socket = new Socket()
    socket.setNoDelay(true)
    const client = new MarionetteClient(socket)
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.destroy()
        reject(new Error('marionette connect timed out on ' + host + ':' + String(port)))
      }, timeoutMs)
      socket.once('connect', () => {
        clearTimeout(timer)
        resolve()
      })
      socket.once('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
      socket.connect(port, host)
    })
    try {
      await client.#greetPromise
    } catch (error) {
      socket.destroy()
      throw error
    }
    return client
  }

  get closed(): boolean {
    return this.#closed
  }

  get greeting(): MarionetteGreeting | null {
    return this.#greeting
  }

  get session(): MarionetteSession | null {
    return this.#session
  }

  #failAll(error: Error): void {
    if (!this.#greeting) this.#greetReject(error)
    for (const pending of this.#pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(error)
    }
    this.#pending.clear()
  }

  #onData(chunk: Buffer): void {
    this.#buffer = Buffer.concat([this.#buffer, chunk])
    for (;;) {
      const colon = this.#buffer.indexOf(0x3a)
      if (colon < 0) return
      const length = Number.parseInt(this.#buffer.subarray(0, colon).toString('ascii'), 10)
      if (!Number.isFinite(length) || length < 0) {
        this.#failAll(new Error('marionette gave a bad packet length'))
        this.#socket.destroy()
        return
      }
      const bodyStart = colon + 1
      if (this.#buffer.length < bodyStart + length) return
      const body = this.#buffer.subarray(bodyStart, bodyStart + length).toString('utf8')
      this.#buffer = this.#buffer.subarray(bodyStart + length)
      let packet: unknown
      try {
        packet = JSON.parse(body)
      } catch {
        continue
      }
      if (this.#greeting === null && packet !== null && typeof packet === 'object' && !Array.isArray(packet)) {
        this.#greeting = packet as MarionetteGreeting
        this.#greetResolve(this.#greeting)
        continue
      }
      if (!Array.isArray(packet)) continue
      // MEASURED on Firefox 163: replies arrive as [1, id, error, result] (the first slot is not always 0).
      const id = packet[1]
      if (typeof id !== 'number') continue
      const pending = this.#pending.get(id)
      if (!pending) continue
      this.#pending.delete(id)
      clearTimeout(pending.timer)
      const error = packet[2]
      const payload = packet[3]
      if (error !== null && error !== undefined) {
        pending.reject(new Error(errorText(error, payload)))
      } else {
        pending.resolve(payload)
      }
    }
  }

  async command(name: string, params: Record<string, unknown> = {}, timeoutMs = 30000): Promise<unknown> {
    if (this.#closed) throw new Error('marionette client is closed')
    const id = this.#nextId++
    const packet = JSON.stringify([0, id, name, params])
    return await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id)
        reject(new Error('marionette command timed out: ' + name))
      }, timeoutMs)
      this.#pending.set(id, { resolve, reject, timer })
      try {
        this.#socket.write(String(Buffer.byteLength(packet, 'utf8')) + ':' + packet, 'utf8')
      } catch (error) {
        this.#pending.delete(id)
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  async startSession(): Promise<MarionetteSession> {
    const result = (await this.command('WebDriver:NewSession', {}, 30000)) as Record<string, unknown> | null
    const capabilities =
      result && typeof result.capabilities === 'object' && result.capabilities !== null
        ? (result.capabilities as Record<string, unknown>)
        : {}
    this.#session = {
      sessionId: typeof result?.sessionId === 'string' ? result.sessionId : undefined,
      capabilities,
    }
    return this.#session
  }

  /** Best-effort DeleteSession, then close the socket. */
  async shutdown(): Promise<void> {
    if (!this.#closed && this.#session !== null) {
      try {
        await this.command('WebDriver:DeleteSession', {}, 3000)
      } catch {
        // The browser may already be gone; closing the socket is enough.
      }
    }
    this.close()
  }

  close(): void {
    if (this.#closed) return
    this.#closed = true
    try { this.#socket.end() } catch {}
    try { this.#socket.destroy() } catch {}
  }
}

let shared: MarionetteClient | null = null
let connecting: Promise<MarionetteClient> | null = null

/** Connect (if needed), start a WebDriver session, and return the shared client. */
export async function getClient(): Promise<MarionetteClient> {
  if (shared !== null && !shared.closed) return shared
  if (shared !== null) {
    shared.close()
    shared = null
  }
  if (connecting !== null) return await connecting
  connecting = (async () => {
    let client: MarionetteClient | null = null
    try {
      client = await MarionetteClient.connect()
      await client.startSession()
      shared = client
      return client
    } catch (error) {
      client?.close()
      throw error
    } finally {
      connecting = null
    }
  })()
  return await connecting
}

export async function call(name: string, params: Record<string, unknown> = {}, timeoutMs = 30000): Promise<unknown> {
  const client = await getClient()
  try {
    return await client.command(name, params, timeoutMs)
  } catch (error) {
    if (client.closed) shared = null
    throw error
  }
}

export async function reconnect(): Promise<MarionetteClient> {
  const old = shared
  shared = null
  connecting = null
  if (old !== null) {
    try { await old.shutdown() } catch {}
  }
  return await getClient()
}

export async function shutdown(): Promise<void> {
  const old = shared
  shared = null
  connecting = null
  if (old !== null) {
    try { await old.shutdown() } catch {}
  }
}

/** Most Marionette replies nest the payload under `value`; raw objects/arrays are returned as-is. */
export function unwrapValue<T = unknown>(result: unknown): T {
  if (result !== null && typeof result === 'object' && !Array.isArray(result) && Object.prototype.hasOwnProperty.call(result, 'value')) {
    return (result as Record<string, unknown>).value as T
  }
  return result as T
}

export function elementIdOf(result: unknown): string {
  const value = unwrapValue<Record<string, unknown>>(result)
  if (value === null || typeof value !== 'object') throw new Error('unexpected element response: ' + JSON.stringify(result).slice(0, 200))
  const id = value['element-6066-11e4-a52e-4f735466cecf'] ?? value.ELEMENT
  if (typeof id !== 'string') throw new Error('unexpected element response: ' + JSON.stringify(result).slice(0, 200))
  return id
}
