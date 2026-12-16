import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { READ_ONLY, WRITES } from '../support/annotations.js'
import { defineTool } from '../support/define-tool.js'
import { format, str } from '../support/strings.js'
import { call, getClient, marionettePort, reconnect, unwrapValue } from '../marionette/client.js'

/** Core Marionette session, navigation, script, screenshot and timeout tools. */
export function registerCore(server: McpServer): void {
  defineTool(
    server,
    'marionette_status',
    {
      title: 'Marionette session status',
      description:
        'Connect to the Firefox Marionette server (default 127.0.0.1:2828) if needed, start a WebDriver session, ' +
        'and report the protocol version, Firefox version/build id, session id and current context.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      const client = await getClient()
      const context = String(unwrapValue(await call('Marionette:GetContext')))
      const caps = client.session?.capabilities ?? {}
      return format({
        port: marionettePort(),
        protocol: client.greeting?.marionetteProtocol ?? null,
        browserVersion: caps.browserVersion ?? null,
        buildID: caps['moz:buildID'] ?? null,
        platformName: caps.platformName ?? null,
        processID: caps['moz:processID'] ?? null,
        sessionId: client.session?.sessionId ?? null,
        context,
      })
    },
  )

  defineTool(
    server,
    'marionette_reconnect',
    {
      title: 'Reconnect Marionette session',
      description:
        'Drop the current socket/session (best-effort DeleteSession) and open a fresh Marionette session. ' +
        'Use after Firefox restarted or after another client took the session.',
      inputSchema: {},
      annotations: WRITES,
    },
    async () => {
      const client = await reconnect()
      return 'reconnected Marionette session on port ' + String(marionettePort()) + ' (session ' + (client.session?.sessionId ?? 'unknown') + ')'
    },
  )

  defineTool(
    server,
    'marionette_get_context',
    {
      title: 'Get Marionette context',
      description: 'Return the current Marionette context (content or chrome).',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => String(unwrapValue(await call('Marionette:GetContext'))),
  )

  defineTool(
    server,
    'marionette_set_context',
    {
      title: 'Set Marionette context',
      description:
        'Switch Marionette between the page context (content) and the browser-chrome context (chrome). ' +
        'Chrome context can read browser internals (Services, gBrowser, prefs); remember to switch back when done.',
      inputSchema: { context: z.enum(['content', 'chrome']).describe('content: web pages; chrome: browser UI/internals') },
      annotations: WRITES,
    },
    async ({ context }: { context: 'content' | 'chrome' }) => {
      await call('Marionette:SetContext', { value: context })
      return 'context: ' + context
    },
  )

  defineTool(
    server,
    'marionette_navigate',
    {
      title: 'Navigate to a URL',
      description: 'Navigate the current tab to a URL (http/https/file/data/about) and wait for page load.',
      inputSchema: { url: z.string().describe('Destination URL') },
      annotations: WRITES,
    },
    async ({ url }: { url: string }) => {
      const target = str(url, 'url')
      await call('WebDriver:Navigate', { url: target }, 120000)
      const current = String(unwrapValue(await call('WebDriver:GetCurrentURL')))
      return 'navigated to ' + current
    },
  )

  defineTool(
    server,
    'marionette_get_url',
    {
      title: 'Get current URL',
      description: 'Return the current document URL.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => String(unwrapValue(await call('WebDriver:GetCurrentURL'))),
  )

  defineTool(
    server,
    'marionette_get_title',
    {
      title: 'Get page title',
      description: 'Return document.title of the current page.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => String(unwrapValue(await call('WebDriver:GetTitle'))),
  )

  defineTool(
    server,
    'marionette_get_page_source',
    {
      title: 'Get page source',
      description: 'Return the serialized HTML source of the current page.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => String(unwrapValue(await call('WebDriver:GetPageSource'))),
  )

  defineTool(
    server,
    'marionette_refresh',
    {
      title: 'Reload the page',
      description: 'Reload the current page.',
      inputSchema: {},
      annotations: WRITES,
    },
    async () => {
      await call('WebDriver:Refresh', {}, 120000)
      return 'refreshed'
    },
  )

  defineTool(
    server,
    'marionette_back',
    {
      title: 'Go back in history',
      description: 'Navigate the current tab back one history entry.',
      inputSchema: {},
      annotations: WRITES,
    },
    async () => {
      await call('WebDriver:Back', {}, 120000)
      return 'went back'
    },
  )

  defineTool(
    server,
    'marionette_forward',
    {
      title: 'Go forward in history',
      description: 'Navigate the current tab forward one history entry.',
      inputSchema: {},
      annotations: WRITES,
    },
    async () => {
      await call('WebDriver:Forward', {}, 120000)
      return 'went forward'
    },
  )

  defineTool(
    server,
    'marionette_execute_script',
    {
      title: 'Execute JavaScript',
      description:
        'Execute JavaScript in the current context (content or chrome). Use return to return a value; args are ' +
        'available as arguments[0..]. In chrome context, Services/Cc/Ci/ChromeUtils are available. ' +
        'With async=true the script runs in ExecuteAsyncScript mode and receives a callback as its last argument.',
      inputSchema: {
        script: z.string().describe('JavaScript function body'),
        args: z.array(z.unknown()).optional().describe('Arguments exposed as arguments[0..]'),
        async: z.boolean().optional().describe('Use ExecuteAsyncScript (callback is the last argument)'),
        newSandbox: z.boolean().optional().describe('Run in a fresh sandbox'),
        sandbox: z.string().optional().describe('Named sandbox'),
      },
      annotations: WRITES,
    },
    async ({ script, args, async: isAsync, newSandbox, sandbox }: { script: string; args?: unknown[]; async?: boolean; newSandbox?: boolean; sandbox?: string }) => {
      const body = str(script, 'script')
      const params: Record<string, unknown> = { script: body, args: args ?? [] }
      if (newSandbox !== undefined) params.newSandbox = newSandbox
      if (sandbox !== undefined) params.sandbox = sandbox
      const command = isAsync === true ? 'WebDriver:ExecuteAsyncScript' : 'WebDriver:ExecuteScript'
      const result = unwrapValue(await call(command, params, 120000))
      return format(result)
    },
  )

  defineTool(
    server,
    'marionette_frame_exec',
    {
      title: 'Execute JS inside an iframe',
      description:
        'Run a script inside a child frame (default frameIndex 0) using WebDriver:SwitchToFrame + ExecuteScript, ' +
        'then switch back to the top-level frame. Runs in the content context; use return to return a value.',
      inputSchema: {
        script: z.string().describe('JavaScript function body'),
        args: z.array(z.unknown()).optional().describe('Arguments exposed as arguments[0..]'),
        frameIndex: z.number().int().min(0).optional().describe('Child frame index (default 0)'),
      },
      annotations: WRITES,
    },
    async ({ script, args, frameIndex }: { script: string; args?: unknown[]; frameIndex?: number }) => {
      const body = str(script, 'script')
      const index = frameIndex ?? 0
      const previous = String(unwrapValue(await call('Marionette:GetContext')))
      if (previous !== 'content') await call('Marionette:SetContext', { value: 'content' })
      try {
        await call('WebDriver:SwitchToFrame', { id: index })
        try {
          const result = unwrapValue(await call('WebDriver:ExecuteScript', { script: body, args: args ?? [] }, 120000))
          return format(result)
        } finally {
          try { await call('WebDriver:SwitchToFrame', { id: null }) } catch { /* best-effort restore */ }
        }
      } finally {
        if (previous !== 'content') {
          try { await call('Marionette:SetContext', { value: previous }) } catch { /* keep the original failure */ }
        }
      }
    },
  )

  defineTool(
    server,
    'marionette_screenshot',
    {
      title: 'Take a screenshot',
      description: 'Capture a PNG screenshot of the current tab (full=true for the full page). Not available for chrome-scope pages.',
      inputSchema: { full: z.boolean().optional().describe('Capture the full page (default false)') },
      annotations: READ_ONLY,
    },
    async ({ full }: { full?: boolean }) => {
      const result = unwrapValue(await call('WebDriver:TakeScreenshot', { full: full === true }))
      if (typeof result !== 'string' || result.length === 0) throw new Error('screenshot returned no data')
      return { body: 'data:image/png;base64,' + result, kind: 'png' as const }
    },
  )

  defineTool(
    server,
    'marionette_set_timeouts',
    {
      title: 'Set WebDriver timeouts',
      description: 'Set implicit element lookup, page load and script timeouts (milliseconds). Omitted fields stay unchanged.',
      inputSchema: {
        implicit: z.number().int().min(0).optional().describe('Implicit wait in ms'),
        pageLoad: z.number().int().min(0).optional().describe('Page load timeout in ms'),
        script: z.number().int().min(0).optional().describe('Script timeout in ms'),
      },
      annotations: WRITES,
    },
    async ({ implicit, pageLoad, script }: { implicit?: number; pageLoad?: number; script?: number }) => {
      const params: Record<string, unknown> = {}
      if (implicit !== undefined) params.implicit = implicit
      if (pageLoad !== undefined) params.pageLoad = pageLoad
      if (script !== undefined) params.script = script
      if (Object.keys(params).length === 0) throw new Error('give at least one of implicit/pageLoad/script')
      await call('WebDriver:SetTimeouts', params)
      return 'timeouts updated'
    },
  )

  defineTool(
    server,
    'marionette_get_timeouts',
    {
      title: 'Get WebDriver timeouts',
      description: 'Return the current implicit, pageLoad and script timeouts in milliseconds.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => format(unwrapValue(await call('WebDriver:GetTimeouts'))),
  )
}
