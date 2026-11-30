/**
 * 「一件作品的来龙去脉」视图数据：WXML 里不能调用函数，所有文字、宽度、颜色都在这里先算好。
 * 金额来自后端结算引擎（已公示结算单或试算），这里只做展示，不重新计算。
 */
import type { Story, StorySplit } from '../shared/types';
import { AUTH_METHODS, ELEMENT_KINDS, LICENSE_LEVELS, MATERIAL_TYPES } from '../shared/labels';
import { formatDate, formatYuan } from './format';

export const FLOW_COLORS = { collective: '#1F5B43', fund: '#B9852C', contributor: '#B8322A', operator: '#57534B', binding: '#3E7C8C', d: '#B9852C' };

const yuan = (c: number) => `¥${formatYuan(c).replace(/\.00$/, '')}`;
const pct = (bp: number) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
const ws = (s: StorySplit['weightSource']) => (s === 'manual' ? '手填权重' : s === 'usage' ? '按调用量' : '均分');
export const stripDemo = (s: string) => s.replace(/（演示数据[^）]*）/, '');

export interface ChainStep {
  k: string;
  verb: string;
  who: string;
  main: string;
  sub: string;
  color: string;
}

export interface SplitSeg {
  key: string;
  label: string;
  amount: string;
  /** flex-grow，按金额比例；最窄的段由样式 min-width 兜底 */
  grow: number;
  color: string;
}

export interface SplitView {
  header: string;
  isDemo: boolean;
  sourceText: string;
  rows: { n: string; title: string; sub: string; segs: SplitSeg[] }[];
  formulas: Record<string, { label: string; amount: string; expr: string; note: string; color: string }>;
  collective: string;
  contributor: string;
  contributorHeads: number;
  unitText: string;
}

export function chainOf(story: Story): ChainStep[] {
  const t = story.trace;
  const main = t.sources[0];
  const app = story.applications[0];
  const s = story.split;
  const unitText = t.units.map((u) => u.name).join('、');
  return [
    {
      k: '素',
      verb: '村民交上来',
      who: main ? main.attribution : '—',
      main: main ? main.title : '—',
      sub: main ? `${MATERIAL_TYPES[main.type] ?? main.type} · ${main.unitName} · ${LICENSE_LEVELS[main.licenseLevel] ?? main.licenseLevel}${t.sources.length > 1 ? ` · 另有 ${t.sources.length - 1} 份` : ''}` : '',
      color: '#1F5B43',
    },
    { k: '设', verb: '转译成设计元素', who: '设计团队', main: t.title, sub: ELEMENT_KINDS[t.kind] ?? t.kind, color: '#1F5B43' },
    {
      k: '确',
      verb: '盖上来源之印',
      who: unitText,
      main: `${t.code} · 归${unitText}${t.isCrossUnit ? '（跨村共有）' : ' 100%'}`,
      sub: `${t.authMethod ? AUTH_METHODS[t.authMethod] ?? t.authMethod : ''} · ${formatDate(t.confirmedAt)}`,
      color: '#B8322A',
    },
    {
      k: '应',
      verb: '用到了产品上',
      who: app ? app.categoryLabel : story.usage.total ? '已登记使用' : '等待应用',
      main: app ? stripDemo(app.description) : story.usage.total ? `已登记使用 ${story.usage.total} 次` : '还没有登记收益',
      sub: app ? `${app.revenueCode} · ${app.period}${/演示/.test(app.description) ? ' · 演示数据' : ''}` : '每次使用都要登记，按季度结算',
      color: '#1F5B43',
    },
    {
      k: '回',
      verb: '收益回到村里',
      who: s ? (s.source === 'settlement' ? `${s.period} 已公示` : `${s.period} 试算 · 未出单`) : '按季度结算',
      main: s ? `${yuan(s.collectiveCents)} 归${unitText}集体 · ${yuan(s.contributorCents)} 归贡献村民` : ruleText(story),
      sub: s ? `其中文化基金 ${yuan(s.fundCents)}${s.isDemo ? ' · 演示数据' : ''}` : '',
      color: '#B9852C',
    },
  ];
}

export function ruleText(story: Story) {
  const p = story.params;
  return p ? `村集体 ${pct(p.collectiveBp)}（含文化基金 ${pct(p.fundBp)}）· 贡献村民 ${pct(p.contributorBp)} · 运营主体 ${pct(p.operatorBp)}` : '按季度结算并公示';
}

