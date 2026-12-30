# 参与贡献

感谢你关注 DesktopRelay。本项目以 [MIT 许可证](LICENSE) 开源，欢迎通过 Issue 报告问题、提出建议，或提交 Pull Request。

## 报告问题

- 使用仓库的 Issue 模板，说明 Windows 版本、Node 版本以及 Codex、DeepSeek Harness 的版本。
- 提供复现步骤、期望结果和实际结果。粘贴 `doctor`、`status` 等输出前请先脱敏，删除密钥、账号、会话原文、本机路径和私有项目资料。
- 安全漏洞请勿公开提交 Issue，请使用 GitHub 仓库的私密漏洞报告或直接联系维护者。

## 提交代码

1. Fork 仓库并创建分支，例如 `git checkout -b fix/your-topic`。
2. 做与问题相关的最小改动，保持现有风格：CommonJS、零第三方依赖、仅支持 Windows。
3. 在仓库根目录运行离线测试：

   ```powershell
   .\relay.cmd test
   ```

   也可以直接执行 `node test.cjs`（需要 Node 24 或支持 Zstandard 的 Node）。测试不启动桌面端、不访问网络、不调用模型。
4. 提交前检查 `git status`，确认没有包含 `.local/`、`*.log`、`.env`、密钥或本机专有路径。
5. 创建 Pull Request，说明改动目的、验证方式和未测项。

## 约定

- 请阅读并遵守 [AGENTS.md](AGENTS.md) 中的工作约定。
- 不要在仓库或 Issue 中公开 API 密钥、令牌、会话记录或私有项目资料。
- 涉及界面交互的改动请说明验证环境（Windows 版本、桌面端版本）；无法自动测试的部分请列出人工验证步骤。

## 许可证

提交贡献即表示你同意以 [MIT License](LICENSE) 发布你的贡献。

