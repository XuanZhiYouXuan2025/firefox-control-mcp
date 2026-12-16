import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/server'
import { READ_ONLY, WRITES } from '../support/annotations.js'
import { defineTool } from '../support/define-tool.js'
import { format, str } from '../support/strings.js'
import { call, elementIdOf, unwrapValue } from '../marionette/client.js'

const USING = z.enum(['css selector', 'link text', 'partial link text', 'tag name', 'xpath', 'id', 'name', 'class name'])

/** Classic WebDriver element tools over Marionette. */
export function registerElements(server: McpServer): void {
  defineTool(
    server,
    'marionette_find_element',
    {
      title: 'Find the first matching element',
      description: 'Find one element in the current document and return its WebDriver element id.',
      inputSchema: { using: USING.describe('Locator strategy'), value: z.string().describe('Locator value') },
      annotations: READ_ONLY,
    },
    async ({ using, value }: { using: string; value: string }) => {
      const result = await call('WebDriver:FindElement', { using, value: str(value, 'value') })
      return 'element id: ' + elementIdOf(result)
    },
  )

  defineTool(
    server,
    'marionette_find_elements',
    {
      title: 'Find all matching elements',
      description: 'Find all matching elements in the current document and return their WebDriver element ids.',
      inputSchema: { using: USING.describe('Locator strategy'), value: z.string().describe('Locator value') },
      annotations: READ_ONLY,
    },
    async ({ using, value }: { using: string; value: string }) => {
      const result = await call('WebDriver:FindElements', { using, value: str(value, 'value') })
      const raw = unwrapValue(await Promise.resolve(result))
      const list = Array.isArray(raw) ? raw : []
      return 'count: ' + String(list.length) + String.fromCharCode(10) + format(list.map((item) => elementIdOf(item)))
    },
  )

  defineTool(
    server,
    'marionette_click_element',
    {
      title: 'Click an element',
      description: 'Click an element by its WebDriver element id.',
      inputSchema: { id: z.string().describe('Element id from marionette_find_element') },
      annotations: WRITES,
    },
    async ({ id }: { id: string }) => {
      await call('WebDriver:ElementClick', { id: str(id, 'id') })
      return 'clicked ' + id
    },
  )

  defineTool(
    server,
    'marionette_send_keys',
    {
      title: 'Type into an element',
      description: 'Send keys/text to an element by its WebDriver element id.',
      inputSchema: { id: z.string().describe('Element id'), text: z.string().describe('Text to type') },
      annotations: WRITES,
    },
    async ({ id, text }: { id: string; text: string }) => {
      const body = str(text, 'text')
      await call('WebDriver:ElementSendKeys', { id: str(id, 'id'), text: body, value: body })
      return 'sent ' + String(body.length) + ' character(s)'
    },
  )

  defineTool(
    server,
    'marionette_clear_element',
    {
      title: 'Clear an editable element',
      description: 'Clear the contents of an input, textarea or contenteditable element.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: WRITES,
    },
    async ({ id }: { id: string }) => {
      await call('WebDriver:ElementClear', { id: str(id, 'id') })
      return 'cleared ' + id
    },
  )

  defineTool(
    server,
    'marionette_get_element_text',
    {
      title: 'Get element text',
      description: 'Return the rendered text of an element.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: READ_ONLY,
    },
    async ({ id }: { id: string }) => format(unwrapValue(await call('WebDriver:GetElementText', { id: str(id, 'id') }))),
  )

  defineTool(
    server,
    'marionette_get_element_attribute',
    {
      title: 'Get element attribute',
      description: 'Return the HTML attribute value of an element, or null when absent.',
      inputSchema: { id: z.string().describe('Element id'), name: z.string().describe('Attribute name') },
      annotations: READ_ONLY,
    },
    async ({ id, name }: { id: string; name: string }) =>
      format(unwrapValue(await call('WebDriver:GetElementAttribute', { id: str(id, 'id'), name: str(name, 'name') }))),
  )

  defineTool(
    server,
    'marionette_get_element_property',
    {
      title: 'Get DOM element property',
      description: 'Return a JavaScript property from an element (e.g. value, checked, disabled).',
      inputSchema: { id: z.string().describe('Element id'), name: z.string().describe('Property name') },
      annotations: READ_ONLY,
    },
    async ({ id, name }: { id: string; name: string }) =>
      format(unwrapValue(await call('WebDriver:GetElementProperty', { id: str(id, 'id'), name: str(name, 'name') }))),
  )

  defineTool(
    server,
    'marionette_get_element_css',
    {
      title: 'Get computed CSS value',
      description: 'Return the computed CSS value of a property for an element.',
      inputSchema: { id: z.string().describe('Element id'), propertyName: z.string().describe('CSS property name') },
      annotations: READ_ONLY,
    },
    async ({ id, propertyName }: { id: string; propertyName: string }) =>
      format(unwrapValue(await call('WebDriver:GetElementCSSValue', { id: str(id, 'id'), propertyName: str(propertyName, 'propertyName') }))),
  )

  defineTool(
    server,
    'marionette_get_element_rect',
    {
      title: 'Get element bounding rectangle',
      description: 'Return the element bounding rectangle {x, y, width, height} in CSS pixels.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: READ_ONLY,
    },
    async ({ id }: { id: string }) => format(unwrapValue(await call('WebDriver:GetElementRect', { id: str(id, 'id') }))),
  )

  defineTool(
    server,
    'marionette_get_element_tag',
    {
      title: 'Get element tag name',
      description: 'Return the lower-case tag name of an element.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: READ_ONLY,
    },
    async ({ id }: { id: string }) => format(unwrapValue(await call('WebDriver:GetElementTagName', { id: str(id, 'id') }))),
  )

  defineTool(
    server,
    'marionette_is_element_displayed',
    {
      title: 'Is element displayed?',
      description: 'Return whether an element is rendered/visible.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: READ_ONLY,
    },
    async ({ id }: { id: string }) => String(unwrapValue(await call('WebDriver:IsElementDisplayed', { id: str(id, 'id') }))),
  )

  defineTool(
    server,
    'marionette_is_element_enabled',
    {
      title: 'Is element enabled?',
      description: 'Return whether an element is enabled.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: READ_ONLY,
    },
    async ({ id }: { id: string }) => String(unwrapValue(await call('WebDriver:IsElementEnabled', { id: str(id, 'id') }))),
  )

  defineTool(
    server,
    'marionette_is_element_selected',
    {
      title: 'Is element selected?',
      description: 'Return whether a checkbox, radio button or option element is selected.',
      inputSchema: { id: z.string().describe('Element id') },
      annotations: READ_ONLY,
    },
    async ({ id }: { id: string }) => String(unwrapValue(await call('WebDriver:IsElementSelected', { id: str(id, 'id') }))),
  )

  defineTool(
    server,
    'marionette_get_active_element',
    {
      title: 'Get the active element',
      description: 'Return the WebDriver element id of the currently focused element.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => 'element id: ' + elementIdOf(await call('WebDriver:GetActiveElement')),
  )
}
