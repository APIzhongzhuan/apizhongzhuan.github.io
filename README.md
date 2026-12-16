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
- GitHub Actions 每天北京时间 09:13、13:13、17:13、21:13 同步并部署

## 本地使用

Node.js 22。先设置环境变量 `EXPORT_DATA_API_KEY`，再执行：

```bash
npm ci --ignore-scripts
npm run sync
npm test
python3 -I -m http.server 8080 --bind 127.0.0.1 --directory _site
```

首次构建需要鉴权同步；已有本地 `data.json` 时可改用 `npm run build` 离线重建。快照仅作临时输入，不提交、不上传为 artifact。`assets/directory.json` 是公开的筛选索引，不包含来源描述、整张卡片 HTML 或原始接口响应。

## 自动同步与 Pages 部署

1. 在仓库 Settings → Secrets and variables → Actions 添加 `EXPORT_DATA_API_KEY`（不含 `Bearer ` 前缀），并在 Settings → Pages → Source 选择 **GitHub Actions**。
2. 推送 `main`、手动运行或每天北京时间 09:13、13:13、17:13、21:13 触发。工作流检出最新 `main`，先检查 Git 跟踪文件，再同步、构建、测试，仅上传白名单校验过的 `_site/`。不自动提交数据。上游失败或 `main` 已前进时不发布，修复后可手动补跑。
3. IndexNow 对比线上搜索索引和 sitemap，检测到变化且部署成功后才提交。HTTP 200 或 202 表示收到请求，不代表已收录。GitHub 可能在公开仓库连续 60 天无活动后停用定时任务，请留意 Actions 运行记录。
