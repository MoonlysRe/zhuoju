import { DataUpdatePanel } from "../features/settings/DataUpdatePanel";
import { BackupPanel } from "../features/settings/BackupPanel";
import { ProviderSettings } from "../features/settings/ProviderSettings";
import { PrivacySettings } from "../features/settings/PrivacySettings";

export function SettingsPage() {
  return (
    <section className="page-stack" aria-labelledby="settings-title">
      <p className="eyebrow">本地应用设置</p>
      <h1 id="settings-title">设置</h1>
      <p>模型与搜索 Key 仅驻留当前页面内存，刷新后清空。</p>
      <div className="empty-state">
        <h2>尚未配置外部服务</h2>
        <p>没有 Key 或网络时，编辑、格律与本地资料仍可使用。</p>
      </div>
      <DataUpdatePanel />
      <ProviderSettings />
      <PrivacySettings />
      <BackupPanel />
    </section>
  );
}
