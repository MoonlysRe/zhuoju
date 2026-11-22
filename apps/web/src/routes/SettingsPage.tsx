import { Link, useSearchParams } from "react-router-dom";

import { DataUpdatePanel } from "../features/settings/DataUpdatePanel";
import { BackupPanel } from "../features/settings/BackupPanel";
import { ProviderSettings } from "../features/settings/ProviderSettings";
import { PrivacySettings } from "../features/settings/PrivacySettings";

export function SettingsPage() {
  const [searchParams] = useSearchParams();
  const requestedReturn = searchParams.get("returnTo");
  const returnTo =
    requestedReturn?.startsWith("/workspace/") &&
    !requestedReturn.startsWith("//")
      ? requestedReturn
      : null;

  return (
    <section className="page-stack" aria-labelledby="settings-title">
      <p className="eyebrow">本地应用设置</p>
      <h1 id="settings-title">设置</h1>
      {returnTo ? (
        <Link className="text-action" to={returnTo}>
          返回工作台
        </Link>
      ) : null}
      <p>AI 与检索统一使用后台 DeepSeek 配置，浏览器不接收 API Key。</p>
      <div className="empty-state">
        <h2>后台服务配置</h2>
        <p>后台不可用时，编辑、格律、本地资料和导出仍可使用。</p>
      </div>
      <DataUpdatePanel />
      <ProviderSettings />
      <PrivacySettings />
      <BackupPanel />
    </section>
  );
}
