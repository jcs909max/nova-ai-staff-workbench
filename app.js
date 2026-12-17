/**
 * Nova · AI 数字员工工作台
 * 纯前端演示应用：员工团队、对话中心、数据洞察与模拟对话。
 */

const STAFF = [
  {
    id: "support",
    name: "小服",
    role: "智能客服专员",
    char: "客",
    color: "linear-gradient(135deg,#6c8cff,#4d6bff)",
    desc: "全天候响应客户咨询，自动解答常见问题并智能转接复杂工单。",
    tags: ["问答", "工单", "情绪识别"],
    load: 92,
    greeting: "你好，我是小服，你的智能客服专员。有什么可以帮你解答？",
    replies: [
      "已收到你的问题，我正在检索知识库并生成最佳回复。",
      "这个问题我可以帮你解决：建议先确认订单状态，再联系对应部门。需要我帮你起草一封跟进邮件吗？",
      "我已将本次咨询记录归档，并标记为已解决。还有其他需要吗？"
    ]
  },
  {
    id: "sales",
    name: "小销",
    role: "销售增长顾问",
    char: "销",
    color: "linear-gradient(135deg,#ffb84d,#ff7a59)",
    desc: "洞察潜在线索，自动跟进客户并生成个性化销售方案。",
    tags: ["线索", "跟进", "话术"],
    load: 78,
    greeting: "你好，我是小销，专注销售增长。想聊聊今天的线索情况吗？",
    replies: [
      "我分析了最近的 24 条线索，其中 8 条是高意向客户，建议优先跟进。",
      "已为这位客户生成个性化沟通话术，重点突出产品效率提升与成本节约。",
      "好消息！上一轮跟进转化率提升了 12%，我可以复用这套策略。"
    ]
  },
  {
    id: "dev",
    name: "小研",
    role: "研发工程师",
    char: "研",
    color: "linear-gradient(135deg,#3ddc97,#1bb98a)",
    desc: "编写、审查与调试代码，协助完成技术实现与自动化脚本。",
    tags: ["编码", "Code Review", "Debug"],
    load: 64,
    greeting: "你好，我是小研，你的研发工程师。需要写代码还是排查问题？",
    replies: [
      "这段代码逻辑没问题，但建议在循环外缓存配置以提升性能。",
      "我已定位到这个 Bug：空值未处理导致异常，加上默认值即可修复。",
      "自动化测试已通过，覆盖率为 87%，可以合并到主分支了。"
    ]
  },
  {
    id: "ops",
    name: "小运",
    role: "运营分析师",
    char: "运",
    color: "linear-gradient(135deg,#a26bff,#7c4dff)",
    desc: "监控业务指标，生成运营报告并给出数据驱动的优化建议。",
    tags: ["数据", "报表", "洞察"],
    load: 85,
    greeting: "你好，我是小运，负责数据分析与运营洞察。想看哪份报表？",
    replies: [
      "本周活跃用户环比增长 9.3%，主要来自自然流量，建议加大内容投放。",
      "这是最新的运营看板：转化率、留存与客单价均在健康区间。",
      "我发现一个异常：周三留存率下降明显，可能与当天的活动有关，建议复盘。"
    ]
  },
  {
    id: "hr",
    name: "小才",
    role: "人才招聘官",
    char: "才",
    color: "linear-gradient(135deg,#ff6b9d,#ff4d7d)",
    desc: "筛选简历、安排面试并跟进候选人，加速人才招聘流程。",
    tags: ["简历", "面试", "候选人"],
    load: 47,
    greeting: "你好，我是小才，负责招聘。今天有新的候选人需要筛选吗？",
    replies: [
      "我筛出了 5 份匹配度超过 85% 的简历，已按岗位分类整理好。",
      "面试时间表已生成，三位候选人已确认到场，日程无冲突。",
      "已向候选人发送录用意向书，并记录在招聘看板中。"
    ]
  }
];

const state = {
  view: "team",
  activeStaff: null,
  chatIndex: 0,
  convCount: 0
};

