import { useEffect, useState, type FormEvent } from "react";

import {
  getApiData,
  putApiData
} from "../../lib/api/client.js";

interface BackendAiConfig {
  provider: "deepseek";
  baseUrl: string;
  model: string;
  configured: boolean;
  searchMode: "web_search";
  webConfigurable?: boolean;
}

interface AiServiceSettingsProps {
  fetchImpl?: typeof fetch;
}

export function AiServiceSettings({
  fetchImpl = fetch
}: AiServiceSettingsProps) {
  const [config, setConfig] = useState<BackendAiConfig | null>(null);
  const [state, setState] = useState("正在读取后台 AI 配置…");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("deepseek-flash");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getApiData<BackendAiConfig>("/v1/assistant/config", { fetchImpl })
      .then((payload) => {
        if (active) {
          setConfig(payload);
          setModel(payload.model);
          setState(
            payload.configured
              ? "DeepSeek 已配置"
              : "需要填写 DeepSeek API Key"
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

  async function saveConfig(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = await putApiData<BackendAiConfig>(
        "/v1/assistant/config",
        {
          apiKey: apiKey || null,
          model
        },
        { fetchImpl }
      );
      setConfig(payload);
      setModel(payload.model);
      setApiKey("");
      setState("DeepSeek 已配置");
    } catch (error) {
      setState(error instanceof Error ? error.message : "配置保存失败。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="provider-settings" aria-labelledby="provider-settings-title">
      <h2 id="provider-settings-title">AI 服务（后台统一配置）</h2>
      <p>只需在 Web 设置一次；AI 和联网搜索共用后台内存中的 DeepSeek 配置。</p>
      <p role="status">{state}</p>
      {config && config.webConfigurable !== false ? (
        <form className="provider-settings-form" onSubmit={(event) => void saveConfig(event)}>
          <label>
            DeepSeek API Key
            <input
              autoComplete="off"
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={config.configured ? "留空则保留当前 Key" : "sk-..."}
              type="password"
              value={apiKey}
            />
          </label>
          <label>
            模型
            <select value={model} onChange={(event) => setModel(event.target.value)}>
              <option value="deepseek-flash">deepseek-flash</option>
              <option value="deepseek-v4-pro">deepseek-v4-pro</option>
            </select>
          </label>
          <dl className="provider-config-list">
            <div>
              <dt>Base URL</dt>
              <dd>
                <code>{config.baseUrl}</code>
              </dd>
            </div>
            <div>
              <dt>检索模式</dt>
              <dd>DeepSeek 官方联网搜索</dd>
            </div>
          </dl>
          <button
            className="primary-action button-reset"
            disabled={saving}
            type="submit"
          >
            {saving ? "正在保存…" : "保存 DeepSeek 配置"}
          </button>
        </form>
      ) : config ? (
        <p>生产环境禁止从未认证的 Web 页面写入 Key，请使用部署平台密钥管理。</p>
      ) : null}
    </section>
  );
}
