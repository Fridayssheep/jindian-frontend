# 合作方公共目录门户

合作方门户已使用 Astro 原生页面和严格 TypeScript 重构，保留原有登录、查询和响应式目录视觉。页面包含受保护的只读查询和本地合成的发布治理演示，治理演示不会读写业务接口。

## 地址与构建

- 聚合开发地址为 `/public/`，登录入口为 `/public/login.html`。
- 独立门户构建时 `JINDIAN_PORTAL=public`，站点根地址为 `/`，兼容 `/login.html`、`/#/projects` 和 `/projects/`。
- 演示治理页面使用 `?mode=demo#/projects`，可在根地址或 `/public/` 前缀下打开。
- `VITE_PUBLIC_API_BASE_URL` 配置受保护目录 API 地址。开发服务器可使用 `VITE_PUBLIC_API_PROXY_TARGET` 将 `/api` 代理到测试服务。
- `VITE_PUBLIC_OIDC_ISSUER`、`VITE_PUBLIC_OIDC_CLIENT_ID` 和 `VITE_PUBLIC_OIDC_REDIRECT_URI` 配置 OIDC 客户端。`VITE_PUBLIC_REQUIRE_MFA=false` 仅用于明确关闭动态验证码要求的测试环境。

## 行为边界

登录使用 Authorization Code + PKCE，`state`、`code_verifier` 和令牌只保存在当前浏览器会话。会话验证要求 `PROJECT_SEARCH` 能力，项目查询只提交名称、所在地和第一页参数，表格只渲染公共白名单字段。401 会清理会话并返回登录页，查询错误保留重试入口。

治理演示在浏览器内存中维护草稿、待审批、已发布、暂停核验和已撤回状态。审批要求异人操作人，暂停和撤回不会直接恢复旧版本，撤回记录可以复制成新草稿。演示数据刷新后恢复初始样例，不代表真实角色、授权范围、审计记录或后端状态。

## 远程验证

本仓库约束本机不运行 pnpm、构建和浏览器测试。验证使用测试机 `192.168.50.3` 的独立副本 `~/文档/code/jindian/test/astro-public-quality`，独立预览端口为 `14383`。

在测试机副本中可执行以下命令

```sh
corepack pnpm exec astro check
./audit.sh
./audit.sh site
```

`audit.sh` 会执行严格 TypeScript 检查、独立构建、预览和 `tests/public*.spec.ts` 浏览器用例。独立构建和聚合站点用例均已覆盖合作方登录回调、权限拒绝、查询请求、错误恢复、治理状态流转、键盘操作和 390px 移动端表格滚动。
