# 智绘乡音 · 联村品牌设计确权平台

把“同源归集—分类锚定—设计确权—联村品牌—价值反哺”五阶框架做成的在线系统：村民提交素材 → 两级审核入库 → 设计师转译为设计元素并发起“素材—元素—村落”绑定 → 镇级确认生成确权编号与溯源二维码 → 运营登记使用与收益 → 系统按季度自动结算、公示、处理异议、确认、登记付款。

依据：《联村品牌设计确权平台 · 产品需求文档（PRD）》与《软件需求规格说明（SRS）》（2026-11-29 版）。第一版（V1.0）实现了全部 P0 条目，P1 / P2 只建好了数据表。

- 各角色怎么用：见 [docs/使用说明.md](docs/使用说明.md)
- 答辩演示步骤：见 [docs/演示脚本.md](docs/演示脚本.md)（开头是**三分钟答辩路线**，标出了要停下来让评委看的画面）
- **微信小程序**（`miniprogram/` 目录，与网站共用本后端）：部署、微信后台配置与使用见 [docs/小程序使用说明.md](docs/小程序使用说明.md)，演示见 [docs/小程序演示脚本.md](docs/小程序演示脚本.md)
- 需求与实现、测试的对照：见本文“验收用例对照”

> **声明**：平台的“设计确权编号”用于标注文化符号的来源与归属，**不是**著作权或商标登记；平台只记账、不经手资金。

---

## 1 技术栈与目录

| 部分 | 选型 |
| --- | --- |
| 前后端 | Next.js 15（App Router，TypeScript，服务端渲染）+ React 19 + Tailwind CSS 4 |
| 数据库 | PostgreSQL 16 + Prisma 6（金额整数“分”，占比“万分比”整数） |
| 文件 | 本地磁盘或兼容 S3 的对象存储（阿里云 OSS / 腾讯云 COS / MinIO），5 MB 分片上传、断点续传 |
| 导出 | exceljs（Excel）、pdfkit + 文泉驿正黑（PDF） |
| 测试 | Vitest（单元 + 集成）、Playwright（端到端） |
| 部署 | Docker Compose（一台 2 核 4 GB 服务器即可） |

```
prisma/                 数据模型（schema.prisma）、迁移、种子脚本入口
src/server/settlement/  结算引擎（纯函数，不访问数据库）与最大余额法
src/server/services/    业务服务：素材、确权、收益、结算、导出、管理、公开查询
src/server/seed/        种子数据（十村档案、8 条已绑定台账、6 条待绑定、字典、参数、协议、演示数据）
src/app/api/v1/         REST 接口（SRS 第 6 节）
src/app/                页面：公开前台、/me 村民端、/console 工作台
tests/unit              结算引擎单元测试（AC-20 ~ AC-26）
tests/integration       集成测试（AC-07 ~ AC-19、AC-29 等）
tests/e2e               端到端测试（完整演示链路、响应式、大字模式、溯源）
src/server/miniprogram/ 小程序新增后端：微信登录与令牌、内容安全、订阅消息、村级工作台、小程序码
miniprogram/            微信小程序前端（用微信开发者工具导入此目录），自带类型检查、静态检查与测试
deploy/                 Nginx 反向代理示例
scripts/                备份、恢复、分配角色脚本
```

---

## 2 本地运行（开发）

需要 Node.js 22、PostgreSQL 16。

```bash
npm ci
```

```bash
cp .env.example .env
```

编辑 `.env`：把 `DATABASE_URL` 改成本机数据库（如 `postgresql://lianc:lianc@localhost:5432/lianc?schema=public`），`DEMO_MODE=true`，`APP_URL=http://localhost:3000`，`COOKIE_SECURE=false`。

```bash
npx prisma migrate deploy
```

```bash
npm run db:seed
```

```bash
npm run dev
```

打开 http://localhost:3000 ，用演示账号登录（验证码 123456）：

| 手机号 | 角色 |
| --- | --- |
| 13800000001 | 平台管理员 |
| 13800000002 | 镇级审核员（迳头镇） |
| 13800000003 | 运营专员（迳头镇） |
| 13800000004 | 设计师 |
| 13800000005 | 村级管理员（楼下村） |
| 13800000006 | 村级管理员（湖洋村） |
| 13800000007 | 素材贡献者（楼下村） |

种子脚本可以重复执行，不会产生重复数据。

---

## 3 测试

单元测试 + 集成测试（需要一个名称以 `_test` 结尾的空数据库，测试会清空它）：

```bash
createdb lianc_test
```

```bash
TEST_DATABASE_URL="postgresql://lianc:lianc@localhost:5432/lianc_test?schema=public" npm test
```

端到端测试（需要名称以 `_e2e` 结尾的空数据库；会先构建再启动一个 3100 端口的服务）：

