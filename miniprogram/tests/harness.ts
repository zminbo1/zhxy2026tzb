/**
 * 小程序测试环境：模拟 wx 全局对象、Page / Component 构造器，并把 wx.request / wx.uploadFile
 * 直接接到真实后端（Fastify inject），从而在没有微信开发者工具的情况下验证前后端联通。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Handler = (opts: any) => void;

export interface WxEnv {
  storage: Map<string, unknown>;
  userDir: string;
  /** 设为 true 时 wx.request / uploadFile 走 fail（模拟断网） */
  offline: boolean;
  /** 每次请求前回调，可用来在第 N 次请求时断网 */
  onRequest?: (url: string, method: string) => void;
  modalAnswer: boolean;
  modals: { title?: string; content?: string }[];
  toasts: string[];
  navigations: string[];
  requests: { method: string; url: string; status: number }[];
  subscribeCalls: string[][];
  pageStack: { route: string; options: Record<string, string> }[];
}

export function installWx(inject: (o: { method: string; url: string; headers: Record<string, string>; payload?: string | Buffer }) => Promise<{ statusCode: number; body: string; headers: Record<string, unknown> }>) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-user-'));
  const env: WxEnv = { storage: new Map(), userDir, offline: false, modalAnswer: true, modals: [], toasts: [], navigations: [], requests: [], subscribeCalls: [], pageStack: [] };

  const toPath = (url: string) => url.replace(/^https?:\/\/[^/]+/, '');
  const async = (fn: () => void) => setTimeout(fn, 0);

  const doRequest = (o: any) => {
    env.onRequest?.(o.url, o.method ?? 'GET');
    if (env.offline) return async(() => o.fail?.({ errMsg: 'request:fail' }));
    let url = toPath(o.url);
    const method = (o.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.header ?? {})) headers[k.toLowerCase()] = String(v);
    let payload: string | Buffer | undefined;
    if (o.data instanceof ArrayBuffer) {
      payload = Buffer.from(o.data);
      headers['content-type'] = headers['content-type'] ?? 'application/octet-stream';
    } else if (o.data !== undefined && method === 'GET') {
      const q = new URLSearchParams(Object.entries(o.data as Record<string, string>).map(([k, v]) => [k, String(v)])).toString();
      if (q) url += (url.includes('?') ? '&' : '?') + q;
    } else if (o.data !== undefined) {
      payload = JSON.stringify(o.data);
      headers['content-type'] = 'application/json';
    }
    inject({ method, url, headers, payload }).then(
      (res) => {
        env.requests.push({ method, url, status: res.statusCode });
        let data: unknown = res.body;
        try {
          data = JSON.parse(res.body);
        } catch {
          /* text */
        }
        o.success?.({ statusCode: res.statusCode, data, header: res.headers });
        o.complete?.();
      },
      (e) => {
        o.fail?.({ errMsg: String(e) });
        o.complete?.();
      },
    );
    return { abort() {} };
  };

  const uploadFile = (o: any) => {
    const listeners: ((r: { progress: number }) => void)[] = [];
    const task = { onProgressUpdate: (f: (r: { progress: number }) => void) => listeners.push(f), abort() {} };
    env.onRequest?.(o.url, 'UPLOAD');
    if (env.offline) {
      async(() => o.fail?.({ errMsg: 'uploadFile:fail' }));
      return task;
    }
    const boundary = '----wx' + crypto.randomBytes(6).toString('hex');
    const parts: Buffer[] = [];
    for (const [k, v] of Object.entries(o.formData ?? {})) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${o.name}"; filename="${path.basename(o.filePath)}"\r\nContent-Type: application/octet-stream\r\n\r\n`));
    parts.push(fs.readFileSync(o.filePath));
    parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));
    const headers: Record<string, string> = { 'content-type': `multipart/form-data; boundary=${boundary}` };
    for (const [k, v] of Object.entries(o.header ?? {})) headers[k.toLowerCase()] = String(v);
    inject({ method: 'POST', url: toPath(o.url), headers, payload: Buffer.concat(parts) }).then((res) => {
      env.requests.push({ method: 'UPLOAD', url: toPath(o.url), status: res.statusCode });
      listeners.forEach((l) => l({ progress: 100 }));
      o.success?.({ statusCode: res.statusCode, data: res.body });
    });
    return task;
  };

  const fsm = {
    accessSync: (p: string) => {
      if (!fs.existsSync(p)) throw new Error('no such file');
    },
    mkdirSync: (p: string, rec?: boolean) => fs.mkdirSync(p, { recursive: !!rec }),
    copyFileSync: (a: string, b: string) => fs.copyFileSync(a, b),
    unlinkSync: (p: string) => fs.unlinkSync(p),
    statSync: (p: string) => ({ size: fs.statSync(p).size, isFile: () => true }),
    readFileSync: (p: string, _enc?: string, position?: number, length?: number) => {
      const fd = fs.openSync(p, 'r');
      const len = length ?? fs.statSync(p).size;
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, position ?? 0);
      fs.closeSync(fd);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
  };

  const noop = () => {};
  const wx: Record<string, unknown> = {
    env: { USER_DATA_PATH: userDir },
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop', appId: 'test' } }),
    getStorageSync: (k: string) => (env.storage.has(k) ? JSON.parse(JSON.stringify(env.storage.get(k))) : ''),
    setStorageSync: (k: string, v: unknown) => env.storage.set(k, JSON.parse(JSON.stringify(v))),
    removeStorageSync: (k: string) => env.storage.delete(k),
    getStorageInfoSync: () => ({ keys: [...env.storage.keys()] }),
    request: doRequest,
    uploadFile,
    getFileSystemManager: () => fsm,
    login: (o: any) => async(() => o.success?.({ code: 'code-' + Math.random() })),
    showToast: (o: { title: string }) => env.toasts.push(o.title),
    showLoading: noop,
    hideLoading: noop,
    showModal: (o: any) => {
      env.modals.push({ title: o.title, content: o.content });
      async(() => o.success?.({ confirm: env.modalAnswer, cancel: !env.modalAnswer, content: o.content }));
    },
    navigateTo: (o: any) => env.navigations.push(o.url),
    redirectTo: (o: any) => env.navigations.push('redirect:' + o.url),
    switchTab: (o: any) => env.navigations.push('tab:' + o.url),
    navigateBack: (o?: any) => {
      env.navigations.push('back');
      o?.success?.();
    },
    setNavigationBarTitle: noop,
    stopPullDownRefresh: noop,
    pageScrollTo: noop,
    setTabBarBadge: noop,
    removeTabBarBadge: noop,
    onNetworkStatusChange: noop,
    offNetworkStatusChange: noop,
    getNetworkType: (o: any) => o.success?.({ networkType: 'wifi' }),
    requestSubscribeMessage: (o: any) => {
      env.subscribeCalls.push(o.tmplIds);
      async(() => o.success?.(Object.fromEntries(o.tmplIds.map((t: string) => [t, 'accept']))));
    },
    setClipboardData: (o: any) => o.success?.(),
    previewImage: noop,
    canIUse: () => false,
  };
  (globalThis as any).wx = wx;
  (globalThis as any).getCurrentPages = () => env.pageStack;
  return env;
}

