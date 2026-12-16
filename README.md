# Sseaan

[![CI](https://img.shields.io/github/actions/workflow/status/sseaan/Homepage/ci.yml?style=flat&label=CI&labelColor=171717&color=2f6f45&logo=githubactions&logoColor=ffffff)](https://github.com/sseaan/Homepage/actions/workflows/ci.yml) [![Astro](https://img.shields.io/github/package-json/dependency-version/sseaan/Homepage/astro?style=flat&label=Astro&labelColor=171717&color=BC52EE&logo=astro&logoColor=ffffff)](https://astro.build/) [![Node](https://img.shields.io/badge/Node-24.18.0-81A1C1?style=flat&labelColor=171717&logo=nodedotjs&logoColor=ffffff)](https://nodejs.org/) [![License](https://img.shields.io/badge/License-AGPL--3.0-4C566A?style=flat&labelColor=171717&logo=opensourceinitiative&logoColor=ffffff)](LICENSE)

轻量、克制、持续维护的个人主页：Home / Projects / Blog / Ech0 / About 五个入口，Astro 静态生成。

极简黑白为底，只用细线与留白分隔内容；暖橙只手绘笔触里出现，作为页头、返回箭头、星号和圈选的批注。内容以 Markdown 管理，评论、动态和全站音乐分别在浏览器端连接独立服务，主站保持纯静态。

> 这是个人站点，不是可直接套用的通用主题。站点信息、导航、首页文案和社交链接都集中在 `src/config` 与 `src/data`，修改内容不需要改模板。

## 链接

- 线上站点：<https://www.ssean.cn>
- 仓库地址：<https://github.com/sseaan/Homepage>
- 工程规范与验收清单：[AGENT.md](./AGENT.md)
- Markdown 排版示例（草稿，不公开发布）：[`src/content/blog/markdown-guide.md`](./src/content/blog/markdown-guide.md)

## 预览

<p align="center">
  <img src=".github/assets/preview-light.png" width="49%" alt="浅色首页" />
  <img src=".github/assets/preview-dark.png" width="49%" alt="深色首页" />
</p>

## 特性

- **五个入口**：Home、Projects、Blog、Ech0、About；Header、页脚和页面容器共用 60rem 栏宽，首页经历为 44rem 窄栏，文章正文 40rem。
- **项目页**：`/projects/` 用三列书签卡片展示 Nexthrum、Voxi、HappyRun、GDUT-Helper、powguard 与煎蛋 RSS；每张卡片含 4:3 预览、状态、域名/平台、技术栈和源码/下载入口。
- **极简视觉**：纯色纸面、灰阶、1px 发丝分隔线、直角；无底纹、无渐变光晕、无阴影卡片，手绘装饰只出现在少量位置。
- **三态主题**：自动 → 白天 → 黑夜，点一次切换一次，首屏内联脚本避免闪烁。
- **Markdown 博客**：Content Collections + Zod 校验，支持草稿过滤、标签、阅读时长、RSS、sitemap、上一篇/下一篇和右侧树状目录。
- **RSS 订阅页**：`/rss/` 是与站点同主题的订阅说明页，可一键复制 `/rss.xml` 地址；订阅器仍直接读 `/rss.xml`。
- **Markdown 扩展**：提示块、`==高亮==`、行内/整段剧透、折叠、图注、画廊、任务列表、代码块语言/行号/复制按钮。
- **共享图片灯箱**：Blog 与 Ech0 共用一套 `<dialog>`，支持同组切换、Esc 关闭、焦点回归和滚动锁定。
- **文章分享**：X、邮件、生成分享卡片、复制链接；分享卡片是 1080px 宽的 PNG，可下载或长按保存。
- **全站音乐**：可选接入 MetingAPI；通过「听歌」入口打开全局歌单，支持随机、音量、同步歌词与进度控制，并借助 ClientRouter 跨页继续播放；文章可用 frontmatter 覆盖为单曲/歌单并默认显示封面播放器。
- **跨页无缝**：ClientRouter 导航保留主题、音乐播放器与播放进度；页面级脚本在导航后重新初始化，灯箱、评论、Ech0、目录和分享卡片不会失效。
- **友链**：卡片显示站点图标，加载失败回退名称首字母；About 页提供本站友链信息、默认展开的交换说明和折叠的失效说明。
- **Ech0 动态**：浏览器读取公开 Atom Feed，先经原生 Sanitizer API 白名单清洗（Safari 等才回退 DOMPurify），按图片数量自动切换单图、轮播和宫格。
- **Twikoo 评论**：自托管固定版本客户端，懒加载、独立错误状态，主题切换不丢失草稿。
- **可访问性**：键盘焦点、跳转链接、减少动效、语义化状态提示和响应式布局。
- **质量保障**：Prettier、`astro check`、Vitest + jsdom、GitHub Actions CI。

## 开始使用

### 环境要求

- Node.js **24.18.0**（推荐；最低 22.23.4；见 `.nvmrc`）
- pnpm **12.18.0+**

> 本机如果同时装了 Node 26 等更新版本，`pnpm check` 依赖的 WASM 运行时可能崩溃；使用 Node 24.18.0 运行检查。

### 快速开始

```bash
pnpm install
cp .env.example .env   # 可选：评论 / 音乐需要时再填
pnpm dev               # http://localhost:4321
```

### 常用命令

| 命令                | 用途                                   |
| ------------------- | -------------------------------------- |
| `pnpm dev`          | 启动本地开发服务器                     |
| `pnpm build`        | 生成静态站点到 `dist/`                 |
| `pnpm preview`      | 预览构建产物                           |
| `pnpm check`        | Astro 类型 / 模板检查                  |
| `pnpm test`         | Vitest 单元测试                        |
| `pnpm format`       | Prettier 格式化                        |
| `pnpm format:check` | 检查格式（CI 使用）                    |
| `pnpm mock:twikoo`  | 启动本地 Twikoo mock，用于评论样式验收 |

## 部署

### EdgeOne Makers

1. 导入 GitHub 仓库，Framework Preset 选择 **Astro**。
2. 安装命令：`pnpm install --frozen-lockfile`。
3. 构建命令：`pnpm build`；输出目录：`dist`。
4. Node 版本选择 **24.18.0**（EdgeOne 的 22.11 / 22.17 / 22.21 都低于 Astro 7 要求的 22.23.4；24.18.0 已实测通过）。
5. 在 `main` 分支开启 Auto Deploy。
6. 设置生产环境变量 `SITE_URL=https://www.ssean.cn`（不要以 `/` 结尾），或在 `astro.config.mjs` 中修改默认域名。

静态站点不依赖 SPA fallback，`/about`、`/blog`、`/blog/<slug>` 可以直接访问和刷新。

### CI

`.github/workflows/ci.yml` 会执行：

- `pnpm install --frozen-lockfile`
- `pnpm format:check`
- `pnpm check`
- `pnpm test`
- `pnpm build`

EdgeOne 的自动部署由 push 触发；如果平台不等待 checks，建议用分支保护只合并通过 CI 的提交。

### 环境变量

| 变量                   | 何时需要            | 说明                                                                                                  |
| ---------------------- | ------------------- | ----------------------------------------------------------------------------------------------------- |
| `SITE_URL`             | 生产环境建议设置    | canonical、Open Graph、RSS、sitemap 的绝对地址；默认 `https://www.ssean.cn`                           |
| `PUBLIC_TWIKOO_ENV_ID` | 需要覆盖评论后端时  | Twikoo 后端根地址；未设置时使用 `src/config/site.ts` 中的值                                           |
| `PUBLIC_METING_API`    | 需要覆盖音乐 API 时 | MetingAPI 入口完整地址，默认 `https://api.injahow.cn/meting/`，直接追加查询参数，需允许浏览器跨域 GET |

`PUBLIC_` 变量会进入浏览器构建产物，不要放密钥。Twikoo `envId` 和 MetingAPI 地址本身是公开地址。

> 从旧版 api-enhanced 迁移时，删除 `PUBLIC_NETEASE_API_BASE` 并改用 `PUBLIC_METING_API` 即可，通常直接使用默认地址，无需自建音乐后端。

## 配置与入口

### 站点信息

- `src/config/site.ts`：站点名、描述、域名、导航、社交链接、页脚、备案、Ech0、Twikoo、全站歌单。
- `src/data/home.ts`：首页简介、经历、兴趣、游戏。
- `src/data/projects.ts`：项目说明、技术栈、链接与预览图映射（图片在 `src/assets/projects/`）。
- `src/data/about.ts`：About 正文、正在做的事、技术分组与语言。
- `src/data/friends.ts`：友链、本站友链信息、交换友链与失效说明。
- `astro.config.mjs`：`site`、sitemap、Markdown processor 与 Shiki 双主题。

未填写 `href` 的社交平台不会渲染；`author.avatar` 为 `null` 时会显示内置的手绘机器人占位。

### 目录结构

```text
src/
├── components/
│   ├── site/       Header、Footer、PageNav、Avatar
│   ├── home/       首页区块与经历/兴趣/游戏行
│   ├── blog/       文章行、目录、分享、Markdown 增强
│   ├── music/      全站歌单面板 / 文章封面播放器
│   ├── media/      全站共享 Lightbox
│   ├── comments/   Twikoo 评论区
│   ├── icons/      Icon 与本地 SVG 路径
│   ├── doodles/    手绘圈选、箭头、星号
│   ├── splash/     点阵开屏
│   └── theme/      三态主题控制
├── content/blog/   Markdown 文章
├── layouts/        BaseLayout、BlogLayout
├── pages/          /、/projects、/about、/ech0、/blog、/blog/[...slug]、/rss/、/rss.xml、/404
├── config/site.ts  站点级配置
├── data/           首页、项目、About、友链与交换说明
├── lib/            Ech0、Markdown 扩展、网易云解析与播放器逻辑
├── styles/         tokens / themes / global / music / prose-extras / comments / ech0
└── content.config.ts
```

## 内容与写作

### 新增文章

在 `src/content/blog/` 新建 `.md`：

```yaml
---
title: 文章标题
summary: 一到两句话概括文章内容。
pubDate: 2026-11-08
updatedDate: 2026-11-10 # 可选
tags:
  - 随笔
draft: false # true 时不会出现在列表、RSS、sitemap
# music: https://music.163.com/song?id=... # 可选，见「音乐播放器」
---
正文使用 Markdown。
```

- `title`、`summary`、`pubDate` 必填；字段错误会让构建失败并指出文件。
- `summary` 是纯文本，用于列表、文章摘要和 RSS description，不按 Markdown/HTML 渲染。
- **摘要里出现 `冒号+空格` 时必须用引号包住整段**，否则 YAML 会解析失败。
- 文章 URL 是 `/blog/<文件名>`；发布后不要改文件名，评论线程依赖稳定 pathname。
- `draft: true` 不会生成公开页面，也不会进入列表、RSS、sitemap。
- 文章图片支持灯箱；文末有上一篇/下一篇、分享卡片、复制链接和评论。

### Markdown 扩展

文章正文支持：

| 语法                             | 效果                                             |
| -------------------------------- | ------------------------------------------------ |
| `:::note[标题] ... :::`          | 提示块，支持 `note` / `tip` / `info` / `warning` |
| `{icon=✨}` / `data-icon="none"` | 自定义或隐藏提示块图标                           |
| `==文字==`                       | 高亮，可包含 `**粗体**`                          |
| `:spoiler[文字]`                 | 行内剧透，点击显示                               |
| `:::spoiler ... :::`             | 整段剧透                                         |
| `:::details[标题]{open} ... :::` | 折叠内容，可默认展开                             |
| `<figure>` + `<figcaption>`      | 带图注的图片                                     |
| `<ul class="gallery cols-2">`    | 两列/三列画廊，灯箱同组切换                      |

代码块会自动加语言、行数、行号和复制按钮；外链自动在新标签页打开。`7:2`、`3.5:2.5` 等普通比分直接书写，无需转义。完整示例和可直接复制的写法见仓库内草稿 [`markdown-guide.md`](./src/content/blog/markdown-guide.md)（`draft: true`，不在线上发布）。

实现位置：

- `src/lib/remark-markdown-extras.mjs`
- `src/components/blog/MarkdownEnhance.astro`
- `src/styles/prose-extras.css`
- `astro.config.mjs` 中的 `unified()` processor

### 图片与分享

- Blog 正文图片托管在 S3 / CDN：`https://img.mvr.cc/blog/<Post>/...`，Markdown 中使用完整 URL；本地文章图片副本已移除，S3 是唯一源。
- 新增或替换图片后运行 `pnpm images:size '图片的完整 HTTPS 地址'`（可传入多个地址），提交更新后的 `src/data/blog-images.json`。只有这条维护命令需要访问图片源，常规构建直接读尺寸清单。
- Markdown 图片和手写 HTML 图片默认懒加载并异步解码。首屏图片用 `<img loading="eager" ...>`，只给最重要的首屏图片设置 `fetchpriority="high"`。未登记尺寸的图片仍会显示，已手写的宽高会保留。
- 首页头像由 Astro 从 `public/images/avatar.png` 生成多档 WebP，原始 PNG 继续供友链使用。
- Blog 正文图片和 Ech0 动态共用 `src/components/media/Lightbox.astro`。
- 分享栏只有 X、邮件、分享卡片、复制链接。
- 点击生成时按需加载 `src/lib/share/` 中的 Canvas 绘制模块。卡片包含标题、摘要、正文首图、日期和站点地址；宽 1080px，配色读取当前主题令牌（深色模式生成深色卡片），可下载或长按保存。
- 首图优先使用正文首图；跨域 CDN 图片需要返回 `Access-Control-Allow-Origin`，否则卡片自动降级为不含首图的版本。

## 音乐播放器（MetingAPI）

全站播放器读取 `src/config/site.ts` 的 `music.playlist`：

```ts
music: {
  playlist: '18577886483', // 网易云歌单链接或纯数字歌单 ID；null 时不渲染
  label: '听歌', // 右下角入口按钮文字
},
```

宽屏在右下角显示「听歌」，76rem 及以下将音乐按钮放在页头主题开关旁。点击后展开歌单面板（封面、曲目列表、随机播放、上一首/播放/下一首、音量、进度条、同步歌词）；收起面板后音乐继续播放。未点击前不会请求 API，也不自动播放。

播放器依赖 Astro `ClientRouter` 和 `transition:persist` 保持同一个 `<audio>` 元素，在同一站内切换页面时音乐不会中断。歌单/歌曲信息会缓存到 `localStorage`（24 小时），歌词缓存 7 天；再次访问时不会重复请求歌单。只有首次加载不自动播放，若跳转前正在播放，进入新页面后会自动续播。

文章 frontmatter 的 `music` 会覆盖全站歌单，并在对应位置显示封面按钮。以下写法均可使用。

```yaml
music: https://music.163.com/song?id=123456
# music: '123456'                                      # 纯数字单曲 ID
# music: playlist:18577886483                          # 歌单（纯数字 ID 需要前缀）
# music: https://music.163.com/playlist?id=18577886483 # 歌单链接
```

默认使用公开服务 `https://api.injahow.cn/meting/`。如需更换公开或自建服务，可在 `.env` 或部署平台用 `PUBLIC_METING_API` 覆盖完整入口地址，地址中不要包含查询参数。

```bash
PUBLIC_METING_API=https://api.injahow.cn/meting/
```

播放器通过 GET 请求单曲（`type=song`）或歌单（`type=playlist`），并传入 `server=netease` 和 `id`。播放器直接使用响应中的 `url`、`pic`、`lrc` 链接。默认服务返回的链接不带签名，部分自建服务可能带签名。`name`、`artist`、`pic` 也分别兼容 `title`、`author`、`cover`。

注意：

- 站点为 HTTPS 时 API 地址也必须是 HTTPS。
- 浏览器需要能跨域 GET MetingAPI 地址。默认服务返回 `Access-Control-Allow-Origin: *`，不要添加会触发预检的自定义请求头，其 OPTIONS 预检返回 405。更换自建服务时同样需要允许站点跨域读取。
- 切歌时，若列表中目标曲目没有可用的音频链接，播放器会尝试刷新列表。若仍未获取到链接，播放器会提示并保留原曲。切换后若音频加载失败，播放器会提示点击播放重试。
- 音频地址会从 `http:` 升级为 `https:`；请只播放有权使用的音乐。
- 未配置 `music.playlist` 且文章没有 `music` 时，播放器完全不输出。
- 跨页连续播放依赖 ClientRouter；新增页面脚本时必须在 `astro:page-load` 后重新初始化，或使用幂等守卫，避免导航后交互失效。

## 评论（Twikoo 2.0.17）

评论后端：`https://tk.mvr.cc`（EdgeOne Makers + 自定义域名）。客户端固定在 `public/vendor/twikoo/twikoo-2.0.17.all.min.js`，不使用第三方 CDN。

- 评论区距离视口 400px 内才开始加载；加载中、空评论、脚本失败、超时、内部错误都有独立状态。
- 离开文章时停止评论区观察和计时，忽略已经过期的初始化结果。
- 评论 path 固定为 `/blog/<slug>`，同一篇文章线程稳定。
- 样式在 `src/styles/comments.css`，只用 `.comments-shell .twikoo` 前缀覆盖，不 fork 上游。

本地没有后端时可以：

```bash
pnpm mock:twikoo
PUBLIC_TWIKOO_ENV_ID=http://127.0.0.1:4323 pnpm build
pnpm preview
```

本地验收时，从文章加载评论 → 经 Blog 列表进入另一篇 → 前进/后退，核对评论输入、工具栏及列表布局，并确认评论 path 不变。

<details>
<summary><strong>重新部署 Twikoo 后端</strong></summary>

1. 下载官方 [twikoo-edgeone-makers.zip](https://github.com/twikoojs/twikoo/raw/main/templates/edgeone-makers/twikoo-edgeone-makers.zip)（不要解压）。
2. EdgeOne Makers 控制台 → 项目 → 直接上传 → 上传 ZIP。
3. 在项目设置把 Node.js 版本改为 `24.18.0`，重新部署。
4. 绑定自定义域名并强制 HTTPS；平台默认域名只有 3 小时预览。
5. 访问后端根地址，出现「Twikoo 云函数运行正常」后，把地址填入 `PUBLIC_TWIKOO_ENV_ID` 并重新部署主站。

</details>

<details>
<summary><strong>已知限制</strong></summary>

- EdgeOne Makers 版 Twikoo 不支持 Akismet、腾讯云内容审核和 AI；垃圾评论需要人工审核或关键词规则。
- 邮件通知需要 SendGrid / MailChannels 或部署包内的 SMTP 桥接，直连 SMTP 不可用。
- 主站重新部署不会更新评论后端；升级 Twikoo 需要单独重新部署并做样式回归。
- 评论会收集昵称、邮箱和 IP 归属地；可在管理面板关闭地区/UA 展示。

</details>

## Ech0（公开动态）

`/ech0` 在浏览器中读取 `https://echo.ssean.cn/rss`，不经过主站服务端，构建不依赖 Ech0 在线。

- 请求带 `credentials: 'omit'`，10 秒超时；按时间倒序、按 id 去重，默认展示 10 条。
- 加载中、空 Feed、网络失败、超时、解析失败都有独立状态和重试入口。
- Feed HTML 走原生 Sanitizer API 白名单清洗（浏览器缺失时才加载 DOMPurify）；script、style、iframe、事件属性和非 http(s) 链接都会被移除。
- 内部链接和图片升级为 HTTPS；图片使用懒加载和 `referrerpolicy="no-referrer"`，加载失败自动移除但保留正文。
- 离开页面时取消 Feed 请求和轮播监听。Feed 先去重、排序和截断，再逐条清洗展示内容。
- 图片按数量重排：1 张单图、2–4 张横向轮播、5 张以上 3 列宫格；超过 9 张时第 9 格显示剩余数量并链接回原站。
- 多个标签从正文抽出，横向排列在正文下方。
- 外链统一 `target="_blank"` + `rel="noopener noreferrer nofollow ugc"`。

列表根据显示宽度和像素密度选择 WebP 预览，灯箱使用原图。

- `img.mvr.cc/ech0/images/` 下无查询参数的常规图片使用图床实时缩放。其他来源保留原始地址。
- 对 Ech0 本机存储的图片，可运行 `pnpm images:ech0` 增量生成最近 10 条动态的预览。将 `public/images/ech0/` 和 `src/data/ech0-thumbnails.json` 一起提交。该命令独立于构建，尚未生成预览的新图片直接显示原图。
- 预览失败时重试一次原图。原图也失败时按剩余图片重排，更新轮播页码，保留正文和原站入口。

`src/config/site.ts` 的 `ech0` 包含 `feedUrl`、`siteUrl`、`maxItems`、`requestTimeoutMs`。

如果 Ech0 关闭 CORS，`/ech0` 会显示失败状态和原站入口，不影响其它页面。不要通过关闭浏览器安全策略解决；可改为服务端代理或直接展示 Ech0 原站。

<details>
<summary><strong>测试覆盖</strong></summary>

`pnpm test` 使用 `tests/fixtures/` 中的合成 Atom 覆盖：排序/去重/截断、非法日期、空 Feed、无效 XML、恶意标签与事件、危险协议、内部 http 升级、data URI 图片、纯文本 content。CI 不依赖真实 Feed。

</details>

## 视觉与主题

- 颜色以中性灰阶 + 纸白 / 近黑为底，暖橙只用于手绘；区块刻线与 hover 点缀使用一组 `--accent-*` 令牌。
- 全站 60rem 内容栏；首页经历为 44rem 窄栏；项目页根据屏幕宽度显示一到三列卡片；文章正文 40rem，带右侧目录时使用 40rem + 12rem 双栏。
- 区块用细线和行式列表分隔；项目页用细边书签卡片，预览为 4:3，hover 只做 1px 抬升与轻阴影。
- 文章目录是右侧 12rem 的细线树状列表，顶部一条橙色阅读进度条，当前节用橙条和序号标出。脚本会在滚动结束和正文尺寸变化后校准位置，无脚本时支持 `:target-current` 的浏览器可原生高亮。
- 音乐面板顶部有三色刻线（暖橙 / 靛蓝 / 松绿）和暖色正在播放区，播放、进度、曲目高亮统一用暖橙。
- 首页名字使用自托管的 **Great Vibes**（SIL OFL，来自 `@fontsource/great-vibes`，只加载 latin 400 子集），许可证见 `public/fonts/GreatVibes-LICENSE.txt`。
- 主题顺序固定为 **自动 → 白天 → 黑夜**；首屏由 `ThemeInit` 写回 `data-theme`，无 JS 时跟随系统。
- 首页在 40rem 及以下将签名与头像并排，仅在文章列表中展示最新文章。页头在 36rem 及以下分两行，页面为锚点统一预留页头高度。
- 点阵开屏只在首页播放，约 0.8 秒。每个会话最多播放一次，启用减少动效时跳过。
- 手绘 `Doodle.astro` 提供 `underline / squiggle / arrow / arrow-left / arrow-down / asterisk / star / circle / ring / bracket / divider`，按需取用，不要每个标题都挂装饰。

## 质量与维护

```bash
pnpm format:check
pnpm check
pnpm test
pnpm build
```

测试覆盖 Ech0 解析、图片降级、Markdown 扩展、文章图片、分享卡片排版、网易云链接解析、地址缓存和切歌状态。CI 与本地使用同一组命令；发布前至少跑一次完整链。

## 字体与许可

- 代码遵循仓库 [LICENSE](./LICENSE)，为 **GNU AGPL v3.0**。
- 文章、图片和站点文案如无特别说明，版权归作者所有。
- Great Vibes 使用 SIL Open Font License 1.1，许可证见 `public/fonts/GreatVibes-LICENSE.txt`。
- Twikoo 客户端为 MIT；Ech0、Astro、Lucide 等依赖遵循各自许可证。

## 致谢

- README 结构与主题表达参考 [cxro/astro-whono](https://github.com/cxro/astro-whono)。
- 早期排版密度参考 [sn0w.fyi](https://sn0w.fyi/)。
- 感谢 [Astro](https://astro.build/)、[Twikoo](https://github.com/twikoojs/twikoo)、[Ech0](https://github.com/lin-snow/Ech0)、[Lucide](https://lucide.dev/) 和 [Fontsource](https://fontsource.org/)。
