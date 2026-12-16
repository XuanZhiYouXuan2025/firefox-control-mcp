import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { WRITES_PERSISTENTLY } from '../support/annotations.js'
import { defineTool } from '../support/define-tool.js'
import { withBidi } from '../support/connection.js'

/**
 * Automation markers (navigator.webdriver). GPC moved to firefox-marionette-mcp.
 */
let hideFlagsScriptId = ''

export function registerAutomation(server: McpServer): void {
  defineTool(
    server,
    'browser_hide_automation_flags',
    {
      title: 'Hide automation markers from pages',
      description:
        'Make pages stop seeing the automation marker: registers a BiDi preload script that reports ' +
        'navigator.webdriver as false in every new document. MEASURED: with a plain WebDriver-driven session ' +
        'navigator.webdriver is true, which is exactly what anti-bot checks look for; after this preload it reads ' +
        'false. It is a document-level patch, not a promise of undetectability — other signals (missing plugins, ' +
        'synthetic event timing, CDP-style fingerprints) can still give automation away. Pass remove:true to undo.',
      inputSchema: {
        remove: z.boolean().optional().describe('Remove the preload script again (default false = install)'),
      },
      annotations: WRITES_PERSISTENTLY,
    },
    async ({ remove }: { remove?: boolean }) =>
      await withBidi(async (client) => {
        if (remove === true) {
          // The id lives in this server process only. After a restart (or a
          // session reconnect, which also drops the preload script) there is
          // nothing to remove — saying so beats sending an empty id and
          // surfacing an obscure protocol error.
          if (hideFlagsScriptId === '') {
            return 'no automation-marker preload is installed by this server (nothing to remove)'
          }
          await client.call('script.removePreloadScript', { script: hideFlagsScriptId })
          hideFlagsScriptId = ''
          return 'automation-marker preload removed (navigator.webdriver reports its normal value again)'
        }
        const result = (await client.call('script.addPreloadScript', {
          functionDeclaration:
            '() => {' +
            ' try {' +
            '  Object.defineProperty(Navigator.prototype, "webdriver", {' +
            '    get() { return false; }, configurable: true' +
            '  });' +
            ' } catch (e) {}' +
            '}',
        })) as { script?: string }
        hideFlagsScriptId = result.script ?? ''
        return (
          'automation-marker preload installed' +
          (hideFlagsScriptId ? ' (id ' + hideFlagsScriptId + ')' : '') +
          String.fromCharCode(10) +
          'navigator.webdriver now reads false in documents loaded from now on'
        )
      }),
  )
}
