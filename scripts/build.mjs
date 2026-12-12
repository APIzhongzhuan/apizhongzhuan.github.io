import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_PATH = path.join(ROOT, "data.json");
const PAGE_ROOT = path.join(ROOT, "page");
const TOPIC_ROOT = path.join(ROOT, "topics");
const SOURCE_URL = process.env.DATA_SOURCE_URL || "https://raw.githubusercontent.com/hvoyai/awesome-ai-api/main/data.json";
const ORIGIN = "https://apizhongzhuan.github.io";
const SITE_NAME = "AI 中转站评测";
const BAIDU_TONGJI_SCRIPT = [
  "<script>",
  "var _hmt = _hmt || [];",
  "(function() {",
  "  var hm = document.createElement(\"script\");",
  "  hm.src = \"https://hm.baidu.com/hm.js?129f4a309cba203fc8a37297aa9d1cbe\";",
  "  var s = document.getElementsByTagName(\"script\")[0];",
  "  s.parentNode.insertBefore(hm, s);",
  "})();",
  "</script>",
].join("\n");
const MAX_SITES = 360;
const PAGE_SIZE = 40;
const HOME_SIZE = 10;
const TOPIC_STATIC_LIMIT = 50;
const SHOULD_SYNC = process.argv.includes("--sync");
const formatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

const MODEL_TOPICS = [
  { slug: "gpt", label: "GPT API 中转站", terms: ["gpt", "openai", "chatgpt"], intro: "适合 OpenAI 兼容接口、Responses API、工具调用与多模态任务。选择时应核对具体模型版本、上下文长度、缓存计费和接口兼容性。" },
  { slug: "claude", label: "Claude API 中转站", terms: ["claude", "anthropic"], intro: "适合长文本、代码与 Agent 任务。重点测试 Anthropic 原生协议、Prompt Caching、工具调用、长输出稳定性和模型映射。" },
  { slug: "codex", label: "Codex API 中转站", terms: ["codex"], intro: "面向编程 Agent 与仓库级任务。普通对话可用不代表长任务稳定，建议测试工具调用、并发、缓存和错误恢复。" },
  { slug: "gemini", label: "Gemini API 中转站", terms: ["gemini"], intro: "适合多模态、长上下文和文档处理。需要区分 Gemini 原生接口与 OpenAI 兼容接口，并核对安全过滤和文件能力。" },
  { slug: "deepseek", label: "DeepSeek API 中转站", terms: ["deepseek", "深度求索"], intro: "适合推理、中文与代码任务。应关注高峰期稳定性、思考模型输出、上下文限制以及输入输出的实际计费规则。" },
  { slug: "qwen", label: "Qwen API 中转站", terms: ["qwen", "通义", "千问", "阿里云"], intro: "覆盖通义千问文本、代码与多模态模型。选择时应区分不同尺寸、用途、协议和上下文限制。" },
  { slug: "kimi", label: "Kimi API 中转站", terms: ["kimi", "moonshot", "月之暗面"], intro: "适合中文长文本和文件场景。需要确认 Kimi 与 Moonshot 模型映射、文件能力、工具调用和超长上下文计费。" }
];

const SCENE_TOPICS = [
  { slug: "invoice", label: "可开发票 API 中转站", match: (site) => site.supportsInvoice === true, intro: "面向企业采购与团队报销场景，筛选公开资料明确标注支持开具发票的 AI API 中转站。正式采购前仍需核对普票/专票类型、税点与起开金额。" },
  { slug: "refund", label: "支持退款 API 中转站", match: (site) => site.supportsRefund === true, intro: "筛选公开资料标注支持退款的 AI API 中转站，降低首次试错与余额沉淀风险。充值前建议确认退款条件、手续费与到账时效。" },
  { slug: "high-uptime", label: "高可用稳定 API 中转站", match: (site) => Number.isFinite(site.uptime) && site.uptime >= 99, intro: "按公开快照筛选在线率 99% 及以上的 AI API 中转站，集中对比平均延迟、模型覆盖与售后条款，适合编程 Agent、长会话与高频业务调用。" }
];

const TOPICS = [...MODEL_TOPICS, ...SCENE_TOPICS];

const FAQ = [
  ["API 中转站是什么？", "API 中转站位于用户应用和模型厂商 API 之间，通常提供统一鉴权、人民币充值、多模型路由、余额结算和兼容接口。它降低了接入门槛，但也增加了一层第三方服务与数据处理链路。"],
  ["API 中转站怎么选？", "先确认需要的模型与协议，再用小额充值测试真实任务。重点比较高峰期成功率、首字延迟、上下文长度、工具调用、缓存、账单明细、退款规则和运营稳定性，不要只看一次测速或最低倍率。"],
  ["排名靠前就一定更好吗？", "不一定。榜单用于缩小候选范围，不代替具体场景验收。同档位站点的指标差异可能很小，编程、长文本、多模态和企业使用也会有不同优先级。"],
  ["低倍率等于官方价格打折吗？", "不一定。实际成本还取决于余额兑换比例、输入输出分别计费、缓存费用、分组倍率和套餐规则。比较价格时应以同一组请求的最终账单为准。"],
  ["使用中转站有哪些风险？", "常见风险包括上游变化、模型映射不透明、余额无法退回、日志留存、限流、账号池波动和服务停止。敏感数据与关键业务更适合官方 API 或可审计的合规服务。"],
  ["如何判断模型是否被替换？", "不要只依赖模型自报身份。应准备固定测试集，长期比较上下文、工具调用、结构化输出、视觉能力、响应特征与账单，并在异常时保留请求 ID 复测。"],
  ["数据多久更新一次？", "站点每天检查一次上游数据，页面标注的是快照日期。如果上游没有新数据或同步失败，会保留上一次成功发布的榜单。在线率、延迟、价格和站点政策请在使用前再次核对。"]
];

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function safeUrl(value) {
  try { const url = new URL(String(value || "")); return ["http:", "https:"].includes(url.protocol) ? url.href : ""; } catch { return ""; }
}

