import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WebEvidenceDialog } from "./WebEvidenceDialog.js";

afterEach(() => {
  cleanup();
});

describe("WebEvidenceDialog", () => {
  it("uses backend DeepSeek associations without browser search credentials", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              provider: "deepseek",
              mode: "web_search",
              items: [
                {
                  title: "秋江联想",
                  excerpt: "孤舟、晚潮、归雁可以组成清冷江景。",
                  url: "https://example.org/autumn-river",
                  retrievedAt: "2026-11-17T00:00:00Z",
                  domain: "example.org",
                  sourceTier: "web",
                  authority: 3,
                  siteName: "古籍资料站"
                }
              ]
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
    );

    render(<WebEvidenceDialog fetchImpl={fetchImpl} />);
    expect(screen.queryByLabelText("API Key")).toBeNull();
    fireEvent.change(screen.getByLabelText("查询"), {
      target: { value: "秋江" }
    });
    fireEvent.click(screen.getByRole("button", { name: "请求 DeepSeek 搜索" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledOnce());
    const init = fetchImpl.mock.calls[0]?.[1];
    if (!init) {
      throw new Error("Expected evidence request init.");
    }
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({ query: "秋江", limit: 8 });
    expect(await screen.findByText("秋江联想")).toBeTruthy();
    expect(screen.getByText("待核实网页线索")).toBeTruthy();
    expect(screen.getByText("查看外部来源")).toBeTruthy();
  });
});