// ---------------------------------------------------------------- Page / Component 构造器

function setPath(target: any, key: string, value: unknown) {
  const parts = key.replace(/\[(\d+)\]/g, '.$1').split('.');
  let o = target;
  for (let i = 0; i < parts.length - 1; i++) {
    if (o[parts[i]] === undefined) o[parts[i]] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    o = o[parts[i]];
  }
  o[parts[parts.length - 1]] = value;
}

export function makeInstance<T = any>(opts: any, props: Record<string, unknown> = {}): T {
  const inst: any = Object.create(null);
  for (const [k, v] of Object.entries(opts)) {
    if (k === 'data' || k === 'methods' || k === 'properties' || k === 'lifetimes' || k === 'pageLifetimes' || k === 'observers' || k === 'options') continue;
    inst[k] = typeof v === 'function' ? v : JSON.parse(JSON.stringify(v ?? null));
  }
  for (const [k, v] of Object.entries(opts.methods ?? {})) inst[k] = v;
  inst.data = JSON.parse(JSON.stringify(opts.data ?? {}));
  for (const [k, v] of Object.entries(opts.properties ?? {})) inst.data[k] = (v as any).value;
  Object.assign(inst.data, props);
  inst.events = [] as { name: string; detail: unknown }[];
  inst.setData = (patch: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(patch)) setPath(inst.data, k, v);
    for (const [k, fn] of Object.entries(opts.observers ?? {})) if (k in patch) (fn as Function).call(inst, inst.data[k]);
  };
  inst.triggerEvent = (name: string, detail: unknown) => inst.events.push({ name, detail });
  inst.getOpenerEventChannel = () => ({ emit: () => {} });
  for (const [k, fn] of Object.entries(opts.observers ?? {})) if (inst.data[k] !== undefined && props[k] !== undefined) (fn as Function).call(inst, inst.data[k]);
  return inst as T;
}

let captured: any = null;
(globalThis as any).Page = (o: any) => (captured = o);
(globalThis as any).Component = (o: any) => (captured = o);
(globalThis as any).App = (o: any) => (captured = o);

const defs = new Map<string, any>();
/** 加载页面 / 组件模块，返回其配置对象（模块只执行一次，配置对象缓存起来，每次 makeInstance 生成新实例） */
export async function loadDefinition(modulePath: string) {
  if (defs.has(modulePath)) return defs.get(modulePath);
  captured = null;
  await import(modulePath);
  if (!captured) throw new Error('module did not call Page/Component: ' + modulePath);
  defs.set(modulePath, captured);
  return captured;
}

export const flush = (ms = 20) => new Promise((r) => setTimeout(r, ms));

/** 等待条件成立 */
export async function until(cond: () => boolean, timeout = 8000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeout) throw new Error('until timeout');
    await flush(10);
  }
}
