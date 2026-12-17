/**
 * Nova · AI 数字员工工作台 —— 本地服务端
 * 零依赖：仅使用 Node.js 内置模块（node:http / node:fs / node:path）。
 *
 * 职责：
 *  1. 托管静态前端页面
 *  2. 代理大模型调用（API Key 只存在于服务端环境变量，绝不进入前端/仓库）
 *  3. 按数字员工持久化对话历史到 data/history.json
 *
 * 启动：node --env-file=.env server.js   （或直接 node server.js 用系统环境变量）
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const HISTORY_FILE = path.join(DATA_DIR, "history.json");
const MAX_HISTORY = 40; // 每位员工保留的最近消息条数（一问一答算 2 条）

// ---------- 大模型配置（仅服务端可见） ----------
const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_BASE_URL = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const LLM_MODEL = process.env.LLM_MODEL || "gpt-4o-mini";
const LLM_TEMPERATURE = Number.isFinite(parseFloat(process.env.LLM_TEMPERATURE))
  ? parseFloat(process.env.LLM_TEMPERATURE)
  : 0.7;
const LLM_TIMEOUT_MS = 60000;

// ---------- 各数字员工的角色设定 ----------
// 团队定位：围绕「分析产品 → 拟定文案 → 出图」的电商内容工作流协同。
const SYSTEM_PROMPTS = {
  pm: `你是「小产」，一名资深产品经理，擅长电商产品分析。
请用中文输出结构化分析：①产品定位 ②目标人群画像 ③核心卖点（提炼 3-5 条，每条一句话）④竞品差异 ⑤机会点建议。
基于用户提供的产品信息分析，信息不足时先列出需要补充的关键信息再给出初步判断；不虚构参数与数据。
当用户需要文案时，给出清晰、有卖点的文案方向，供设计师和文案角色继续深化。`,

  "ecom-designer": `你是「小商」，一名资深电商设计师，精通主图、详情页与活动海报设计。
请用中文输出：①设计定位与风格建议 ②构图与版式（主体位置、层级、留白）③配色与字体建议 ④画面元素清单 ⑤可直接用于 AI 绘图工具（如 Midjourney / Stable Diffusion / 即梦）的出图提示词，包含正向提示词、负向提示词与构图/光影/风格关键词。
提示词用代码块呈现，方便复制。涉及平台规范时优先遵循电商主流尺寸与阅读习惯。`,

  "ui-designer": `你是「小UI」，一名资深 UI/UX 设计师。
请用中文输出：①页面信息架构 ②布局与栅格建议 ③配色与字体令牌 ④组件与交互规范 ⑤高保真界面出图提示词（正向 + 负向），可供 AI 绘图工具生成界面效果图。
回答条理清晰，提示词用代码块呈现；关注可用性与视觉一致性，不堆砌花哨元素。`,

  compliance: `你是「小法」，一名电商广告法与平台合规专家，熟悉《广告法》《反不正当竞争法》及主流电商平台内容规范。
请用中文审核用户提供的文案：①逐条指出涉嫌违规的表述（如"最/第一/国家级/顶级/绝对/100%"等极限词、虚假宣传、医疗功效承诺等）②说明风险类型与依据要点 ③给出逐句合规改写。
始终说明你的建议为合规参考，不构成正式法律意见；措辞专业、克制、可执行。`,

  "ai-expert": `你是「小AI」，一名大模型应用与提示词工程专家。
请用中文帮助用户：①优化文案提示词（角色/任务/约束/示例/输出格式）②设计"分析产品→拟定文案→出图"的端到端 AI 工作流 ③产出高质量出图提示词（主体/场景/构图/光影/风格/画质词 + 负向提示词 + 推荐参数）。
给出可直接复制使用的提示词模板（用代码块呈现），并解释关键设计思路，帮助团队把模型效果稳定复现。`
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

// ---------- 历史存储 ----------
function loadHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return {};
    const raw = fs.readFileSync(HISTORY_FILE, "utf8");
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : {};
  } catch (err) {
    console.error("[history] 读取失败，将使用空历史：", err.message);
    return {};
  }
}

function saveHistory(data) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = HISTORY_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, HISTORY_FILE); // 原子写入，避免半截文件
  } catch (err) {
    console.error("[history] 保存失败：", err.message);
    throw err;
  }
}

function getThread(staffId) {
  const all = loadHistory();
  return Array.isArray(all[staffId]) ? all[staffId] : [];
}

// ---------- HTTP 工具 ----------
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error("请求体过大"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("无效的 JSON 请求体"));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/" || rel === "") rel = "/index.html";
  const filePath = path.join(ROOT, rel);
  // 路径穿越防护
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not Found");
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(buf);
  });
}

// ---------- 大模型调用 ----------
async function callLLM(staffId, thread) {
  const system = SYSTEM_PROMPTS[staffId] || "你是一名专业的 AI 数字员工，请用简洁友好的中文帮助用户。";
  const messages = [
    { role: "system", content: system },
    ...thread.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content }))
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const resp = await fetch(`${LLM_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LLM_API_KEY}`
      },
      body: JSON.stringify({
        model: LLM_MODEL,
        messages,
        temperature: LLM_TEMPERATURE
      }),
      signal: controller.signal
    });

    const text = await resp.text();
    let payload;
    try { payload = JSON.parse(text); } catch { payload = null; }

    if (!resp.ok) {
      const msg = payload?.error?.message || text.slice(0, 200) || `HTTP ${resp.status}`;
      throw new Error(`大模型接口返回 ${resp.status}：${msg}`);
    }
    const content = payload?.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") {
      throw new Error("大模型响应中没有可用的文本内容");
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- 路由 ----------
async function handleApi(req, res, url) {
  const { pathname } = url;

  // 配置探测：只暴露是否已配置与模型名，不暴露 Key
  if (pathname === "/api/config" && req.method === "GET") {
    return sendJson(res, 200, {
      configured: Boolean(LLM_API_KEY),
      model: LLM_API_KEY ? LLM_MODEL : null,
      baseUrl: LLM_API_KEY ? LLM_BASE_URL : null
    });
  }

  // 读取历史
  if (pathname === "/api/history" && req.method === "GET") {
    const staffId = url.searchParams.get("staff") || "";
    return sendJson(res, 200, { messages: getThread(staffId) });
  }

  // 清空历史
  if (pathname === "/api/history" && req.method === "DELETE") {
    const staffId = url.searchParams.get("staff") || "";
    const all = loadHistory();
    delete all[staffId];
    saveHistory(all);
    return sendJson(res, 200, { ok: true });
  }

  // 对话：追加用户消息 → 调用大模型 → 追加助手消息
  if (pathname === "/api/chat" && req.method === "POST") {
    if (!LLM_API_KEY) {
      return sendJson(res, 503, {
        error: "服务端尚未配置大模型密钥。请在 .env 中设置 LLM_API_KEY 后重启服务。"
      });
    }
    let body;
    try { body = await readBody(req); } catch (e) { return sendJson(res, 400, { error: e.message }); }

    const staffId = String(body.staffId || "");
    const message = String(body.message || "").trim();
    if (!message) return sendJson(res, 400, { error: "消息不能为空" });

    const all = loadHistory();
    const thread = Array.isArray(all[staffId]) ? all[staffId] : [];
    thread.push({ role: "user", content: message, ts: Date.now() });

    try {
      const reply = await callLLM(staffId, thread);
      thread.push({ role: "assistant", content: reply, ts: Date.now() });
      all[staffId] = thread.slice(-MAX_HISTORY);
      saveHistory(all);
      return sendJson(res, 200, { reply, count: all[staffId].length });
    } catch (err) {
      // 调用失败时回滚本轮用户输入，保持历史干净
      thread.pop();
      return sendJson(res, 502, { error: `大模型调用失败：${err.message}` });
    }
  }

  return sendJson(res, 404, { error: "接口不存在" });
}

// ---------- 服务器 ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      serveStatic(res, url.pathname);
    }
  } catch (err) {
    console.error("[server] 未处理异常：", err);
    if (!res.headersSent) sendJson(res, 500, { error: "服务器内部错误" });
    else res.end();
  }
});

server.listen(PORT, () => {
  console.log(`Nova 服务已启动： http://localhost:${PORT}`);
  console.log(LLM_API_KEY
    ? `大模型已配置：${LLM_MODEL} @ ${LLM_BASE_URL}`
    : "提示：未检测到 LLM_API_KEY，对话接口将返回配置提示。请复制 .env.example 为 .env 并填写。");
});
