# Nova · AI 数字员工工作台

一个由**真实大模型**驱动的 AI 数字员工团队应用。前端负责交互，轻量 Node 后端安全代理大模型调用并持久化对话历史。零第三方依赖（仅用 Node.js 内置模块），开箱即用。

## 功能

- **真实 AI 对话**：5 位数字员工围绕「分析产品 → 拟定文案 → 出图」电商内容工作流协同，各有独立人设，由大模型实时生成回复：
  - **产品经理**：产品定位、目标人群、卖点提炼、竞品分析
  - **电商设计师**：主图 / 详情页 / 活动海报视觉方案与出图提示词
  - **UI 设计师**：界面布局、配色字体、交互规范与界面出图提示词
  - **电商广告法专家**：极限词与违规表述排查、合规改写
  - **AI 专家**：提示词工程、AI 工作流设计与高质量出图提示词
- **多轮上下文**：每次对话携带该员工的历史消息，能记住之前说了什么。
- **历史持久化**：对话保存在服务端本地 `data/history.json`，刷新页面或重启服务后依然存在。
- **按员工隔离**：每位员工拥有独立的对话线程，互不干扰。
- **安全**：API Key 只存在服务端环境变量，绝不下发到浏览器；`.env` 与 `data/` 已被 Git 忽略。
- **团队 / 对话中心 / 数据洞察**：完整的工作台界面，支持查看与清空对话历史。

## 快速开始

### 1. 配置大模型

复制配置模板并填写：

```bash
cp .env.example .env
```

编辑 `.env`，填入你的大模型接口信息（支持任意 OpenAI 兼容接口）：

```env
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=sk-你的真实密钥
LLM_MODEL=gpt-4o-mini
PORT=3000
```

常见服务商示例：
- DeepSeek：`LLM_BASE_URL=https://api.deepseek.com/v1`，`LLM_MODEL=deepseek-chat`
- 通义千问：`LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1`，`LLM_MODEL=qwen-plus`
- Kimi：`LLM_BASE_URL=https://api.moonshot.cn/v1`，`LLM_MODEL=moonshot-v1-8k`

### 2. 启动服务

需要 Node.js 20+（用于 `--env-file` 自动加载 `.env`）：

```bash
node --env-file=.env server.js
```

浏览器打开 <http://localhost:3000>。

### 3. 使用

在「员工团队」或「对话中心」点击任意数字员工 → 打开对话浮窗 → 输入消息回车发送。右上角 `⌫` 可清空当前员工的对话历史。

## 技术栈

- 前端：原生 HTML / CSS / JavaScript（零依赖）
- 后端：Node.js 内置 `http` / `fs` / `path`（零第三方依赖）
- 大模型：OpenAI 兼容 Chat Completions API
- 存储：本地 JSON 文件（原子写入）

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/config` | 模型是否已配置（不暴露密钥） |
| GET | `/api/history?staff=id` | 读取某员工对话历史 |
| POST | `/api/chat` | `{ staffId, message }` → 调用大模型并持久化 |
| DELETE | `/api/history?staff=id` | 清空某员工历史 |

## 安全说明

- `.env`（含密钥）与 `data/`（含对话）均已加入 `.gitignore`，不会被提交。
- 历史最多保留每位员工最近 40 条消息，避免无限增长。
- 对话内容仅保存在你本机；请勿在演示环境输入敏感信息。
