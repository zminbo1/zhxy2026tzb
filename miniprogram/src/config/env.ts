/**
 * 环境配置（NFR-MP-11）：开发版、体验版、正式版连接不同后端。
 * 部署时只需改这里的三个地址（必须是已备案、已在小程序后台配置为合法域名的 HTTPS 地址）。
 * 本文件不放任何密钥、AppSecret 或模板 ID。
 */
type EnvVersion = 'develop' | 'trial' | 'release';

const BASE_URLS: Record<EnvVersion, string> = {
  /** 开发版：连演示环境。本机调试时在开发者工具勾选“不校验合法域名”即可用 http://localhost */
  develop: 'http://localhost:3000',
  /** 体验版：连预发布后端 */
  trial: 'https://staging.example.com',
  /** 正式版：连正式后端（不能是演示环境） */
  release: 'https://brand.example.com',
};

/** 本平台溯源网址的域名（扫码时用来判断“是不是本平台的码”）；可写多个，含正式与预发布 */
export const TRACE_HOSTS = ['brand.example.com', 'staging.example.com', 'localhost:3000'];

export const APP_VERSION = '1.0.0';

function envVersion(): EnvVersion {
  try {
    return (wx.getAccountInfoSync().miniProgram.envVersion as EnvVersion) || 'release';
  } catch {
    return 'release';
  }
}

export const ENV = envVersion();
export const BASE_URL = BASE_URLS[ENV];
export const API_BASE = `${BASE_URL}/api/v1`;
