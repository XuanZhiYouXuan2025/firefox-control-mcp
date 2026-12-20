# firefox-bidi-mcp

通过 **WebDriver BiDi** 控制真实 Firefox 的 MCP server —— **187 个 `browser_*` 工具**，
覆盖页面、标签页、窗口、网络、存储、书签历史、扩展、DevTools、设置、翻译、证书等 **21 个域**。

> 本包是 [firefox-control-mcp](../README.md) 仓库的一部分；同仓库的 [firefox-marionette-mcp](../firefox-marionette-mcp/README.md) 提供官方 Marionette 通道（41 个 `marionette_*` 工具；原 BiDi 包里的 GPC 与 `frame_exec` 已迁移过去）。

操作纪律见 [skills/firefox-bidi-mcp/SKILL.md](./skills/firefox-bidi-mcp/SKILL.md)。

## 在 firefox-control-mcp 中的位置


## 前置条件

- Node.js ≥ 20
- Firefox Developer Edition（或任何支持 BiDi 的版本）
- 需要 chrome 层时，Firefox 必须以 `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` 启动

## 快速开始

```bash
npm run build
npm run smoke        # 协议层自检（不需要浏览器）

# 起一个独立测试档案（⛔ 不碰主力档案）
node scripts/launch-firefox.mjs --profile <测试档案目录> --port 9222

npm run smoke:browser        # 17 个域的真实调用（脚本自己起停浏览器）
npm run smoke:browser -- --writes   # 再加 activate_tab 的 chrome 回退测试
```

Linux 上 `launch-firefox.mjs` 优先探测 `/opt/firefox-developer-edition/firefox`；其他位置用 `--firefox <exe>`，冒烟用 `SMOKE_FIREFOX=<exe>` 或 `npm run smoke:browser -- --firefox <exe>`。

## 接入 MCP 客户端

```json
{
  "mcpServers": {
    "firefox-bidi": {
      "command": "node",
      "args": ["<仓库路径>/firefox-bidi-mcp/dist/index.js"],
      "env": { "DSH_BROWSER_BIDI_PORT": "9222" }
    }
  }
}
```

环境变量全表见 [docs/dsh-integration.md](./docs/dsh-integration.md)。

## 架构一句话

```
src/index.ts        import + new McpServer + 21 个 registerXxx(server)
src/tools/*.ts      21 个域模块，每个工具一行 defineTool(...)
src/support/*.ts    connection / output / define-tool / port / strings / keys / png / dom / extension-page
src/bidi/           BiDi 协议客户端（Marionette 客户端在 firefox-marionette-mcp）
```

新增工具：在对应域文件里 `defineTool(server, 'browser_xxx', {...}, async (args) => ...)`，
返回字符串；二进制结果返回 `{ body, kind: 'png' | 'pdf' }`。⛔ 不要手写 `try/catch + text()`。

## 工具清单

[skills/firefox-bidi-mcp/references/tools.md](./skills/firefox-bidi-mcp/references/tools.md)
（由 `npm run gen-docs` 从源码生成，⛔ 别手改）

## 文档

| 文件 | 内容 |
|---|---|
| [docs/dsh-integration.md](./docs/dsh-integration.md) | DSH 集成：技能安装、用户实例保护、Cua 配合、本地验证 |
| [docs/gotchas.md](./docs/gotchas.md) | 踩坑与实测记录（Firefox 内部 API、工具实现、重构与依赖） |
| [skills/firefox-bidi-mcp/SKILL.md](./skills/firefox-bidi-mcp/SKILL.md) | 操作纪律（Agent 执行任务时读） |

## 许可

MIT + NO CLAUDE License（MITNC-1.0，SPDX：`LicenseRef-MITNC-1.0`），见仓库根 [LICENSE](../LICENSE)：对所有非排除方给予 MIT 式许可（允许商业使用），明确排除 Anthropic, PBC 及其关联方、代表其行事的人员/承包商/代理、其爬虫、训练/评估/蒸馏等管线、产品与内部研究模型，并保留文本与数据挖掘权利（含 EU DSM Directive Art. 4(3)）。此前已发布的 `v0.1.0` 与 `v0.2.0` 版本仍按其原有 MIT License 授权。
