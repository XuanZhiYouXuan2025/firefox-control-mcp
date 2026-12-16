import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { READ_ONLY, WRITES } from '../support/annotations.js'
import { defineTool } from '../support/define-tool.js'
import { format, str } from '../support/strings.js'
import { call, unwrapValue } from '../marionette/client.js'

/** Tabs/windows and frame switching over Marionette. */
export function registerWindows(server: McpServer): void {
  defineTool(
    server,
    'marionette_list_windows',
    {
      title: 'List tab/window handles',
      description: 'Return the current WebDriver window handle and all tab handles known to Marionette.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      const handles = unwrapValue<string[]>(await call('WebDriver:GetWindowHandles'))
      const current = unwrapValue<string>(await call('WebDriver:GetWindowHandle'))
      return format({ current, handles: Array.isArray(handles) ? handles : [] })
    },
  )

  defineTool(
    server,
    'marionette_get_window_handle',
    {
      title: 'Get current window handle',
      description: 'Return the current tab/window handle.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => String(unwrapValue(await call('WebDriver:GetWindowHandle'))),
  )

  defineTool(
    server,
    'marionette_switch_window',
    {
      title: 'Switch to a tab/window',
      description: 'Switch the current browsing context to the given handle (see marionette_list_windows).',
      inputSchema: {
        handle: z.string().describe('Window/tab handle'),
        focus: z.boolean().optional().describe('Focus the window (default true)'),
      },
      annotations: WRITES,
    },
    async ({ handle, focus }: { handle: string; focus?: boolean }) => {
      await call('WebDriver:SwitchToWindow', { handle: str(handle, 'handle'), focus: focus ?? true })
      return 'switched to ' + handle
    },
  )

  defineTool(
    server,
    'marionette_new_window',
    {
      title: 'Open a new tab/window',
      description: 'Open a new tab (type=tab, default) or window (type=window) and return its handle.',
      inputSchema: {
        type: z.enum(['tab', 'window']).optional().describe('tab (default) or window'),
        focus: z.boolean().optional().describe('Focus the new window (default true)'),
      },
      annotations: WRITES,
    },
    async ({ type, focus }: { type?: 'tab' | 'window'; focus?: boolean }) =>
      format(unwrapValue(await call('WebDriver:NewWindow', { type: type ?? 'tab', focus: focus ?? true }))),
  )

  defineTool(
    server,
    'marionette_close_window',
    {
      title: 'Close the current tab/window',
      description: 'Close the current tab/window and return the remaining tab handles. Switch to another handle if needed.',
      inputSchema: {},
      annotations: WRITES,
    },
    async () => {
      const remaining = unwrapValue<string[]>(await call('WebDriver:CloseWindow'))
      return format({ closed: true, remaining: Array.isArray(remaining) ? remaining : [] })
    },
  )

  defineTool(
    server,
    'marionette_get_window_rect',
    {
      title: 'Get window rectangle',
      description: 'Return the current window position and size {x, y, width, height}.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => format(unwrapValue(await call('WebDriver:GetWindowRect'))),
  )

  defineTool(
    server,
    'marionette_set_window_rect',
    {
      title: 'Set window position/size',
      description: 'Set the current window position and/or size (CSS pixels). Omitted fields stay unchanged.',
      inputSchema: {
        x: z.number().optional().describe('Left position'),
        y: z.number().optional().describe('Top position'),
        width: z.number().int().min(100).optional().describe('Window outer width'),
        height: z.number().int().min(100).optional().describe('Window outer height'),
      },
      annotations: WRITES,
    },
    async ({ x, y, width, height }: { x?: number; y?: number; width?: number; height?: number }) => {
      const params: Record<string, unknown> = {}
      if (x !== undefined) params.x = x
      if (y !== undefined) params.y = y
      if (width !== undefined) params.width = width
      if (height !== undefined) params.height = height
      if (Object.keys(params).length === 0) throw new Error('give at least one of x/y/width/height')
      return format(unwrapValue(await call('WebDriver:SetWindowRect', params)))
    },
  )

  defineTool(
    server,
    'marionette_switch_frame',
    {
      title: 'Switch frame context',
      description: 'Switch into the top-level document (index omitted/null) or a child frame by index.',
      inputSchema: { index: z.number().int().min(0).nullable().optional().describe('Child frame index; omit or null for top-level') },
      annotations: WRITES,
    },
    async ({ index }: { index?: number | null }) => {
      const target = index ?? null
      await call('WebDriver:SwitchToFrame', { id: target })
      return target === null ? 'switched to top-level frame' : 'switched to frame ' + String(target)
    },
  )
}
