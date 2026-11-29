// 种子数据（SRS 第 8 节）。标“待补”的内容为占位，见 README「待团队确认」清单。

export const CLUSTERS = [
  {
    slug: "jingtou",
    name: "迳头镇",
    motherBrandName: "迳头",
    sortOrder: 1,
    intro:
      "迳头镇位于佛冈县东北部，下辖 10 个行政村和 1 个社区，以客家人为主，烟岭河穿境而过。十村同属烟岭河流域、同承客家文脉、同产丝苗米与麻竹笋——同源而不同村。本平台以“同源归集—分类锚定—设计确权—联村品牌—价值反哺”五阶框架，让每一个设计元素都能说清“来自哪个村、由谁贡献、收益怎么回流”。",
  },
  {
    slug: "shuitou",
    name: "水头镇",
    motherBrandName: "水头（待补）",
    sortOrder: 2,
    intro: "水头镇沿潖江碧道串联 12 个文旅点位，是五阶框架由“村单元”向“点位单元”迁移的延伸对照。（母品牌名待补）",
  },
  {
    slug: "fogang",
    name: "佛冈镇",
    motherBrandName: "佛冈（待补）",
    sortOrder: 3,
    intro: "佛冈镇城东社区手绘地图项目，是设计确权中“来源授权—交付验收”闭环的流程样本。（母品牌名待补）",
  },
];

export interface UnitSeed {
  cluster: string;
  slug: string;
  name: string;
  type: "village" | "community" | "point";
  functionTags: string[];
  devLevel: string;
  intro: string;
  themeColor: string;
}

export const UNITS: UnitSeed[] = [
  { cluster: "jingtou", slug: "qingzhu", name: "青竹村", type: "village", functionTags: ["红色研学"], devLevel: "unrated", themeColor: "#4A6B3A", intro: "全镇唯一万亩竹产业带、高山杜鹃、红色革命遗址（北江第一支队司令部旧址）、笋产业。" },
  { cluster: "jingtou", slug: "huyang", name: "湖洋村", type: "village", functionTags: ["客家古建"], devLevel: "unrated", themeColor: "#7A5A3C", intro: "片区保存最完整的四点金客家围屋群落（八宅围、湖洋大围）、古驿道遗存。" },
  { cluster: "jingtou", slug: "cangqian", name: "仓前村", type: "village", functionTags: ["治理与企业协同"], devLevel: "unrated", themeColor: "#5B6470", intro: "全镇唯一村级农产品集散配送节点、郑氏书院。" },
  { cluster: "jingtou", slug: "jingtoucun", name: "迳头村", type: "village", functionTags: ["耕读非遗"], devLevel: "unrated", themeColor: "#8A4B3B", intro: "（含甲名自然村）镇区枢纽、耕读楼、鸡公狮（市级非遗发源地）、石咀头围场省级文保门楼。" },
  { cluster: "jingtou", slug: "dapo", name: "大陂村", type: "village", functionTags: [], devLevel: "unrated", themeColor: "#6B5B7A", intro: "中国传统村落、大型郑氏宗祠、上灯民俗。（功能定位待补）" },
  { cluster: "jingtou", slug: "louxia", name: "楼下村", type: "village", functionTags: ["农文旅"], devLevel: "priority", themeColor: "#2F6B5E", intro: "范仲淹勤政文化馆、村史馆、荷花 IP、释迦产业、麻竹笋与丝苗米基地、百年狮队；全省首批“百千万工程”典型村。（功能定位“农文旅”为建议值，待团队确认）" },
  { cluster: "jingtou", slug: "longgang", name: "龙冈村", type: "village", functionTags: [], devLevel: "unrated", themeColor: "#3E5F7A", intro: "全镇唯一农产品深加工与冻干仓储平台、科技小院、光伏农业。（功能定位待补）" },
  { cluster: "jingtou", slug: "dacun", name: "大村村", type: "village", functionTags: ["工业研学"], devLevel: "unrated", themeColor: "#7A6A2F", intro: "乡村治理样板（幸福积分）、沃柑产业、深坑自然村鸡公狮少儿传承点。" },
  { cluster: "jingtou", slug: "jinggang", name: "井冈村", type: "village", functionTags: ["产业党建"], devLevel: "unrated", themeColor: "#9A4A3A", intro: "古樟公园、NFC 橙汁加工、乡村振兴微党校、柑橘种苗基地。" },
  { cluster: "jingtou", slug: "sheping", name: "社坪村", type: "village", functionTags: [], devLevel: "unrated", themeColor: "#8A5A2B", intro: "全镇品牌化最成熟的农产品“沙地红”蜜薯（有注册商标）、丝苗米基地。（功能定位待补）" },
  // 水头镇：已知 6 个点位 + 汇总单元（其余 6 个点位待补）
  { cluster: "shuitou", slug: "shuitou-route", name: "水头镇 12 站文旅线路", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "沿潖江碧道串联 12 个文旅点位的汇总单元，用于挂载 BD-003《水头镇村 VR》全景档案。" },
  { cluster: "shuitou", slug: "lianyao-square", name: "莲瑶广场", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "水头镇文旅点位。（简介待补）" },
  { cluster: "shuitou", slug: "chuxin-camp", name: "初心营地", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "水头镇文旅点位。（简介待补）" },
  { cluster: "shuitou", slug: "chuxin-winery", name: "初心甜酒坊", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "水头镇文旅点位。（简介待补）" },
  { cluster: "shuitou", slug: "yulin-dam", name: "鱼鳞坝", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "水头镇文旅点位。（简介待补）" },
  { cluster: "shuitou", slug: "konjac-base", name: "魔芋产学基地", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "水头镇文旅点位。（简介待补）" },
  { cluster: "shuitou", slug: "yaowanggu", name: "药王谷康养中心", type: "point", functionTags: [], devLevel: "unrated", themeColor: "#3A6A7A", intro: "水头镇文旅点位。（简介待补）" },
  { cluster: "fogang", slug: "chengdong", name: "城东社区", type: "community", functionTags: [], devLevel: "unrated", themeColor: "#55606A", intro: "佛冈镇城东社区。（简介待补）" },
];

