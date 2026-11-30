/** 素材状态标签：说人话，且不只靠颜色（带文字和符号）。status 为显示状态（见 shared/labels displayStatus） */
import { STATUS_TEXT, USED_TEXT, type DisplayStatus } from '../../shared/labels';

const ICON: Record<string, string> = { draft: '✎', returned: '!', submitted: '⏳', village_approved: '⏳', in_library: '✓', used: '★', rejected: '✕', withdrawn: '—' };

Component({
  properties: { status: { type: String, value: 'draft' }, used: { type: Boolean, value: false } },
  data: { text: '', icon: '', cls: 'draft' },
  observers: {
    'status, used'(s: string, used: boolean) {
      const key = used && s === 'in_library' ? 'used' : s;
      this.setData({ text: key === 'used' ? USED_TEXT : STATUS_TEXT[s as DisplayStatus] ?? s, icon: ICON[key] ?? '', cls: key });
    },
  },
});