```bash
createdb lianc_e2e
```

```bash
npm run build
```

```bash
npx playwright install chromium
```

```bash
E2E_DATABASE_URL="postgresql://lianc:lianc@localhost:5432/lianc_e2e?schema=public" npm run test:e2e
```

当前结果：单元 12 项、集成 39 项（其中小程序 18 项、作品来龙去脉与任务流水线 3 项）、端到端 14 项，全部通过。

预装的 Chromium 与锁定的 Playwright 版本不一致时，用 `PW_CHROMIUM_PATH` 指定浏览器，例如：

```bash
PW_CHROMIUM_PATH=/opt/pw-browsers/chromium E2E_DATABASE_URL="postgresql://lianc:lianc@localhost:5432/lianc_e2e?schema=public" npm run test:e2e
```小程序自身的测试见 [docs/小程序使用说明.md](docs/小程序使用说明.md) 第五节。

---

## 4 部署到服务器（Docker Compose）

适用于一台装有 Docker 的 Linux 云服务器（2 核 4 GB 起）。服务器在中国大陆且面向公众时，域名需要先完成 **ICP 备案**；备案前可以用 `http://服务器IP:3000` 临时演示。

### 4.1 首次部署

1. 把代码放到服务器，例如 `/opt/lianc`：

```bash
git clone <你的仓库地址> /opt/lianc
```

```bash
cd /opt/lianc
```

2. 准备环境变量：

```bash
cp .env.example .env
```

至少修改这几项：

| 变量 | 说明 |
| --- | --- |
| `APP_URL` | 正式访问地址，如 `https://brand.example.com`。**二维码按它生成并会印在实物上，上线后不要再改。** 临时用 IP 演示时写 `http://服务器IP:3000` |
| `SESSION_SECRET` | 随机长字符串，可用 `openssl rand -hex 32` 生成 |
| `POSTGRES_PASSWORD` | 数据库密码 |
| `DEMO_MODE` | 演示期 `true`（固定验证码 123456，并写入演示账号与演示收益）；正式上线改为 `false` |
| `COOKIE_SECURE` | 用 `http://IP` 访问时设为 `false`，否则无法登录；上了 HTTPS 用 `auto` |
| `NPM_REGISTRY` | 国内服务器建议 `https://registry.npmmirror.com`，构建更快 |

3. 构建并启动（首次会自动执行数据库迁移并导入种子数据）：

```bash
docker compose up -d --build
```

4. 查看状态与日志：

```bash
docker compose ps
```

```bash
docker compose logs -f app
```

浏览器打开 `APP_URL` 即可。

### 4.2 HTTPS 与域名

参考 `deploy/nginx.conf.example` 配置 Nginx 反向代理到 `127.0.0.1:3000`，注意：

- `client_max_body_size` 至少 `10m`（分片上传每片 5 MB）；
- 要传 `X-Forwarded-Host`、`X-Forwarded-Proto` 头；
- **更换域名时，旧域名必须永久 301 跳转到新域名**，否则已印刷的溯源二维码会失效。

### 4.3 正式上线前

1. `.env` 中 `DEMO_MODE=false`，然后重启：

```bash
docker compose up -d
```

2. 创建第一个管理员（把手机号换成真实号码）：

```bash
docker compose run --rm migrate npx tsx scripts/grant-role.ts 13900000000 admin 张三
```

之后其他角色可以在“工作台 → 账号与角色”里分配，也可以用同一脚本，例如：

```bash
docker compose run --rm migrate npx tsx scripts/grant-role.ts 13900000001 village_admin 李四 louxia
```

3. **短信验证码**：已实现腾讯云短信（`.env` 里 `SMS_PROVIDER=tencent` 并填写 `TENCENT_SMS_*`）。未开通前保持 `SMS_PROVIDER=console`，`DEMO_MODE=false` 时验证码会打印在服务端日志里，可以这样查看（仅适合小范围试用）：

```bash
docker compose logs app | grep "sms:mock"
```

如需阿里云等其他供应商，在 `src/server/auth/sms.ts` 增加一个 `SmsProvider` 实现即可。

4. 演示数据：如果演示期在正式库里写入过演示账号和演示收益，正式上线前建议换一个新数据库（删除 `pgdata` 卷后重新部署），或者让管理员停用演示账号。

### 4.4 更新版本

```bash
git pull
```

```bash
docker compose up -d --build
```

每次启动都会先运行 `migrate` 服务（`prisma migrate deploy` + 可重复执行的种子脚本），再启动应用。

### 4.5 不用 Docker 的部署方式

服务器装好 Node.js 22、PostgreSQL 16 和中文字体（Debian/Ubuntu：`apt install fonts-wqy-zenhei`），然后：

