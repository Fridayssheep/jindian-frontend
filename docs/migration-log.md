# 迁移记录

## 2026-12-18 · Astro 基座与共享壳

### 本次完成

- 新建独立 `jindian-frontend` 工程，使用 Astro、TypeScript 和 Vue integration。
- 建立投标、管理、品牌、运营、合作方公共目录五个内部入口。
- 保留旧登录入口 `/login.html`，并将 Astro 登录页放在 `/login/`；外部委托入口和短链接预览路径继续保留。
- 建立共享 PortalLayout、侧栏、顶栏、门户主题色、响应式断点和 Hash 链接兼容层。
- 迁移合作方公共目录的只读查询基线，保留公开字段范围、脱敏编号和中英文输入约束。
- 迁移合作方登录的 PKCE/OIDC 回调、会话失效跳转、受保护项目查询和 `mode=demo` 的治理/预览交互。

### 行为边界

- 旧 `jindianPrototype` 未修改，继续作为原有行为、接口和视觉基线。
- 内部门户和外部委托仍未接入真实业务 API。合作方公共目录已按旧实现接入同源/配置 API 边界，未登录时会返回合作方登录入口。
- `/login.html` 是静态兼容入口，会跳转到 `/login/`，避免 Astro 静态目录格式把它生成成 `/login.html/index.html`。
- `/public/login.html` 是合作方旧入口兼容文件，会跳转到 `/public/login/`。
- `/e/[shortCode]` 目前只静态生成 `preview` 预览路径，任意短码解析和真实填写流程待外部委托阶段接入。
- `mode=demo` 使用合成示例数据，真实查询使用合作方服务端字段白名单和授权接口。

### 验证状态

- 本机未运行依赖安装、Astro 检查、构建或浏览器测试，遵守工作区 8 GB 内存约束。
- 基座和兼容入口已在 `192.168.50.3` 测试机执行 `pnpm install`、`pnpm check`、`pnpm build`。公共目录登录和查询仍需真实浏览器覆盖，尤其是测试 Keycloak 回调与授权接口。
