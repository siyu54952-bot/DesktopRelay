# DesktopRelay

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Windows 上的 Codex 与 DeepSeek Harness 桌面协作工具。每台电脑单独安装，绑定一个本地业务项目和一个 Codex 验收会话。业务项目可以与工具分盘存放，无需将源码搬进这个目录。

**工作流程**　Codex 准备工单 → DeepSeek 桌面可见执行 → 本地完工事件通知原 Codex 会话 → Codex 对照代码和测试独立验收 → 按授权继续、返工或停下。没有定时任务、后台模型、网络监听端口、跨机同步或自动发布。

## 第二台电脑快速开始

1. 安装 Git for Windows。本仓库已公开，可直接克隆。在本机可写的 NTFS 目录内打开 PowerShell，执行以下命令。目录已有 DesktopRelay 仓库时直接按下方更新步骤操作。

   ```powershell
   git clone https://github.com/siyu54952-bot/DesktopRelay.git
   Set-Location -LiteralPath .\DesktopRelay
   .\Start.cmd
   ```

2. 在 **Codex 桌面版** 把刚克隆的 DesktopRelay 文件夹作为独立本地项目打开，新建验收会话。若桌面外运行时找不到 Codex，请在 Codex 会话内重做自检。无需另装 Python、npm 包或第三方插件。
3. 把下面这段发给 Codex，替换业务项目目录。首次只绑定和验证环境。

> 请阅读当前目录 AGENTS.md 和 README.md，运行 DesktopRelay 自检，绑定 D:\Work\我的项目，打开专用 DeepSeek Harness 可见窗口。保持事件驱动，不启动后台开发，不定时轮询，先不要发真实模型请求。

4. 专用窗口首次启动可能出现引导页。用这台机器获准的账号或模型配置完成初始化，在界面里添加或选择与绑定路径相同的工作区。原有 DeepSeek 窗口可能属于其他项目。保持正确的窗口和 Codex 会话可用。不要将密钥发给 Codex。
5. 允许消耗一次模型调用时，向同一个 Codex 会话发送下面的联调要求。

> 请走 DesktopRelay 可见派单流程，只发一单最小回执测试。让 DeepSeek 只回复 DESKTOP_OK，不调用工具、不改文件。确认桌面收到后结束本轮，等完工事件唤醒本会话，核对回复并验收，然后停止。

确认原 Codex 会话收到**新的回执轮次**且测试已验收，再告诉 Codex 实际任务、费用范围和需人工确认的节点。例如，可以这样安排日常工作。

> 现在按 DesktopRelay 流程推进这个项目。开发交给 DeepSeek，在可见桌面执行。请按我指定的计划逐项独立验收，通过后下发下一项，不通过给出复现并返工。最多两轮返工，到发布或需要专业签认时停下。禁止定时轮询。

## 工作边界

- 当前用 Codex 的 computer-use 能力完成界面核对和发送。必须有可交互桌面、可用的桌面控制工具及用户授权。只有桌面事件监听器会在发送后继续等待。界面受限时可手动把工单文件的完整正文粘贴到对应窗口一次，回执流程不变。请勿重发。
- `open` 启动官方 DeepSeek Harness 可见窗口。独立配置及会话位于 `.local`。使用自己默认启动的另一个窗口，或选错项目目录，可能收不到事件。程序不会读取或复制其他客户端的 API 密钥。
- 本机工具使用 Windows 文件变更通知、Node.js 内置 Zstandard 和 Codex 的 `queue --thread`。只匹配工作区、工单标识和实际轮次。识别的是本地 v4 压缩会话事件，客户端变更格式可能需要适配。回执只含元数据，验收需查看实际交付物。模型在界面里的输入和工具输出仍按所选服务商的规则处理。
- 保持电脑开机、桌面可交互、Codex 会话可用。睡眠、退出、更新或网络中断会影响投递。没有常驻系统服务。若电脑重启，在原验收会话恢复监听。
- 费用由用户选用的客户端与模型决定。每轮任务可能含多次请求。暂停下一单不会中断当前模型工作。

## 手动排障及命令

