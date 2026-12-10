import { prisma } from "./db";
import { getSettings } from "./settings";
import { getSepayConfig, getBntpayConfig, getPaymegateConfig } from "./gateways";
import type { Lang } from "./i18n";

export type CompState = "operational" | "degraded" | "down" | "off";
export type Component = { key: string; name: string; state: CompState; detail: string };

export const STATE_LABEL: Record<CompState, string> = {
  operational: "Hoạt động bình thường",
  degraded: "Chậm / không ổn định",
  down: "Đang gián đoạn",
  off: "Chưa bật",
};

export const STATE_LABEL_EN: Record<CompState, string> = {
  operational: "Operational",
  degraded: "Degraded / unstable",
  down: "Disrupted",
  off: "Not enabled",
};

export function stateLabel(state: CompState, lang: Lang): string {
  return (lang === "en" ? STATE_LABEL_EN : STATE_LABEL)[state] ?? state;
}

export async function getSystemStatus(lang: Lang = "vi"): Promise<{ components: Component[]; incident: { title: string; body: string } | null; overall: CompState }> {
  const en = lang === "en";
  const s = await getSettings();
  const override = (key: string): CompState | null => {
    const v = s[`status_override_${key}`];
    return v === "operational" || v === "degraded" || v === "down" ? v : null;
  };
  const components: Component[] = [];

  components.push({
    key: "website",
    name: en ? "Website & ordering" : "Website & đặt hàng",
    state: override("website") ?? "operational",
    detail: en ? "Website and ordering flow" : "Trang web và luồng đặt hàng",
  });

  const providers = await prisma.provider.findMany({ select: { enabled: true, lastSyncAt: true } });
  const enabledProviders = providers.filter((p) => p.enabled);
  let apiState: CompState = "off";
  let apiDetail = en ? "Reseller API is not open yet" : "API đấu nối chưa mở";
  if (enabledProviders.length) {
    const latest = enabledProviders.reduce<Date | null>((acc, p) => (p.lastSyncAt && (!acc || p.lastSyncAt > acc) ? p.lastSyncAt : acc), null);
    if (!latest) { apiState = "degraded"; apiDetail = en ? "API is updating data" : "API đang cập nhật dữ liệu"; }
    else {
      const ageH = (Date.now() - latest.getTime()) / 3600000;
      apiState = ageH <= 3 ? "operational" : ageH <= 24 ? "degraded" : "down";
      apiDetail = apiState === "operational"
        ? en ? `API responding normally · Last updated: ${latest.toLocaleString("en-US")}` : `API phản hồi bình thường · Cập nhật gần nhất: ${latest.toLocaleString("vi-VN")}`
        : apiState === "degraded"
          ? en ? `Source data has not refreshed recently · Last updated: ${latest.toLocaleString("en-US")}` : `Dữ liệu nguồn chưa cập nhật gần đây · Cập nhật gần nhất: ${latest.toLocaleString("vi-VN")}`
          : en ? `Source data is stale · Last updated: ${latest.toLocaleString("en-US")}` : `Dữ liệu nguồn đã lâu chưa cập nhật · Cập nhật gần nhất: ${latest.toLocaleString("vi-VN")}`;
    }
  }
  components.push({ key: "api", name: en ? "Reseller API" : "API đấu nối cho khách hàng", state: override("api") ?? apiState, detail: apiDetail });

  const [sepay, bntpay, paymegate] = await Promise.all([getSepayConfig(), getBntpayConfig(), getPaymegateConfig()]);
  const gateways = [sepay.enabled ? (en ? "Bank QR" : "QR ngân hàng") : null, bntpay.enabled ? "USDT" : null, paymegate.enabled ? (en ? "Card" : "Thẻ quốc tế") : null].filter(Boolean) as string[];
  components.push({
    key: "payments",
    name: en ? "Wallet top-up & payments" : "Nạp ví & thanh toán",
    state: override("payments") ?? (gateways.length ? "operational" : "degraded"),
    detail: gateways.length ? `${en ? "Open" : "Đang mở"}: ${gateways.join(", ")}` : en ? "Top-up gateways are under maintenance" : "Cổng nạp đang bảo trì",
  });

  const incident = s.status_incident_on === "1" && s.status_incident_title
    ? { title: s.status_incident_title, body: s.status_incident_body ?? "" }
    : null;

  const states = components.map((c) => c.state).filter((x) => x !== "off");
  const overall: CompState = states.includes("down") ? "down" : states.includes("degraded") ? "degraded" : "operational";
  return { components, incident, overall };
}