export interface LegacySeed {
  code: string;
  unit: string;
  materialTitle: string;
  materialType: string;
  contributorName: string;
  elementTitle: string;
  elementKind: string;
  level: "L1" | "L2" | "L3";
  authMethod: string;
  evidenceNote: string;
}

// SRS 8.3：已绑定 8 条（IP 形象先设 L3，其余先设 L2，待团队确认）
export const LEGACY: LegacySeed[] = [
  { code: "BD-001", unit: "louxia", materialTitle: "楼下村范仲淹勤政文化馆场馆空间与展陈资料", materialType: "image", contributorName: "楼下村范仲淹勤政文化馆（待补录）", elementTitle: "《楼下村范仲淹勤政文化馆 VR》全景档案", elementKind: "vr", level: "L2", authMethod: "venue", evidenceNote: "馆方授权采集；镇团委采纳。佐证：迳头镇采纳证明；720 云链接 L1（待补）" },
  { code: "BD-002", unit: "louxia", materialTitle: "楼下村村史馆馆藏与口述资料", materialType: "document", contributorName: "楼下村村史馆（待补录）", elementTitle: "《楼下村史馆 VR》全景档案", elementKind: "vr", level: "L2", authMethod: "venue", evidenceNote: "馆方授权采集；镇团委采纳。佐证：迳头镇采纳证明；720 云链接 L2（待补）" },
  { code: "BD-003", unit: "shuitou-route", materialTitle: "水头镇 12 个文旅点位风貌资料", materialType: "image", contributorName: "水头镇人民政府（待补录）", elementTitle: "《水头镇村 VR》全景档案", elementKind: "vr", level: "L2", authMethod: "government", evidenceNote: "镇政府组织论证采纳。佐证：水头镇采纳证明；720 云链接 L3（待补）" },
  { code: "BD-004", unit: "louxia", materialTitle: "楼下村范仲淹勤政文化馆讲解需求与史料", materialType: "document", contributorName: "楼下村范仲淹勤政文化馆（待补录）", elementTitle: "智能导览解说员智能体", elementKind: "agent", level: "L2", authMethod: "venue", evidenceNote: "馆方授权。佐证：迳头镇采纳证明" },
  { code: "BD-005", unit: "louxia", materialTitle: "楼下村麻竹笋种植场景、工艺流程、口述故事", materialType: "craft", contributorName: "楼下村麻竹笋种植户（待补录）", elementTitle: "“百亿笋”IP 视觉形象", elementKind: "ip", level: "L3", authMethod: "grower", evidenceNote: "种植户授权。佐证：IP 设计图（待补）" },
  { code: "BD-006", unit: "louxia", materialTitle: "楼下村丝苗米种植资料", materialType: "produce", contributorName: "楼下村丝苗米种植户（待补录）", elementTitle: "“丝小米”IP 视觉形象", elementKind: "ip", level: "L3", authMethod: "grower", evidenceNote: "种植户授权。佐证：IP 设计图（待补）" },
  { code: "BD-007", unit: "chengdong", materialTitle: "城东社区全域点位信息（楼栋、设施、街巷）", materialType: "document", contributorName: "城东社区居委会（待补录）", elementTitle: "城东社区专属手绘地图", elementKind: "map", level: "L2", authMethod: "community_contract", evidenceNote: "社区委托合同。佐证：城东社区采纳证明" },
  { code: "BD-008", unit: "qingzhu", materialTitle: "青竹村生态农产品资料", materialType: "produce", contributorName: "青竹村合作企业（待补录）", elementTitle: "AR 数字身份 / 产品识别内容", elementKind: "ar", level: "L2", authMethod: "company", evidenceNote: "公司合作协议。佐证：青竹公司合作证明" },
];

