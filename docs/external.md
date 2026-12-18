# 外部投标委托报备

客户使用投标门户同源的 `/e/<shortCode>` 免登录报备。浏览器保留短链接，刷新后重新验证邀请。工作区由 `src/components/external/EntrustmentPage.astro` 提供验证、错误和回执页面，`src/portals/external/start.ts` 在邀请验证成功后加载交互表单。动态字段和选项来自 `src/shared/config` 中与投标部门共用的模板。

## 入口与提交

| 地址 | 行为 |
| --- | --- |
| `/e/<shortCode>` | 读取路径里的 8 至 10 位短码。查询参数无法覆盖真实短码或切换到演示。 |
| `/external/entrustment/?invite=<shortCode>` | 使用同一张表单，缺少有效邀请时提示联系发链人。聚合站点也保留 `/external-entrustment/`。 |
| `/e/preview/` | 演示填写及回执，不发起邀请验证或提交请求。两个表单入口也支持 `?mode=demo`。 |

正式请求只通过 `X-Entrustment-Invite` 传递短码，不附带登录会话、部门编号或提交键。公开接口由同源网关转发。

| 接口 | 数据 |
| --- | --- |
| `GET /api/public/tender/context` | 读取接收部门 `departmentName` 和到期时间 `expiresAt`。 |
| `POST /api/public/tender/entrustments` | 提交 JSON，读取回执编号 `receiptId` 和提交时间 `submittedAt`。 |

公开接口允许 16 KiB 以内的 JSON 表单，没有公开的附件上传接口。页面不会访问内部门户的文件服务。邀请失效后关闭表单。提交中锁定输入和提交按钮。网络中断、服务异常或回执不完整时保留输入，提示先联系工作人员核实，页面不会自动重提。未提交的内容仅保存在当前页面内存中。

## 填写规则

- 仅报备人姓名、电话和项目名称必填。电话接受 7 至 15 位数字及常见分隔符。项目名称、业主单位和报名说明保留原文。
- 项目所在地通过省、市、区县联动选择。招标时间按北京时间填写到分钟。保证金截止时间可以独立填写。
- 项目标的额和工程造价以万元计，报名费、保证金和保函费以元计。金额必须非负，最多 12 位整数和 4 位小数。
- 仅选择需要报名费才显示报名费金额。选择投标保证金或投标保函费时才显示相应金额和收款账户。已隐藏的字段不参与校验和提交。
- 承揽资质和工程造价可增删多行，提交时跳过空行。客户填写的参标单位对应审核时的承揽方。

## 在测试机验证

独立构建输出 `dist/external-entrustment/index.html` 和 `dist/external-entrustment/entrustment-assets/`。网关应将短链接回退到该 HTML，同时从 `/external/entrustment-assets/` 返回真实的 JS 和 CSS 文件。

```sh
corepack pnpm check
corepack pnpm build:external-entrustment
corepack pnpm preview:external-entrustment --port 14386
```

在测试机另一个终端从同一份源码运行浏览器回归。

```sh
EXTERNAL_ENTRUSTMENT_URL=http://127.0.0.1:14386 \
  corepack pnpm exec playwright test tests/external-entrustment.spec.ts --workers=2 --fully-parallel --timeout=60000
```

Playwright 使用 Chromium 和模拟公开接口，覆盖短链接刷新、手机触控填写、费用和账户联动、增删资质与造价、校验及失败重试、回执、隐私边界和各列数的布局。旧版与新版在同一 Chromium 环境、相同部门与到期时间下的初始整页截图，在 360、768、1440 像素三种宽度逐像素一致。真实签发、数据库写入、主管审核和网关发布需另做联调。

聚合站点在测试机使用普通构建生成 `dist/site` 后验证。`/e/<shortCode>`、`/e/preview/`、`/external/entrustment/` 和 `/external-entrustment/` 均返回 200 HTML，15 条外部委托回归全部通过。投标门户同源开发预览也已用独立端口启动，`/e/preview/` 和 `/external/entrustment/` 均返回 200 HTML。测试使用模拟公开接口，不代表真实后端写入或审核链路已联调。
