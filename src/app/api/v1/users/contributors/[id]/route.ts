import { route, body } from "@/server/http";
import { contributorPhoneSchema, setContributorPhone } from "@/server/miniprogram/village";

/** 为代录入档案补录手机号（小程序 SRS 3.2） */
export const PATCH = route<{ id: string }>(async (req, { actor, params }) => setContributorPhone(actor, params.id, await body(req, contributorPhoneSchema)));
