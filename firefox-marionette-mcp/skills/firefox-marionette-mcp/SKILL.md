---
name: firefox-marionette-mcp
description: 用 firefox-marionette-mcp（官方 Marionette/WebDriver 协议）控制 Firefox Developer Edition —— 41 个 marionette_* 工具的选择纪律、会话前提与踩坑记录
whenToUse: 需要用官方 Marionette/WebDriver 通道操作 Firefox（WebDriver 元素、窗口/标签、脚本、GPC、frame_exec、chrome 上下文），或 firefox-bidi-mcp 不可用/需要与 BiDi 分开的通道时
---

# firefox-marionette-mcp — 官方 Marionette 通道

> 服务：`firefox-marionette-mcp`（**41 个 `marionette_*` 工具 / 4 组**）
> 传输：Firefox Marionette（WebDriver）；与 `firefox-bidi-mcp` 独立，可同时连接同一个 Firefox。

## 前提

- Firefox 必须以 `--marionette` 启动；默认端口 2828，可用 `FIREFOX_MARIONETTE_PORT`（旧名 `DSH_BROWSER_MARIONETTE_PORT`）指定。**Firefox 163 忽略 `--marionette-port`/`MARIONETTE_PORT`**，改端口要写 profile `user.js` 的 `marionette.port`；本包 `scripts/launch-firefox.mjs --marionette --marionette-port N` 会代写。
- 同一个 Firefox 只允许一个 Marionette 会话/连接；不要和 geckodriver 或其他 Marionette 客户端同时连接。`firefox-bidi-mcp` 已不再使用 Marionette，两个 MCP 可以并行运行。
- 浏览器必须带 `--remote-debugging-port=<port>` 的启动方式不影响 Marionette；`scripts/launch-firefox.mjs` 默认同时打开 BiDi 端口。

## 工具选择

- 完整名单：[references/tools.md](references/tools.md)。BiDi 的广度工具（网络、书签、历史、存储、DevTools、工具栏等）在 `firefox-bidi-mcp`；这里只提供官方 Marionette/WebDriver 能力。
- 元素 id 是会话内句柄（`marionette_find_element` 返回 `element id: ...`），不是选择器；导航、刷新、切换标签/窗口后要重新查找。
- `marionette_execute_script` 跟随当前上下文（content/chrome），用 `return` 回传；`async: true` 时回调是最后一个参数。
- `marionette_frame_exec` 会临时切到 content、进子帧执行，再回到顶层帧和原上下文。
- `marionette_new_window` 后要 `switch_window`；`close_window` 后当前句柄可能失效，切回剩余 handle。
- `marionette_get_gpc` / `marionette_set_gpc` 自动切 chrome 再恢复上下文；其他 chrome 调用记得切回 `content`。
- GPC 与 `frame_exec` 原先是 `firefox-bidi-mcp` 的 Marionette 工具，现已迁到这里。

## 踩坑

- 帧格式 `<byteLength>:<json>`；命令 `[0, id, "Command", params]`；Firefox 163 的回复第一槽实测为 `1`，不是 `0`——解析时不要按第一槽为 0 过滤。
- 命令名用 W3C 风格：`WebDriver:ElementClick`、`WebDriver:ElementSendKeys`、`WebDriver:ElementClear`、`WebDriver:GetElementCSSValue`；旧名 `ClickElement`/`SendKeysToElement` 是 `unknown command`。
- 更多实测事实见 [references/gotchas.md](references/gotchas.md)。
