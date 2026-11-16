import { afterEach, describe, expect, it, vi } from "vitest";

import { createTelemetryClient } from "./client.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("telemetry client", () => {
  it("sends only the fixed event shape", async () => {
    const fetchImpl = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        void input;
        void init;
        return new Response("{}", { status: 202 });
      }
    );
    const client = createTelemetryClient({
      fetchImpl: fetchImpl as typeof fetch,
      now: () => "2026-11-17T00:00:00Z",
      sessionHash: () => "anonymous-session"
    });

    await client.projectCreated("/workspace", "project_1");

    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      "eventName",
      "route",
      "sessionHash",
      "timestamp"
    ]);
    expect(body.eventName).toBe("project_created");
    expect(JSON.stringify(body)).not.toContain("project_1");
  });

  it("does not send when Do Not Track or GPC is enabled", async () => {
    const fetchImpl = vi.fn();
    const dnt = createTelemetryClient({
      fetchImpl: fetchImpl as typeof fetch,
      isDntEnabled: () => true
    });
    const gpc = createTelemetryClient({
      fetchImpl: fetchImpl as typeof fetch,
      isGpcEnabled: () => true
    });

    await dnt.projectCreated("/", undefined);
    await gpc.exported("/workspace");

    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