function finite(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function validDate(value) {
  const text = String(value || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function normalize(site, index) {
  const models = Array.isArray(site.models) ? [...new Set(site.models.map(String).map((x) => x.trim()).filter(Boolean))] : [];
  const payments = Array.isArray(site.paymentMethods) ? [...new Set(site.paymentMethods.map(String).map((x) => x.trim()).filter(Boolean))] : [];
  return {
    sourceRank: Math.max(1, Math.round(finite(site.rank) || index + 1)),
    name: String(site.name || "未命名站点").trim(),
    url: safeUrl(site.url),
    description: String(site.description || "").replace(/\s+/g, " ").trim(),
    establishedDate: validDate(site.establishedDate),
    modelCount: Math.max(0, Math.round(finite(site.modelCount) ?? models.length)),
    models,
    uptime: finite(site.uptime),
    latencyMs: finite(site.latencyMs),
    userRating: finite(site.userRating),
    ratingCount: Math.max(0, Math.round(finite(site.ratingCount) || 0)),
    paymentMethods: payments,
    supportsRefund: typeof site.supportsRefund === "boolean" ? site.supportsRefund : null,
    supportsInvoice: typeof site.supportsInvoice === "boolean" ? site.supportsInvoice : null
  };
}

function validate(payload) {
  if (!payload || !Array.isArray(payload.sites) || !payload.sites.length) throw new Error("数据缺少非空 sites 数组");
  if (!validDate(payload.updatedDate)) throw new Error("数据缺少有效 updatedDate");
  for (const [index, site] of payload.sites.entries()) {
    if (!site?.name || !safeUrl(site.url)) throw new Error(`第 ${index + 1} 条数据无效`);
  }
}

async function atomicWrite(target, content) {
  await mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp`;
  await writeFile(temporary, content, "utf8");
  await rename(temporary, target);
}

async function fetchSnapshot() {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(SOURCE_URL, { headers: { "user-agent": "apizhongzhuan-static-builder/1.0" }, signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = JSON.parse(await response.text());
      validate(payload);
      const sites = payload.sites.map(normalize).sort((a, b) => a.sourceRank - b.sourceRank).slice(0, MAX_SITES);
      return { ...payload, sites: sites.map(({ sourceRank, ...site }) => ({ rank: sourceRank, ...site })) };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
    }
  }
  throw lastError;
}

async function syncData() {
  const payload = await fetchSnapshot();
  await atomicWrite(DATA_PATH, `${JSON.stringify(payload, null, 2)}\n`);
}

function hash(text) {
  let value = 2166136261;
  for (const char of text) { value ^= char.charCodeAt(0); value = Math.imul(value, 16777619); }
  return value >>> 0;
}

function topicMatches(site, topic) {
  if (typeof topic.match === "function") return topic.match(site);
  const text = [site.name, site.description, ...site.models].join(" ").toLowerCase();
  return topic.terms.some((term) => text.includes(term.toLowerCase()));
}

function pageUrl(page) { return page === 1 ? `${ORIGIN}/` : `${ORIGIN}/page/${page}/`; }
function pagePath(page) { return page === 1 ? "/" : `/page/${page}/`; }
function formatUptime(value) { return value === null ? "待补充" : `${formatter.format(value)}%`; }
function formatLatency(value) { return value === null ? "待补充" : value >= 1000 ? `${formatter.format(value / 1000)} 秒` : `${Math.round(value)} ms`; }
function yesNo(value) { return value === true ? "支持" : value === false ? "不支持" : "待确认"; }
function siteFacts(site, updatedDate) {
  const hasUptime = Number.isFinite(site.uptime);
  const hasLatency = Number.isFinite(site.latencyMs);
  const ageDays = validDate(site.establishedDate)
    ? Math.max(0, Math.round((new Date(updatedDate) - new Date(site.establishedDate)) / 86400000))
    : null;
  const modelNames = site.models.slice(0, 6);
  const fits = [];
  const cautions = [];
  if (hasUptime && site.uptime >= 99) fits.push(`公开记录的在线率为 ${formatUptime(site.uptime)}，可以先用自己的固定任务做连续性测试`);
  if (hasLatency && site.latencyMs <= 3000) fits.push(`公开记录的平均延迟为 ${formatLatency(site.latencyMs)}，交互类任务的等待成本相对低`);
  if (site.supportsInvoice === true) fits.push("服务政策里标注支持开票，企业采购可先确认票据类型与开票门槛");
  if (site.supportsRefund === true) fits.push("标注支持退款，按最小金额试用的风险相对可控");
  if (!fits.length) fits.push("公开字段不完整，建议按最低金额充值，同时记录延迟、成功率和账单明细");
  if (!hasUptime) cautions.push("没有在线率样本，高峰期是否稳定只能自己多时段实测");
  if (!hasLatency) cautions.push("没有延迟样本，长输出和工具调用的等待时间需要自行记录");
  if (site.userRating === null || site.ratingCount === 0) cautions.push("暂无用户评分，缺少第三方使用反馈");
  else if (site.ratingCount < 5) cautions.push(`只有 ${site.ratingCount} 条评价，样本太少，评分参考价值有限`);
  if (site.supportsRefund === null) cautions.push("退款规则未记录，不建议预存大额余额");
  if (site.supportsInvoice === null) cautions.push("开票信息未记录，企业采购需要先向站点确认");
  if (!cautions.length) cautions.push("公开字段看起来完整，但指标会随时间变化，仍应小额复测后再加量");
  return { hasUptime, hasLatency, ageDays, modelNames, fits, cautions };
}
function rewrittenDescription(site) {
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

function icon(name) {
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

function jsonLd(value) { return JSON.stringify(value).replaceAll("</", "<\\/"); }

function head({ title, description, canonical, type = "website", prev = "", next = "", graph = [] }) {
  return `<head>
  <meta charset="utf-8">
  ${canonical === pageUrl(1) ? '<meta name="msvalidate.01" content="3F3A2BFC1FA1ACE91A81E2952DF2CA97" />' : ""}
  <meta http-equiv="content-language" content="zh-CN">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <meta name="author" content="${SITE_NAME}">
  <meta name="theme-color" content="#fffef9">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="zh-CN" href="${canonical}">
  <link rel="alternate" hreflang="x-default" href="${canonical}">
  ${prev ? `<link rel="prev" href="${prev}">` : ""}
  ${next ? `<link rel="next" href="${next}">` : ""}
  <meta property="og:type" content="${type}">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${ORIGIN}/assets/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${ORIGIN}/assets/og-image.png">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/assets/styles.min.css">
  <script type="module" src="/assets/site.js"></script>
  <script type="application/ld+json">${jsonLd({ "@context": "https://schema.org", "@graph": graph })}</script>
  ${BAIDU_TONGJI_SCRIPT}
</head>`;
}

function header(active = "ranking") {
  return `<a class="skip-link" href="#main-content">跳转到主要内容</a>
<header class="site-header"><div class="page-gutter header-inner">
  <a class="brand" href="/" aria-label="${SITE_NAME}首页"><span class="brand-mark">${icon("bolt")}</span><span><strong>API <em>中转</em></strong><small>开发者实用导航</small></span></a>
  <nav class="main-nav" aria-label="主导航"><a href="/"${active === "ranking" ? ' aria-current="page"' : ""}>${icon("chart")}中转评测</a><a href="/topics/codex/"${active === "codex" ? ' aria-current="page"' : ""}>${icon("server")}AI 编程</a><a href="/topics/claude/"${active === "claude" ? ' aria-current="page"' : ""}>${icon("book")}模型专题</a><a href="/#guide">${icon("shield")}选择指南</a></nav>
  <a class="header-cta" href="/#ranking">查看榜单 ${icon("arrow")}</a>
</div></header><nav class="mobile-nav" aria-label="移动端导航"><a href="/"${active === "ranking" ? ' aria-current="page"' : ""}>${icon("chart")}<span>中转评测</span></a><a href="/topics/codex/">${icon("server")}<span>AI 编程</span></a><a href="/topics/claude/">${icon("book")}<span>模型专题</span></a><a href="/#guide">${icon("shield")}<span>选择指南</span></a></nav>`;
}

function transitNav() {
  return `<nav class="transit-nav" aria-label="中转评测导航"><div class="page-gutter"><a href="/#ranking">站点排名</a><a href="/topics/high-uptime/">99%+ 高可用</a><a href="/topics/invoice/">可开发票</a><a href="/topics/refund/">支持退款</a><a href="/#price-compare">倍率换算</a><a href="?view=table#directory-controls">简约表格</a><a href="/#faq">常见问题</a></div></nav>`;
}

function footer(updatedDate) {
  return `<footer class="site-footer"><div class="page-gutter footer-grid"><div><a class="brand footer-brand" href="/"><span class="brand-mark">${icon("bolt")}</span><span><strong>API <em>中转</em></strong><small>开发者实用导航</small></span></a><p>整理 API 中转站公开资料、可用性指标与选择方法。价格和服务政策请以站点实时信息为准。</p></div><nav aria-label="页脚导航"><strong>模型与场景专题</strong>${TOPICS.map((topic) => `<a href="/topics/${topic.slug}/">${topic.label}</a>`).join("")}</nav><nav aria-label="站点信息"><strong>站点信息</strong><a href="/#faq">常见问题</a><a href="/sitemap.xml">站点地图</a><span>数据日期 ${updatedDate}</span></nav></div><div class="page-gutter footer-bottom"><span>© ${new Date().getUTCFullYear()} ${SITE_NAME}</span><span>数据每日整理 · 充值前请独立核验</span></div></footer>`;
}

function renderCard(site) {
  const modelTags = site.models.slice(0, 5).map((model) => `<span>${escapeHtml(model)}</span>`).join("") || "<span>模型待补充</span>";
  const rating = site.userRating !== null && site.ratingCount > 0 ? `${formatter.format(site.userRating)} / 5` : "暂无评分";
  const modelCountText = site.modelCount ? `${site.modelCount} 个` : "待补充";
  const verdicts = ["综合表现均衡", "开发工具适配较多", "适合小额试用", "模型覆盖较广", "接口资料较完整"];
  return `<article class="station-card${site.rank <= 3 ? ` podium-card podium-${site.rank}` : ""}" id="rank-${site.rank}" data-source-rank="${site.sourceRank}">
  <div class="card-top"><span class="rank-number">${site.rank <= 3 ? `<small>TOP</small>${String(site.rank).padStart(2, "0")}` : String(site.rank).padStart(2, "0")}</span><div class="station-title"><p>${site.rank <= 10 ? verdicts[(site.rank - 1) % verdicts.length] : `榜单序号 ${site.rank}`}</p><h2 title="${escapeHtml(site.name)}">${escapeHtml(site.name)}</h2></div><span class="status-dot"><i></i>${site.uptime !== null && site.uptime >= 99 ? "高可用" : "已收录"}</span></div>
  <p class="station-description">${escapeHtml(rewrittenDescription(site))}</p>
  <div class="model-tags" aria-label="模型标签">${modelTags}</div>
  <dl class="metric-grid"><div><dt>模型数量</dt><dd>${modelCountText}</dd></div><div><dt>在线率</dt><dd>${formatUptime(site.uptime)}</dd></div><div><dt>平均延迟</dt><dd>${formatLatency(site.latencyMs)}</dd></div><div><dt>用户评分</dt><dd>${rating}</dd></div></dl>
  <div class="policy-row"><span>退款：${yesNo(site.supportsRefund)}</span><span>发票：${yesNo(site.supportsInvoice)}</span>${site.establishedDate ? `<span>成立：${site.establishedDate}</span>` : ""}</div>
  <a class="card-link" href="${escapeHtml(site.url)}" target="_blank" rel="nofollow noopener" referrerpolicy="origin">访问官网 ${icon("external")}</a>
</article>`;
}


function renderReviewCard(site, updatedDate) {
  const facts = siteFacts(site, updatedDate);
  const metric = (value, suffix) => (value === null || value === undefined ? "待补充" : `${value}${suffix}`);
  const payments = site.paymentMethods.length ? site.paymentMethods.join(" · ") : "未记录";
  return `<article class="review-card" id="rank-${site.rank}" data-source-rank="${site.sourceRank}">
  <header class="review-title"><div class="station-avatar">${escapeHtml(site.name.slice(0, 1).toUpperCase())}</div><div><h2>${escapeHtml(site.name)}</h2><span class="doc-badge">收录第 ${site.rank} 位</span></div><a href="${escapeHtml(site.url)}" target="_blank" rel="nofollow noopener" referrerpolicy="origin">访问官网 ${icon("external")}</a></header>
  <div class="editor-note"><strong>本站观察</strong><p>${escapeHtml(rewrittenDescription(site))}</p></div>
  <div class="score-strip"><div class="total-score"><strong>${facts.hasUptime ? site.uptime.toFixed(2) : "--"}</strong><span>%</span><small>在线率</small></div><dl><div><dt>平均延迟</dt><dd>${formatLatency(site.latencyMs)}</dd></div><div><dt>模型数量</dt><dd>${site.modelCount ? `${site.modelCount} 个` : "未记录"}</dd></div><div><dt>收录时长</dt><dd>${facts.ageDays === null ? "未记录" : `${facts.ageDays} 天`}</dd></div></dl><a href="${escapeHtml(site.url)}" target="_blank" rel="nofollow noopener" referrerpolicy="origin"><span>官网</span><strong>查看站点</strong>${icon("external")}</a></div>
  <div class="info-columns"><section><h3>${icon("chart")} 服务政策</h3><dl><div><dt>退款</dt><dd>${site.supportsRefund === true ? "标注支持" : site.supportsRefund === false ? "标注不支持" : "资料未记录"}</dd></div><div><dt>发票</dt><dd>${site.supportsInvoice === true ? "标注支持" : site.supportsInvoice === false ? "标注不支持" : "资料未记录"}</dd></div><div><dt>收录日期</dt><dd>${validDate(site.establishedDate) ? site.establishedDate : "未记录"}</dd></div></dl></section><section><h3>${icon("server")} 支付方式</h3><dl><div><dt>支付</dt><dd>${escapeHtml(payments)}</dd></div><div><dt>用户评分</dt><dd>${site.userRating === null ? "暂无评分" : `${formatter.format(site.userRating)} / 5（${site.ratingCount} 条）`}</dd></div><div><dt>数据来源</dt><dd>公开收录字段快照</dd></div></dl></section><section><h3>${icon("shield")} 核对建议</h3><dl><div><dt>余额</dt><dd>先小额，不预存大额</dd></div><div><dt>备用</dt><dd>至少保留一条替补线路</dd></div><div><dt>敏感数据</dt><dd>优先官方 API</dd></div></dl></section></div>
  <div class="pros-cons"><section class="pros"><h3>${icon("check")} 可以从这里开始</h3><ul>${facts.fits.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section><section class="cons"><h3>! 需要先确认</h3><ul>${facts.cautions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section></div>
  <section class="model-monitor"><div class="subsection-head"><div><h3>已记录的模型厂商</h3><span>来自公开收录字段，未逐项验证可用性</span></div><div class="model-pills">${facts.modelNames.map((name) => `<span>${escapeHtml(name)}</span>`).join("") || "<span>未记录</span>"}</div></div><div class="monitor-grid"><div><span>模型数量</span><strong>${site.modelCount || "--"}</strong><small>收录值</small></div><div><span>在线率</span><strong>${metric(facts.hasUptime ? site.uptime.toFixed(2) : null, "%")}</strong><small>快照</small></div><div><span>平均延迟</span><strong>${facts.hasLatency ? formatLatency(site.latencyMs) : "待补充"}</strong><small>快照</small></div></div></section>
  </article>`;
}

function renderSharedChecklist() {
  const checkList = [
    "确认站点文档里的 Base URL、模型名和鉴权方式，先用最小请求验证连通",
    "用平时真实的代码、长文档或工具调用任务连续测试，记录成功率和首字等待",
    "核对充值换算、输入输出单价、缓存计费与失败请求是否扣费",
    "保存一次请求的 Token 与最终扣款，确认账单能复算",
    "确认退款、开票、日志与客服入口，并准备一条备用线路"
  ];
  const priceCheck = [
    ["充值换算", "1 元人民币能买到多少站内额度，额度是否可退"],
    ["输入 / 输出", "分别对应的单价与倍率，是否区分缓存写入和命中"],
    ["模型映射", "宣传的型号与账单里记录的型号是否一致"],
    ["失败请求", "超时、断流、限流时是否扣费，能否凭请求 ID 核对"]
  ];
  return `<section class="methodology" id="precheck"><h2>通用接入与账单核对清单</h2><section class="experience"><h3>接入前五步检查</h3><div class="timeline">${checkList.map((item, index) => `<div><time>${String(index + 1).padStart(2, "0")}</time><p>${escapeHtml(item)}</p></div>`).join("")}</div></section><section class="pricing"><h3>计费需要核对的四项</h3><div class="table-scroll"><table><thead><tr><th>项目</th><th>核对什么</th></tr></thead><tbody>${priceCheck.map(([label, detail]) => `<tr><td><strong>${escapeHtml(label)}</strong></td><td>${escapeHtml(detail)}</td></tr>`).join("")}</tbody></table></div><p class="cost-note">本站不采集站点实时报价。倍率、套餐和赠送规则会随运营调整，一律以站点账单页为准。</p></section></section>`;
}

function renderRankingSidebar(sites) {
  return `<aside class="rank-sidebar"><div class="sidebar-head"><strong>排行榜</strong><span>共 ${sites.length} 站</span></div><ol>${sites.map((site) => `<li><a href="#rank-${site.rank}"><b>${site.rank}</b><span class="mini-avatar">${escapeHtml(site.name.slice(0, 1).toUpperCase())}</span><strong>${escapeHtml(site.name)}</strong></a></li>`).join("")}</ol></aside>`;
}

function renderFilterSidebar() {
  return `<aside class="filter-sidebar"><section><h3>筛选与比较</h3><p>使用榜单上方的筛选工具，可搜索全部已收录站点并组合模型、退款与发票条件。</p><a href="#directory-controls">打开筛选工具 ↑</a></section><section class="score-help"><h3>数据说明</h3><p>综合排序沿用收录顺序。在线率与延迟来自数据快照。暂无 AFF 数据。</p></section></aside>`;
}

function renderPricingGuide() {
  return `<section class="methodology price-compare" id="price-compare"><h2>倍率怎么换算成人民币</h2><p>中转站通常按「官方标价 × 倍率」计费，但倍率只是公式里的一项：平台币换算、输入输出分别计价、缓存写入与命中、失败请求是否扣费，都会改变最终金额。本站不采集站点实时报价，下面给出的是你自己复算的方法。</p><div class="formula-card"><span>实际扣款约等于</span><code>官方标价折算用量 × 平台币换算系数 × 用户倍率</code><small>最终以站内账单页的模型单价与缓存规则为准</small></div><div class="table-scroll"><table><caption>同一条请求、不同充值换算下的结果</caption><thead><tr><th>充值换算</th><th>官方标价折算</th><th>倍率</th><th>实际扣款</th></tr></thead><tbody><tr><td>1 美元额度 = 1 元</td><td>5 美元</td><td>0.1</td><td>¥0.5</td></tr><tr><td>1 美元额度 = 7 元</td><td>5 美元</td><td>0.1</td><td>¥3.5</td></tr></tbody></table></div><p class="cost-note"><strong>比价时至少记录：</strong>1 元能买多少站内额度、输入与输出单价、缓存写入与命中价格、模型与用户分组倍率，以及一次真实请求的 Token 与扣款。面板上的“美元”可能只是官方标价等值单位，不等于可提现余额。</p></section>`;
}

function renderControls(topic = "") {
  return `<section class="directory-controls" id="directory-controls" data-topic="${topic}" hidden aria-label="站点搜索与筛选"><label class="search-field">搜索站点<input type="search" name="q" placeholder="站点名称、域名或模型" autocomplete="off"></label><label>排序<select name="sort"><option value="rank">综合（收录顺序）</option><option value="uptime">稳定性：在线率优先</option><option value="latency">速度：延迟从低到高</option><option value="models">模型数量：从多到少</option></select></label><label>显示方式<select name="view"><option value="cards">卡片</option><option value="table">简约表格</option></select></label><div class="policy-filters"><label><input type="checkbox" name="refund"> 支持退款</label><label><input type="checkbox" name="invoice"> 支持发票</label></div><fieldset><legend>模型（多选满足任意一项）</legend>${MODEL_TOPICS.map(t => `<label><input type="checkbox" name="model" value="${t.slug}"> ${t.slug === "gpt" ? "GPT" : t.slug === "qwen" ? "Qwen" : t.slug[0].toUpperCase() + t.slug.slice(1)}</label>`).join("")}</fieldset><button type="button" data-reset>重置筛选</button><p class="directory-status" role="status" aria-live="polite"></p></section><section class="directory-results" hidden aria-label="筛选结果"></section><noscript><p>搜索与筛选需要启用 JavaScript，仍可通过下方分页与模型专题浏览全部站点。</p></noscript>`;
}

function renderPagination(page, totalPages) {
  if (totalPages <= 1) return "";
  const links = Array.from({ length: totalPages }, (_, index) => index + 1).map((item) => `<a href="${pagePath(item)}"${item === page ? ' aria-current="page"' : ""}>${item}</a>`).join("");
  return `<nav class="pagination" aria-label="榜单分页">${page > 1 ? `<a class="page-wide" href="${pagePath(page - 1)}">上一页</a>` : '<span class="page-wide disabled">上一页</span>'}<div>${links}</div>${page < totalPages ? `<a class="page-wide" href="${pagePath(page + 1)}">下一页</a>` : '<span class="page-wide disabled">下一页</span>'}</nav>`;
}

function siteStats(sites) {
  const median = (values) => {
    const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
    if (!sorted.length) return null;
    return sorted[Math.floor(sorted.length / 2)];
  };
  const familyUptime = (needle) => median(sites.filter((site) => site.models.includes(needle)).map((site) => site.uptime));
  const familyLatency = (needle) => median(sites.filter((site) => site.models.includes(needle)).map((site) => site.latencyMs));
  return {
    total: sites.length,
    models: new Set(sites.flatMap((site) => site.models)).size,
    highUptime: sites.filter((site) => site.uptime !== null && site.uptime >= 99).length,
    measured: sites.filter((site) => site.uptime !== null).length,
    described: sites.filter((site) => site.description).length,
    claudeUptime: familyUptime("Anthropic"),
    gptUptime: familyUptime("OpenAI"),
    claudeLatency: familyLatency("Anthropic"),
    gptLatency: familyLatency("OpenAI")
  };
}

function renderHero(stats, updatedDate) {
  const meter = (label, value, suffix, note, scale = 100) => `<div><b>${label}</b><small>${note}</small><strong>${value === null ? "--" : formatter.format(value)}<em>${value === null ? "" : suffix}</em></strong><i><span style="width:${value === null ? 0 : Math.min(100, Math.round(value / scale * 100))}%"></span></i></div>`;
  return `<section class="transit-hero"><div class="hero-intro"><div class="title-row"><h1>AI 中转站评测</h1><a href="#methodology">评测口径 ${icon("arrow")}</a></div><p>按在线率、平均延迟、模型覆盖和服务政策做横向对比，数据口径公开，结论请用自己的真实任务复核</p><span>${icon("clock")} 数据快照 ${updatedDate}</span><ul><li>${icon("check")} 只用公开收录字段，不编造测量值</li><li>${icon("check")} 缺失数据直接标“待补充”</li><li>${icon("check")} 结论不构成服务背书</li></ul></div><div class="hero-meters" id="availability"><article><header><strong>在线率中位数</strong><span>${stats.measured} / ${stats.total} 家有样本</span></header><div class="meter-pair">${meter("Claude", stats.claudeUptime, "%", "Anthropic 通道")}${meter("GPT", stats.gptUptime, "%", "OpenAI 通道")}</div></article><article><header><strong>平均延迟中位数</strong><span>越低越好，单位毫秒</span></header><div class="meter-pair">${meter("Claude", stats.claudeLatency, " ms", "Anthropic 通道", 15000)}${meter("GPT", stats.gptLatency, " ms", "OpenAI 通道", 15000)}</div></article></div></section><aside class="promo-band"><span>提示</span><strong>中转站存在运营与余额风险，先小额试用，不囤大额余额，关键调用保留备用线路</strong><button type="button">永久关闭</button></aside><div class="risk-ticker"><div>中转站存在运营与余额风险，为了资金安全，建议先小额试用，请勿囤积或追逐大额优惠　•　中转站存在运营与余额风险，为了资金安全，建议先小额试用，请勿囤积或追逐大额优惠</div></div>`;
}

function renderMethodology() {
  return `<section class="methodology" id="methodology"><h2>评测与排序说明</h2><div><article><span>${icon("server")}</span><h3>数据来源</h3><p>站点名称、链接、模型、在线率和延迟来自当前收录数据，更新日期见页面顶部。</p></article><article><span>${icon("chart")}</span><h3>排序口径</h3><p>默认榜单遵循收录数据的排名顺序。可使用筛选工具按在线率、延迟或模型数量排序。</p></article><article><span>${icon("shield")}</span><h3>比较维度</h3><p>选择站点时，可结合可用性、响应速度、模型覆盖与服务政策综合比较，并用自己的实际任务核验。</p></article><article><span>${icon("check")}</span><h3>客观立场</h3><p>本站不对中转服务作担保。敏感数据优先选择官方 API，第三方中转请准备备用线路并控制余额。</p></article></div></section>`;
}

function renderTopics(sites) {
  return `<section class="section topics-section" aria-labelledby="topics-title"><div class="section-heading"><p>MODEL DIRECTORY</p><h2 id="topics-title">按模型选择中转站</h2><span>先确定协议与模型，再比较价格、稳定性和服务政策。</span></div><div class="topic-grid">${TOPICS.map((topic, index) => { const count = sites.filter((site) => topicMatches(site, topic)).length; return `<a class="topic-card" href="/topics/${topic.slug}/"><span class="topic-index">0${index + 1}</span><div><h3>${topic.label}</h3><p>${escapeHtml(topic.intro)}</p><strong>${count} 家相关站点 ${icon("arrow")}</strong></div></a>`; }).join("")}</div></section>`;
}

function renderGuide() {
  return `<section class="section guide-section" id="guide" aria-labelledby="guide-title"><div class="guide-intro"><p>SELECTION GUIDE</p><h2 id="guide-title">选择 API 中转站，先问这 6 个问题</h2><p>低价与短时测速只能说明一部分情况。真正影响长期体验的是模型来源、接口能力、账单透明度、稳定性和退出成本。</p></div><ol class="guide-list"><li><b>01</b><div><h3>需要哪些模型与协议？</h3><p>明确 GPT、Claude、Gemini、DeepSeek 等具体版本，以及原生协议还是 OpenAI 兼容协议。</p></div></li><li><b>02</b><div><h3>真实任务能否稳定完成？</h3><p>用代码、长文档、工具调用或多模态等真实任务测试，不要只发送一句“你好”。</p></div></li><li><b>03</b><div><h3>高峰期成功率如何？</h3><p>分别在白天和晚高峰连续测试，记录首字延迟、完整耗时、失败率和断流情况。</p></div></li><li><b>04</b><div><h3>计费是否能复算？</h3><p>核对余额兑换、输入输出、缓存、图片和分组倍率，确认一次请求为什么扣除对应金额。</p></div></li><li><b>05</b><div><h3>隐私和日志怎么处理？</h3><p>默认第三方可能接触请求与响应。敏感信息先脱敏，企业使用应核对日志、删除与责任条款。</p></div></li><li><b>06</b><div><h3>余额和服务如何退出？</h3><p>先小额充值，了解退款、发票、余额有效期和停止服务时的处理规则，并准备备用接口。</p></div></li></ol></section>`;
}

function renderFaq() {
  return `<section class="section faq-section" id="faq" aria-labelledby="faq-title"><div class="section-heading"><p>COMMON QUESTIONS</p><h2 id="faq-title">API 中转站常见问题</h2></div><div class="faq-list">${FAQ.map(([question, answer]) => `<details><summary>${escapeHtml(question)}<span>+</span></summary><p>${escapeHtml(answer)}</p></details>`).join("")}</div></section>`;
}

function baseGraph({ canonical, title, description, updatedDate, sites, page = 1, breadcrumb = [] }) {
  return [
    { "@type": "Organization", "@id": `${ORIGIN}/#organization`, name: SITE_NAME, url: `${ORIGIN}/`, logo: { "@type": "ImageObject", url: `${ORIGIN}/assets/favicon.svg` } },
    { "@type": "WebSite", "@id": `${ORIGIN}/#website`, url: `${ORIGIN}/`, name: SITE_NAME, inLanguage: "zh-CN", publisher: { "@id": `${ORIGIN}/#organization` } },
    { "@type": "CollectionPage", "@id": `${canonical}#webpage`, url: canonical, name: title, description, inLanguage: "zh-CN", dateModified: updatedDate, isPartOf: { "@id": `${ORIGIN}/#website` }, breadcrumb: { "@id": `${canonical}#breadcrumb` } },
    { "@type": "BreadcrumbList", "@id": `${canonical}#breadcrumb`, itemListElement: breadcrumb.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })) },
    { "@type": "ItemList", "@id": `${canonical}#ranking`, name: `${title}榜单`, numberOfItems: sites.length, itemListOrder: "https://schema.org/ItemListOrderAscending", itemListElement: sites.map((site) => ({ "@type": "ListItem", position: site.rank, item: { "@type": "Service", name: site.name, url: site.url, description: `${site.name}，推荐序 ${site.rank}，在线率 ${formatUptime(site.uptime)}，平均延迟 ${formatLatency(site.latencyMs)}，收录模型 ${site.modelCount} 个。` } })) },
    ...(page === 1 ? [{ "@type": "FAQPage", "@id": `${ORIGIN}/#faq`, mainEntity: FAQ.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) }] : [])
  ];
}

