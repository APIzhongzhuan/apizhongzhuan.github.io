# API中转站介绍和推荐

API 中转站介绍、推荐与排名站点，部署到 GitHub Pages。

## 特性

- 最多展示 360 家站点，首页详细展示前 10 家，后续每页 40 家
- 默认遵循数据快照的排名顺序
- 卡片简介由结构化指标重新生成，不直接复用数据快照中的描述原文
- GPT、Claude、Codex、Gemini、DeepSeek、Qwen、Kimi 静态专题页
- Canonical、Open Graph、Twitter Card、JSON-LD、FAQ、分页关系、robots.txt 和 sitemap.xml
- 完整内容直接写入 HTML；客户端 JavaScript 增强全站搜索、模型/退款/发票组合筛选、指标排序、结果分页和简约表格
- 筛选条件保存在 URL，支持刷新和分享；专题页限定在当前专题筛选
- 首页价格支持模型筛选、价格排序及卡片内图表切换；广告关闭状态保存在当前浏览器
- 公开筛选索引为 `assets/directory.json`，随构建更新，不依赖发布原始数据快照；脚本不可用时仍可浏览静态榜单
- GitHub Actions 每天北京时间约 09:17 同步并部署

## 本地使用

```bash
npm ci
npm run build
npm test
```

同步最新数据并构建（上游不可用时会让构建失败，避免悄悄发布过期数据）：

```bash
npm run sync
```

## 自动同步与 Pages 部署

- **推送到 `main`**：从任务开始时最新的 `main` 检出已提交的 `data.json`，不请求上游、不写回仓库。构建和测试通过后部署，避免排队的旧推送把网站回滚。
- **定时或手动同步**：每天 **01:17 UTC（北京时间 09:17）**，或手动选择 `main` 运行时，先执行 `npm run sync` 和 `npm test`。数据变化时只提交 `data.json`；部署使用这次测试通过的 Pages 产物，不依赖机器人推送触发第二次构建。其他分支不会同步或部署。
- **没有变化时**：通常不提交。仅当 `main` 最新提交的提交者时间距今**超过 30 天**，才更新 `.github/last-successful-sync.txt`，记录此次成功检查的 UTC 时间和已验证的 `data.json` 的 SHA-256。不创建空提交，也不把这个记录或原始快照发布到网站。

- **IndexNow**：定时或手动同步发现数据变化，且 Pages 部署成功后，`notify-indexnow` 会把本次部署的 `sitemap.xml` 中的页面批量提交给 IndexNow。验证文件随网站发布到根目录，无需配置 GitHub Secret。数据未变或仅推送代码时不重复通知。HTTP 200 或 202 表示请求已收到，不代表已收录；若通知失败，可在该次 Actions 运行中重跑失败的任务，无需重新部署。

### 启用、补跑与排错

1. 确认默认分支为 `main`，工作流已合入该分支；在 **Settings → Actions → General** 启用 Actions，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
2. 在 **Actions → Build and deploy GitHub Pages** 查看运行记录。公开仓库连续 60 天无仓库活动时，GitHub 可能停用定时工作流；30 天检查记录用于避免长期没有提交，但不能自行恢复已停用的工作流。如果页面显示 **Enable workflow**，先启用，再点 **Run workflow**，选择 **main** 补跑。定时触发并非准点保证：高负载时可能延迟或漏跑，排队等待的运行也可能被更新的运行替换。
3. 构建只需读权限；仅需要提交时，写回任务才申请 `contents: write`。仓库/组织的 Actions 策略以及 `main` 的分支保护或规则集必须允许 `GITHUB_TOKEN` 直接推送。若规则要求 PR、签名或限制推送者，不要强推或绕过规则；请由维护者按仓库策略处理变更，再从最新 `main` 补跑。部署任务单独申请 Pages 写入和 OIDC 权限，并受 `github-pages` 环境规则限制。
4. 上游不可用或构建、测试失败时，不写回也不部署；需要写回但推送失败（包括 `main` 已前进）时也不部署。部署前会再核对 `main`，不会用已知过期的产物覆盖线上版本。修复原因后请**新开一次** `main` 手动运行，以重新同步和验证；如果只是 Pages 部署失败，已成功写回的提交不会撤销，原线上版本保持不变，直到部署成功。
