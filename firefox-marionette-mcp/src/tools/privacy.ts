import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { READ_ONLY, WRITES_PERSISTENTLY } from '../support/annotations.js'
import { defineTool } from '../support/define-tool.js'
import { call, unwrapValue } from '../marionette/client.js'

async function withChrome<T>(body: () => Promise<T>): Promise<T> {
  const previous = String(unwrapValue(await call('Marionette:GetContext')))
  if (previous === 'chrome') return await body()
  await call('Marionette:SetContext', { value: 'chrome' })
  try {
    return await body()
  } finally {
    try { await call('Marionette:SetContext', { value: previous }) } catch { /* best-effort restore */ }
  }
}

function gpcFlag(payload: unknown): unknown {
  const nested = unwrapValue<Record<string, unknown> | boolean>(payload)
  if (typeof nested === 'boolean') return nested
  if (nested !== null && typeof nested === 'object' && 'gpc' in nested) return (nested as Record<string, unknown>).gpc
  if (payload !== null && typeof payload === 'object' && 'gpc' in (payload as Record<string, unknown>)) {
    return (payload as Record<string, unknown>).gpc
  }
  return undefined
}

/** Global Privacy Control (Marionette-only commands; moved here from firefox-bidi-mcp). */
export function registerPrivacy(server: McpServer): void {
  defineTool(
    server,
    'marionette_get_gpc',
    {
      title: 'Global Privacy Control state',
      description: 'Read whether Firefox sends the Global Privacy Control signal (Sec-GPC header). Requires Marionette.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      const payload = await withChrome(async () => await call('GPC:GetGlobalPrivacyControl'))
      return 'global privacy control: ' + String(gpcFlag(payload))
    },
  )

  defineTool(
    server,
    'marionette_set_gpc',
    {
      title: 'Turn Global Privacy Control on or off',
      description:
        'Enable or disable Global Privacy Control (Sec-GPC: 1). The Marionette parameter is { gpc: boolean }. ' +
        'Returns the new state read back from Firefox.',
      inputSchema: { gpc: z.boolean().describe('true to send Sec-GPC, false to stop sending it') },
      annotations: WRITES_PERSISTENTLY,
    },
    async ({ gpc }: { gpc: boolean }) => {
      const payload = await withChrome(async () => {
        await call('GPC:SetGlobalPrivacyControl', { gpc })
        return await call('GPC:GetGlobalPrivacyControl')
      })
      return 'global privacy control: ' + String(gpcFlag(payload))
    },
  )
}
