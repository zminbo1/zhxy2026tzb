/** 录音试听：点一下播放、再点暂停 */
import { formatDuration } from '../../utils/format';

let playing: { comp: WechatMiniprogram.Component.TrivialInstance; ctx: WechatMiniprogram.InnerAudioContext } | null = null;

Component({
  properties: { src: { type: String, value: '' }, duration: { type: Number, value: 0 } },
  data: { isPlaying: false, text: '' },
  observers: {
    duration(d: number) {
      this.setData({ text: d ? formatDuration(d) : '' });
    },
  },
  lifetimes: {
    detached() {
      if (playing?.comp === this) {
        playing.ctx.destroy();
        playing = null;
      }
    },
  },
  methods: {
    toggle() {
      if (playing?.comp === this) {
        playing.ctx.stop();
        playing.ctx.destroy();
        playing = null;
        this.setData({ isPlaying: false });
        return;
      }
      if (playing) {
        playing.ctx.stop();
        playing.ctx.destroy();
        playing.comp.setData({ isPlaying: false });
      }
      const ctx = wx.createInnerAudioContext({ useWebAudioImplement: false });
      ctx.obeyMuteSwitch = false;
      ctx.src = this.data.src;
      ctx.onEnded(() => {
        this.setData({ isPlaying: false });
        ctx.destroy();
        if (playing?.ctx === ctx) playing = null;
      });
      ctx.onError(() => {
        wx.showToast({ title: '播放失败', icon: 'none' });
        this.setData({ isPlaying: false });
      });
      ctx.play();
      playing = { comp: this, ctx };
      this.setData({ isPlaying: true });
    },
  },
});
