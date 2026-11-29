// FR-608：结算单导出 Excel（汇总表 + 明细表 + 算式列）与 PDF（含签字栏，格式参考支撑材料表 7-10）
import { existsSync } from "node:fs";
import { forbidden } from "../errors";
import { requireActor, type Actor } from "../auth/actor";
import { canSeeAllLines, getSettlement, type SettlementTotalsJson } from "./settlements";
import { centsToYuanString, formatBp, formatDate, formatMoney } from "@/lib/format";
import { label, PAYEE_TYPES, PAY_METHODS, SETTLEMENT_STATUS } from "@/lib/labels";
import type { CalcStep } from "../settlement/engine";

function formulaText(calc: { steps?: CalcStep[][]; I?: number; C?: number; D?: number; weight?: string }) {
  const head = `I=${centsToYuanString(calc.I ?? 0)} C=${centsToYuanString(calc.C ?? 0)} D=${centsToYuanString(calc.D ?? 0)} 权重=${calc.weight ?? ""}`;
  const steps = (calc.steps ?? [])
    .map((g) => g.map((s) => `${s.label}: ${centsToYuanString(s.base)}×${s.ratio}=${centsToYuanString(s.result)}`).join(" → "))
    .join(" ＋ ");
  return `${head}；${steps}`;
}

async function loadForExport(a: Actor | null, id: string) {
  const actor = requireActor(a);
  const data = await getSettlement(actor, id);
  if (!canSeeAllLines(actor, data.settlement.clusterId)) throw forbidden("只有运营专员、镇级审核员和管理员可以导出");
  return data;
}

function payeeName(l: Awaited<ReturnType<typeof getSettlement>>["lines"][number]) {
  if (l.payeeType === "collective" || l.payeeType === "fund") return `${l.unit?.name ?? ""}${l.payeeType === "fund" ? " 社区文化发展基金" : " 村集体"}`;
  if (l.payeeType === "contributor") return l.user?.realName || "贡献人档案";
  return "运营主体";
}

