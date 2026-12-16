#!/usr/bin/env node
/**
 * Smoke test for firefox-marionette-mcp.
 *
 *   node scripts/smoke-test.mjs                 protocol only: spawn server, initialize, tools/list
 *   node scripts/smoke-test.mjs --browser [--firefox <exe>]
 *                                               also start an isolated Firefox with --marionette and
 *                                               exercise navigation, elements, scripts, windows, GPC
 *
 * Exit code 0 = all checks passed, 1 = something failed.
 */
import { spawn, execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const BIDI_PORT = Number(process.env.SMOKE_BIDI_PORT ?? 9334)
const MARIONETTE_PORT = Number(process.env.SMOKE_MARIONETTE_PORT ?? 2828)
const PROFILE = process.env.SMOKE_PROFILE ?? join(tmpdir(), 'marionette-mcp-smoke-profile')
const HTML = join(tmpdir(), 'marionette-mcp-smoke.html')
const WANT_BROWSER = process.argv.includes('--browser')
const EXPECTED_TOOLS = 41

function argValue(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : null
}
const FIREFOX = argValue('--firefox') ?? process.env.SMOKE_FIREFOX ?? null

const failures = []
function ok(label, detail = '') { console.log('ok   ' + label.padEnd(34) + ' ' + detail) }
function fail(label, detail) { failures.push(label + ': ' + detail); console.log('FAIL ' + label.padEnd(34) + ' ' + detail) }

function startServer() {
  if (!existsSync(join(root, 'dist/index.js'))) throw new Error('dist/index.js is missing — run: npm run build')
  const child = spawn(process.execPath, [join(root, 'dist/index.js')], {
    cwd: root,
    stdio: ['pipe', 'pipe', 'inherit'],
    env: { ...process.env, FIREFOX_MARIONETTE_PORT: String(MARIONETTE_PORT) },
  })
  let buffer = ''
  const pending = new Map()
  child.stdout.on('data', (chunk) => {
    buffer += String(chunk)
    for (;;) {
      const nl = buffer.indexOf('\n')
      if (nl < 0) break
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (line === '') continue
      let msg
      try { msg = JSON.parse(line) } catch { continue }
      if (typeof msg.id === 'number' && pending.has(msg.id)) {
        const { resolve, reject, timer } = pending.get(msg.id)
        pending.delete(msg.id)
        clearTimeout(timer)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    }
  })
  let nextId = 1
  function request(method, params = {}, timeoutMs = 60000) {
    const id = nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timed out')) }, timeoutMs)
      pending.set(id, { resolve, reject, timer })
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
  }
  function notify(method, params = {}) { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n') }
  function stop() { try { child.stdin.end() } catch {}; setTimeout(() => { try { child.kill() } catch {} }, 1500) }
  return { request, notify, stop }
}

function waitForPort(port, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const attempt = () => {
      const socket = connect(port, '127.0.0.1')
      socket.once('connect', () => { socket.destroy(); resolve() })
      socket.once('error', () => {
        socket.destroy()
        if (Date.now() - started > timeoutMs) reject(new Error('timeout waiting for Marionette on port ' + String(port)))
        else setTimeout(attempt, 300)
      })
    }
    attempt()
  })
}

function textOf(result) {
  return (result?.content ?? []).map((item) => (item.type === 'text' ? item.text : '')).join('\n')
}

async function main() {
  let browserStarted = false
  let server = null
  try {
    if (WANT_BROWSER) {
      mkdirSync(PROFILE, { recursive: true })
      try { rmSync(join(PROFILE, 'parent.lock'), { force: true }) } catch {}
      writeFileSync(
        HTML,
        '<!doctype html><meta charset=utf-8><title>Marionette Smoke Test</title>' +
          '<input id="name" value=""><button id="go" onclick="document.getElementById(\'out\').textContent=\'clicked 1\'">Go</button>' +
          '<div id="out">idle</div><iframe id="frame" srcdoc="<p id=inner>inside frame</p>"></iframe>' +
          '<script>window.__answer = 42;</script>',
        'utf8',
      )
      console.log('starting Firefox (BiDi port ' + String(BIDI_PORT) + ', Marionette port ' + String(MARIONETTE_PORT) + ', profile ' + PROFILE + ')…')
      const launchArgs = [
        join(root, 'scripts/launch-firefox.mjs'),
        '--profile', PROFILE,
        '--port', String(BIDI_PORT),
        '--marionette',
        '--marionette-port', String(MARIONETTE_PORT),
        '--headless',
      ]
      if (FIREFOX !== null) launchArgs.push('--firefox', FIREFOX)
      execFileSync(process.execPath, launchArgs, { cwd: root, stdio: 'ignore', timeout: 60000 })
      browserStarted = true
      await waitForPort(MARIONETTE_PORT)
      await new Promise((resolve) => setTimeout(resolve, 800))
    }

    server = startServer()
    const init = await server.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'smoke-test', version: '0' },
    })
    ok('initialize', init?.serverInfo?.name ?? '')
    server.notify('notifications/initialized')
    const list = await server.request('tools/list', {})
    const names = (list?.tools ?? []).map((tool) => tool.name)
    if (names.length === EXPECTED_TOOLS) ok('tools/list', String(names.length) + ' tools')
    else fail('tools/list', 'expected ' + String(EXPECTED_TOOLS) + ', got ' + String(names.length))

    async function call(name, args = {}, timeoutMs = 60000) {
      const result = await server.request('tools/call', { name, arguments: args }, timeoutMs)
      const body = textOf(result)
      if (result?.isError) throw new Error(name + ': ' + body.slice(0, 300))
      return body
    }
    async function expectContains(label, body, needle) {
      if (String(body).includes(needle)) ok(label, needle.slice(0, 60))
      else fail(label, 'missing ' + JSON.stringify(needle) + ': ' + String(body).slice(0, 180))
    }

    if (!WANT_BROWSER) {
      console.log('   (tool calls skipped — pass --browser to run them against a real Firefox)')
    } else {
      try {
        const status = await call('marionette_status')
        await expectContains('marionette_status', status, 'browserVersion')
        await call('marionette_set_context', { context: 'content' })
        const nav = await call('marionette_navigate', { url: 'file://' + HTML })
        await expectContains('marionette_navigate', nav, 'marionette-mcp-smoke.html')
        await expectContains('marionette_get_title', await call('marionette_get_title'), 'Marionette Smoke Test')
        await expectContains('marionette_get_page_source', await call('marionette_get_page_source'), 'Marionette Smoke Test')

        const found = await call('marionette_find_element', { using: 'css selector', value: '#name' })
        const inputId = (found.match(/element id: (\S+)/) ?? [])[1]
        if (!inputId) throw new Error('find_element returned no id: ' + found)
        ok('marionette_find_element', 'css selector #name')
        await call('marionette_send_keys', { id: inputId, text: 'dsh' })
        await expectContains('marionette_send_keys', await call('marionette_get_element_property', { id: inputId, name: 'value' }), 'dsh')
        await call('marionette_clear_element', { id: inputId })
        const clearedValue = await call('marionette_get_element_property', { id: inputId, name: 'value' })
        if (clearedValue === '') ok('marionette_clear_element', 'value is empty')
        else fail('marionette_clear_element', 'expected empty value, got: ' + JSON.stringify(clearedValue).slice(0, 120))

        const goId = ((await call('marionette_find_element', { using: 'css selector', value: '#go' })).match(/element id: (\S+)/) ?? [])[1]
        if (!goId) throw new Error('button not found')
        await call('marionette_click_element', { id: goId })
        const outId = ((await call('marionette_find_element', { using: 'css selector', value: '#out' })).match(/element id: (\S+)/) ?? [])[1]
        if (!outId) throw new Error('output not found')
        await expectContains('marionette_get_element_text', await call('marionette_get_element_text', { id: outId }), 'clicked 1')
        await expectContains('marionette_get_element_tag', await call('marionette_get_element_tag', { id: outId }), 'div')
        await expectContains('marionette_get_element_rect', await call('marionette_get_element_rect', { id: outId }), 'width')
        await expectContains('marionette_is_element_enabled', await call('marionette_is_element_enabled', { id: goId }), 'true')
        await expectContains('marionette_find_elements', await call('marionette_find_elements', { using: 'css selector', value: 'iframe' }), 'count: 1')
        await expectContains('marionette_get_element_attribute', await call('marionette_get_element_attribute', { id: goId, name: 'id' }), 'go')
        await expectContains('marionette_get_element_css', await call('marionette_get_element_css', { id: outId, propertyName: 'display' }), 'block')
        await expectContains('marionette_get_active_element', await call('marionette_get_active_element'), 'element id:')

        await expectContains('marionette_execute_script', await call('marionette_execute_script', { script: 'return window.__answer', args: [] }), '42')
        await expectContains('marionette_execute_async_script', await call('marionette_execute_script', { script: 'const done = arguments[arguments.length - 1]; setTimeout(() => done("async-ok"), 100)', async: true }), 'async-ok')
        await expectContains('marionette_frame_exec', await call('marionette_frame_exec', { script: 'return document.getElementById("inner").textContent', frameIndex: 0 }), 'inside frame')
        await call('marionette_switch_frame', { index: 0 })
        await expectContains('marionette_switch_frame', await call('marionette_execute_script', { script: 'return document.getElementById("inner").textContent', args: [] }), 'inside frame')
        await call('marionette_switch_frame', { index: null })
        await expectContains('marionette_is_element_displayed', await call('marionette_is_element_displayed', { id: outId }), 'true')
        await expectContains('marionette_is_element_selected', await call('marionette_is_element_selected', { id: outId }), 'false')

        const shot = await call('marionette_screenshot', { full: false })
        if (shot.startsWith('data:image/png;base64,') && shot.length > 1000) ok('marionette_screenshot', shot.length + ' chars')
        else fail('marionette_screenshot', 'unexpected result: ' + shot.slice(0, 120))

        await expectContains('marionette_get_timeouts', await call('marionette_get_timeouts'), 'implicit')
        await expectContains('marionette_get_window_rect', await call('marionette_get_window_rect'), 'width')
        const listed = await call('marionette_list_windows')
        const handles = JSON.parse(listed)
        const originalHandle = handles.current
        if (typeof originalHandle === 'string' && handles.handles.includes(originalHandle)) ok('marionette_list_windows', String(handles.handles.length) + ' handle(s)')
        else fail('marionette_list_windows', listed.slice(0, 180))
        const opened = await call('marionette_new_window', { type: 'tab', focus: true })
        const newHandle = JSON.parse(opened).handle
        ok('marionette_new_window', newHandle ?? '(no handle)')
        await call('marionette_switch_window', { handle: originalHandle })
        await call('marionette_switch_window', { handle: newHandle })
        const closed = await call('marionette_close_window')
        await expectContains('marionette_close_window', closed, 'closed')
        await call('marionette_switch_window', { handle: originalHandle })

        await call('marionette_set_context', { context: 'chrome' })
        await expectContains('marionette_execute_script (chrome)', await call('marionette_execute_script', { script: 'return Services.appinfo.version', args: [] }), '.')
        await call('marionette_set_context', { context: 'content' })
        await expectContains('marionette_get_gpc', await call('marionette_get_gpc'), 'global privacy control:')
        await call('marionette_set_gpc', { gpc: true })
        await expectContains('marionette_set_gpc', await call('marionette_get_gpc'), 'true')
        await call('marionette_set_gpc', { gpc: false })
        await call('marionette_refresh')
        await expectContains('marionette_refresh', await call('marionette_get_title'), 'Marionette Smoke Test')
        await call('marionette_navigate', { url: 'about:blank' })
        await call('marionette_back')
        await expectContains('marionette_back', await call('marionette_get_title'), 'Marionette Smoke Test')
        await call('marionette_forward')
        await call('marionette_navigate', { url: 'file://' + HTML })
        await call('marionette_set_window_rect', { width: 1000, height: 700 })
        await expectContains('marionette_set_window_rect', await call('marionette_get_window_rect'), '1000')
        await expectContains('marionette_reconnect', await call('marionette_reconnect'), 'reconnected')
        await expectContains('marionette_status after reconnect', await call('marionette_status'), 'context')
      } catch (error) {
        fail('browser tool calls', error instanceof Error ? error.message : String(error))
      }
    }
  } catch (error) {
    fail('smoke', error instanceof Error ? error.message : String(error))
  } finally {
    if (server !== null) server.stop()
    await new Promise((resolve) => setTimeout(resolve, 1600))
    if (browserStarted) {
      try {
        execFileSync(process.execPath, [join(root, 'scripts/launch-firefox.mjs'), '--stop', '--port', String(BIDI_PORT)], { cwd: root, stdio: 'ignore', timeout: 30000 })
      } catch (error) {
        console.error('warning: could not stop Firefox: ' + (error instanceof Error ? error.message : String(error)))
      }
      try { rmSync(join(PROFILE, 'parent.lock'), { force: true }) } catch {}
      try { rmSync(HTML, { force: true }) } catch {}
      try { rmSync(PROFILE, { recursive: true, force: true }) } catch {}
    }
  }
  if (failures.length > 0) {
    console.error('\n' + String(failures.length) + ' check(s) failed:')
    for (const failure of failures) console.error('  - ' + failure)
    process.exit(1)
  }
  console.log('\nall checks passed')
}

await main()