在 Codex 验收会话的工具目录执行。令 `ID` 为 status 给出的完整工单编号。下表的示例目录只作演示。

| 命令 | 行为 |
| --- | --- |
| `.\relay.cmd doctor` | 检查 Node、桌面程序、Codex 定向消息支持。无模型请求 |
| `.\relay.cmd test` | 离线合成测试，不启动任何模型 |
| `.\relay.cmd bind "D:\Work\示例"` | 绑定当前会话与本机项目。禁止手填会话 ID |
| `.\relay.cmd open` | 打开可见窗口，首次需选择业务目录 |
| `.\relay.cmd prepare T01 .local\next.md` | 备单并启动文件事件监听，输出 message.md 路径。仅备单不会调用模型 |
| `.\relay.cmd status` | 一次性显示绑定、工单和通知状态 |
| `.\relay.cmd arm` | 监听器退出时恢复原单，启动时补读已有记录，不重发给模型 |
| `.\relay.cmd review ID pass "测试名称及证据路径"` | 记录技术通过。未收件或错误会话无法通过 |
| `.\relay.cmd review ID rework "复现、预期及证据"` | 记录返工。下一次 prepare 关联原单 |
| `.\relay.cmd review ID stop "停止原因"` | 关闭未投递的工单，或收到终态后停止 |
| `.\relay.cmd pause` 和 `.\relay.cmd resume` | 暂停后续派单和经用户批准恢复 |

切换项目只在没有在途工单时进行，绑定命令追加 `--switch`。原负责人交接后由新会话绑定同一目录并追加 `--takeover`。需要并行的独立项目时，使用不同的解压目录和各自的验收会话。禁止两台机器同时修改同一份未协调的工作副本。

**投递异常**　`delivered` 表示 DeepSeek 轮次结束并有回复。`queued` 表示 Codex 队列接受通知，仍需核对新一轮实际接收。`unknown` 时先查 `.local/jobs/ID/` 和原会话，手动要求原会话按编号验收，不要再次发给 DeepSeek。遇到授权弹窗、格式不兼容或外部依赖缺失，先记录缺口，避免反复扣费。

**安装路径**　优先使用 DeepSeek Harness 附带的 Node 24，亦可使用支持 Zstandard 的独立 Node。非默认安装可在启动 Codex 前设置 `RELAY_DSH`、`RELAY_NODE`、`RELAY_CODEX` 指向这台机器上可信的 DeepSeek Harness.exe、node.exe、codex.exe。无需管理员权限。命令行版本须支持 queue。桌面版 Codex 可能只在会话内提供可执行路径。

## 同步更新

在没有在途任务时，到 **DesktopRelay 仓库根目录**执行以下命令。先用 `status` 确认任务状态，再检查 Git 工作区。若有本地源码改动，先保存改动并处理好分支差异。

```powershell
.\relay.cmd status
git status -sb
git pull --ff-only origin main
.\relay.cmd doctor
.\relay.cmd test
```

如果 Git 提示分支已分叉，请先核对本地提交和远端差异，保留双方改动。更新只涉及协作工具的受跟踪文件。每台设备的绑定、模型配置、窗口数据和工单保存在本地 `.local/`，不要复制、强制加入 Git 或提交。业务项目按自己的仓库单独同步。

## 参与贡献

欢迎通过 Issue 报告问题、提出建议，或提交 Pull Request。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。提交前请运行 `\relay.cmd test`（或 `node test.cjs`）确认离线测试通过，并确保没有提交 `.local/` 下的本机数据或任何密钥。

## 许可证

本项目基于 [MIT License](LICENSE) 开源，Copyright (c) 2026 siyu54952-bot。

## 实现选择

复用 [OpenAI Codex](https://github.com/openai/codex) 的本机队列、[DeepSeek Harness Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md) 的桌面配置和已在 Windows 验证的文件事件方式。未加入需额外授权的控制插件。[DSH Desktop MCP Bridge](https://github.com/Cryocell77/deepseek-harness-desktop-mcp-bridge) 对应版本为实验性方案，未实现 Windows 传输。此工具独立维护，不包含上述产品的程序、账号或源码。
