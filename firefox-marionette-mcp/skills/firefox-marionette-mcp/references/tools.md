# 41 个 marionette_* 工具速查

> 按域分组。下表名字省略 `marionette_` 前缀，实际调用要带。
> ⚠️ 本文件由 `scripts/gen-tools-doc.mjs` 从 `src/tools/*.ts` 生成 —— 改工具请改源码后重跑，⛔ 别手改这里。

## 会话、导航与脚本（16）

- `status` — Connect to the Firefox Marionette server (default 127.0.0.1:2828) if needed, start a…
- `reconnect` — Drop the current socket/session (best-effort DeleteSession) and open a fresh Marionette session
- `get_context` — Return the current Marionette context (content or chrome)
- `set_context` — Switch Marionette between the page context (content) and the browser-chrome context (chrome)
- `navigate` — Navigate the current tab to a URL (http/https/file/data/about) and wait for page load
- `get_url` — Return the current document URL
- `get_title` — Return document.title of the current page
- `get_page_source` — Return the serialized HTML source of the current page
- `refresh` — Reload the current page
- `back` — Navigate the current tab back one history entry
- `forward` — Navigate the current tab forward one history entry
- `execute_script` — Execute JavaScript in the current context (content or chrome)
- `frame_exec` — Run a script inside a child frame (default frameIndex 0) using WebDriver:SwitchToFrame +…
- `screenshot` — Capture a PNG screenshot of the current tab (full=true for the full page)
- `set_timeouts` — Set implicit element lookup, page load and script timeouts (milliseconds)
- `get_timeouts` — Return the current implicit, pageLoad and script timeouts in milliseconds

## 元素操作（15）

- `find_element` — Find one element in the current document and return its WebDriver element id
- `find_elements` — Find all matching elements in the current document and return their WebDriver element ids
- `click_element` — Click an element by its WebDriver element id
- `send_keys` — Send keys/text to an element by its WebDriver element id
- `clear_element` — Clear the contents of an input, textarea or contenteditable element
- `get_element_text` — Return the rendered text of an element
- `get_element_attribute` — Return the HTML attribute value of an element, or null when absent
- `get_element_property` — Return a JavaScript property from an element (e.g
- `get_element_css` — Return the computed CSS value of a property for an element
- `get_element_rect` — Return the element bounding rectangle {x, y, width, height} in CSS pixels
- `get_element_tag` — Return the lower-case tag name of an element
- `is_element_displayed` — Return whether an element is rendered/visible
- `is_element_enabled` — Return whether an element is enabled
- `is_element_selected` — Return whether a checkbox, radio button or option element is selected
- `get_active_element` — Return the WebDriver element id of the currently focused element

## 标签页与框架（8）

- `list_windows` — Return the current WebDriver window handle and all tab handles known to Marionette
- `get_window_handle` — Return the current tab/window handle
- `switch_window` — Switch the current browsing context to the given handle (see marionette_list_windows)
- `new_window` — Open a new tab (type=tab, default) or window (type=window) and return its handle
- `close_window` — Close the current tab/window and return the remaining tab handles
- `get_window_rect` — Return the current window position and size {x, y, width, height}
- `set_window_rect` — Set the current window position and/or size (CSS pixels)
- `switch_frame` — Switch into the top-level document (index omitted/null) or a child frame by index

## 隐私（GPC）（2）

- `get_gpc` — Read whether Firefox sends the Global Privacy Control signal (Sec-GPC header)
- `set_gpc` — Enable or disable Global Privacy Control (Sec-GPC: 1)

---

**合计 41 个 · 分 4 组**
