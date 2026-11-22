import { useEffect, useState, type FormEvent } from "react";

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
    fetchImpl("/v1/assistant/config")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`配置读取失败（${response.status}）。`);
        }
        const payload = (await response.json()) as { data: BackendAiConfig };
        if (active) {
          setConfig(payload.data);
          setModel(payload.data.model);
          setState(
            payload.data.configured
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
      const response = await fetchImpl("/v1/assistant/config", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          apiKey: apiKey || null,
          model
        })
      });
      if (!response.ok) {
        let message = `配置保存失败（${response.status}）。`;
        try {
          const payload = (await response.json()) as {
            error?: { message?: string };
          };
          if (payload.error?.message?.trim()) {
            message = payload.error.message;
          }
        } catch {
          // Keep the status-only fallback.
        }
        throw new Error(message);
      }
      const payload = (await response.json()) as { data: BackendAiConfig };
      setConfig(payload.data);
      setModel(payload.data.model);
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
