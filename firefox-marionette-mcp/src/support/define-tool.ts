import type { McpServer } from '@modelcontextprotocol/server'
import type { ZodRawShape } from 'zod'
import { failure, text } from './output.js'

export interface ToolResult {
  body: string
  kind?: 'text' | 'png' | 'pdf'
}

/** Register one tool; handler returns text or binary `{ body, kind }`, errors become tool errors. */
export function defineTool<S extends ZodRawShape>(
  server: McpServer,
  name: string,
  options: {
    title: string
    description: string
    inputSchema: S
    annotations: Record<string, unknown>
  },
  handler: (args: Record<string, unknown>) => Promise<string | ToolResult> | string | ToolResult,
): void {
  server.registerTool(
    name as never,
    options as never,
    (async (args: Record<string, unknown>) => {
      try {
        const result = await handler(args ?? {})
        if (typeof result === 'string') return text(result)
        return text(result.body, result.kind ?? 'text')
      } catch (error) {
        return failure(error)
      }
    }) as never,
  )
}
