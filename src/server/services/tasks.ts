/**
 * 工作台任务流水线：把“在后台找菜单”变成“顺着任务走”。
 * 每一站给出：数量、是否由当前用户负责、下一条要处理的条目（直接进详情页）和列表入口。
 * 统计口径与各列表页的权限范围一致；只读，不改变任何业务规则。
 */
import { prisma } from "../db";
import { clusterFilter, hasRole, villageAdminUnits, type Actor } from "../auth/actor";
import { periodOf, previousPeriod } from "@/lib/format";

export interface Stage {
  key: string;
  step: string; // 五阶框架中的哪一阶
  title: string;
  verb: string; // 按钮文字
  count: number;
  mine: boolean;
  /** 真正轮到当前用户去做的件数（只用于“轮到你”和标题里的待办总数） */
  todo: number;
  nextHref: string | null;
  listHref: string;
  hint: string;
}

export async function taskPipeline(a: Actor): Promise<Stage[]> {
  const vu = villageAdminUnits(a);
  const isTown = hasRole(a, "town_reviewer");
  const isDesigner = hasRole(a, "designer");
  const isOperator = hasRole(a, "operator");
  const isAdmin = hasRole(a, "admin");
  const townCf = clusterFilter(a, "town_reviewer");
  // 查看范围：运营专员按运营片区，镇级审核员按审核片区，管理员 / 其他角色不限
  const opCf = isOperator ? clusterFilter(a, "operator") : isTown ? townCf : undefined;

  // 1 村级初审：村级管理员看本村；其余角色看全局数量（只用于了解进度）
  const villageWhere = { status: "submitted" as const, ...(vu.length ? { unitId: { in: vu }, submittedById: { not: a.id } } : {}) };
  const [villageCount, villageNext] = await Promise.all([
    prisma.material.count({ where: villageWhere }),
    vu.length ? prisma.material.findFirst({ where: villageWhere, orderBy: { submittedAt: "asc" }, select: { id: true } }) : null,
  ]);

  // 2 镇级终审
  const townWhere = { status: "village_approved" as const, ...(townCf ? { unit: { clusterId: townCf } } : {}), ...(isTown ? { submittedById: { not: a.id } } : {}) };
  const [townCount, townNext] = await Promise.all([
    prisma.material.count({ where: townWhere }),
    isTown ? prisma.material.findFirst({ where: townWhere, orderBy: { submittedAt: "asc" }, select: { id: true } }) : null,
  ]);

  // 3 设计转译：已入库、还没有被任何设计元素引用的素材
  const designWhere = { status: "in_library" as const, sources: { none: {} } };
  const [designCount, designNext] = await Promise.all([
    prisma.material.count({ where: designWhere }),
    prisma.material.findFirst({ where: designWhere, orderBy: { lockedAt: "desc" }, select: { id: true } }),
  ]);

  // 4 确认绑定
  const bindWhere = { status: "pending" as const, ...(isTown ? { requestedById: { not: a.id } } : {}) };
  const myPendingBindings = isDesigner ? await prisma.binding.count({ where: { status: "pending", requestedById: a.id } }) : 0;
  const [bindCount, bindNext] = await Promise.all([
    prisma.binding.count({ where: bindWhere }),
    prisma.binding.findFirst({ where: bindWhere, orderBy: { requestedAt: "asc" }, select: { id: true } }),
  ]);

  // 5 登记使用与收益：本季度已登记的收益笔数
  const period = periodOf(new Date());
  const revenueCount = await prisma.revenue.count({ where: { period, deletedAt: null, ...(opCf ? { clusterId: opCf } : {}) } });

  // 6 季度结算：最近两个季度里还没确认的结算单 + 未处理异议
  const periods = [period, previousPeriod(period)];
  const open = await prisma.settlement.findMany({
    where: { period: { in: periods }, status: { in: ["draft", "issued"] }, ...(opCf ? { clusterId: opCf } : {}) },
    orderBy: [{ period: "desc" }, { version: "desc" }],
    select: { id: true, status: true, clusterId: true, period: true },
  });
  const objections = await prisma.objection.count({ where: { status: "open" } });
  const drafts = open.filter((x) => x.status === "draft").length;
  const issued = open.filter((x) => x.status === "issued").length;
  // 运营专员：本季有收益但还没生成结算单，也算一件待办
  const unsettled = isOperator && revenueCount > 0 && !(await prisma.settlement.findFirst({ where: { period, status: { not: "void" }, ...(opCf ? { clusterId: opCf } : {}) } })) ? 1 : 0;
  const settleTodo = (isOperator ? drafts + objections + unsettled : 0) + (isTown ? issued : 0);

  return [
    {
      key: "village",
      step: "同源归集",
      title: "村级初审",
      verb: "审下一条",
      count: villageCount,
      mine: vu.length > 0,
      todo: vu.length > 0 ? villageCount : 0,
      nextHref: villageNext ? `/console/materials/${villageNext.id}` : null,
      listHref: "/console/materials?status=submitted",
      hint: "村民交的素材，先由本村把关",
    },
    {
      key: "town",
      step: "同源归集",
      title: "镇级终审入库",
      verb: "审下一条",
      count: townCount,
      mine: isTown,
      todo: isTown ? townCount : 0,
      nextHref: townNext ? `/console/materials/${townNext.id}` : null,
      listHref: "/console/materials?status=village_approved",
      hint: "通过即入库，锁定来源、类型、所属村",
    },
    {
      key: "design",
      step: "设计确权",
      title: "转译为设计元素",
      verb: "用它做设计",
      count: designCount,
      mine: isDesigner,
      todo: isDesigner ? designCount : 0,
      nextHref: designNext ? (isDesigner ? `/console/elements/new?material=${designNext.id}` : `/console/materials/${designNext.id}`) : null,
      listHref: "/console/materials?status=in_library",
      hint: myPendingBindings ? `你有 ${myPendingBindings} 个绑定申请在等镇里确认` : "已入库、还没被设计用到的素材",
    },
    {
      key: "bind",
      step: "设计确权",
      title: "确认绑定 · 生成编号",
      verb: "确认下一条",
      count: bindCount,
      mine: isTown,
      todo: isTown ? bindCount : 0,
      nextHref: bindNext ? `/console/bindings/${bindNext.id}` : null,
      listHref: "/console/bindings?status=pending",
      hint: "确认后生成确权编号和溯源二维码",
    },
    {
      key: "revenue",
      step: "联村品牌",
      title: "登记使用与收益",
      verb: "登记一次使用",
      count: revenueCount,
      mine: isOperator,
      todo: 0,
      nextHref: isOperator ? "/console/usages" : null,
      listHref: "/console/revenues",
      hint: `${period} 已登记收益 ${revenueCount} 笔；每次使用都登记调用量`,
    },
    {
      key: "settle",
      step: "价值反哺",
      title: "季度结算 · 公示",
      verb: open[0] ? (open[0].status === "draft" ? "核对并出单" : isTown ? "去确认" : "看结算单") : "生成结算单",
      count: open.length + objections,
      mine: isOperator || isTown || isAdmin,
      todo: settleTodo,
      nextHref: open[0] ? `/console/settlements/${open[0].id}` : isOperator ? "/console/settlements" : null,
      listHref: objections ? "/console/objections" : "/console/settlements",
      hint: objections ? `${objections} 条异议待处理；处理完、公示期满才能确认` : drafts ? "草稿已生成，核对算式后出单公示" : issued ? "公示中；期满且无异议后确认" : unsettled ? `${period} 已有收益，还没生成结算单` : "季度结束后 10 个工作日内出单",
    },
  ];
}

/** 侧栏菜单上的待办数（按链接） */
export function menuCounts(stages: Stage[]): Record<string, number> {
  const by = Object.fromEntries(stages.map((s) => [s.key, s]));
  return {
    "/console/materials?status=submitted": by.village?.todo ?? 0,
    "/console/materials?status=village_approved": by.town?.todo ?? 0,
    "/console/materials?status=in_library": by.design?.todo ?? 0,
    "/console/bindings?status=pending": by.bind?.todo ?? 0,
  };
}
