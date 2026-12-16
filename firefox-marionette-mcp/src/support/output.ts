import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const maxOutputChars = Number(process.env.FIREFOX_MARIONETTE_MAX_OUTPUT_CHARS ?? 1_000_000)
export const outputDir = process.env.FIREFOX_MARIONETTE_OUTPUT_DIR ?? tmpdir()

export type OutputKind = 'text' | 'png' | 'pdf'

/** Hand a result back to the caller; oversized payloads go to a file in the temp dir. */
export function text(value: string, kind: OutputKind = 'text') {
  if (value.length <= maxOutputChars) {
    return { content: [{ type: 'text' as const, text: value }] }
  }
  try {
    mkdirSync(outputDir, { recursive: true })
    const isBinary = kind === 'png' || kind === 'pdf'
    const body = isBinary ? value.slice(value.indexOf(',') + 1) : value
    const bytes = isBinary ? Buffer.from(body, 'base64') : Buffer.from(value, 'utf8')
    const file = join(outputDir, 'marionette-' + String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8) + '.' + (kind === 'text' ? 'txt' : kind))
    writeFileSync(file, bytes)
    return {
      content: [{ type: 'text' as const, text: 'Output too large to return inline (' + String(value.length) + ' characters, ' + String(bytes.length) + ' bytes).' + String.fromCharCode(10) + 'Written to: ' + file }],
    }
  } catch (error) {
    const omitted = value.length - maxOutputChars
    return { content: [{ type: 'text' as const, text: value.slice(0, maxOutputChars) + String.fromCharCode(10) + '[truncated: ' + String(value.length) + ' characters total, ' + String(omitted) + ' omitted; writing to disk failed: ' + (error instanceof Error ? error.message : String(error)) + ']' }] }
  }
}

export function failure(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null
        ? (() => { try { return JSON.stringify(error) } catch { return String(error) } })()
        : String(error)
  if (/ECONNREFUSED|connect.*timed out|connection closed/i.test(message)) {
    return {
      content: [{ type: 'text' as const, text: 'error: cannot reach the Firefox Marionette server. Start Firefox with --marionette (port pref marionette.port, default 2828; this repo\'s scripts/launch-firefox.mjs writes the pref), then retry. Details: ' + message }],
      isError: true,
    }
  }
  return { content: [{ type: 'text' as const, text: 'error: ' + message }], isError: true }
}
