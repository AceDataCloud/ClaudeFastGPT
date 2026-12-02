# Ace Data Cloud Claude Messages 工作流

在 FastGPT 中使用 Ace Data Cloud 应用密钥，计算 Claude 输入 token，或确认后发送一次文本消息。选择应用已获准使用的 Claude 模型，输入提示词和可选系统指令；发送消息时设置输出 token 上限并确认本次请求可使用 Credits。节点返回文本、请求和实际模型、状态、token 用量与 trace ID。`length` 表示输出达到上限。

调用均无状态、非流式；首版不支持附件、函数工具和多轮历史。超时后先检查原请求，避免重复扣费。

[英文使用指南](README.md) · [API 规范](https://docs.acedata.cloud/openapi/claude.json) · [隐私说明](PRIVACY.md)
