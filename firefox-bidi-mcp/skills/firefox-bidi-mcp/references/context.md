# 用 context 参数锁定目标标签页

> 从 SKILL.md §1.5 拆出。需要后台操作、不抢用户前台时读这份。

## 用 `context` 参数锁定目标标签页（2026-10-31 已升级工具）

**背景**：升级前 `browser_navigate` / `browser_evaluate` / `browser_click` / `browser_type` 的
`inputSchema` **没有** tab/context 参数，只作用于**当前活动标签页**；把窗口 id / tab id 传进去会被忽略，
动作落到用户前台标签页（实测把用户的 DSH GUI 导航到了 Z-Library）。

**2026-10-31 起**：以下页面工具已增加可选 **`context`** 参数
（browsing context id，来自 `browser_list_tabs`），`withPage`/`withBidi` 会优先用它而不是活动页：

`browser_navigate` · `browser_evaluate` · `browser_click` · `browser_type` ·
`browser_page_info` · `browser_screenshot` · `browser_scroll` · `browser_hover` · `browser_press_key`

⭐ **指定 `context` 时不需要 `activate_tab`，也不会抢前台**——BiDi 直接对目标 context 执行命令。
⚠️ **源码改了 dist 后必须重启 MCP 才生效**；重启不要 `Stop-Process -Force`（见 §1.2）。

**后台操作流程**（不抢用户前台）：

1. `browser_new_window { url: <目标页> }` 或 `browser_new_tab { url }` 拿到新标签的 **context id**；
2. 之后页面动作都传 `context: <该 id>`：
   `navigate { url, context }` · `evaluate { expression, context }` ·
   `click { selector, context }` · `type { selector, text, context }` ·
   `page_info { context }` · `screenshot { context }` · `scroll { deltaY, context }` ·
   `hover { selector, context }` · `press_key { key, context }`；
3. 用 `browser_list_tabs` 校验目标标签的 URL（只读，不切前台）；
4. 收工 `close_tab` / `close_window`。

### 支持情况（2026-11-08 校正）

**支持 `context`**：`navigate` · `evaluate` · `click` · `type` · `page_info` · `screenshot` ·
`scroll` · `hover` · `press_key`；以及 2026-10-31 补齐的 9 个：
`upload_file` · `pdf` · `set_viewport` · `picture_in_picture` · `find_login_form` ·
`fill_login` · `drag` · `key_hold` · **`mouse_action`**（源码：`src/tools/input-ext.ts` 的
`context` 参数 → `input.performActions({ context })`）。

> 旧版本文档曾写「mouse_action 等仍作用于活动标签页」——**已过时**。2026-11-08 实测：
> 在非活动标签（background tab）里注入计数器，`browser_mouse_action({x,y,context})` 命中
> （计数 0→1），`browser_click({selector,context})` 也命中（1→2）。

### ⚠️ 输入按 context 走，**副作用按活动窗口走**

这是边界，不是 bug：`context` 只决定**输入事件派发给哪个页面**；页面自己触发的
`window.open` / `window.print()` / 下载 / 新标签，落点由**浏览器的窗口规则**决定——
通常落在**当前活动窗口**并使新标签抢焦点。

所以：

| 动作 | 结果 |
|---|---|
| 点一个普通按钮 | ✅ 只在目标 context 生效 |
| 点「打印」「导出」「下载」这类触发 `window.open` 的按钮 | ⚠️ 新页面会开在**用户的窗口**并抢焦点 |
| 用户正在用浏览器时 | ⛔ 不要代点会开新窗口/下载/打印的按钮；报告用户手动点，或走接口 |

⛔ **不要**把窗口 id（clientWindow）当 tab context 传；两者不同，先用 `browser_list_tabs` 拿 context id。
