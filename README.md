# TVBox Web

纯静态、无后端的网页版 TVBox，Vue 3 + Vite。桌面与移动端自适应。

**不内置任何片源，也不预置订阅地址** —— 首次打开需在设置页填入自己的 TVBox 订阅（返回 `sites` 数组的 JSON）才能使用。

## 开发

```bash
npm i
npm run dev          # 默认 http://localhost:5173
```

## 构建

```bash
npm run build        # 产物在 dist/
```

已用相对路径 + Hash 路由，`dist/` 可整目录上传，无需服务器 rewrite。

## 部署

**Cloudflare Workers**（仓库内置 `wrangler.jsonc`，`assets.directory` 指向 `./dist`）：

| 配置项 | 值 |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy`（保持默认） |

> Workers 没有「输出目录」字段，**不要**把 `dist` 填进 Deploy command。

**Cloudflare Pages**：

| 配置项 | 值 |
|---|---|
| Build command | `npm run build` |
| Build output directory | `dist` |

**Vercel / Netlify**：同 Pages。**Nginx**：把 `dist/` 放到站点根目录。

`_headers` 放在 `public/`，构建时复制进 `dist/` 才会被 Cloudflare 读取（放仓库根目录无效）。

## 页面

| 页面 | 路由 |
|---|---|
| 首页（豆瓣热播 + 继续观看） | `/` |
| 搜索（支持 `?q=`） | `/search` |
| 详情（线路 / 剧集 / 播放） | `/detail/:siteKey/:vodId` |
| 片库（收藏与历史） | `/library` |
| 设置（订阅、默认源、缓存） | `/settings` |

## 已知限制

- **需自备订阅源**，播放可用性取决于源本身。
- 第三方源偶发超时或返回错误页，应用内有健康度评分与降级。
- 部分中转网关有请求额度，已内置并发队列与缓存，请勿高频刷接口。
- 豆瓣榜单偶发 403/限流，刷新即可。
- 仅聚合公开 JSON 元数据，不存储、不分发视频文件，建议个人学习自用。