```bash
npm ci
```

```bash
npx prisma migrate deploy && npm run db:seed
```

```bash
npm run build
```

```bash
npm start
```

建议用 pm2 或 systemd 守护进程。

---

## 5 备份与恢复（NFR-13）

每日自动备份数据库和上传文件、保留 30 天：

```bash
chmod +x scripts/*.sh
```

```bash
crontab -e
```

加入一行（路径按实际修改）：

```
30 3 * * * cd /opt/lianc && ./scripts/backup.sh >> /var/log/lianc-backup.log 2>&1
```

备份文件在 `backups/`。恢复（会覆盖当前数据库，先确认）：

```bash
./scripts/restore.sh backups/db-20261201-033000.dump backups/files-20261201-033000.tar.gz
```

使用对象存储（`STORAGE_DRIVER=s3`）时，请在云控制台开启存储桶的版本管理或定期备份。

---

## 6 关键实现说明

- **结算引擎**（`src/server/settlement/engine.ts`）：纯函数，全程整数“分”运算。顺序为：无凭证的收益/成本剔除 → 直接成本 + 公共成本按收入占比分摊 → 可分配额（亏损不分配、不结转）→ 按权重拆到各确权记录（手填 > 调用量 > 均分）→ 三方分配 → 村集体按单元份额 → 贡献村民先按来源素材均分、再按贡献人占比（公共文化符号并入来源社区的村集体）→ 每条村集体行提取文化基金。每一次拆分都用最大余额法，结果总和与可分配额严格相等；每条分配行都保存算式（`calcDetailJson`）。
- **确权编号**：确认时在同一事务中用计数器行锁生成（并发安全、永不重用），BD-001 ~ BD-008 保留给历史台账，新编号从 BD-009 起。
- **内容摘要值**：元素全部文件的 SHA-256 按字典序用换行连接后再取 SHA-256；没有文件的历史条目对“编号 + 名称 + 外链”取摘要。
- **审计日志**：数据库触发器禁止 UPDATE / DELETE，只能追加。
- **权限**：所有接口在后端按“角色 + 所属单元 / 片区”校验；前端隐藏按钮只是体验优化。一个人不能审核自己提交的内容。
- **隐私**：公开页面和公开接口不出现手机号；个人分配金额只对本人、本村管理员、镇级审核员、运营专员、管理员可见；工作台手机号脱敏，管理员查看完整号码会写审计日志。
- **溯源页** `/trace/{编号}`：服务端渲染并缓存，绑定确认或停用、结算单出单 / 作废 / 确认时自动刷新；编号不区分大小写；停用后页面保留并醒目提示。
- **作品来龙去脉**（`src/server/services/story.ts`）：把一件作品的“来源素材 → 设计元素 → 确权 → 应用（使用登记、关联收益）→ 收益分配”串成一条链，首页、溯源页、工作台绑定页和小程序共用。分配金额优先取已公示结算单的分配行；该期还没有公示时，用同一个结算引擎**只读试算**（不写库），页面标“试算，尚未出单”。只返回村集体、文化基金、运营主体和“贡献村民合计 + 人数”，不含个人姓名对应的金额和手机号（见集成测试“作品来龙去脉”）。公开接口：`GET /api/v1/public/story/{编号}`、`GET /api/v1/public/showcase`（代表作品，默认 BD-005，可用环境变量 `FEATURED_TRACE_CODE` 修改）。
- **工作台任务流水线**（`src/server/services/tasks.ts`）：按“村级初审 → 镇级终审 → 设计转译 → 确认绑定 → 登记使用与收益 → 季度结算”六站统计，标出“轮到你”的站点并直接给出下一条要处理的条目；只读，统计口径与各列表页权限一致。审完一条素材后页面提示“下一条”，终审入库后设计师可一键“用它做设计”（预选来源素材）。
- **品牌语言**「宣纸 · 竹青 · 朱印」：颜色变量在 `src/app/globals.css` 与 `miniprogram/src/app.wxss`，两端一致；收益四色固定（村集体竹青、文化基金稻金、贡献村民朱砂、运营主体墨灰）。标题字体为思源宋体，随站点自托管（`@fontsource/noto-serif-sc`，按需分片加载），不依赖境外字体服务。凡没有正式设计图的作品显示“示意封面 / 示意插画”，正式主色、标志与 IP 形象仍待团队提供（见第 8 节第 8 条）。

---

## 7 验收用例对照（SRS 第 9 节）

