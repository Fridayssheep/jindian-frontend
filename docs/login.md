# 内部门户登录

## 入口

聚合站点提供 `/login/` 部门选择页，以及 `/bid/login/`、`/admin/login/`、`/brand/login/` 和 `/operations/login/` 四个登录页。每个门户继续提供同目录的 `login.html` 兼容地址，查询参数和地址片段会留在当前文档中。

独立构建由 `JINDIAN_PORTAL` 选择门户。它使用根路径 `/`、`/login/` 和 `/login.html`，登录成功后回到该门户原来的 hash 落点。

登录页只调用共享的 `src/shared/services/internalSession.ts`。页面首次读取当前会话，已有会话直接进入门户。提交登录时先取得 CSRF cookie，再发送账号和密码，成功后再次核验身份。账号会去掉首尾空白，密码保留原文。提交期间输入框和按钮会锁定，离开登录页前清空密码。

投标门户在生产环境需要 `VITE_BID_INTERNAL_API_ENABLED=true` 才显示内部登录表单。开发环境保留原来的本地部门入口。独立构建不显示其他门户跳转，聚合开发站保留部门选择。

运营登录页保留原来的运营说明。品牌部门和投标门户的落点继续由会话与工作区决定，地址中的主体或其他跳转参数不会改变授权范围。投标退出失败提示使用原来的 `bid-logout-error` 一次性会话存储键。

## 工作区联动

`tests/login-workspace.spec.ts` 使用真实 Astro 文档和共享工作区组件，只模拟内部 API 响应。它覆盖管理、品牌、运营三个门户的匿名入口、登录、身份核验、业务首屏、账号菜单退出和改密流程。品牌用例还验证业务部门来自 `/auth/me/business-contexts`，地址中的主体参数不能伪造品牌范围。

改密校验保持原有规则，包括原密码、新密码长度和字节数、确认密码、重复密码以及原密码与新密码相同。移动端检查对话框面板和确认按钮不超出视口。

## 测试机验证

本机没有运行 pnpm、Astro 或浏览器测试。以下命令在 `192.168.50.3` 的独立目录 `~/文档/code/jindian/test/astro-login-quality` 执行。

```sh
corepack pnpm install --frozen-lockfile --prefer-offline
corepack pnpm build
python3 logs/verify.py tests/login.spec.ts tests/login-workspace.spec.ts
JINDIAN_PORTAL=admin python3 logs/verify.py tests/login.spec.ts tests/login-workspace.spec.ts
JINDIAN_PORTAL=brand python3 logs/verify.py tests/login.spec.ts tests/login-workspace.spec.ts
JINDIAN_PORTAL=operations python3 logs/verify.py tests/login.spec.ts tests/login-workspace.spec.ts
VITE_BID_INTERNAL_API_ENABLED=true python3 logs/verify.py tests/login.spec.ts
```

聚合生产包默认投标登录关闭时通过 27 项。管理、品牌和运营三个独立构建的登录与工作区回归均通过。启用投标 API 后聚合登录回归通过 20 项。另有原 Vue 与 Astro 登录页在 1366、390 和 320 像素视口的截图对照。新版保留卡片、部门主色、文字和落点，修正了原版输入框超出按钮宽度及窄屏改密对话框裁切。

上述浏览器回归使用合成 API 响应。真实认证服务、真实品牌绑定数据和真实投标后端仍需在有测试账号的环境中单独联调。