export function splitOf(story: Story): SplitView | null {
  const s = story.split;
  if (!s) return null;
  const code = story.trace.code;
  const p = s.params;
  const unitText = s.units.map((u) => u.name).join('、') || '所属村';
  const formulas: SplitView['formulas'] = {
    D: { label: '可分配 D', amount: yuan(s.distributableCents), expr: `${yuan(s.incomeCents)} − ${yuan(s.costCents)} = ${yuan(s.distributableCents)}`, note: '收益减去直接成本和公共成本分摊；没有凭证的成本不参与结算，亏损不分配。', color: FLOW_COLORS.d },
    C: { label: '成本 C', amount: yuan(s.costCents), expr: `C = ${yuan(s.costCents)}`, note: '直接成本 + 公共成本按收入占比分摊。', color: '#8A8478' },
    A: { label: `本作品 ${code}`, amount: yuan(s.bindingCents), expr: `${yuan(s.distributableCents)} × ${s.weight}/${s.weightTotal} = ${yuan(s.bindingCents)}`, note: `一笔收益用到 ${s.peers.length} 件作品，按${ws(s.weightSource)}拆开，各算各的村。`, color: FLOW_COLORS.binding },
    peer: { label: '其他作品', amount: yuan(s.distributableCents - s.bindingCents), expr: s.peers.filter((x) => x.code !== code).map((x) => `${x.code} ${yuan(x.amountCents)}`).join('；'), note: '同一笔授权里的其他作品，归属各自的村。', color: '#8A8478' },
    collective: { label: `村集体（${unitText}）`, amount: yuan(s.collectiveCents), expr: `${yuan(s.bindingCents)} × ${pct(p.collectiveBp)} = ${yuan(s.collectiveCents)}`, note: s.units.length > 1 ? '跨村共有，按份额拆给各村。' : `作品归 ${unitText}，村集体份额全部给 ${unitText}。`, color: FLOW_COLORS.collective },
    contributor: { label: `贡献村民（${s.contributorHeads} 位）`, amount: yuan(s.contributorCents), expr: `${yuan(s.bindingCents)} × ${pct(p.contributorBp)} = ${yuan(s.contributorCents)}`, note: '先在来源素材之间均分，再按贡献人占比分到人。个人金额只有本人和本村管理员能看到。', color: FLOW_COLORS.contributor },
    operator: { label: '运营主体', amount: yuan(s.operatorCents), expr: `${yuan(s.bindingCents)} × ${pct(p.operatorBp)} = ${yuan(s.operatorCents)}`, note: '覆盖设计、推广与渠道运营。', color: FLOW_COLORS.operator },
    net: { label: '村集体实得', amount: yuan(s.collectiveNetCents), expr: `${yuan(s.collectiveCents)} − ${yuan(s.fundCents)} = ${yuan(s.collectiveNetCents)}`, note: '公示期满、异议处理完后确认，由运营主体线下付款并登记。', color: '#2E6E4F' },
    fund: { label: '社区文化发展基金', amount: yuan(s.fundCents), expr: `${yuan(s.collectiveCents)} × ${pct(p.fundBp)} = ${yuan(s.fundCents)}`, note: '从村集体份额中提取，专款用于本村文化传承。', color: FLOW_COLORS.fund },
  };
  const others = s.distributableCents - s.bindingCents;
  return {
    header: `${stripDemo(s.revenueDescription)} · ${s.revenueCode} · ${s.period}`,
    isDemo: s.isDemo,
    sourceText: s.source === 'settlement' ? '来自已公示结算单' : '按现行规则试算，尚未出单',
    rows: [
      { n: '1', title: '这一笔收益', sub: `${yuan(s.incomeCents)}`, segs: [seg('D', '可分配', s.distributableCents, s.incomeCents, FLOW_COLORS.d), seg('C', '成本', s.costCents, s.incomeCents, '#A39C8E')].filter((x) => x.amount !== '¥0') },
      { n: '2', title: '按作品拆开', sub: `${ws(s.weightSource)} · ${s.peers.length} 件`, segs: [seg('A', code, s.bindingCents, s.distributableCents, FLOW_COLORS.binding), ...(others > 0 ? [seg('peer', '其他', others, s.distributableCents, '#A39C8E')] : [])] },
      { n: '3', title: '三方分配', sub: `${pct(p.collectiveBp)} / ${pct(p.contributorBp)} / ${pct(p.operatorBp)}`, segs: [seg('collective', '村集体', s.collectiveCents, s.bindingCents, FLOW_COLORS.collective), seg('contributor', '村民', s.contributorCents, s.bindingCents, FLOW_COLORS.contributor), seg('operator', '运营', s.operatorCents, s.bindingCents, FLOW_COLORS.operator)] },
      { n: '4', title: '村集体到账', sub: `文化基金 ${pct(p.fundBp)}`, segs: [seg('net', '实得', s.collectiveNetCents, s.collectiveCents, '#2E6E4F'), seg('fund', '基金', s.fundCents, s.collectiveCents, FLOW_COLORS.fund)] },
    ],
    formulas,
    collective: yuan(s.collectiveCents),
    contributor: yuan(s.contributorCents),
    contributorHeads: s.contributorHeads,
    unitText,
  };
}

function seg(key: string, label: string, part: number, total: number, color: string): SplitSeg {
  return { key, label, amount: yuan(part), grow: total > 0 ? Math.max(1, Math.round((part / total) * 1000)) : 1, color };
}
