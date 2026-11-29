"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** 浏览器端调用 /api/v1 接口（Cookie 会话，同源） */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.code ?? "ERROR", data?.message ?? `请求失败（${res.status}）`, data?.details);
  }
  return data as T;
}

export function errText(e: unknown) {
  if (e instanceof ApiError) {
    if (Array.isArray(e.details) && e.details.length > 1 && e.details.every((d) => typeof d?.message === "string")) {
      return `${e.message}：${(e.details as { message: string }[]).map((d) => d.message).join("；")}`;
    }
    return e.message;
  }
  if (e instanceof TypeError) return "网络连接失败，请检查网络后重试";
  return (e as Error)?.message ?? "操作失败";
}
