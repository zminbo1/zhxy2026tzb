/**
 * 录音（FR-MP-303）：
 * - 单段最长 10 分钟，到时自动停止并保存；显示已录时长和剩余时长；可暂停、继续、试听、删除重录；可录多段。
 * - 来电或微信通话打断时，自动停止并保存已录部分（不丢内容），之后可以接着录下一段。
 * - mp3，单声道。
 * 录好的每一段通过页面事件通道交回上一页（recorded）；离开页面时未交回的段落也会交回，避免丢失。
 */
import { formatDuration } from '../../utils/format';
import { applyFont, fontData } from '../../utils/page';
import { ensureScope } from '../../utils/permission';

const MAX_MS = 10 * 60 * 1000;

interface Segment {
  path: string;
  durationSec: number;
  size: number;
  text: string;
}

Page({
  data: {
    ...fontData(),
    single: false,
    state: 'idle' as 'idle' | 'recording' | 'paused',
    elapsedText: '00:00',
    remainText: '10:00',
    segments: [] as Segment[],
    notice: '',
  },
  rm: null as WechatMiniprogram.RecorderManager | null,
  timer: 0 as number,
  elapsed: 0,
  tickAt: 0,
  delivered: false,
  stopReason: '' as '' | 'user' | 'interrupt' | 'limit',
  onLoad(q: Record<string, string | undefined>) {
    this.setData({ single: q.single === '1' });
    const rm = wx.getRecorderManager();
    this.rm = rm;
    rm.onStart(() => {
      this.tickAt = Date.now();
      this.setData({ state: 'recording', notice: '' });
      this.startTimer();
      if (wx.enableAlertBeforeUnload) wx.enableAlertBeforeUnload({ message: '正在录音，现在离开这一段会丢失。确定离开吗？' });
    });
    rm.onPause(() => {
      this.accumulate();
      this.stopTimer();
      this.setData({ state: 'paused' });
    });
    rm.onResume(() => {
      this.tickAt = Date.now();
      this.setData({ state: 'recording' });
      this.startTimer();
    });
    rm.onStop((res) => {
      if (wx.disableAlertBeforeUnload) wx.disableAlertBeforeUnload();
      this.accumulate();
      this.stopTimer();
      const durationSec = Math.round((res.duration || this.elapsed) / 1000);
      const reason = this.stopReason || (this.elapsed >= MAX_MS - 1500 ? 'limit' : 'user');
      this.stopReason = '';
      this.elapsed = 0;
      this.setData({ state: 'idle', elapsedText: '00:00', remainText: '10:00' });
      if (!res.tempFilePath || durationSec < 1) {
        if (reason === 'user') wx.showToast({ title: '录得太短了', icon: 'none' });
        return;
      }
      const seg: Segment = { path: res.tempFilePath, durationSec, size: res.fileSize, text: formatDuration(durationSec) };
      this.setData({
        segments: this.data.single ? [seg] : this.data.segments.concat(seg),
        notice: reason === 'limit' ? '已录满 10 分钟，自动保存了。要接着讲可以再录一段。' : reason === 'interrupt' ? '录音被来电或通话打断，前面录的已经保存，可以接着录下一段。' : '',
      });
    });
    rm.onInterruptionBegin(() => {
      // 被来电、微信通话打断：停止并保存已录部分
      this.stopReason = 'interrupt';
      this.rm?.stop();
    });
    rm.onError((err) => {
      this.stopTimer();
      this.setData({ state: 'idle' });
      if (!/stop/i.test(err.errMsg)) wx.showToast({ title: '录音出错了，请重试', icon: 'none' });
    });
  },
  onShow() {
    applyFont(this);
  },
  onHide() {
    // 切到后台（如接电话）时也先保存
    if (this.data.state !== 'idle') {
      this.stopReason = 'interrupt';
      this.rm?.stop();
    }
  },
  onUnload() {
    this.stopTimer();
    if (this.data.state !== 'idle') this.rm?.stop();
    if (!this.delivered) this.deliver();
  },
  startTimer() {
    this.stopTimer();
    this.timer = setInterval(() => {
      const now = Date.now();
      const total = this.elapsed + (now - this.tickAt);
      this.setData({ elapsedText: formatDuration(total / 1000), remainText: formatDuration(Math.max(0, MAX_MS - total) / 1000) });
    }, 500) as unknown as number;
  },
  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
  },
  accumulate() {
    if (this.data.state === 'recording' && this.tickAt) this.elapsed += Date.now() - this.tickAt;
    this.tickAt = 0;
  },
  async start() {
    if (!(await ensureScope('scope.record'))) return;
    if (this.data.single && this.data.segments.length) {
      const ok = await new Promise<boolean>((r) => wx.showModal({ title: '重新录？', content: '刚才录的这段会被替换。', confirmText: '重录', success: (x) => r(x.confirm) }));
      if (!ok) return;
      this.setData({ segments: [] });
    }
    this.elapsed = 0;
    this.rm!.start({ duration: MAX_MS, format: 'mp3', numberOfChannels: 1, sampleRate: 16000, encodeBitRate: 48000 });
  },
  pause() {
    this.rm!.pause();
  },
  resume() {
    this.rm!.resume();
  },
  stop() {
    this.stopReason = 'user';
    this.rm!.stop();
  },
  remove(e: WechatMiniprogram.TouchEvent) {
    const i = Number(e.currentTarget.dataset.index);
    wx.showModal({
      title: '删掉这段录音？',
      confirmText: '删除',
      confirmColor: '#B42318',
      success: (r) => {
        if (!r.confirm) return;
        const segs = this.data.segments.slice();
        segs.splice(i, 1);
        this.setData({ segments: segs });
      },
    });
  },
  deliver() {
    this.delivered = true;
    const ch = this.getOpenerEventChannel?.();
    if (!ch || !ch.emit) return;
    for (const s of this.data.segments) ch.emit('recorded', { path: s.path, durationSec: s.durationSec, size: s.size });
  },
  done() {
    if (this.data.state !== 'idle') return wx.showToast({ title: '请先点“停止并保存”', icon: 'none' });
    this.deliver();
    wx.navigateBack();
  },
});
