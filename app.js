/**
 * Nova · AI 数字员工工作台
 * 交互层：通过本地服务端代理真实调用大模型，并持久化对话历史。
 */

const STAFF = [
  {
    id: "pm",
    name: "小产",
    role: "产品经理",
    char: "产",
    color: "linear-gradient(135deg,#6c8cff,#4d6bff)",
    desc: "拆解产品定位、目标人群与竞品差异，输出卖点提炼与需求方案。",
    tags: ["产品分析", "卖点提炼", "竞品"],
    load: 90,
    greeting: "你好，我是小产，你的产品经理。把产品信息发给我，我来帮你做定位分析和卖点提炼。"
  },
  {
    id: "ecom-designer",
    name: "小商",
    role: "电商设计师",
    char: "商",
    color: "linear-gradient(135deg,#ffb84d,#ff7a59)",
    desc: "设计电商主图、详情页与活动海报，输出视觉方案与出图提示词。",
    tags: ["主图", "详情页", "出图提示词"],
    load: 82,
    greeting: "你好，我是小商，电商设计师。告诉我产品和卖点，我给你主图/详情页方案和可出图提示词。"
  },
  {
    id: "ui-designer",
    name: "小UI",
    role: "UI 设计师",
    char: "UI",
    color: "linear-gradient(135deg,#a26bff,#7c4dff)",
    desc: "设计产品界面与交互，输出布局规范、视觉风格与高保真出图提示词。",
    tags: ["界面设计", "交互", "设计规范"],
    load: 68,
    greeting: "你好，我是小UI，负责界面设计。说说你要的页面或风格，我来出设计方案和出图提示词。"
  },
  {
    id: "compliance",
    name: "小法",
    role: "电商广告法专家",
    char: "法",
    color: "linear-gradient(135deg,#3ddc97,#1bb98a)",
    desc: "审核文案中的极限词与违规表述，逐条给出合规改写建议。",
    tags: ["极限词", "合规审核", "改写"],
    load: 55,
    greeting: "你好，我是小法，电商广告法专家。把文案贴给我，我帮你排查极限词并给出合规改写。"
  },
  {
    id: "ai-expert",
    name: "小AI",
    role: "AI 专家",
    char: "AI",
    color: "linear-gradient(135deg,#ff6b9d,#ff4d7d)",
    desc: "设计大模型工作流与提示词，产出高质量文案与出图提示词方案。",
    tags: ["提示词工程", "工作流", "出图"],
    load: 76,
    greeting: "你好，我是小AI，专注大模型应用。想优化文案或出图效果？我给你一套提示词和工作流。"
  }
];

const state = {
  view: "team",
  activeStaff: null,
  busy: false,
  llmReady: false
};

const $ = (sel) => document.querySelector(sel);
const content = $("#content");

/* ---------------- 渲染：团队 / 对话中心 / 洞察 ---------------- */

function renderMiniStaff() {
  $("#miniStaff").innerHTML = STAFF.map(
    (s) => `<div class="person" data-id="${s.id}"><span class="dot"></span><span>${s.name} · ${s.role}</span></div>`
  ).join("");
  document.querySelectorAll("#miniStaff .person").forEach((el) => {
    el.addEventListener("click", () => openChat(el.dataset.id));
  });
}

function renderTeam() {
  content.innerHTML = `
    <div class="section-title">数字员工 · ${STAFF.length} 位成员</div>
    <div class="grid">
      ${STAFF.map(
        (s) => `
        <div class="card">
          <div class="card-top">
            <div class="avatar" style="background:${s.color}">${s.char}</div>
            <div><strong>${s.name}</strong><span>${s.role}</span></div>
          </div>
          <p class="desc">${s.desc}</p>
          <div class="tags">${s.tags.map((t) => `<span class="tag">${t}</span>`).join("")}</div>
          <div class="card-foot">
            <div class="load">工作负载 <b>${s.load}%</b></div>
            <button class="btn-chat" data-id="${s.id}">开始对话</button>
          </div>
        </div>`
      ).join("")}
    </div>
    <p class="hint">每位数字员工由真实大模型驱动，并各自保留独立的对话历史。</p>`;

  content.querySelectorAll(".btn-chat").forEach((btn) => {
    btn.addEventListener("click", () => openChat(btn.dataset.id));
  });
}

