export function selectSites(sites, state) {
  const query = (state.q || "").trim().toLocaleLowerCase();
  const selected = sites.filter(site =>
    (!state.topic || site.topics.includes(state.topic)) &&
    (!query || [site.name, site.url, ...site.models].join(" ").toLocaleLowerCase().includes(query)) &&
    (!state.refund || site.supportsRefund === true) &&
    (!state.invoice || site.supportsInvoice === true) &&
    (!state.models.length || state.models.some(model => site.topics.includes(model)))
  );
  const fields = { uptime: ["uptime", -1], latency: ["latencyMs", 1], models: ["modelCount", -1] };
  const [field, direction] = fields[state.sort] || ["rank", 1];
  return selected.sort((a, b) => {
    if (a[field] == null && b[field] != null) return 1;
    if (b[field] == null && a[field] != null) return -1;
    return (a[field] - b[field]) * direction || a.rank - b.rank;
  });
}

export function readState(search, topic = "") {
  const params = new URLSearchParams(search);
  return {
    q: params.get("q") || "", refund: params.get("refund") === "1", invoice: params.get("invoice") === "1",
    models: params.getAll("model").filter(model => ["gpt", "claude", "codex", "gemini", "deepseek", "qwen", "kimi"].includes(model)),
    sort: ["uptime", "latency", "models"].includes(params.get("sort")) ? params.get("sort") : "rank",
    view: params.get("view") === "table" ? "table" : "cards",
    page: Math.max(1, Math.floor(Number(params.get("results"))) || 1), topic
  };
}

// Static pages and interactive results share the same card markup.
export const formatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

export function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function hash(text) {
  let value = 2166136261;
  for (const char of text) { value ^= char.charCodeAt(0); value = Math.imul(value, 16777619); }
  return value >>> 0;
}

export function formatUptime(value) { return value === null ? "待补充" : `${formatter.format(value)}%`; }
export function formatLatency(value) { return value === null ? "待补充" : value >= 1000 ? `${formatter.format(value / 1000)} 秒` : `${Math.round(value)} ms`; }
function yesNo(value) { return value === true ? "支持" : value === false ? "不支持" : "待确认"; }

export function rewrittenDescription(site) {
  const models = site.models.slice(0, 4);
  const modelText = models.length ? models.join("、") : `${site.modelCount || "多"} 类模型`;
  const availability = site.uptime === null ? "在线率仍待更多样本补充" : `当前记录在线率为 ${formatUptime(site.uptime)}`;
  const latency = site.latencyMs === null ? "延迟数据暂不完整" : `平均延迟约 ${formatLatency(site.latencyMs)}`;
  const policy = site.supportsRefund === true ? "已标注支持退款" : site.supportsRefund === false ? "已标注不支持退款" : "退款规则需要另行确认";
  const templates = [
    `${site.name} 已进入本期候选榜单，公开字段显示其覆盖 ${modelText} 等服务，${availability}，${latency}。${policy}，建议充值前再用真实任务核对接口和计费。`,
    `从当前收录信息看，${site.name} 提供 ${modelText} 等模型入口；${availability}，${latency}。榜单仅作初筛，建议先小额测试高峰期稳定性，并确认${site.supportsInvoice === true ? "发票与" : "计费和"}售后条款。`,
    `${site.name} 的公开资料被整理为多模型 API 服务候选，已记录 ${site.modelCount} 个模型，主要标签包括 ${modelText}。${availability}，${policy}，实际使用前应复测长任务、并发和账单明细。`,
    `本页基于结构化字段重新概括 ${site.name}：模型范围包含 ${modelText}，${availability}，${latency}。这些指标不能替代实测，推荐用固定任务对比模型版本、响应质量与余额规则。`
  ];
  return templates[hash(site.name) % templates.length];
}

export function icon(name) {
  const paths = {
    bolt: '<path d="M13 2 3 14h8l-1 8 10-12h-8z"/>',
    chart: '<path d="M4 19V9"/><path d="M10 19V5"/><path d="M16 19v-7"/><path d="M22 19V3"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="m20 6-11 11-5-5"/>',
    server: '<rect width="20" height="8" x="2" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 6h.01M6 18h.01"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>'
  };
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

export function cardRating(site) {
  return site.userRating !== null && site.ratingCount > 0 ? `${formatter.format(site.userRating)} / 5` : "暂无评分";
}

export function renderCard(site) {
  const modelTags = site.models.slice(0, 5).map((model) => `<span>${escapeHtml(model)}</span>`).join("") || "<span>模型待补充</span>";
  const rating = site.rating ?? cardRating(site);
  const modelCountText = site.modelCount ? `${site.modelCount} 个` : "待补充";
  const verdicts = ["综合表现均衡", "开发工具适配较多", "适合小额试用", "模型覆盖较广", "接口资料较完整"];
  return `<article class="station-card${site.rank <= 3 ? ` podium-card podium-${site.rank}` : ""}" id="rank-${site.rank}" data-source-rank="${site.sourceRank ?? site.rank}">
  <div class="card-top"><span class="rank-number">${site.rank <= 3 ? `<small>TOP</small>${String(site.rank).padStart(2, "0")}` : String(site.rank).padStart(2, "0")}</span><div class="station-title"><p>${site.rank <= 10 ? verdicts[(site.rank - 1) % verdicts.length] : `榜单序号 ${site.rank}`}</p><h2 title="${escapeHtml(site.name)}">${escapeHtml(site.name)}</h2></div><span class="status-dot"><i></i>${site.uptime !== null && site.uptime >= 99 ? "高可用" : "已收录"}</span></div>
  <p class="station-description">${escapeHtml(rewrittenDescription(site))}</p>
  <div class="model-tags" aria-label="模型标签">${modelTags}</div>
  <dl class="metric-grid"><div><dt>模型数量</dt><dd>${modelCountText}</dd></div><div><dt>在线率</dt><dd>${formatUptime(site.uptime)}</dd></div><div><dt>平均延迟</dt><dd>${formatLatency(site.latencyMs)}</dd></div><div><dt>用户评分</dt><dd>${escapeHtml(rating)}</dd></div></dl>
  <div class="policy-row"><span>退款：${yesNo(site.supportsRefund)}</span><span>发票：${yesNo(site.supportsInvoice)}</span>${site.establishedDate ? `<span>成立：${escapeHtml(site.establishedDate)}</span>` : ""}</div>
  <a class="card-link" href="${escapeHtml(site.url)}" target="_blank" rel="nofollow noopener" referrerpolicy="origin">访问官网 ${icon("external")}</a>
</article>`;
}
