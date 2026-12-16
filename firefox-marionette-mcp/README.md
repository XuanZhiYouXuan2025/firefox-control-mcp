# firefox-marionette-mcp

独立 MCP 服务器：通过 **Firefox 官方 Marionette（WebDriver）协议**控制真实 Firefox（Linux/macOS/Windows）。
本仓库（`firefox-control-mcp`）包含两个独立 MCP：本包（`firefox-marionette-mcp`，**41 个 `marionette_*` 工具**）与 [`firefox-bidi-mcp`](../firefox-bidi-mcp/README.md)（187 个 `browser_*` 工具，WebDriver BiDi）。

## 快速开始

```bash
cd firefox-marionette-mcp
npm install
npm run build
npm run smoke            # protocol only: initialize + tools/list (41 tools)
npm run smoke:browser    # starts an isolated Firefox 163 with --marionette and exercises real tools
npm run gen-docs         # regenerate skills/firefox-marionette-mcp/references/tools.md
npm run check-docs
npm run check-skill
```

### 启动 Firefox

```bash
node scripts/launch-firefox.mjs --profile /tmp/marionette-profile --port 9352 --marionette --marionette-port 2828 --headless
# 停止
node scripts/launch-firefox.mjs --stop --port 9352
```

- Firefox 必须带 `--marionette`。默认 Marionette 端口 2828；可用 `--marionette-port N`（脚本会写入 profile `user.js` 的 `marionette.port`——Firefox 163 忽略命令行端口参数和 `MARIONETTE_PORT` 环境变量）或环境变量 `FIREFOX_MARIONETTE_PORT`（旧名 `DSH_BROWSER_MARIONETTE_PORT`）指定。
- 同一 Firefox 同时只允许一个 Marionette 会话/连接；不要和 geckodriver/其他 Marionette 客户端同时连接。
- 默认优先探测 Linux 的 `/opt/firefox-developer-edition/firefox`，也可用 `--firefox <exe>` 或 `SMOKE_FIREFOX` 指定。

## MCP 客户端配置（示例）

```json
{
  "mcpServers": {
    "firefox-marionette": {
      "command": "node",
      "args": ["/absolute/path/firefox-control-mcp/firefox-marionette-mcp/dist/index.js"],
      "env": { "FIREFOX_MARIONETTE_PORT": "2828" }
    }
  }
}
```

## 工具组

- 会话、导航、脚本、截图、超时（`marionette_status` / `set_context` / `navigate` / `execute_script` / `frame_exec` / `screenshot` …）
- 元素操作（`marionette_find_element(s)` / `click_element` / `send_keys` / `get_element_*` / `is_element_*` …）
- 标签页/窗口与框架（`marionette_list_windows` / `switch_window` / `new_window` / `close_window` / `switch_frame` …）
- 隐私（`marionette_get_gpc` / `marionette_set_gpc`）

完整名单见 [`skills/firefox-marionette-mcp/references/tools.md`](skills/firefox-marionette-mcp/references/tools.md)，使用纪律见 [`skills/firefox-marionette-mcp/SKILL.md`](skills/firefox-marionette-mcp/SKILL.md)，实测事实见 [`references/gotchas.md`](skills/firefox-marionette-mcp/references/gotchas.md)。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `FIREFOX_MARIONETTE_PORT` | `2828` | Marionette TCP 端口（旧名 `DSH_BROWSER_MARIONETTE_PORT` 兼容） |
| `FIREFOX_MARIONETTE_HOST` | `127.0.0.1` | Marionette 主机 |
| `FIREFOX_MARIONETTE_MAX_OUTPUT_CHARS` | `1000000` | 大输出写临时文件的阈值 |
| `FIREFOX_MARIONETTE_OUTPUT_DIR` | 系统临时目录 | 大输出落盘目录 |

## 目录

- `src/marionette/client.ts` — 无第三方依赖的 Marionette 客户端与会话管理
- `src/tools/{core,elements,windows,privacy}.ts` — 41 个 `marionette_*` 工具
- `src/support/` — `defineTool`、annotations、输出截断/落盘
- `scripts/` — `launch-firefox.mjs`、`smoke-test.mjs`、`gen-tools-doc.mjs`、`check-skill.mjs`
- `skills/firefox-marionette-mcp/` — DSH 技能与参考

本包与 `firefox-bidi-mcp` 都是独立 npm 包（独立 `package-lock.json` 与 `node_modules`），在仓库根目录可运行 `npm run build` 等汇总脚本。
