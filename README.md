# TVBox Web（Vue 3 + Vite 纯静态版）

纯静态、无后端的网页版 TVBox。**应用不内置任何片源、也不预置任何订阅地址**，首次打开需自己在设置页填入订阅地址才能使用点播与豆瓣热播。支持桌面端与移动端响应式布局，可部署到任意静态托管平台。

## 快速开始

```bash
npm i
npm run dev
```

浏览器打开终端显示的地址（默认 `http://localhost:5173`）。

## 首次使用配置

1. 打开应用，首页会显示引导卡片，提示尚未配置数据源。
2. 进入「设置」页，在「订阅地址 (JSON)」输入框填入你自己的 TVBox 订阅地址（需为返回 `sites` 数组的 JSON）。
3. 点击「加载订阅」，成功后首页会自动出现豆瓣热播榜单，搜索/播放功能启用。
4. 如需移除配置，点击「清空配置」。

> 豆瓣热播榜单通过订阅源 api 中使用的中转域名转发请求，因此必须先配置订阅地址才会加载；豆瓣图片使用 `img1.doubanio.com` 域名以规避防盗链。

## 构建与部署

```bash
npm i
npm run build
```

构建产物在 `dist/` 目录。已配置相对路径（`base: './'`）与 Hash 路由（`createWebHashHistory`），可整目录上传，无需服务器 rewrite 规则。

### Cloudflare Workers（Workers Builds，推荐）

仓库已内置 `wrangler.jsonc`，其中 `assets.directory` 指向 `./dist`，并设置了 SPA 回退。

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Workers** → **Connect to Git**
2. 选择仓库 `tyuecode/TVBox-web`，分支 `main`
3. 构建配置（**关键**）：

   | 配置项 | 值 |
   |---|---|
   | Build command | `npm run build` |
   | **Deploy command** | `npx wrangler deploy`（保持默认，**不要填 `dist`**） |

   > ⚠️ Workers 项目**没有**「Build output directory」字段。把 `dist` 填到 Deploy command 会导致
   > `/bin/sh: dist: not found` 部署失败。静态资源目录由 `wrangler.jsonc` 的 `assets.directory` 指定。

4. 保存并部署。之后每次 `git push` 自动重新部署

### Cloudflare Pages（备选）

若使用 Pages 而非 Workers：

| 配置项 | 值 |
|---|---|
| Framework preset | `Vue`（或 `None`） |
| Build command | `npm run build` |
| Build output directory | `dist` |

> Pages 与 Workers 的字段不同：Pages 才有「Build output directory」。

### 关于 `_headers`

`_headers` 位于 `public/` 目录，Vite 构建时会原样复制到 `dist/`，Cloudflare 再从 `dist/` 读取并应用其中的缓存与安全响应头。

> 注意：放在仓库根目录是**无效**的 —— Cloudflare 只认构建产物目录（即 `dist/`）里的 `_headers`。

### 其他平台

- **Vercel / Netlify**：Build Command 填 `npm run build`，Output Directory 填 `dist`。
- **GitHub Pages**：将 `dist/` 内容推送到 `gh-pages` 分支（可用 `gh-pages` 包或 Actions）。
- **Nginx / 任意静态服务器**：把 `dist/` 内容放到站点根目录即可。

## 页面结构

| 页面 | 路由 | 说明 |
|---|---|---|
| 首页 | `/` | 豆瓣热播多榜单横滑 + 继续观看；点击影片跳转搜索并预填片名 |
| 搜索 | `/search` | 全网搜索，支持 `?q=` 预填关键词 |
| 详情 | `/detail/:siteKey/:vodId` | 线路选择、剧集列表、播放 |
| 片库 | `/library` | 收藏与播放历史 |
| 设置 | `/settings` | 订阅地址、默认源、缓存管理 |

## 已知限制

1. **需自备订阅源**：应用不内置片源，播放可用性完全取决于你填入的订阅源。
2. **源可用性波动**：第三方点播源存在偶发超时、返回错误页或搜索为空的情况，应用内置健康度评分与自动降级机制。
3. **每日请求额度**：部分中转网关有请求额度限制，应用内置并发队列、搜索节流与缓存，请勿高频刷接口。
4. **豆瓣接口限流**：豆瓣榜单为公开接口，偶发 403/限流，刷新即可；加载失败时对应榜单显示"暂时不可用"。
5. **隐私与合规**：应用仅聚合公开 JSON 元数据，不存储、不分发任何视频文件；建议仅用于个人学习与自用。
