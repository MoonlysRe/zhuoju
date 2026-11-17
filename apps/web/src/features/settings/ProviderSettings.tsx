import { useEffect, useState } from "react";

interface BackendAiConfig {
  provider: "deepseek";
  baseUrl: string;
  model: string;
  configured: boolean;
  searchMode: "web_search";
}

interface ProviderSettingsProps {
  fetchImpl?: typeof fetch;
}

export function ProviderSettings({ fetchImpl = fetch }: ProviderSettingsProps) {
  const [config, setConfig] = useState<BackendAiConfig | null>(null);
  const [state, setState] = useState("正在读取后台 AI 配置…");

  useEffect(() => {
    let active = true;
    fetchImpl("/v1/assistant/config")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`配置读取失败（${response.status}）。`);
        }
        const payload = (await response.json()) as { data: BackendAiConfig };
        if (active) {
          setConfig(payload.data);
          setState(
            payload.data.configured
              ? "DeepSeek 已配置"
              : "后台 DeepSeek 尚未配置"
          );
        }
      })
      .catch((error) => {
        if (active) {
          setState(error instanceof Error ? error.message : "后台 AI 配置读取失败。");
        }
      });
    return () => {
      active = false;
    };
  }, [fetchImpl]);

  return (
    <section className="provider-settings" aria-labelledby="provider-settings-title">
      <h2 id="provider-settings-title">AI 服务（后台统一配置）</h2>
      <p>DeepSeek API Key 只由后台读取，不进入浏览器、项目或本地数据库。</p>
      <p role="status">{state}</p>
      {config ? (
        <dl className="provider-config-list">
          <div>
            <dt>服务</dt>
            <dd>DeepSeek</dd>
          </div>
          <div>
            <dt>Base URL</dt>
            <dd>
              <code>{config.baseUrl}</code>
            </dd>
          </div>
          <div>
            <dt>模型</dt>
            <dd>
              <code>{config.model}</code>
            </dd>
          </div>
          <div>
            <dt>检索模式</dt>
            <dd>DeepSeek 官方联网搜索</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}
