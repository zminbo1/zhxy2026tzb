import type { MetadataRoute } from "next";
import { appBaseUrl } from "@/server/url";

// NFR-16：工作台和个人页禁止收录
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/console", "/me", "/api/", "/login"] }],
    host: appBaseUrl(),
  };
}
