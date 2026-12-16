# firefox-marionette-mcp 实测踩坑与事实（Firefox Developer Edition 163.0b4，2026-12-16）

- **协议**：TCP `127.0.0.1:2828`（默认）。连上后 Firefox 先发 greeting 对象 `{"applicationType":"gecko","marionetteProtocol":3}`；随后命令包 `[0, id, "Command:Name", {params}]`，长度前缀是 UTF-8 字节数。
- **回复形状**：Firefox 163 的回复是 `[1, id, error, result]`——第一槽实测为 `1`（不是 `0`），按第一槽为 `0` 过滤会导致命令全部超时。`error` 非 null 时是错误字符串或对象；成功结果在 index 3。
- **端口**：Firefox 163 忽略命令行 `--marionette-port` 和 `MARIONETTE_PORT`；把 `user_pref("marionette.port", N);` 写入 profile `user.js` 后才生效（实测 2829 可监听）。本仓库 `scripts/launch-firefox.mjs --marionette --marionette-port N` 会自动写入并保留原有 user.js 内容。
- **会话排他**：一个 Firefox 同时只接受一个 Marionette 会话/连接。本 MCP 首次工具调用时连接并发送 `WebDriver:NewSession`，退出时 best-effort `WebDriver:DeleteSession` 再关 socket；`marionette_reconnect` 可强制重建。
- **已验证命令（Firefox 163）**：`WebDriver:NewSession`/`DeleteSession`、`Marionette:GetContext`/`SetContext`、`WebDriver:Navigate`/`GetCurrentURL`/`GetTitle`/`GetPageSource`/`Refresh`/`Back`/`Forward`、`WebDriver:FindElement`/`FindElements`、`ElementClick`/`ElementSendKeys`（同时传 `text` 和 `value` 兼容）/`ElementClear`、`GetElementText`/`GetElementAttribute`/`GetElementProperty`/`GetElementRect`/`GetElementTagName`/`GetElementCSSValue`、`IsElementDisplayed`/`IsElementEnabled`/`IsElementSelected`、`GetActiveElement`、`ExecuteScript`/`ExecuteAsyncScript`、`SwitchToFrame`、`TakeScreenshot`（base64 PNG，支持 `{full:bool}`）、`GetWindowHandles`/`GetWindowHandle`/`SwitchToWindow`/`NewWindow`/`CloseWindow`/`GetWindowRect`/`SetWindowRect`、`SetTimeouts`/`GetTimeouts`、`GPC:GetGlobalPrivacyControl`/`GPC:SetGlobalPrivacyControl`。
- **返回形状不统一**：`FindElement` → `{value:{"element-6066-11e4-a52e-4f735466cecf":id}}`；`FindElements` → 裸数组；`GetWindowHandles` → 裸数组；`CloseWindow` → 剩余句柄数组；`GetElementRect`/`NewWindow`/`GetTimeouts` → 裸对象；其余多为 `{value:...}`。客户端 `unwrapValue` 按是否有 `value` 属性拆分。
- **上下文**：GPC 需要 chrome 上下文，本包自动切换并在结束后恢复原上下文；`GetChromeWindowHandles` 在 Firefox 163 是 `unknown command`，标签/窗口句柄用 `GetWindowHandles`。
- **截图**：工具返回 `data:image/png;base64,...`；超过输出上限时由输出层写入临时文件并返回路径（默认 1,000,000 字符，可用 `FIREFOX_MARIONETTE_MAX_OUTPUT_CHARS` 调整）。
- **发送按键**：`marionette_send_keys` 实测同时传 `text` 与 `value` 成功（只给 `text` 的兼容性未单独验证）。
- **浏览器冒烟**：`SMOKE_BIDI_PORT=9352 SMOKE_MARIONETTE_PORT=2829 npm run smoke:browser` 覆盖状态、上下文、导航、元素、脚本/异步/frame、截图、窗口、GPC、重连；2026-12-16 在 Firefox 163.0b4 headless、独立档案中全部通过，测试实例与临时档案已清理。
