/**
 * 业务枚举与文案（NFR-MP-15：与网站完全一致）。
 * 取值与网站 src/lib/labels.ts 相同；小程序额外给每个选项配一句大白话解释（PRD 第 6 节“少打字”）。
 * tests/labels.test.ts 会核对这里与网站是否一致。
 */

export const MATERIAL_TYPES: Record<string, string> = {
  story: "故事",
  craft: "技艺",
  produce: "风物",
  image: "影像",
  audio: "音频",
  document: "文献",
};

export const MATERIAL_TYPE_OPTIONS = [
  { key: "produce", label: "风物", hint: "笋、丝苗米、蜜薯等，种的、养的、做的" },
  { key: "craft", label: "技艺", hint: "鸡公狮、手艺，怎么做、怎么传下来的" },
  { key: "story", label: "故事", hint: "村里的传说、老一辈讲的事、红色故事" },
  { key: "image", label: "影像", hint: "老房子、祠堂、老照片、风景" },
  { key: "audio", label: "音频", hint: "山歌、口述、方言、乐器声" },
  { key: "document", label: "文献", hint: "族谱、老文书、证书、手抄本" },
];

export const LICENSE_LEVELS: Record<string, string> = { L1: "L1 本村自用", L2: "L2 跨村复用", L3: "L3 对外许可" };

export const LICENSE_OPTIONS = [
  { key: "L1", label: "本村自用", hint: "只给本村用，别的村不能用" },
  { key: "L2", label: "跨村复用", hint: "镇里其他村也可以用，但会写上你的名字和村名" },
  { key: "L3", label: "对外许可", hint: "可以授权给企业做产品，有收益会按约定分给你" },
];

export const ATTRIBUTIONS: Record<string, string> = { real: "实名", alias: "化名", village: "只写村名" };

export const ATTRIBUTION_OPTIONS = [
  { key: "real", label: "写我的真名", hint: "例如“楼下村 张三”" },
  { key: "alias", label: "写我的化名", hint: "用你自己起的名字，不露真名" },
  { key: "village", label: "只写村名", hint: "例如“楼下村村民”" },
];

export const ELEMENT_KINDS: Record<string, string> = {
  ip: "IP 形象",
  vr: "VR 全景档案",
  agent: "智能体",
  ar: "AR 内容",
  map: "手绘地图",
  video: "视频",
  other: "其他",
};

export const AUTH_METHODS: Record<string, string> = {
  venue: "馆方授权",
  grower: "种植户授权",
  community_contract: "社区委托合同",
  company: "公司合作协议",
  government: "镇政府采纳",
  cc_by_sa: "CC-BY-SA",
};

export const DEV_LEVELS: Record<string, string> = {
  priority: "先开发",
  key: "重点培育",
  general: "一般培育",
  later: "待开发",
  unrated: "待评定",
};

export const SETTLEMENT_STATUS: Record<string, string> = {
  draft: "草稿",
  issued: "公示中",
  confirmed: "已确认",
  paid: "已付款",
  void: "已作废",
};

/** 素材状态“说人话”（小程序 PRD 第 6 节）。returned 是“被退回后回到草稿”的显示状态 */
export type DisplayStatus = "draft" | "returned" | "submitted" | "village_approved" | "in_library" | "rejected" | "withdrawn";

export const STATUS_TEXT: Record<DisplayStatus, string> = {
  draft: "草稿，还没提交",
  returned: "被退回，请修改",
  submitted: "等村里审核",
  village_approved: "等镇里审核",
  in_library: "已收录",
  rejected: "未通过审核",
  withdrawn: "已撤回授权",
};

export const USED_TEXT = "已被设计使用";

export function displayStatus(m: { status: string; lastReviewReason?: string | null }): DisplayStatus {
  if (m.status === "draft" && m.lastReviewReason) return "returned";
  return (m.status in STATUS_TEXT ? m.status : "draft") as DisplayStatus;
}

export const RETURN_REASONS = ["照片不清楚", "缺少来源说明", "不是本村内容", "内容重复", "授权信息不完整", "录音听不清"];

export const SOURCE_NOTE_CHIPS = ["我自己拍的", "我自己录的", "家里老人讲的", "村里一直流传的", "村委会提供的"];

export const ROLE_TEXT: Record<string, string> = {
  contributor: "素材贡献者",
  village_admin: "村级管理员",
  designer: "设计师",
  town_reviewer: "镇级审核员",
  operator: "运营专员",
  admin: "平台管理员",
};

export const LEGAL_NOTICE = "本记录为设计确权记录，用于标注文化符号的来源与归属，不具有著作权或商标登记效力。";