/** 历史条目确权时间（原资料未写，暂记为 2026-01-01，待团队确认） */
export const LEGACY_CONFIRMED_AT = "2026-01-01";

export interface PendingSeed {
  key: string;
  unit: string;
  title: string;
  type: string;
  elementPlan: string;
  prerequisite: string;
  isPublicSymbol: boolean;
  communityUnits?: string[];
  contributorName?: string;
}

// SRS 8.4：待绑定 6 条 → draft 素材
export const PENDING: PendingSeed[] = [
  { key: "P-01", unit: "qingzhu", title: "北江第一支队司令部旧址史料", type: "document", elementPlan: "红色研学主题线路内容", prerequisite: "村委会与遗址管理方联合授权", isPublicSymbol: false, contributorName: "青竹村村委会 / 遗址管理方（待补录）" },
  { key: "P-02", unit: "huyang", title: "湖洋大围、八宅围等客家古建测绘资料", type: "image", elementPlan: "客家古建视觉符号库", prerequisite: "村委会授权＋古建测绘补充采集", isPublicSymbol: false, contributorName: "湖洋村村委会（待补录）" },
  { key: "P-03", unit: "jingtoucun", title: "甲名耕读楼、鸡公狮（市级非遗）资料", type: "craft", elementPlan: "耕读非遗视觉符号", prerequisite: "村委会与传承人联合授权（公共符号）", isPublicSymbol: true, communityUnits: ["jingtoucun"] },
  { key: "P-04", unit: "dacun", title: "大村村“工业研学＋治理”点位资料", type: "document", elementPlan: "工业研学线路内容", prerequisite: "村委会与企业方联合授权", isPublicSymbol: false, contributorName: "大村村村委会 / 企业方（待补录）" },
  { key: "P-05", unit: "jingtoucun", title: "哐夹狮、猫头狮等镇域内其余狮舞类目资料", type: "craft", elementPlan: "联村品牌狮舞符号库", prerequisite: "镇文化站与传承人联合授权（公共符号）；迳头镇跨村共有，来源社区待补（暂挂迳头村）", isPublicSymbol: true, communityUnits: ["jingtoucun"] },
  { key: "P-06", unit: "huyang", title: "客家山歌歌词与传唱人资料", type: "audio", elementPlan: "山歌听觉符号与叙事素材", prerequisite: "传唱人与村委会联合授权；湖洋村等跨村共有（其余来源单元待补）", isPublicSymbol: false, contributorName: "客家山歌传唱人（待补录）" },
];