export async function exportXlsx(a: Actor | null, id: string): Promise<{ buffer: Buffer; filename: string }> {
  const { settlement: s, lines, revenues, unitNames } = await loadForExport(a, id);
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "联村品牌设计确权平台";
  const tj = s.totalsJson as unknown as SettlementTotalsJson;
  const t = tj.totals;

  const sum = wb.addWorksheet("汇总");
  sum.columns = [{ width: 28 }, { width: 18 }, { width: 18 }, { width: 18 }];
  sum.addRow([`${s.cluster.name} ${s.period} 收益结算单（v${s.version}）`]).font = { bold: true, size: 14 };
  sum.addRow([`状态：${label(SETTLEMENT_STATUS, s.status)}　出单：${formatDate(s.issuedAt)}　公示截止：${formatDate(s.publicityEndsAt)}　确认：${formatDate(s.confirmedAt)}`]);
  sum.addRow([`分配参数：村集体 ${formatBp(tj.params.collectiveBp)} / 贡献村民 ${formatBp(tj.params.contributorBp)} / 运营主体 ${formatBp(tj.params.operatorBp)}；基金 ${formatBp(tj.params.fundBp)}`]);
  sum.addRow([]);
  sum.addRow(["项目", "金额（元）"]).font = { bold: true };
  sum.addRow(["新增收益合计", Number(centsToYuanString(t.incomeCents))]);
  sum.addRow(["成本合计", Number(centsToYuanString(t.costCents))]);
  sum.addRow(["可分配收益", Number(centsToYuanString(t.distributableCents))]);
  sum.addRow(["亏损合计（不结转）", Number(centsToYuanString(t.lossCents))]);
  sum.addRow([`贡献村民合计（${t.contributorCount} 人）`, Number(centsToYuanString(t.contributorCents))]);
  sum.addRow(["运营主体", Number(centsToYuanString(t.operatorCents))]);
  sum.addRow([]);
  sum.addRow(["单元", "村集体分配额", "其中基金", "实得"]).font = { bold: true };
  for (const u of t.perUnit) {
    sum.addRow([unitNames[u.unitId] ?? u.unitId, Number(centsToYuanString(u.collectiveCents)), Number(centsToYuanString(u.fundCents)), Number(centsToYuanString(u.netCents))]);
  }
  sum.addRow(["合计", Number(centsToYuanString(t.collectiveCents)), Number(centsToYuanString(t.fundCents)), Number(centsToYuanString(t.collectiveNetCents))]).font = { bold: true };
  if (tj.warnings.length) {
    sum.addRow([]);
    sum.addRow(["提示"]).font = { bold: true };
    tj.warnings.forEach((w) => sum.addRow([w]));
  }

  const rev = wb.addWorksheet("收益明细");
  rev.columns = [
    { header: "收益编号", width: 12 },
    { header: "收入 I", width: 14 },
    { header: "直接成本", width: 14 },
    { header: "公共成本分摊", width: 14 },
    { header: "可分配 D", width: 14 },
    { header: "亏损", width: 12 },
    { header: "权重来源", width: 12 },
    { header: "说明", width: 40 },
  ];
  rev.getRow(1).font = { bold: true };
  for (const r of tj.revenues) {
    const row = revenues.find((x) => x.id === r.revenueId);
    rev.addRow([
      r.code,
      Number(centsToYuanString(r.incomeCents)),
      Number(centsToYuanString(r.directCostCents)),
      Number(centsToYuanString(r.publicCostCents)),
      Number(centsToYuanString(r.distributableCents)),
      Number(centsToYuanString(r.lossCents)),
      r.weightSource === "manual" ? "手填" : r.weightSource === "usage" ? "调用量" : r.weightSource === "equal" ? "均分" : "—",
      r.excludedReason ?? row?.description ?? "",
    ]);
  }

  const det = wb.addWorksheet("分配明细");
  det.columns = [
    { header: "序号", width: 6 },
    { header: "收益编号", width: 10 },
    { header: "确权编号", width: 10 },
    { header: "收款方类型", width: 12 },
    { header: "收款方", width: 28 },
    { header: "金额（元）", width: 14 },
    { header: "付款日期", width: 12 },
    { header: "付款方式", width: 10 },
    { header: "算式", width: 120 },
  ];
  det.getRow(1).font = { bold: true };
  lines.forEach((l, i) => {
    const calc = l.calcDetailJson as unknown as { revenueCode: string; bindingCode: string; steps: CalcStep[][]; I: number; C: number; D: number; weight: string };
    det.addRow([
      i + 1,
      calc.revenueCode,
      calc.bindingCode,
      label(PAYEE_TYPES, l.payeeType),
      payeeName(l),
      Number(centsToYuanString(l.amountCents)),
      formatDate(l.paidAt),
      l.payMethod === "fund_transfer" ? "基金划拨" : label(PAY_METHODS, l.payMethod),
      formulaText(calc),
    ]);
  });
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return { buffer, filename: `结算单_${s.cluster.name}_${s.period}_v${s.version}.xlsx` };
}

/** 查找可用的中文字体（Docker 镜像中安装 fonts-wqy-zenhei 或设置 PDF_FONT_PATH） */
export function findCjkFont(): { path: string; family?: string } | null {
  const candidates: { path: string; family?: string }[] = [
    ...(process.env.PDF_FONT_PATH ? [{ path: process.env.PDF_FONT_PATH, family: process.env.PDF_FONT_FAMILY }] : []),
    { path: "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", family: "WenQuanYiZenHei" },
    { path: "/usr/share/fonts/wqy-zenhei/wqy-zenhei.ttc", family: "WenQuanYiZenHei" },
    { path: "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc", family: "WenQuanYiMicroHei" },
    { path: "/System/Library/Fonts/PingFang.ttc", family: "PingFangSC-Regular" },
    { path: "C:\\Windows\\Fonts\\simhei.ttf" },
  ];
  return candidates.find((c) => existsSync(c.path)) ?? null;
}

