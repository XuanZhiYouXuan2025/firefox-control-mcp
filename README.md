# firefox-control-mcp

通过官方远程协议控制真实 Firefox 的 MCP 服务器集合。同一个仓库包含两个**独立**的 MCP，可单独接入，也可同时连接同一个 Firefox：

| 目录 | MCP 服务器 | 工具 | 协议 | 适用 |
|---|---|---|---|---|
| `firefox-bidi-mcp/` | `firefox-bidi-mcp` | **187 个 `browser_*` 工具 / 21 个域** | WebDriver BiDi（chrome 层经 BiDi chrome 上下文） | 页面、标签页/窗口、网络、存储、书签历史、扩展、DevTools、设置、证书等广度自动化 |
| `firefox-marionette-mcp/` | `firefox-marionette-mcp` | **41 个 `marionette_*` 工具 / 4 组** | Firefox Marionette（WebDriver） | 官方 Marionette/WebDriver 通道：元素、标签页/窗口、同步/异步脚本、子帧、GPC、content/chrome 上下文 |

两个包都是独立 npm 项目（各自的 `package.json`、`package-lock.json`、`node_modules`），不共享依赖。GPC 与 `frame_exec` 已从 BiDi 包迁到 Marionette 包；BiDi 包不再依赖 Marionette。

## 快速开始

```bash
# 首次检出后分别安装依赖（两个包各自锁定版本）
cd firefox-bidi-mcp && npm install && cd ..
cd firefox-marionette-mcp && npm install && cd ..

# 仓库根汇总脚本（不需要根 node_modules）
npm run build
npm run smoke            # 两个 MCP 的协议层自检
npm run gen-docs
npm run check-docs
npm run check-skill
```

真实浏览器冒烟（各包自行起停 Firefox，使用独立临时档案/端口；不碰主力 Firefox）：

```bash
cd firefox-bidi-mcp && npm run smoke:browser
cd firefox-marionette-mcp && npm run smoke:browser
```

## 启动 Firefox

```bash
# 同时开启 BiDi 端口与 Marionette（默认 2828）；独立测试档案
node firefox-bidi-mcp/scripts/launch-firefox.mjs --profile /tmp/ff-control-profile --port 9222 --marionette --marionette-port 2828 --headless
# 停止
node firefox-bidi-mcp/scripts/launch-firefox.mjs --stop --port 9222
```

- Linux 默认优先 `/opt/firefox-developer-edition/firefox`；可用 `--firefox <exe>` 指定。
- BiDi 的 chrome 层工具需要 `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1`（启动脚本默认设置）。
- Marionette 需要 `--marionette`；端口 `--marionette-port N` 由启动脚本写入 profile `user.js` 的 `marionette.port`（Firefox 163 忽略命令行端口参数与 `MARIONETTE_PORT` 环境变量）。
- 一个 Firefox 同一时刻只允许一个 BiDi 会话与一个 Marionette 会话/连接；不要与其他客户端争用同一协议连接。

## 接入 MCP 客户端

```json
{
  "mcpServers": {
    "firefox-bidi": {
      "command": "node",
      "args": ["/absolute/path/firefox-control-mcp/firefox-bidi-mcp/dist/index.js"],
      "env": { "DSH_BROWSER_BIDI_PORT": "9222" }
    },
    "firefox-marionette": {
      "command": "node",
      "args": ["/absolute/path/firefox-control-mcp/firefox-marionette-mcp/dist/index.js"],
      "env": { "FIREFOX_MARIONETTE_PORT": "2828" }
    }
  }
}
```

## 文档

| 文件 | 内容 |
|---|---|
| [firefox-bidi-mcp/README.md](firefox-bidi-mcp/README.md) | BiDi MCP 快速开始、环境变量、文档索引 |
| [firefox-marionette-mcp/README.md](firefox-marionette-mcp/README.md) | Marionette MCP 快速开始、环境变量、工具组 |
| [firefox-bidi-mcp/skills/firefox-bidi-mcp/SKILL.md](firefox-bidi-mcp/skills/firefox-bidi-mcp/SKILL.md) | BiDi 工具使用纪律（DSH 技能） |
| [firefox-marionette-mcp/skills/firefox-marionette-mcp/SKILL.md](firefox-marionette-mcp/skills/firefox-marionette-mcp/SKILL.md) | Marionette 工具使用纪律（DSH 技能） |

## 许可

本项目原创部分采用 **MIT + NO CLAUDE License（MITNC-1.0，SPDX：`LicenseRef-MITNC-1.0`）**，全文见 [LICENSE](LICENSE)：对所有非排除方给予 MIT 式许可（允许商业使用），明确排除 Anthropic, PBC 及其关联方、代表其行事的人员/承包商/代理、其爬虫、训练/评估/蒸馏等管线、产品与内部研究模型，并保留文本与数据挖掘权利（含 EU DSM Directive Art. 4(3)）。

子包 `firefox-bidi-mcp` 与 `firefox-marionette-mcp` 复用本仓库根 [LICENSE](LICENSE)。第三方依赖与组件保持各自原许可（见各 `package-lock.json`）。此前已发布的 `v0.1.0` 与 `v0.2.0` 版本仍按其原有 MIT License 授权，本变更不追溯既往版本。
