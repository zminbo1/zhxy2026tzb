"use client";
import { useEffect, useState } from "react";
import { api, errText } from "@/lib/api-client";
import { Button, Field, Input, Notice } from "@/components/ui";

export function LoginForm({ next, demo }: { next: string; demo: boolean }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState(demo ? "123456" : "");
  const [wait, setWait] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function send() {
    setErr(null);
    try {
      await api("/auth/sms-code", { body: { phone } });
      setWait(60);
      setMsg(demo ? "演示环境：验证码为 123456" : "验证码已发送，5 分钟内有效");
    } catch (e) {
      setErr(errText(e));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const r = await api<{ user: { largeFont: boolean }; needsProfile: boolean }>("/auth/login", { body: { phone, code } });
      try {
        if (r.user.largeFont) localStorage.setItem("largeFont", "1");
      } catch {}
      window.location.href = r.needsProfile ? `/me/profile?next=${encodeURIComponent(next)}` : next;
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Field label="手机号" htmlFor="phone" required>
        <Input id="phone" name="phone" inputMode="numeric" autoComplete="tel" maxLength={11} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="11 位手机号" />
      </Field>
      <Field label="验证码" htmlFor="code" required>
        <div className="flex gap-2">
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="6 位验证码" />
          <Button type="button" variant="secondary" disabled={wait > 0 || phone.length !== 11} onClick={send} className="shrink-0">
            {wait > 0 ? `${wait} 秒后重发` : "获取验证码"}
          </Button>
        </div>
      </Field>
      {msg && <Notice tone="green" className="mb-3">{msg}</Notice>}
      {err && <Notice tone="red" className="mb-3">{err}</Notice>}
      <Button type="submit" className="w-full" disabled={busy || phone.length !== 11 || code.length !== 6}>
        {busy ? "登录中…" : "登录"}
      </Button>
      <p className="mt-3 text-sm text-muted">登录即表示同意 <a href="/privacy" className="underline">隐私政策</a>。平台只收集手机号、姓名和所属村落。</p>
    </form>
  );
}
