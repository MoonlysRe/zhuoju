import { useState } from "react";

type ProviderName = "openai" | "deepseek" | "qwen" | "kimi" | "custom";

export interface ProviderTestConfig {
  providerName: ProviderName;
  baseUrl: string;
  model: string;
  apiKey: string;
}

interface ProviderSettingsProps {
  onTest?: ((config: ProviderTestConfig) => Promise<void>) | undefined;
}

const presets: Record<Exclude<ProviderName, "custom">, string> = {
  openai: "https://api.openai.com/v1",
  deepseek: "https://api.deepseek.com",
  qwen: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  kimi: "https://api.moonshot.cn/v1"
};

export function ProviderSettings({ onTest }: ProviderSettingsProps) {
  const [providerName, setProviderName] = useState<ProviderName>("openai");
  const [baseUrl, setBaseUrl] = useState(presets.openai);
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [state, setState] = useState("Key 只保留在当前组件内存，刷新后清空。");

  async function testConnection(): Promise<void> {
    const request = {
      providerName,
      baseUrl,
      model,
      apiKey
    };
    setApiKey("");
    if (!onTest) {
      setState("模型测试接线将在 AI 工作台任务中启用。");
      return;
    }
    setState("正在测试…");
    try {
      await onTest(request);
      setState("连接成功。");
    } catch {
      setState("连接失败；模型输出或服务不可用。");
    }
  }

  return (
    <section className="provider-settings" aria-labelledby="provider-settings-title">
      <h2 id="provider-settings-title">模型服务（BYOK）</h2>
      <div className="provider-grid">
        <label>
          服务
          <select
            value={providerName}
            onChange={(event) => {
              const next = event.target.value as ProviderName;
              setProviderName(next);
              if (next !== "custom") {
                setBaseUrl(presets[next]);
              }
            }}
          >
            <option value="openai">OpenAI 兼容</option>
            <option value="deepseek">DeepSeek</option>
            <option value="qwen">Qwen 兼容</option>
            <option value="kimi">Kimi 兼容</option>
            <option value="custom">自定义 HTTPS</option>
          </select>
        </label>
        <label>
          Base URL
          <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        </label>
        <label>
          模型
          <input value={model} onChange={(event) => setModel(event.target.value)} />
        </label>
        <label>
          API Key
          <input
            autoComplete="off"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
      </div>
      <p role="status">{state}</p>
      <button
        className="secondary-action button-reset"
        onClick={() => void testConnection()}
        type="button"
      >
        测试连接
      </button>
    </section>
  );
}
