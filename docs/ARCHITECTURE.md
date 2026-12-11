# JinDian Astro 前端重构架构

本文记录从 `jindianPrototype` Vue 3/Vite 多门户工程迁移到 `jindian-frontend` Astro + TypeScript 的第一版边界。迁移以现有页面行为、URL、会话与授权语义、视觉样式为基线。Astro 先承担入口、文档结构和路由，已有业务组件按页面逐步迁移，避免一次性重写造成行为漂移。

## 目标

- 保留投标、管理、品牌、合作方公共目录、运营和外部委托六个现有入口。
- 保留现有登录入口、Hash URL、返回路径、查询参数、错误与空态文案，除非迁移阶段明确记录行为调整。
- 保留共享的 PortalShell、PortalSidebar、PageHeading、ActionButton、DetailDrawer、StatusTag 视觉语言，并逐步把其展示结构改成 Astro 组件。
- 保留服务端授权作为唯一权限来源。URL、客户端配置和页面控件不决定真实身份、门户、部门或主体范围。
- 保留同源 `/api` 请求、CSRF、错误处理、会话刷新和授权范围切换语义。前端不新增一套 API 缓存或身份缓存。
- 每一个可回归阶段都能独立构建并提交，旧 Vue 工程继续作为行为基线，直到对应门户完成切换。

## 迁移策略

采用 Astro 的渐进式岛屿迁移，而不是把 Vue 页面直接改写成静态页面。

1. 先建立统一 Astro 壳、门户入口映射、全局样式、API/session 基础模块和兼容测试入口。
2. 对每个门户先迁移入口壳与登录页，再迁移布局、导航和最简单的只读页面。
3. 复杂财务、任务、文件柜、编辑器先以 Vue island 继续运行。页面级数据查询和提交仍使用现有 service 边界。
4. 一个页面完成视觉、路由、加载、错误、无权限、空态和真实浏览器验证后，再把该页面从旧 Vite 入口切到 Astro。
5. 迁移完成后再删除对应 Vue 页面和旧入口。删除前必须搜索静态 import、动态 import、样式引用、测试夹具和部署配置。

迁移阶段允许 Vue 和 Astro 共存。每个 island 只负责可见交互，服务端权限和业务请求继续由门户 adapter 负责。Astro 页面不得复制业务规则或通过角色名称猜测授权。

## 推荐目录

```text
jindian-frontend/
├─ astro.config.mjs
├─ package.json
├─ pnpm-lock.yaml
├─ tsconfig.json
├─ public/
├─ src/
│  ├─ layouts/
│  │  ├─ PortalLayout.astro
│  │  └─ LoginLayout.astro
│  ├─ pages/
│  │  ├─ bid/
│  │  ├─ admin/
│  │  ├─ brand/
│  │  ├─ public/
│  │  ├─ operations/
│  │  └─ external-entrustment/
│  ├─ components/
│  │  ├─ shell/
│  │  ├─ navigation/
│  │  ├─ feedback/
│  │  └─ islands/
│  ├─ portals/
│  │  ├─ bid/
│  │  ├─ admin/
│  │  ├─ brand/
│  │  ├─ public/
│  │  ├─ operations/
│  │  └─ external-entrustment/
│  ├─ services/
│  │  ├─ http/
│  │  ├─ identityaccess/
│  │  ├─ session/
│  │  └─ portalAdapters/
│  ├─ shared/
│  │  ├─ types/
│  │  ├─ labels/
│  │  ├─ mappings/
│  │  └─ styles/
│  └─ env.d.ts
└─ tests/
```

`src/pages` 只负责 URL、页面级数据流和布局组合。`src/portals/<portal>` 维护门户菜单、路由映射、会话边界、API adapter 和 island 装配。`src/shared` 只放与门户无关的类型、纯映射和样式。门户之间禁止互相 import 页面、业务组件、菜单或 service。

## 门户和 URL

现有工程使用 Vue Router Hash history，因此第一迁移阶段继续使用 Hash URL，避免部署端、收藏链接和返回语义变化。Astro 入口按门户分组，并通过 `PortalLayout` 装载对应的 island。