function renderRankingPage({ page, totalPages, pageSites, allSites, updatedDate }) {
  const first = pageSites[0]?.rank || 0;
  const last = pageSites.at(-1)?.rank || 0;
  const canonical = pageUrl(page);
  const title = page === 1
    ? `AI 中转站评测｜${allSites.length} 家在线率、延迟与模型对比（${updatedDate.slice(0, 7).replace("-", ".")}）`
    : `${SITE_NAME}第 ${page} 页｜评测排名 ${first} 至 ${last} 的在线率与延迟`;
  const description = page === 1
    ? `AI 中转站评测：按在线率、平均延迟、模型覆盖、用户评分与退款发票政策横向对比 ${allSites.length} 家站点，公开数据口径与缺失值处理，附倍率换算公式和接入前检查清单。`
    : `${SITE_NAME}第 ${page} 页，展示第 ${first} 至 ${last} 名的 API 中转站，逐项列出在线率、平均延迟、模型数量、用户评分、退款与发票政策，并说明缺失数据如何处理、名次为何不能当作质量结论。`;
  const graph = baseGraph({ canonical, title, description, updatedDate, sites: pageSites, page, breadcrumb: page === 1 ? [{ name: SITE_NAME, url: canonical }] : [{ name: SITE_NAME, url: `${ORIGIN}/` }, { name: `第 ${page} 页`, url: canonical }] });
  const pageOpening = page === 1 ? renderHero(siteStats(allSites), updatedDate) : `<nav class="breadcrumbs" aria-label="面包屑"><a href="/">${SITE_NAME}</a><span>/</span><span aria-current="page">第 ${page} 页</span></nav><section class="page-intro"><p>RANKING PAGE ${page}</p><h1>${SITE_NAME}第 ${page} 页</h1><span>推荐序 ${first}–${last}，数据日期 ${updatedDate}</span></section>`;
  const ranking = page === 1
    ? `<section class="review-ranking" id="ranking" aria-label="API 中转站详细评测">${renderRankingSidebar(pageSites)}<div class="review-feed">${pageSites.map((site) => renderReviewCard(site, updatedDate)).join("")}${renderPagination(page, totalPages)}</div>${renderFilterSidebar()}</section>`
    : `<section class="section ranking-section" id="ranking" aria-labelledby="ranking-title"><div class="ranking-head"><div><p>API DIRECTORY</p><h2 id="ranking-title">推荐序 ${first}–${last}</h2><span>继续浏览已收录的 API 中转服务。</span></div><div class="ranking-note"><i></i><span>第 ${page}/${totalPages} 页 · 共 ${allSites.length} 家</span></div></div><div class="station-grid">${pageSites.map(renderCard).join("")}</div>${renderPagination(page, totalPages)}</section>`;
  const pageClosing = page === 1 ? renderSharedChecklist() + renderPricingGuide() + renderMethodology() + renderGuide() + renderFaq() : "";
  return `<!doctype html><html lang="zh-CN">${head({ title, description, canonical, prev: page > 1 ? pageUrl(page - 1) : "", next: page < totalPages ? pageUrl(page + 1) : "", graph })}<body class="ranking-page">${header("ranking")}${transitNav()}<main id="main-content"><div class="page-gutter">${pageOpening}${ranking}${pageClosing}</div></main>${footer(updatedDate)}</body></html>`;
}

