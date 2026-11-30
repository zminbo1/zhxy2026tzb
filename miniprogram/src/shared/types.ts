/**
 * 网站后端接口的返回结构（只列小程序用到的字段）。网站是 Next.js + Prisma，没有独立的类型包，
 * 这里按 src/server/services/* 的返回值手写；接口约定：前缀 /api/v1，错误 { code, message, details }。
 * 约定：所有 id 为字符串；金额单位“分”；占比为“万分比”（10000 = 100%）；时间为 ISO 字符串。
 */

export type Role = "contributor" | "village_admin" | "designer" | "town_reviewer" | "operator" | "admin";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
}

export interface RoleGrant {
  role: Role;
  unitId: string | null;
  unitName: string | null;
  clusterId: string | null;
  clusterName: string | null;
}

export interface Me {
  id: string;
  phone: string | null;
  realName: string;
  alias: string | null;
  unitId: string | null;
  unitName: string | null;
  largeFont: boolean;
  roles: RoleGrant[];
  unread: number;
  needsProfile: boolean;
}

export interface LoginResult {
  bound?: boolean;
  needRebind?: boolean;
  rebindTicket?: string;
  currentPhoneMasked?: string;
  newPhoneMasked?: string;
  tokens?: TokenPair;
  user?: Me;
  needProfile?: boolean;
  fallback?: "sms";
}

export interface MpConfig {
  wechat: "mock" | "real";
  demo: boolean;
  defaultCluster: string;
  websiteUrl: string;
}

// ───── 公开 ─────

export interface Cluster {
  id: string;
  name: string;
  slug: string;
  motherBrandName: string;
  intro: string;
}

export interface PublicUnit {
  id: string;
  slug: string;
  name: string;
  type: "village" | "community" | "point";
  clusterName: string;
  intro: string;
  devLevel: string;
  functionTags: string[];
  themeColor: string | null;
  bindingCount: number;
  materialCount: number;
}

export interface Work {
  id: string;
  code: string;
  status: "active" | "disabled";
  title: string;
  kind: string;
  confirmedAt: string | null;
  isCrossUnit: boolean;
  units: { name: string; slug: string; sharePercent: number }[];
  previewFileId: string | null;
  externalUrl: string | null;
}

export interface PublicUnitDetail {
  unit: { id: string; slug: string; name: string; type: string; intro: string; themeColor: string | null; devLevel: string; functionTags: string[]; coverFileId: string | null; cluster: Cluster };
  materials: { id: string; code: string | null; title: string; type: string; description: string; licenseLevel: string; isPublicSymbol: boolean; attribution: string; thumbFileId: string | null }[];
  bindings: Work[];
}

export interface Trace {
  code: string;
  status: "active" | "disabled";
  title: string;
  kind: string;
  description: string;
  externalUrl: string | null;
  isCrossUnit: boolean;
  isLegacy: boolean;
  authMethod: string | null;
  evidenceNote: string | null;
  contentHash: string | null;
  confirmedAt: string | null;
  disabledAt: string | null;
  disabledReason: string | null;
  units: { name: string; slug: string; sharePercent: number; clusterName: string; themeColor: string | null }[];
  previews: string[];
  sources: { code: string | null; title: string; type: string; unitName: string; licenseLevel: string; isPublicSymbol: boolean; attribution: string }[];
  legalNotice: string;
}

export interface Notice {
  id: string;
  period: string;
  version: number;
  status: string;
  clusterName: string;
  issuedAt: string | null;
  publicityEndsAt: string | null;
  confirmedAt: string | null;
  distributableCents: number;
  incomeCents: number;
  costCents: number;
  contributorCount: number;
  contributorCents: number;
  operatorCents: number;
  lossCents: number;
  perUnit: { unitId: string; unitName: string; collectiveCents: number; fundCents: number; netCents: number }[];
}

// ───── 素材 ─────

export interface MpFile {
  id: string;
  name: string;
  mime: string;
  kind: "image" | "video" | "audio" | "document";
  size: number;
  durationSec: number | null;
  url: string | null;
  thumbUrl: string | null;
  previewUrl: string | null;
  secResult: string | null;
  masked: boolean;
}

export interface Contributor {
  id: string;
  userId: string | null;
  communityUnitId: string | null;
  sharePercent: number;
  user: { id: string; realName: string; alias: string | null } | null;
  communityUnit: { id: string; name: string } | null;
}

