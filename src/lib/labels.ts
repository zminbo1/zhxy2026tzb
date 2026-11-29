// 术语与选项（与 SRS 术语表、8.5 字典一致；字典表 Dictionary 由种子脚本按此写入）

export const MATERIAL_TYPES: Record<string, string> = {
  story: "故事",
  craft: "技艺",
  produce: "风物",
  image: "影像",
  audio: "音频",
  document: "文献",
};

export const ELEMENT_KINDS: Record<string, string> = {
  ip: "IP 形象",
  vr: "VR 全景档案",
  agent: "智能体",
  ar: "AR 内容",
  map: "手绘地图",
  video: "视频",
  other: "其他",
};

export const FUNCTION_TAGS = ["红色研学", "客家古建", "耕读非遗", "产业党建", "工业研学", "治理与企业协同", "农文旅"];

export const AUTH_METHODS: Record<string, string> = {
  venue: "馆方授权",
  grower: "种植户授权",
  community_contract: "社区委托合同",
  company: "公司合作协议",
  government: "镇政府采纳",
  cc_by_sa: "CC-BY-SA",
};

export const USAGE_PURPOSES: Record<string, string> = {
  packaging: "包装",
  route: "线路",
  course: "课程",
  promotion: "宣传",
  license: "授权",
};

export const REVENUE_CATEGORIES: Record<string, string> = {
  route: "文旅线路销售",
  license: "文化品牌与形象授权",
  commission: "农产品销售佣金",
  course: "研学课程",
};

export const COST_CATEGORIES: Record<string, string> = {
  content: "内容制作",
  channel: "渠道",
  logistics: "物流",
  tax: "税费",
  other: "其他",
};

export const DEV_LEVELS: Record<string, string> = {
  priority: "先开发",
  key: "重点培育",
  general: "一般培育",
  later: "待开发",
  unrated: "待评定",
};

export const UNIT_TYPES: Record<string, string> = {
  village: "行政村",
  community: "社区",
  point: "点位",
};

export const LICENSE_LEVELS: Record<string, string> = {
  L1: "L1 本村自用",
  L2: "L2 跨村复用",
  L3: "L3 对外许可",
};

export const LICENSE_LEVEL_SHORT: Record<string, string> = { L1: "本村自用", L2: "跨村复用", L3: "对外许可" };

export const ATTRIBUTIONS: Record<string, string> = {
  real: "实名",
  alias: "化名",
  village: "只写村名",
};

export const MATERIAL_STATUS: Record<string, string> = {
  draft: "草稿",
  submitted: "待村级初审",
  village_approved: "待镇级终审",
  in_library: "已入库",
  rejected: "已驳回",
  withdrawn: "已撤回授权",
};

export const ELEMENT_STATUS: Record<string, string> = {
  draft: "未绑定",
  pending: "绑定审核中",
  bound: "已确权",
  disabled: "已停用",
};

export const BINDING_STATUS: Record<string, string> = {
  pending: "待确认",
  active: "已确权",
  rejected: "已驳回",
  disabled: "已停用",
};

export const SETTLEMENT_STATUS: Record<string, string> = {
  draft: "草稿",
  issued: "公示中",
  confirmed: "已确认",
  paid: "已付款",
  void: "已作废",
};

export const PAYEE_TYPES: Record<string, string> = {
  collective: "村集体",
  contributor: "贡献村民",
  operator: "运营主体",
  fund: "文化基金",
};

export const ROLES: Record<string, string> = {
  contributor: "素材贡献者",
  village_admin: "村级管理员",
  designer: "设计师",
  town_reviewer: "镇级审核员",
  operator: "运营专员",
  admin: "平台管理员",
};

export const PAY_METHODS: Record<string, string> = {
  bank: "银行转账",
  cash: "现金",
  other: "其他",
};

export const LEGAL_NOTICE =
  "本记录为设计确权记录，用于标注文化符号的来源与归属，不具有著作权或商标登记效力。";

export const label = (map: Record<string, string>, k: string | null | undefined) => (k ? (map[k] ?? k) : "—");
