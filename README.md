# jindian-frontend

JinDian 的 Astro + TypeScript 渐进式前端重构工程。

当前阶段已建立新的多门户壳层，并迁移合作方公共目录的会话、受保护查询和 `mode=demo` 本地评审流，同时接入内部四门户登录、外部委托报备表单与演示回执流。旧 Vue/Vite 工程 `../jindianPrototype` 保持不变，继续作为行为、接口和截图基线。

## 开发与验证

```bash
pnpm install --frozen-lockfile
pnpm dev
pnpm check
pnpm build
```

构建和浏览器验证按工作区约定在 `192.168.50.3` 测试机执行。本机只做静态阅读和文本检查。

## 入口

- `/bid/`
- `/bid/login/`（投标门户内部登录）
- `/admin/`
- `/admin/login/`（管理控制台内部登录）
- `/brand/`
- `/brand/login/`（品牌门户内部登录）
- `/operations/`
- `/operations/login/`（运营门户内部登录）
- `/public/`
- `/public/projects/`
- `/public/login/`（合作方 OIDC/PKCE 登录）
- `/public/login.html`（兼容旧入口，跳转到 `/public/login/`）
- `/external-entrustment/`
- `/e/preview/`（外部委托演示入口）
- `/login/`（Astro 登录页）
- `/login.html`（兼容旧入口，跳转到 `/login/`）

详细边界和迁移阶段见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。
