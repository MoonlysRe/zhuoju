import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProviderSettings } from "./ProviderSettings.js";

afterEach(() => {
  cleanup();
});

describe("ProviderSettings", () => {
  it("shows backend-owned DeepSeek configuration without a key field", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              provider: "deepseek",
              baseUrl: "https://api.deepseek.com",
              model: "deepseek-flash",
              configured: true,
              searchMode: "web_search"
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );

    render(<ProviderSettings fetchImpl={fetchImpl as typeof fetch} />);

    expect(await screen.findByText("DeepSeek 已配置")).toBeTruthy();
    expect(screen.getByText("https://api.deepseek.com")).toBeTruthy();
    expect(screen.getByText("deepseek-flash")).toBeTruthy();
    expect(screen.queryByLabelText("API Key")).toBeNull();
    expect(fetchImpl).toHaveBeenCalledWith("/v1/assistant/config");
  });
});