function renderTopicPage({ topic, matches, updatedDate }) {
  const canonical = `${ORIGIN}/topics/${topic.slug}/`;
  const shown = matches.slice(0, TOPIC_STATIC_LIMIT);
  const title = `${topic.label}评测｜${matches.length} 家在线率与延迟对比`;
  const description = `${topic.label}评测与横评：${topic.intro} 本页对比 ${matches.length} 家相关站点的在线率、平均延迟、模型数量、用户评分、退款与发票政策，并说明协议核对、真实任务测试、倍率换算和小额充值方法。`;
  const graph = baseGraph({ canonical, title, description, updatedDate, sites: shown, breadcrumb: [{ name: SITE_NAME, url: `${ORIGIN}/` }, { name: topic.label, url: canonical }] });
  const itemList = graph.find((node) => node["@type"] === "ItemList");
  if (itemList) itemList.numberOfItems = matches.length;
  const shownNote = matches.length > shown.length
    ? `默认展示前 ${shown.length} 家（共 ${matches.length} 家相关站点），可使用上方搜索与筛选工具查看全部。`
    : "以下站点因名称、简介或模型标签与该专题匹配。";
  return `<!doctype html><html lang="zh-CN">${head({ title, description, canonical, graph })}<body>${header(topic.slug)}<main id="main-content"><div class="page-gutter"><nav class="breadcrumbs" aria-label="面包屑"><a href="/">${SITE_NAME}</a><span>/</span><span aria-current="page">${topic.label}</span></nav><section class="topic-hero"><p>MODEL API DIRECTORY</p><h1>${topic.label}推荐</h1><p>${escapeHtml(topic.intro)}</p><div><strong>${matches.length}</strong><span>家相关站点</span></div></section><section class="topic-advice"><h2>${topic.label}怎么选？</h2><p>先确认具体模型版本、接口协议和必需功能，再用同一组真实任务测试高峰期成功率、首字延迟、完整输出和账单。排名只用于建立候选集，充值前仍需独立核验。</p></section><section class="section ranking-section"><div class="ranking-head"><div><p>RELATED API STATIONS</p><h2>${topic.label}相关站点</h2><span>${shownNote}</span></div></div><div class="station-grid">${shown.map(renderCard).join("")}</div></section>${renderFaq()}</div></main>${footer(updatedDate)}</body></html>`;
}