const $ = (sel) => document.querySelector(sel);
const content = $("#content");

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
    <p class="hint">提示：点击「开始对话」与任意数字员工实时交互；所有数据均为演示用途。</p>`;

  content.querySelectorAll(".btn-chat").forEach((btn) => {
    btn.addEventListener("click", () => openChat(btn.dataset.id));
  });
}

function renderChatCenter() {
  const previews = [
    "帮我整理今天所有客户的高优先级工单，并按紧急程度排序。",
    "生成本周销售线索的跟进计划，重点标注高意向客户。",
    "审查这段注册逻辑代码，指出潜在的空指针问题。",
    "把本月运营数据做成一份周报，突出环比变化。",
    "筛选出符合岗位要求的候选人，并安排初面时间。"
  ];
  content.innerHTML = `
    <div class="section-title">最近对话</div>
    <div class="conv-list">
      ${STAFF.map(
        (s, i) => `
        <div class="conv-row" data-id="${s.id}">
          <div class="avatar" style="background:${s.color}">${s.char}</div>
          <div class="info"><strong>${s.name} · ${s.role}</strong><p>${previews[i]}</p></div>
          <div class="time">${i + 1} 小时前</div>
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
      <div class="stat-card"><div class="label">今日完成任务</div><div class="value">128</div><div class="trend">↑ 较昨日 +14%</div><div class="bar"><i style="width:82%"></i></div></div>
      <div class="stat-card"><div class="label">平均响应时长</div><div class="value">1.8s</div><div class="trend">↑ 效率提升 22%</div><div class="bar"><i style="width:70%"></i></div></div>
      <div class="stat-card"><div class="label">客户满意度</div><div class="value">96.4%</div><div class="trend">↑ 稳定高位</div><div class="bar"><i style="width:96%"></i></div></div>
    </div>
    <div class="section-title">员工绩效</div>
    <table class="insight-table">
      <thead><tr><th>数字员工</th><th>岗位</th><th>完成任务</th><th>工作负载</th><th>状态</th></tr></thead>
      <tbody>
        ${STAFF.map(
          (s, i) => `<tr>
            <td>${s.name}</td><td>${s.role}</td><td>${142 - i * 17}</td>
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
    chat: ["对话中心", "与数字员工的近期协作记录"],
    insights: ["数据洞察", "团队运营与绩效总览"]
  };
  $("#pageTitle").textContent = titles[view][0];
  $("#pageSubtitle").textContent = titles[view][1];
  if (view === "team") renderTeam();
  else if (view === "chat") renderChatCenter();
  else renderInsights();
}

function openChat(id) {
  const s = STAFF.find((x) => x.id === id);
  if (!s) return;
  state.activeStaff = s;
  state.chatIndex = 0;
  $("#chatAvatar").textContent = s.char;
  $("#chatAvatar").style.background = s.color;
  $("#chatName").textContent = s.name;
  $("#chatRole").textContent = s.role + " · 在线";
  $("#chatBody").innerHTML = `<div class="msg bot">${s.greeting}</div>`;
  const panel = $("#chatPanel");
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  $("#chatInput").focus();
}

function closeChat() {
  $("#chatPanel").classList.remove("open");
  $("#chatPanel").setAttribute("aria-hidden", "true");
}

function sendMessage() {
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text || !state.activeStaff) return;
  const body = $("#chatBody");
  body.insertAdjacentHTML("beforeend", `<div class="msg me">${escapeHtml(text)}</div>`);
  input.value = "";
  body.scrollTop = body.scrollHeight;

  const s = state.activeStaff;
  setTimeout(() => {
    const reply = s.replies[state.chatIndex % s.replies.length];
    state.chatIndex++;
    body.insertAdjacentHTML("beforeend", `<div class="msg bot">${escapeHtml(reply)}</div>`);
    body.scrollTop = body.scrollHeight;
    state.convCount++;
    $("#metricTasks").textContent = 128 + state.convCount;
  }, 500);
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// 事件绑定
document.querySelectorAll(".nav-item").forEach((n) => n.addEventListener("click", () => renderView(n.dataset.view)));
$("#closeChat").addEventListener("click", closeChat);
$("#sendBtn").addEventListener("click", sendMessage);
$("#chatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendMessage(); });
$("#newTaskBtn").addEventListener("click", () => {
  $("#pageTitle").textContent = "指派任务";
  $("#pageSubtitle").textContent = "选择一个数字员工开始协作";
  renderView("team");
});

// 初始化
renderMiniStaff();
renderView("team");
