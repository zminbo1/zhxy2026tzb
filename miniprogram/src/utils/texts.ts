/**
 * 界面文案集中放在这里（NFR-MP-14）。状态名、退回原因等业务枚举来自 shared/labels.ts，与网站一致。
 */
export { STATUS_TEXT, MATERIAL_TYPE_OPTIONS, LICENSE_OPTIONS, ATTRIBUTION_OPTIONS, RETURN_REASONS } from '../shared/labels';

export const TEXT = {
  networkError: '网络不太好，点此重试',
  savedOffline: '已保存，有网后自动继续',
  notTraceCode: '这不是本平台的溯源码',
  traceNotFound: '没有找到这个编号',
  submitted: '已提交，等村里审核',
  describeHint: '不想打字可以直接录音',
  longVideoHint: '相机录像一段最长 60 秒。更长的视频，请先用手机相机拍好，再点“从相册选”。',
  workbenchTip: (url: string) => `更多工作请在电脑上打开 ${url}/console`,
  privacyReason: {
    camera: '拍照片和视频需要用相机',
    record: '录声音需要用麦克风',
    album: '从相册选照片和视频',
    phone: '用你微信绑定的手机号登录',
  },
  permissionGuide: {
    'scope.camera': { title: '相机权限没打开', body: '拍照片和视频需要用相机。请点下面的按钮，在设置里打开“相机”。' },
    'scope.record': { title: '麦克风权限没打开', body: '录声音需要用麦克风。请点下面的按钮，在设置里打开“麦克风”。' },
    'scope.writePhotosAlbum': { title: '相册权限没打开', body: '请点下面的按钮，在设置里打开“相册”。' },
  } as Record<string, { title: string; body: string }>,
  steps: ['说说这是什么', '拍照片、录声音', '谁提供的、怎么署名', '授权'],
  proxySteps: ['说说这是什么', '拍照片、录声音', '谁提供的、怎么署名', '授权凭证'],
};
