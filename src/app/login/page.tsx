import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "登录", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = (await searchParams).next;
  const demo = process.env.DEMO_MODE === "true";
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-2xl font-bold">手机号登录</h1>
      <p className="mt-1 text-muted">新手机号首次登录会自动注册为素材贡献者。</p>
      <div className="mt-6 rounded-xl border border-line bg-white p-5">
        <LoginForm next={next && next.startsWith("/") && !next.startsWith("//") ? next : "/me"} demo={demo} />
      </div>
      {demo && (
        <div className="mt-6 rounded-xl border border-line bg-white p-5 text-sm">
          <div className="font-bold">演示账号（验证码 123456）</div>
          <ul className="mt-2 space-y-1 tabular">
            <li>13800000001 平台管理员</li>
            <li>13800000002 镇级审核员（迳头镇）</li>
            <li>13800000003 运营专员（迳头镇）</li>
            <li>13800000004 设计师</li>
            <li>13800000005 村级管理员（楼下村）</li>
            <li>13800000006 村级管理员（湖洋村）</li>
            <li>13800000007 素材贡献者（楼下村）</li>
          </ul>
        </div>
      )}
    </main>
  );
}
