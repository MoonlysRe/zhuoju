import {
  cleanup,
  fireEvent,
  render,
  screen
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AiServiceSettings } from "./AiServiceSettings.js";

afterEach(() => {
  cleanup();
});

describe("AiServiceSettings", () => {
  it("lets visitors clear their own session configuration", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => new Response(
      JSON.stringify({
        data: {
          provider: "deepseek",
          baseUrl: "https://api.deepseek.com",
          model: "deepseek-flash",
          configured: init?.method !== "DELETE",
          searchMode: "web_search",
          webConfigurable: true,
          visitorManaged: true
        }
      })
    ));

    render(<AiServiceSettings fetchImpl={fetchImpl} />);
    expect(await screen.findByText(/调用使用你的额度/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "清除我的配置" }));
    expect(await screen.findByText("本次会话的 DeepSeek 配置已清除。")).toBeTruthy();
    expect(fetchImpl).toHaveBeenLastCalledWith("/v1/assistant/config", { method: "DELETE" });
    expect(screen.queryByRole("button", { name: "清除我的配置" })).toBeNull();
  });

  it("saves one backend-owned DeepSeek key from the web settings page", async () => {
    let savedBody: Record<string, unknown> | null = null;
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      if (init?.method === "PUT") {
        savedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            data: {
              provider: "deepseek",
              baseUrl: "https://api.deepseek.com",
              model: "deepseek-v4-pro",
              configured: true,
              searchMode: "web_search"
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            provider: "deepseek",
            baseUrl: "https://api.deepseek.com",
            model: "deepseek-flash",
            configured: false,
            searchMode: "web_search"
          }
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      );
    });

    render(<AiServiceSettings fetchImpl={fetchImpl} />);

    expect(await screen.findByText("需要填写 DeepSeek API Key")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("DeepSeek API Key"), {
      target: { value: "one-time-settings-key" }
    });
    fireEvent.change(screen.getByLabelText("模型"), {
      target: { value: "deepseek-v4-pro" }
    });
    fireEvent.click(screen.getByRole("button", { name: "保存 DeepSeek 配置" }));

    expect(await screen.findByText("DeepSeek 已配置")).toBeTruthy();
    expect(savedBody).toEqual({
      apiKey: "one-time-settings-key",
      model: "deepseek-v4-pro"
    });
    expect(
      (screen.getByLabelText("DeepSeek API Key") as HTMLInputElement).value
    ).toBe("");
  });
});
