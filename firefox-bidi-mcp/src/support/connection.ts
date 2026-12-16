import { BidiClient } from '../bidi/client.js'
import { port } from './port.js'

/**
 * One shared BiDi session for the whole server process.
 *
 * Firefox allows a SINGLE active BiDi session ("Maximum number of active
 * sessions"), so opening a session per tool call makes concurrent calls fail
 * unpredictably. BiDi is JSON-RPC over a WebSocket and matches responses by id,
 * so several in-flight commands can share one connection safely.
 *
 * The connection is opened lazily and re-opened once if it turns out to be
 * dead, so a Firefox restart does not require restarting this server.
 */
let shared: BidiClient | null = null

let connecting: Promise<BidiClient> | null = null

/** The live client, if one has been opened. Used by the exit handler. */
export function currentClient(): BidiClient | null {
  return shared
}

export async function getClient(): Promise<BidiClient> {
  if (shared !== null && shared.connected) return shared
  if (shared !== null) {
    // The socket died (Firefox quit/restarted) but the client object lingers.
    // Drop it so we reconnect, instead of letting pageContext mask the failure
    // as "getTree failed twice" (which withBidi's death check does not match).
    await shared.close().catch(() => undefined)
    shared = null
  }
  if (connecting === null) {
    connecting = (async () => {
      const client = new BidiClient()
      await client.connect(port)
      // Subscribe once per connection so download events accumulate even when
      // no tool call is in flight.
      try {
        await client.subscribe(OBSERVED_EVENTS)
      } catch {
        // An older Firefox may not know these events; the tools still work.
      }
      shared = client
      return client
    })()
  }
  try {
    return await connecting
  } finally {
    connecting = null
  }
}

/** Run `body` against the shared session, reconnecting once if it has died. */
export async function withBidi<T>(body: (client: BidiClient) => Promise<T>): Promise<T> {
  try {
    return await body(await getClient())
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const looksLikeDeath = shared !== null && /not connected|closed|EPIPE|ECONNRESET|socket|invalid session id/i.test(message)
    if (!looksLikeDeath) throw error
    await shared?.close()
    shared = null
    return await body(await getClient())
  }
}

/**
 * End the session on the way out.
 *
 * BiDi does NOT release a session when the socket closes, and a leftover
 * session makes the NEXT start fail with "Maximum number of active sessions"
 * — which cannot be cleared from the protocol side (a `session.end` without an
 * id answers "invalid session id"), only by restarting Firefox. So cleanup is
 * best-effort on every exit path that can still run async code.
 */
export async function shutdown(): Promise<void> {
  const client = shared
  shared = null
  connecting = null
  if (client !== null) await client.close()
}

/**
 * Cap on how much one tool may return.
 *
 * `browser_evaluate` and `browser_screenshot` can return arbitrarily large
 * payloads (a 12 MB string was measured), which would swamp the model's
 * context. Long results are truncated with a note saying how much was cut,
 * so a caller can narrow the expression and ask again.
 */
export const OBSERVED_EVENTS = [
  'browsingContext.downloadWillBegin',
  'browsingContext.downloadEnd',
  'log.entryAdded',
  'network.beforeRequestSent',
  'network.responseCompleted',
  'network.responseStarted',
  'network.fetchError',
  'browsingContext.userPromptOpened',
  'browsingContext.screencastFrame',
]

/**
 * Where oversized results are written. Defaults to the system temp dir; set
 * DSH_BROWSER_OUTPUT_DIR to keep them somewhere you can find later.
 */
export async function withPage<T>(body: (client: BidiClient, context: string) => Promise<T>, tab?: string): Promise<T> {
  return await withBidi(async (client) => {
    // 2026-10-31: an explicit tab context beats the active tab, so callers can
    // pin their own window and never touch whatever tab the user has in front.
    const context = tab !== undefined && tab !== '' ? tab : await client.pageContext()
    if (context === null) throw new Error('no page context available')
    return await body(client, context)
  })
}

export async function withChrome<T>(body: (client: BidiClient, context: string) => Promise<T>): Promise<T> {
  return await withBidi(async (client) => {
    const context = await client.chromeContext()
    if (context === null) {
      throw new Error('no privileged (chrome) context — Firefox must be launched with MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1')
    }
    return await body(client, context)
  })
}