export interface Material {
  id: string;
  code: string | null;
  unitId: string;
  type: string;
  title: string;
  description: string;
  sourceNote: string;
  isPublicSymbol: boolean;
  licenseLevel: "L1" | "L2" | "L3";
  attribution: "real" | "alias" | "village";
  status: "draft" | "submitted" | "village_approved" | "in_library" | "rejected" | "withdrawn";
  submittedById: string;
  submittedAt: string | null;
  isProxyEntry: boolean;
  proxyEvidenceFileId: string | null;
  agreedAt: string | null;
  lastReviewReason: string | null;
  submitChannel: string;
  secFlag: "none" | "review" | "risky";
  villageReviewSkipped: boolean;
  updatedAt: string;
  unit: { id: string; name: string; clusterId: string };
  contributors: Contributor[];
  agreement: { version: string } | null;
}

export interface MaterialDetail {
  material: Material;
  mpFiles: MpFile[];
  mpEvidence: MpFile | null;
  secHints: { text: string; level: "danger" | "warn" | "info" }[];
  reviews: { id: string; stage: string; decision: string; reason: string | null; reviewerName: string; createdAt: string }[];
  usedBy: { element: { id: string; title: string; kind: string; status: string }; bindings: { id: string; code: string | null; status: string }[] }[];
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ───── 个人中心 ─────

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SettlementBrief {
  id: string;
  period: string;
  version: number;
  status: "draft" | "issued" | "confirmed" | "paid" | "void";
  issuedAt: string | null;
  publicityEndsAt: string | null;
}

export interface EarningLine {
  id: string;
  settlementId: string;
  amountCents: number;
  paidAt: string | null;
  binding: { code: string | null; element: { title: string } } | null;
}

export interface Earnings {
  groups: { period: string; settlement: SettlementBrief; dueCents: number; paidCents: number; lines: EarningLine[] }[];
  objections: { id: string; settlementId: string; lineId: string | null; content: string; status: "open" | "resolved"; response: string | null; createdAt: string }[];
}

export interface SettlementLine {
  id: string;
  payeeType: "collective" | "contributor" | "operator" | "fund";
  unitId: string | null;
  userId: string | null;
  amountCents: number;
  paidAt: string | null;
  user: { id: string; realName: string; alias: string | null; unitId: string | null } | null;
  binding: { code: string | null; element: { title: string } } | null;
}

export interface VillageSummary {
  unitId: string;
  unitName: string;
  pendingReview: number;
  reviewableByMe: number;
  drafts: number;
  returned: number;
  inLibrary: number;
  latestSettlement: { settlementId: string; period: string; status: string; publicityEndsAt: string | null; collectiveCents: number; fundCents: number; netCents: number } | null;
  latestNotice: { id: string; period: string; issuedAt: string | null } | null;
}

export interface ContributorPerson {
  id: string;
  realName: string;
  alias: string | null;
  phoneMasked: string;
  hasPhone: boolean;
  status: string;
}

// ───── 一件作品的来龙去脉（/public/story/{code}、/public/showcase；与网站 src/server/services/story.ts 对应） ─────

export interface StorySplit {
  /** settlement：来自已公示结算单；preview：按现行规则试算，未出单 */
  source: "settlement" | "preview";
  settlementStatus: string | null;
  period: string;
  clusterName: string;
  revenueCode: string;
  revenueCategory: string;
  revenueDescription: string;
  isDemo: boolean;
  incomeCents: number;
  costCents: number;
  distributableCents: number;
  weightSource: "manual" | "usage" | "equal";
  weight: number;
  weightTotal: number;
  peers: { code: string; title: string; amountCents: number }[];
  bindingCents: number;
  params: { collectiveBp: number; contributorBp: number; operatorBp: number; fundBp: number };
  collectiveCents: number;
  fundCents: number;
  collectiveNetCents: number;
  units: { name: string; slug: string; collectiveCents: number; fundCents: number; netCents: number }[];
  /** 贡献村民合计与人数（不含姓名，公开范围同公示栏） */
  contributorCents: number;
  contributorHeads: number;
  operatorCents: number;
}

export interface Story {
  trace: Omit<Trace, "legalNotice">;
  applications: { revenueCode: string; category: string; categoryLabel: string; description: string; period: string }[];
  usage: { total: number; byPurpose: { purpose: string; label: string; quantity: number }[] };
  params: { collectiveBp: number; contributorBp: number; operatorBp: number; fundBp: number; publicityDays: number } | null;
  split: StorySplit | null;
  noticeId: string | null;
}
