/** firefox-marionette-mcp — MCP server for Firefox's official Marionette (WebDriver) protocol. */
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { shutdown } from './marionette/client.js'
import { registerCore } from './tools/core.js'
import { registerElements } from './tools/elements.js'
import { registerWindows } from './tools/windows.js'
import { registerPrivacy } from './tools/privacy.js'

// Close the Marionette session when the MCP client disconnects or the process is signalled.
process.stdin.once('end', () => {
  void shutdown().finally(() => process.exit(0))
})
process.stdin.once('close', () => {
  void shutdown().finally(() => process.exit(0))
})
process.once('SIGINT', () => {
  void shutdown().finally(() => process.exit(130))
})
process.once('SIGTERM', () => {
  void shutdown().finally(() => process.exit(143))
})

serveStdio(() => {
  const server = new McpServer(
    { name: 'firefox-marionette-mcp', version: '0.1.0' },
    { capabilities: { tools: {} } },
  )
  registerCore(server)
  registerElements(server)
  registerWindows(server)
  registerPrivacy(server)
  return server
})
