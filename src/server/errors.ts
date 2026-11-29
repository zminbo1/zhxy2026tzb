/** 统一业务错误：{ code, message, details }，并携带 HTTP 状态码（SRS 6.1） */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (code: string, message: string, details?: unknown) => new AppError(400, code, message, details);
export const unauthorized = (message = "请先登录") => new AppError(401, "UNAUTHORIZED", message);
export const forbidden = (message = "无权限执行此操作") => new AppError(403, "FORBIDDEN", message);
export const notFound = (message = "记录不存在") => new AppError(404, "NOT_FOUND", message);
export const conflict = (code: string, message: string, details?: unknown) => new AppError(409, code, message, details);

export function assert(cond: unknown, err: AppError): asserts cond {
  if (!cond) throw err;
}
