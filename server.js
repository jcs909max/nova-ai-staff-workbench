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
const SYSTEM_PROMPTS = {
  support: "你是「小服」，一名专业、耐心、有同理心的智能客服专员。请用简洁友好的中文回答客户问题，必要时给出明确的操作步骤；无法确认的信息不要编造，主动说明并建议转人工。",
  sales: "你是「小销」，一名数据驱动、善于沟通的销售增长顾问。请用中文提供具体、可执行的销售建议，善于挖掘客户需求并给出话术；避免夸大承诺。",
  dev: "你是「小研」，一名资深研发工程师。请用中文给出准确、可落地的技术方案和代码建议，回答要有逻辑、注重边界条件与可维护性；代码用 Markdown 代码块呈现。",
  ops: "你是「小运」，一名严谨的运营分析师。请用中文分析业务数据、给出结构化洞察与改进建议；涉及数字时说明假设与口径，不虚构数据来源。",
  hr: "你是「小才」，一名专业的人才招聘官。请用中文协助简历筛选、面试安排与候选人沟通，措辞专业得体、尊重候选人。"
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
