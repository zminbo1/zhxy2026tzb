/** 审核列表项（村级初审、镇级终审共用） */
import type { Material } from '../shared/types';
import { MATERIAL_TYPES } from '../shared/labels';
import { formatTime } from './format';

export interface ReviewItem {
  id: string;
  title: string;
  typeText: string;
  unitName: string;
  who: string;
  proxy: boolean;
  secFlag: string;
  skipped: boolean;
  timeText: string;
  canReview: boolean;
}

export function toReviewItem(m: Material, meId: string): ReviewItem {
  const c = m.contributors[0];
  return {
    id: m.id,
    title: m.title,
    typeText: MATERIAL_TYPES[m.type] ?? m.type,
    unitName: m.unit.name,
    who: m.isPublicSymbol ? '公共文化符号' : c?.user?.realName || '—',
    proxy: m.isProxyEntry,
    secFlag: m.secFlag,
    skipped: m.villageReviewSkipped,
    timeText: formatTime(m.submittedAt),
    canReview: m.submittedById !== meId,
  };
}