function renderLlmsTxt({ sites, totalPages, updatedDate }) {
  return `# ${SITE_NAME}（apizhongzhuan.github.io）

> 按在线率、平均延迟、模型覆盖、用户评分与退款发票政策横向整理 ${sites.length} 家 AI API 中转站（数据日期：${updatedDate}）。

## 核心页面
- [首页：Top 10 深度字段评测与倍率换算说明](${ORIGIN}/)
- [完整榜单分页：第 2 页至第 ${totalPages} 页](${ORIGIN}/page/2/)

## 按模型专题
${TOPICS.map((topic) => `- [${topic.label}评测](${ORIGIN}/topics/${topic.slug}/): ${topic.intro}`).join("\n")}
`;
}

function minifyCss(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([{}:;,>])\s*/g, "$1").replace(/;}/g, "}").trim() + "\n";
}

function sitemap(urls, updatedDate) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url, index) => `  <url><loc>${url}</loc><lastmod>${updatedDate}</lastmod><changefreq>daily</changefreq><priority>${index === 0 ? "1.0" : "0.8"}</priority></url>`).join("\n")}\n</urlset>\n`;
}

async function cleanDirectories(root, validNames) {
  let entries = [];
  try { entries = await readdir(root, { withFileTypes: true }); } catch (error) { if (error.code !== "ENOENT") throw error; }
  await Promise.all(entries.filter((entry) => entry.isDirectory() && !validNames.has(entry.name)).map((entry) => rm(path.join(root, entry.name), { recursive: true, force: true })));
}

async function build() {
  if (SHOULD_SYNC) await syncData();
  const payload = JSON.parse(await readFile(DATA_PATH, "utf8"));
  validate(payload);
  const updatedDate = validDate(payload.updatedDate) || new Date().toISOString().slice(0, 10);
  const normalized = payload.sites.map(normalize).sort((a, b) => a.sourceRank - b.sourceRank).slice(0, MAX_SITES);
  const sites = normalized.map((site, index) => ({ ...site, rank: index + 1 }));
  const totalPages = 1 + Math.ceil(Math.max(0, sites.length - HOME_SIZE) / PAGE_SIZE);
  await cleanDirectories(PAGE_ROOT, new Set(Array.from({ length: totalPages - 1 }, (_, index) => String(index + 2))));
  await cleanDirectories(TOPIC_ROOT, new Set(TOPICS.map((topic) => topic.slug)));
  await atomicWrite(path.join(ROOT, "assets", "styles.min.css"), minifyCss(await readFile(path.join(ROOT, "assets", "styles.css"), "utf8")));
  await atomicWrite(path.join(ROOT, "assets", "directory.json"), JSON.stringify(sites.map(site => ({
    rank: site.rank, name: site.name, url: site.url, models: site.models,
    topics: TOPICS.filter(topic => topicMatches(site, topic)).map(topic => topic.slug),
    uptime: site.uptime, latencyMs: site.latencyMs, modelCount: site.modelCount,
    supportsRefund: site.supportsRefund, supportsInvoice: site.supportsInvoice,
    html: renderCard(site)
  }))));
  for (let page = 1; page <= totalPages; page += 1) {
    const pageSites = page === 1 ? sites.slice(0, HOME_SIZE) : sites.slice(HOME_SIZE + (page - 2) * PAGE_SIZE, HOME_SIZE + (page - 1) * PAGE_SIZE);
    const target = page === 1 ? path.join(ROOT, "index.html") : path.join(PAGE_ROOT, String(page), "index.html");
    await atomicWrite(target, renderRankingPage({ page, totalPages, pageSites, allSites: sites, updatedDate }).replace(page === 1 ? '<section class="review-ranking"' : '<section class="section ranking-section"', `${renderControls()}${page === 1 ? '<section class="review-ranking"' : '<section class="section ranking-section"'}`));
  }
  for (const topic of TOPICS) {
    const matches = sites.filter((site) => topicMatches(site, topic));
    await atomicWrite(path.join(TOPIC_ROOT, topic.slug, "index.html"), renderTopicPage({ topic, matches, updatedDate }).replace('<section class="section ranking-section"', `${renderControls(topic.slug)}<section class="section ranking-section"`));
  }
  const urls = [...Array.from({ length: totalPages }, (_, index) => pageUrl(index + 1)), ...TOPICS.map((topic) => `${ORIGIN}/topics/${topic.slug}/`)];
  await atomicWrite(path.join(ROOT, "llms.txt"), renderLlmsTxt({ sites, totalPages, updatedDate }));
  await atomicWrite(path.join(ROOT, "sitemap.xml"), sitemap(urls, updatedDate));
  process.stdout.write(`已生成 ${sites.length} 家站点、${totalPages} 个榜单分页、${TOPICS.length} 个专题页；数据日期 ${updatedDate}\n`);
}

await build();
