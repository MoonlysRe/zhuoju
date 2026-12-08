import { useEffect, useState } from "react";

import { getApiData } from "../../lib/api/client.js";
import type { AiConfigurationState } from "./aiAssistantTypes.js";

interface AiConfigurationPayload {
  configured?: boolean;
  model?: string;
}

export interface AiConfiguration {
  configurationState: AiConfigurationState;
  configuredModel: string | null;
}

interface UseAiConfigurationOptions {
  fetchImpl?: typeof fetch;
  /**
   * The backend is only probed for surfaces the user has actually opened;
   * keeping the gate here means callers never render a disabled AI button
   * while the answer is still unknown.
   */
  enabled?: boolean;
}

/**
 * One source of truth for "can this screen offer an AI action?". The rule for
 * every AI entry point is the same: only an explicit `configured: true` unlocks
 * it, and an unknown answer stays unknown instead of promising a feature.
 */
export function useAiConfiguration({
  fetchImpl = fetch,
  enabled = true
}: UseAiConfigurationOptions = {}): AiConfiguration {
  const [configurationState, setConfigurationState] =
    useState<AiConfigurationState>("checking");
  const [configuredModel, setConfiguredModel] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();
    setConfigurationState("checking");
    setConfiguredModel(null);
    getApiData<AiConfigurationPayload>("/v1/assistant/config", {
      fetchImpl,
      signal: controller.signal
    })
      .then((payload) => {
        const configured = payload.configured === true;
        const model =
          typeof payload.model === "string" ? payload.model.trim() : "";
        if (configured && !model) {
          throw new Error("配置状态缺少模型");
        }
        setConfiguredModel(configured ? model : null);
        setConfigurationState(configured ? "configured" : "unconfigured");
      })
      .catch((configError: unknown) => {
        if (
          controller.signal.aborted ||
          (typeof configError === "object" &&
            configError !== null &&
            "name" in configError &&
            configError.name === "AbortError")
        ) {
          return;
        }
        setConfigurationState("error");
        setConfiguredModel(null);
      });
    return () => controller.abort();
  }, [enabled, fetchImpl]);

  return { configurationState, configuredModel };
}