| 门户 | 现有登录入口 | 现有主要路径 | Astro 初始入口建议 |
| --- | --- | --- | --- |
| 投标 | `/login.html` | `/#/entrustments/data`、`/#/finance/...`、`/#/people` | `/bid/index.html`、`/bid/login.html` |
| 管理 | `/login.html` | `/#/organization/...`、`/#/access/...`、`/#/audit/...` | `/admin/index.html`、`/admin/login.html` |
| 品牌 | `/login.html` | `/#/finance/...`、`/#/people`、`/#/documents` | `/brand/index.html`、`/brand/login.html` |
| 合作方公共目录 | `/login.html` | `/#/projects` | `/public/index.html`、`/public/login.html` |
| 运营 | `/login.html` | `/#/supervision`、`/#/documents` | `/operations/index.html`、`/operations/login.html` |
| 外部委托 | 无内部登录 | `/e/:shortCode`、`/external/entrustment` | `/e/[shortCode].astro`、`/external/entrustment/index.astro` |

Astro 的文件路由不应擅自替换现有 hash 路由。真正切换到 history 路由要等网关 fallback、静态资源 MIME、未知资源 404、刷新和外部短链接在测试机验证完成后单独提交。

## Vue island 边界

第一阶段保留以下 Vue island 类型。

- `PortalShellIsland` 负责 PortalShell、侧栏、顶部会话区和菜单折叠。
- `PageIsland` 负责现有 Vue Page 及其页面私有组件，按路由参数接收稳定 props。
- `BusinessContextSelectorIsland` 负责品牌和投标的业务部门选择，选择后由门户 adapter 重新核验并清理旧范围查询。
- `DocumentUploadHostIsland` 负责业务附件上传、取消和范围 key。
- `AuthBoundaryIsland` 负责会话刷新、失效跳转、登录中和未授权状态。

Island 的 props 只传序列化的页面输入。真实会话、QueryClient、Pinia 和 Vue Query 仍在 island 内由门户入口创建。Astro server frontmatter 不读取浏览器 session，也不执行需要用户授权的业务查询，除非后端明确提供了同源服务端会话契约并有独立验证。

## 请求和会话

从旧工程迁移以下概念，不复制实现。

- `services/http/` 继续是唯一请求、CSRF、响应和错误处理边界。
- `services/identityaccess/` 继续维护可信身份、并发检查、退出和失效状态。
- 每个门户拥有独立的 Vue Query client 和授权 key。跨主体或部门切换时取消旧范围查询和待处理上传。
- 服务端返回的 `allowedActions` 是操作可用性的唯一来源。页面状态标签只做展示映射。
- `VITE_*` 只放公开客户端配置。秘密、令牌、私钥和后端凭据不能进入 Astro 构建产物。
- Astro server code 与 client island 共享的模块必须显式标注，避免把服务端凭据或 Node-only import 打入浏览器 bundle。

## 样式迁移

先复制并整理现有 SCSS 入口，保持色板、间距、表格、按钮、抽屉和门户主题不变。

- 全局基础样式来源于 `shared/styles/`、各门户 `styles.scss` 和现有 Element Plus 样式。
- 组件迁移时保留同名 class，先让旧视觉回归通过，再进行必要的 CSS 简化。
- 共享组件只有确认跨门户使用且不依赖门户业务时才提取到 `src/components`。
- 每次迁移页面都做桌面和手机截图对照。视觉差异要记录为有意调整或修复，不以构建通过代替 UI 验收。

## 阶段提交建议

- `chore(frontend): 建立 Astro 多门户壳`
- `refactor(frontend): 迁移共享主题与 PortalShell`
- `refactor(bid): 迁移投标入口和会话边界`
- `refactor(admin): 迁移管理门户入口`
- `refactor(brand): 迁移品牌门户入口`
- `refactor(public): 迁移合作方目录入口`
- `refactor(operations): 迁移运营门户入口`
- `refactor(external): 迁移外部委托入口`
- `refactor(frontend): 删除已切换的 Vue 入口`

每个提交只包含一个门户或一个基础层变更。提交前记录最终源码、测试机命令、浏览器覆盖和未验证范围。未在测试机完成构建和浏览器验证的阶段不能标记为迁移完成。

## 首阶段验收

首阶段只验收基础壳，不声称业务迁移完成。

- 六个入口可生成预期 HTML 和静态资源。
- Hash 路由保持原路径和默认落点。
- `/api` 请求仍走同源或既有测试机代理。
- 登录中、会话失效、无权限和空态均有可见反馈。
- 旧 `jindianPrototype` 不被修改，作为行为和截图基线。
- 构建、类型检查和真实浏览器验证均在 `192.168.50.3` 测试机完成。