function renderChatCenter() {
  const previews = [
    "帮我分析这款产品的定位、目标人群和核心卖点。",
    "为这款主图设计给出视觉方案和 AI 出图提示词。",
    "设计这个 App 首页的布局、配色和交互规范。",
    "审核这段文案里的极限词，并给出合规改写版本。",
    "帮我优化这段出图提示词，让画面更精致、更有质感。"
  ];
  content.innerHTML = `
    <div class="section-title">选择一个数字员工继续对话</div>
    <div class="conv-list">
      ${STAFF.map(
        (s, i) => `
        <div class="conv-row" data-id="${s.id}">
          <div class="avatar" style="background:${s.color}">${s.char}</div>
          <div class="info"><strong>${s.name} · ${s.role}</strong><p>${previews[i]}</p></div>
          <div class="time">继续 →</div>
        </div>`
      ).join("")}
    </div>`;
  content.querySelectorAll(".conv-row").forEach((el) => {
    el.addEventListener("click", () => openChat(el.dataset.id));
  });
}

function renderInsights() {
  content.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="label">在岗数字员工</div><div class="value">${STAFF.length}</div><div class="trend">全员在线</div><div class="bar"><i style="width:100%"></i></div></div>
      <div class="stat-card"><div class="label">驱动方式</div><div class="value" style="font-size:22px">真实大模型</div><div class="trend">${state.llmReady ? "已连接" : "待配置"}</div><div class="bar"><i style="width:${state.llmReady ? 96 : 20}%"></i></div></div>
      <div class="stat-card"><div class="label">对话历史</div><div class="value" style="font-size:22px">已持久化</div><div class="trend">本地安全存储</div><div class="bar"><i style="width:88%"></i></div></div>
    </div>
    <div class="section-title">员工配置</div>
    <table class="insight-table">
      <thead><tr><th>数字员工</th><th>岗位</th><th>能力标签</th><th>工作负载</th><th>状态</th></tr></thead>
      <tbody>
        ${STAFF.map(
          (s) => `<tr>
            <td>${s.char} ${s.name}</td><td>${s.role}</td><td>${s.tags.join(" / ")}</td>
            <td>${s.load}%</td><td style="color:var(--green)">在线</td>
          </tr>`
        ).join("")}
      </tbody>
    </table>`;
}

function renderView(view) {
  state.view = view;
  document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.view === view));
  const titles = {
    team: ["员工团队", "管理并调度你的 AI 数字员工"],
    chat: ["对话中心", "与数字员工的持续对话"],
    insights: ["数据洞察", "团队配置与运行状态"]
  };
  $("#pageTitle").textContent = titles[view][0];
  $("#pageSubtitle").textContent = titles[view][1];
  if (view === "team") renderTeam();
  else if (view === "chat") renderChatCenter();
  else renderInsights();
}

/* ---------------- 对话：历史加载 + 真实调用 ---------------- */

async function fetchJson(url, options) {
  const resp = await fetch(url, options);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || `请求失败（${resp.status}）`);
  return data;
}

function renderMessages(messages, greeting) {
  const body = $("#chatBody");
  if (!messages.length) {
    body.innerHTML = `<div class="msg bot">${escapeHtml(greeting)}</div>`;
    return;
  }
  body.innerHTML = messages
    .map((m) => `<div class="msg ${m.role === "user" ? "me" : "bot"}">${formatMessage(m.content)}</div>`)
    .join("");
  body.scrollTop = body.scrollHeight;
}

async function openChat(id) {
  const s = STAFF.find((x) => x.id === id);
  if (!s) return;
  state.activeStaff = s;
  $("#chatAvatar").textContent = s.char;
  $("#chatAvatar").style.background = s.color;
  $("#chatName").textContent = s.name;
  $("#chatRole").textContent = s.role + " · 在线";
  $("#chatBody").innerHTML = `<div class="msg bot">正在加载对话历史…</div>`;
  const panel = $("#chatPanel");
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  $("#chatInput").focus();

  try {
    const data = await fetchJson(`/api/history?staff=${encodeURIComponent(id)}`);
    renderMessages(data.messages || [], s.greeting);
  } catch (e) {
    $("#chatBody").innerHTML = `<div class="msg bot">${escapeHtml(s.greeting)}</div>`;
  }
}

function closeChat() {
  $("#chatPanel").classList.remove("open");
  $("#chatPanel").setAttribute("aria-hidden", "true");
}

function showTyping() {
  const body = $("#chatBody");
  body.insertAdjacentHTML("beforeend", `<div class="msg bot typing" id="typing">正在思考<span class="dots"><i></i><i></i><i></i></span></div>`);
  body.scrollTop = body.scrollHeight;
}

function hideTyping() {
  const t = $("#typing");
  if (t) t.remove();
}

async function sendMessage() {
  if (state.busy) return;
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text || !state.activeStaff) return;

  if (!state.llmReady) {
    appendNotice("尚未配置大模型：请在项目根目录创建 .env 并填写 LLM_API_KEY，然后重启服务。");
    return;
  }

  const body = $("#chatBody");
  body.insertAdjacentHTML("beforeend", `<div class="msg me">${escapeHtml(text)}</div>`);
  input.value = "";
  body.scrollTop = body.scrollHeight;

  state.busy = true;
  $("#sendBtn").disabled = true;
  showTyping();

  try {
    const data = await fetchJson("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId: state.activeStaff.id, message: text })
    });
    hideTyping();
    body.insertAdjacentHTML("beforeend", `<div class="msg bot">${formatMessage(data.reply)}</div>`);
    body.scrollTop = body.scrollHeight;
  } catch (e) {
    hideTyping();
    appendNotice(`调用失败：${e.message}`);
  } finally {
    state.busy = false;
    $("#sendBtn").disabled = false;
  }
}

async function clearHistory() {
  if (!state.activeStaff) return;
  if (!confirm(`确定清空与「${state.activeStaff.name}」的全部对话历史吗？此操作不可撤销。`)) return;
  try {
    await fetchJson(`/api/history?staff=${encodeURIComponent(state.activeStaff.id)}`, { method: "DELETE" });
    renderMessages([], state.activeStaff.greeting);
  } catch (e) {
    appendNotice(`清空失败：${e.message}`);
  }
}

function appendNotice(text) {
  const body = $("#chatBody");
  body.insertAdjacentHTML("beforeend", `<div class="msg notice">${escapeHtml(text)}</div>`);
  body.scrollTop = body.scrollHeight;
}

function formatMessage(text) {
  // 轻量 Markdown：代码块 + 行内代码 + 换行，内容先转义
  let html = escapeHtml(text);
  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.replace(/^\n/, "")}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\n/g, "<br>");
  return html;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------------- 事件绑定与初始化 ---------------- */

document.querySelectorAll(".nav-item").forEach((n) => n.addEventListener("click", () => renderView(n.dataset.view)));
$("#closeChat").addEventListener("click", closeChat);
$("#clearHistory").addEventListener("click", clearHistory);
$("#sendBtn").addEventListener("click", sendMessage);
$("#chatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendMessage(); });
$("#newTaskBtn").addEventListener("click", () => renderView("team"));

async function init() {
  renderMiniStaff();
  renderView("team");
  try {
    const cfg = await fetchJson("/api/config");
    state.llmReady = Boolean(cfg.configured);
    if (!state.llmReady) {
      // 顶部提示未配置，但界面仍可浏览
      $("#pageSubtitle").textContent = "请先配置 .env 中的 LLM_API_KEY 以启用 AI 对话";
    }
  } catch {
    state.llmReady = false;
  }
}

init();
