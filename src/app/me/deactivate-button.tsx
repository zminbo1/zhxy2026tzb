"use client";
import { api, errText } from "@/lib/api-client";
import { Button } from "@/components/ui";

export function DeactivateButton() {
  async function go() {
    if (!confirm("确定注销账号吗？已结算的记录会保留，但姓名和手机号将匿名化，且无法恢复。")) return;
    try {
      await api("/me/deactivate", { method: "POST" });
      window.location.href = "/";
    } catch (e) {
      alert(errText(e));
    }
  }
  return <Button variant="ghost" onClick={go}>申请注销账号</Button>;
}