export async function exportPdf(a: Actor | null, id: string): Promise<{ buffer: Buffer; filename: string }> {
  const { settlement: s, lines, unitNames } = await loadForExport(a, id);
  const tj = s.totalsJson as unknown as SettlementTotalsJson;
  const t = tj.totals;
  const PDFDocument = (await import("pdfkit")).default;
  const font = findCjkFont();
  if (!font) throw new Error("未找到中文字体，请安装 fonts-wqy-zenhei 或设置 PDF_FONT_PATH");
  const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: `${s.cluster.name} ${s.period} 收益结算单` } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((r) => doc.on("end", () => r()));
  doc.registerFont("cjk", font.path, font.family);
  doc.font("cjk");

  doc.fontSize(16).text(`${s.cluster.name}联村品牌 ${s.period} 收益结算单`, { align: "center" });
  doc.moveDown(0.3).fontSize(9).fillColor("#555").text(`版本 v${s.version} · ${label(SETTLEMENT_STATUS, s.status)} · 出单 ${formatDate(s.issuedAt)} · 公示截止 ${formatDate(s.publicityEndsAt)} · 确认 ${formatDate(s.confirmedAt)}`, { align: "center" });
  doc.text(`分配参数：村集体 ${formatBp(tj.params.collectiveBp)} / 贡献村民 ${formatBp(tj.params.contributorBp)} / 运营主体 ${formatBp(tj.params.operatorBp)}；文化基金提取 ${formatBp(tj.params.fundBp)}（从村集体份额中提取）`, { align: "center" });
  doc.fillColor("#000").moveDown(1);

  const table = (rows: string[][], widths: number[], bold = 0) => {
    const x0 = doc.page.margins.left;
    for (let ri = 0; ri < rows.length; ri++) {
      const r = rows[ri];
      const h = Math.max(...r.map((c, i) => doc.heightOfString(c, { width: widths[i] - 8 }))) + 8;
      if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
      const y = doc.y;
      let x = x0;
      r.forEach((c, i) => {
        doc.rect(x, y, widths[i], h).strokeColor("#999").lineWidth(0.5).stroke();
        doc.fillColor(ri < bold ? "#000" : "#222").text(c, x + 4, y + 4, { width: widths[i] - 8, align: i === 0 ? "left" : "right" });
        x += widths[i];
      });
      doc.x = x0;
      doc.y = y + h;
    }
    doc.moveDown(0.8);
  };

  doc.fontSize(11).text("一、收益与可分配额");
  doc.moveDown(0.3).fontSize(9);
  table(
    [
      ["项目", "金额"],
      ["新增收益合计", formatMoney(t.incomeCents)],
      ["直接成本与公共成本合计", formatMoney(t.costCents)],
      ["可分配收益", formatMoney(t.distributableCents)],
      ...(t.lossCents ? [["亏损合计（不向下季度结转）", formatMoney(t.lossCents)]] : []),
    ],
    [300, 199],
    1,
  );
  doc.fontSize(11).text("二、三方分配");
  doc.moveDown(0.3).fontSize(9);
  table(
    [
      ["收款方", "村集体分配额", "其中基金", "实得"],
      ...t.perUnit.map((u) => [`${unitNames[u.unitId] ?? u.unitId} 村集体`, formatMoney(u.collectiveCents), formatMoney(u.fundCents), formatMoney(u.netCents)]),
      ["村集体合计", formatMoney(t.collectiveCents), formatMoney(t.fundCents), formatMoney(t.collectiveNetCents)],
      [`贡献村民合计（${t.contributorCount} 人）`, "", "", formatMoney(t.contributorCents)],
      ["运营主体", "", "", formatMoney(t.operatorCents)],
      ["总计", "", "", formatMoney(t.collectiveCents + t.contributorCents + t.operatorCents)],
    ],
    [175, 108, 108, 108],
    1,
  );
  doc.fontSize(11).text("三、分配明细");
  doc.moveDown(0.3).fontSize(8);
  table(
    [
      ["收款方", "确权编号", "类型", "金额"],
      ...lines.map((l) => {
        const c = l.calcDetailJson as unknown as { bindingCode: string };
        return [payeeName(l), c.bindingCode, label(PAYEE_TYPES, l.payeeType), formatMoney(l.amountCents)];
      }),
    ],
    [215, 90, 90, 104],
    1,
  );
  if (tj.warnings.length) {
    doc.fontSize(9).fillColor("#8a4b00").text(`提示：${tj.warnings.join("；")}`);
    doc.fillColor("#000").moveDown(0.8);
  }
  if (doc.y > doc.page.height - 200) doc.addPage();
  doc.fontSize(11).text("四、签字确认");
  doc.moveDown(0.6).fontSize(10);
  const signers = ["运营主体（盖章）", "镇级审核（镇文化站）", "村集体代表", "贡献村民代表"];
  for (const sname of signers) {
    doc.text(`${sname}：______________________　　日期：____________`);
    doc.moveDown(0.9);
  }
  doc.fontSize(8).fillColor("#666").text("本结算单由联村品牌设计确权平台生成，平台只记账、不经手资金。设计确权编号不具有著作权或商标登记效力。");
  doc.end();
  await done;
  return { buffer: Buffer.concat(chunks), filename: `结算单_${s.cluster.name}_${s.period}_v${s.version}.pdf` };
}
