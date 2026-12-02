import { Link, useSearchParams } from "react-router-dom";

import { DataUpdatePanel } from "../features/settings/DataUpdatePanel";
import { BackupPanel } from "../features/settings/BackupPanel";
import { AiServiceSettings } from "../features/settings/AiServiceSettings";
import { HomeThemeSettings } from "../features/settings/HomeThemeSettings";

export function SettingsPage() {
  const [searchParams] = useSearchParams();
  const requestedReturn = searchParams.get("returnTo");
  const returnTo =
    requestedReturn?.startsWith("/workspace/") &&
    !requestedReturn.startsWith("//")
      ? requestedReturn
      : null;

  return (
    <section className="page-stack settings-page" aria-labelledby="settings-title">
      <header className="section-heading">
        <h1 id="settings-title">设置</h1>
        <p className="lead">调整首页色系，管理本地备份、资料包与 DeepSeek 服务。</p>
        {returnTo ? (
          <Link className="text-action" to={returnTo}>
            返回工作台
          </Link>
        ) : null}
      </header>
      <div className="settings-panels">
        <div className="settings-local">
          <HomeThemeSettings />
          <BackupPanel />
          <DataUpdatePanel />
        </div>
        <AiServiceSettings />
      </div>
    </section>
  );
}