export const AGREEMENT_V1 = {
  version: "v1",
  title: "文化资源数字化采集与使用授权协议",
  effectiveAt: "2026-01-01",
  content: `> **正式文本待团队提供。** 以下为占位文字，仅用于演示授权流程，不具有法律效力。

## 一、授权内容
授权人（素材贡献人）同意将其提交的故事、技艺、风物、影像、音频、文献等文化资源（以下简称“素材”）授权平台运营方进行数字化采集、整理与设计转译。

## 二、授权级别
- **L1 本村自用**：素材及其转译的设计元素仅用于素材所属村落的品牌建设；
- **L2 跨村复用**：在 L1 基础上，经审批后可被同一片区内其他村落复用；
- **L3 对外许可**：在 L2 基础上，经审批后可向企业等外部主体进行商业许可。

高级别包含低级别的全部用途。

## 三、署名
授权人可选择实名、化名或只写村名署名。平台公开页面不显示手机号等个人联系方式。

## 四、收益分享
使用素材转译的设计元素所产生的新增收益，按《联村品牌收益分配协议》约定的比例（默认村集体 40%、贡献村民 30%、运营主体 30%，并从村集体份额中提取不低于 10% 的社区文化发展基金）按季度结算并公示。

## 五、原创承诺
授权人确认所提交的素材为本人（或共同贡献人）所有或有权授权，不侵犯他人合法权益。

## 六、撤回
授权人可申请撤回授权；已发生的收益照常结算。

## 七、法律定位
平台生成的设计确权编号用于标注文化符号的来源与归属，不具有著作权或商标登记效力。`,
};

export const ABOUT_MD = `## 项目介绍

“智绘乡音·联村品牌共建平台”来自作品《同源不同村，如何共品牌——设计确权赋能下联村品牌反哺机制研究》。

佛冈县迳头镇 10 个行政村同属烟岭河流域、同承客家文脉、同产丝苗米与麻竹笋，品牌却各自为政。调研归纳出三重困境：

- **符号割裂**：6 村 11 个短视频账号各讲各的，丝苗米包装有 7 种视觉风格；
- **权属模糊**：外部设计“交付即撤离”，设计成果没有“素材—元素—村落”记录；
- **红利不均**：镇区村线上销售额是偏远村的 6.7 倍。

## 方法：五阶联村品牌框架

1. **同源归集**：村民提交素材并签署授权，经村级初审、镇级终审后入库，锁定“来源、类型、所属村落、审核状态”四项元数据；
2. **分类锚定**：按“资源禀赋 × 开发进度”给每个村定开发级别与功能方向；
3. **设计确权**：设计团队把素材转译为设计元素，平台完成“素材—元素—村落”唯一绑定，生成确权编号与溯源二维码；
4. **联村品牌**：母品牌统一、子品牌差异，每次使用都登记调用量；
5. **价值反哺**：新增收益减去直接成本后，按绑定标记分到村集体、贡献村民和运营主体，并提取社区文化发展基金，按季度公示。

## 声明

**本平台的“设计确权编号”不是版权或商标登记。** 本记录为设计确权记录，用于标注文化符号的来源与归属，不具有著作权或商标登记效力。

平台只记账、不经手资金：收益由运营主体和村集体线下支付，平台仅记录和公示。`;

export const PRIVACY_MD = `## 我们收集哪些信息

为完成素材署名与收益结算，平台只收集：**手机号**（用于登录）、**姓名 / 化名**（用于署名）、**所属村落**。平台不收集身份证号和银行卡号。

## 信息如何展示

- 公开页面永不显示手机号；署名按您选择的方式（实名 / 化名 / 只写村名）展示；
- 个人收益明细只对本人、本村管理员、镇级审核员、运营专员和平台管理员可见；
- 工作台内手机号脱敏显示，只有管理员可查看完整号码，且每次查看都会记录审计日志。

## 注销

您可以在个人中心申请注销账号。已结算的记录将保留，但姓名和手机号会做匿名化处理。

## 联系我们

如需更正或删除个人信息，请联系本村村级管理员或平台管理员。（联系方式待补）`;