| 用例 | 自动化测试 |
| --- | --- |
| AC-01 ~ AC-03 溯源页、404、二维码 | `tests/e2e/responsive.spec.ts` |
| AC-04 停用后溯源页保留 | `tests/integration/acceptance.test.ts`（AC-17 用例中） |
| AC-05 / AC-06 公示与公开接口无个人信息、无手机号 | 集成 + `tests/e2e/demo-flow.spec.ts` |
| AC-07 ~ AC-17 素材与确权 | `tests/integration/acceptance.test.ts`；AC-08 / AC-09 另有端到端 |
| AC-18 / AC-19 异议阻止确认；出单后改金额被拒、作废得 v2 | 集成 + 端到端 |
| AC-20 ~ AC-26 结算引擎 | `tests/unit/settlement-engine.test.ts`（AC-20 另有数据库版和端到端版） |
| AC-27 手机 375px 提交素材 ≤ 4 步、无横向滚动 | `tests/e2e/demo-flow.spec.ts` |
| AC-28 大字模式 ≥ 18px | `tests/e2e/responsive.spec.ts` |
| AC-29 断点续传 | `tests/integration/acceptance.test.ts`（接口级）；真实 200 MB 弱网场景建议现场再测一次 |
| AC-30 1920×1080 投屏 | `tests/e2e/responsive.spec.ts`（四档宽度无横向滚动 + 截图） |

---

## 8 待团队确认

按 SRS 10 的要求，文档没写清的地方选了最简单的做法，列在这里：

**数据（上线前需要团队提供）**

1. 迳头镇母品牌正式名称（暂用“迳头”）；水头镇、佛冈镇母品牌名。
2. 大陂、龙冈、社坪村的功能定位；楼下村功能定位暂按建议值“农文旅”。
3. 除楼下村（先开发）外 9 个村的开发级别（暂为“待评定”，可在“片区与单元”里修改）。
4. 水头镇其余 6 个点位名称；各点位简介。
5. 8 条历史台账的：贡献人姓名（暂为“××（待补录）”占位档案，公开署名前需本人同意）、设计图 / IP 形象、720 云 VR 链接、确权时间（暂记 2026-01-01）、授权级别（暂按 IP 形象 L3、其余 L2）。
6. 6 条待绑定素材的贡献人与来源社区（“狮舞类目”“客家山歌”的跨村来源社区待补，暂挂迳头村 / 湖洋村）。
7. 《文化资源数字化采集与使用授权协议》正式文本（当前为占位文字）。
8. 平台主色、标志、IP 形象（当前为“宣纸 · 竹青 · 朱印”暂定配色、朱印“乡音”方章和“百亿笋”示意插画，均为占位，正式稿到位后替换 `globals.css` / `app.wxss` 变量与 `src/components/brand/` 下的插画）。
9. 隐私政策中的联系方式。

**规则（实现时做了取舍）**

10. 村级管理员自己提交（含代录入）的素材：本村还有其他村级管理员时由其初审；只有一名管理员时跳过村级初审，直接进入镇级终审，并在审核记录标注“本村仅一名管理员，已跳过村级初审”（小程序 SRS FR-MP-404，网站与小程序一致）。镇级审核员提交的公共文化符号同样跳过村级初审。
11. 历史条目没有设计文件，内容摘要按“编号 + 名称 + 外链”计算；历史条目的确权记录已生成，不能直接补传设计图——如需挂上正式设计图，请“停用后新建”，或由团队决定是否开放管理员补图功能。
12. 直接成本必须与关联收益处于同一季度；收益必须附凭证（成本凭证可后补，但无凭证的成本不参与结算）。
13. 手填权重须对一笔收益的所有关联记录都填写或都不填。
14. 文化基金拆分出现“余数相同”时，零头优先留给村集体实得。
15. 付款登记只能在结算单“已确认”后进行；文化基金行在确认时自动记为已划拨并写入基金台账。
16. 一个结算期的结算单出单后，该片区该季度的收益、成本、关联使用记录全部锁定；要修改只能作废后重新生成。
17. 贡献者首次选定所属村落后不能自行修改（防止借改村提交他村素材），需管理员处理。
18. 短信只提供模拟实现，见 4.3。
19. 角色范围：镇级审核员 / 运营专员可指定片区，不指定则不限片区。

**微信小程序（实现时做了取舍）**

20. 网站提交的素材没有微信身份（openid），无法调用微信内容安全接口，审核页标“未经机器检测”交人工重点审核。
21. 小程序里一次提交只有一位贡献人（本人或代录入选定的人）；多人分占比请在网站填写。
22. 网站只保存一份代录入授权凭证，小程序新拍的会替换旧的。
23. 被判为风险的文件除管理员外不提供预览（网站和小程序都打码）；审核人员删除后才能入库。
24. 订阅消息模板的字段映射使用默认值，申请到模板后按实际字段名在 `WX_TPL_FIELDS_JSON` 调整。
25. 小程序演示账号沿用网站种子数据的 7 个演示账号。
