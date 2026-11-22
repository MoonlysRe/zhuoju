import { describe, expect, it, vi } from "vitest";

import {
  ApiRequestError,
  postApiData,
  readApiData
} from "./client.js";

describe("API client", () => {
  it("unwraps a successful data envelope", async () => {
    await expect(
      readApiData<{ value: number }>(
        new Response(JSON.stringify({ data: { value: 3 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
      )
    ).resolves.toEqual({ value: 3 });
  });

  it("preserves structured API error fields and raw payload", async () => {
    const payload = {
      error: {
        code: "VALIDATION_ERROR",
        message: "请求字段不符合约定。",
        requestId: "request-1",
        details: [{ path: "text", message: "required" }]
      }
    };

    await expect(
      readApiData(
        new Response(JSON.stringify(payload), {
          status: 422,
          headers: { "Content-Type": "application/json" }
        })
      )
    ).rejects.toMatchObject({
      name: "ApiRequestError",
      status: 422,
      code: "VALIDATION_ERROR",
      message: "请求字段不符合约定。",
      requestId: "request-1",
      details: [{ path: "text", message: "required" }],
      rawPayload: payload
    });
  });

  it("falls back to a status-only error for non-JSON responses", async () => {
    const promise = readApiData(
      new Response("gateway unavailable", { status: 502 })
    );

    await expect(promise).rejects.toBeInstanceOf(ApiRequestError);
    await expect(promise).rejects.toMatchObject({
      status: 502,
      code: "HTTP_502",
      message: "接口请求失败（502）。"
    });
  });

  it("posts JSON through the injected fetch implementation", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ data: { accepted: true } }), {
        status: 200
      })
    ) as unknown as typeof fetch;

    await expect(
      postApiData<{ accepted: boolean }>(
        "/v1/example",
        { value: "text" },
        { fetchImpl }
      )
    ).resolves.toEqual({ accepted: true });
    expect(fetchImpl).toHaveBeenCalledWith("/v1/example", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: "text" })
    });
  });
});
