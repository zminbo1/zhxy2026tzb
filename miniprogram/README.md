# 联村品牌设计确权平台 · 微信小程序

用微信开发者工具导入**本目录**（`miniprogram/`）。小程序源码在 `src/`，与网站共用同一套后端（仓库根目录的 Next.js 应用）。

完整的部署、微信后台配置、各角色用法和测试说明见 [../docs/小程序使用说明.md](../docs/小程序使用说明.md)。

## 目录

```
src/
  app.json / app.ts / app.wxss   全局配置、启动时静默登录、全局样式（rem，配合大字模式）
  config/env.ts                  开发版 / 体验版 / 正式版连接的后端地址（部署时改这里）
  shared/types.ts, labels.ts     网站接口的数据结构、与网站一致的业务枚举
  utils/                         请求封装（Bearer、401 刷新）、登录、草稿、上传（分片续传）、订阅消息、溯源码解析……
  components/                    隐私授权弹窗、大卡片选项、上传列表、录音试听、审核详情……
  pages/                         主包：首页、村落、交素材、我的、溯源页
  pkg-public/ pkg-account/ pkg-contribute/ pkg-village/ pkg-town/   五个分包
scripts/check.mjs                静态检查
tests/                           单元测试、联调测试（模拟 wx 环境运行真实页面代码）
```

## 常用命令

```bash
npm install
```

```bash
npm run verify
```

联调测试需要先以演示模式启动网站（见使用说明第五节），然后：

```bash
MP_E2E_BASE=http://localhost:3100 npx vitest run tests/e2e.test.ts
```

## 约定

- 不在前端实现任何业务规则（授权级别、结算、权限）；按钮显示与否只是体验优化，一律以后端校验为准。
- 所有 id 为字符串；金额单位为“分”；占比为“万分比”（10000 = 100%）。
- 样式用 `rem`（1rem = 16px，大字模式 20px）；主按钮高度 ≥ 48px；状态不只靠颜色表达。
- 图片、标志不打进代码包；当前全部用中性配色和占位，团队提供主色后改 `src/app.wxss` 的 `--brand`。
- 代码里不出现 AppSecret、任何密钥或订阅模板 ID（模板 ID 由后端接口下发）。
