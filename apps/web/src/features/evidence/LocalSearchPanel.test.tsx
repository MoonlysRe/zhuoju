import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SearchMaterial } from "../../workers/search.types";
import { LocalSearchPanel } from "./LocalSearchPanel";

const material: SearchMaterial = {
  id: "line-1",
  lineText: "空山新雨後",
  searchText: "空山新雨后",
  title: "山居秋暝",
  author: "王維",
  dynasty: "唐",
  lineLength: 5,
  sourceName: "测试语料",
  sourceTier: "secondary"
};

const paginationMaterials: SearchMaterial[] = Array.from(
  { length: 25 },
  (_, index) => ({
    id: `pagination-${String(index).padStart(2, "0")}`,
    lineText: `秋风分页${index}`,
    title: `秋日${index}`,
    author: "测试作者",
    dynasty: "唐",
    lineLength: 5,
    sourceName: "分页测试语料",
    sourceTier: "secondary"
  })
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LocalSearchPanel", () => {
  it("shows the complete total and appends the next page without duplicates", async () => {
    const user = userEvent.setup();
    const messages: Array<Record<string, unknown>> = [];

    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((message: Record<string, unknown>) => {
        messages.push(message);
        if (message.type === "LOAD_PACK") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: { type: "LOADED", count: paginationMaterials.length }
            })
          );
        }
        if (message.type === "SEARCH") {
          const query = message.query as { limit: number; offset?: number };
          const offset = query.offset ?? 0;
          this.onmessage?.(
            new MessageEvent("message", {
              data: {
                type: "RESULTS",
                requestId: message.requestId,
                results: paginationMaterials.slice(offset, offset + query.limit),
                total: paginationMaterials.length
              }
            })
          );
        }
      });
      terminate = vi.fn();
    }

    vi.stubGlobal("Worker", FakeWorker);
    render(<LocalSearchPanel materials={paginationMaterials} />);

    await user.type(screen.getByLabelText("关键词"), "秋风");

    expect(await screen.findByText("显示 20 / 共 25 条")).toBeTruthy();
    expect(screen.getByText("秋风分页0")).toBeTruthy();
    expect(screen.queryByText("秋风分页20")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "继续加载 20 条" })
    );

    expect(await screen.findByText("显示 25 / 共 25 条")).toBeTruthy();
    expect(screen.getByText("秋风分页24")).toBeTruthy();
    expect(screen.getAllByText("秋风分页0")).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: "继续加载 20 条" })
    ).toBeNull();
    expect(
      messages
        .filter((message) => message.type === "SEARCH")
        .map((message) => (message.query as { offset?: number }).offset)
    ).toEqual([0, 0, 20]);
  });

  it("resets pagination when the keyword changes", async () => {
    const user = userEvent.setup();

    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((message: Record<string, unknown>) => {
        if (message.type === "LOAD_PACK") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: { type: "LOADED", count: paginationMaterials.length }
            })
          );
        }
        if (message.type === "SEARCH") {
          const query = message.query as { limit: number; offset?: number };
          const offset = query.offset ?? 0;
          this.onmessage?.(
            new MessageEvent("message", {
              data: {
                type: "RESULTS",
                requestId: message.requestId,
                results: paginationMaterials.slice(offset, offset + query.limit),
                total: paginationMaterials.length
              }
            })
          );
        }
      });
      terminate = vi.fn();
    }

    vi.stubGlobal("Worker", FakeWorker);
    render(<LocalSearchPanel materials={paginationMaterials} />);

    const keywordInput = screen.getByLabelText("关键词");
    await user.type(keywordInput, "秋风");
    await user.click(
      await screen.findByRole("button", { name: "继续加载 20 条" })
    );
    expect(await screen.findByText("显示 25 / 共 25 条")).toBeTruthy();

    await user.clear(keywordInput);
    await user.type(keywordInput, "秋雨");

    expect(await screen.findByText("显示 20 / 共 25 条")).toBeTruthy();
    expect(screen.getByText("秋风分页0")).toBeTruthy();
    expect(screen.queryByText("秋风分页20")).toBeNull();
  });

  it("resets pagination when a filter changes", async () => {
    const user = userEvent.setup();

    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((message: Record<string, unknown>) => {
        if (message.type === "LOAD_PACK") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: { type: "LOADED", count: paginationMaterials.length }
            })
          );
        }
        if (message.type === "SEARCH") {
          const query = message.query as { limit: number; offset?: number };
          const offset = query.offset ?? 0;
          this.onmessage?.(
            new MessageEvent("message", {
              data: {
                type: "RESULTS",
                requestId: message.requestId,
                results: paginationMaterials.slice(offset, offset + query.limit),
                total: paginationMaterials.length
              }
            })
          );
        }
      });
      terminate = vi.fn();
    }

    vi.stubGlobal("Worker", FakeWorker);
    render(<LocalSearchPanel materials={paginationMaterials} />);

    await user.type(screen.getByLabelText("关键词"), "秋风");
    await user.click(
      await screen.findByRole("button", { name: "继续加载 20 条" })
    );
    expect(await screen.findByText("显示 25 / 共 25 条")).toBeTruthy();

    await user.type(screen.getByLabelText("朝代"), "唐");

    expect(await screen.findByText("显示 20 / 共 25 条")).toBeTruthy();
    expect(screen.getByText("秋风分页0")).toBeTruthy();
    expect(screen.queryByText("秋风分页20")).toBeNull();
  });

  it("waits for criteria and only searches explicit samples on request", async () => {
    const user = userEvent.setup();
    const messages: Array<Record<string, unknown>> = [];

    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((message: Record<string, unknown>) => {
        messages.push(message);
        if (message.type === "LOAD_PACK") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: { type: "LOADED", count: 1 }
            })
          );
        }
        if (message.type === "SEARCH") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: {
                type: "RESULTS",
                requestId: message.requestId,
                results: [material],
                total: 1
              }
            })
          );
        }
      });
      terminate = vi.fn();
    }

    vi.stubGlobal("Worker", FakeWorker);
    render(<LocalSearchPanel materials={[material]} />);

    expect(
      await screen.findByText(/输入关键词，或点击“浏览样例”/)
    ).toBeTruthy();
    expect(
      messages.some((message) => message.type === "SEARCH")
    ).toBe(false);

    await user.click(screen.getByRole("button", { name: "浏览样例" }));
    await waitFor(() =>
      expect(
        messages.find((message) => message.type === "SEARCH")
      ).toMatchObject({
        query: expect.objectContaining({ q: "", limit: 20 })
      })
    );
    expect(await screen.findByText("空山新雨後")).toBeTruthy();
    expect(screen.getByText(/固定顺序样例 1 条/)).toBeTruthy();
  });

  it("can add a library result to the active project", async () => {
    const user = userEvent.setup();
    const onAddMaterial = vi.fn();

    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn((message: Record<string, unknown>) => {
        if (message.type === "LOAD_PACK") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: { type: "LOADED", count: 1 }
            })
          );
        }
        if (message.type === "SEARCH") {
          this.onmessage?.(
            new MessageEvent("message", {
              data: {
                type: "RESULTS",
                requestId: message.requestId,
                results: [material],
                total: 1
              }
            })
          );
        }
      });
      terminate = vi.fn();
    }

    vi.stubGlobal("Worker", FakeWorker);
    render(
      <LocalSearchPanel
        materials={[material]}
        currentProject={{ id: "project-1", title: "秋夜旧渡待归" }}
        onAddMaterial={onAddMaterial}
      />
    );

    await user.click(await screen.findByRole("button", { name: "浏览样例" }));
    expect(screen.getByRole("button", { name: "复制原文" })).toBeTruthy();
    await user.click(
      await screen.findByRole("button", { name: "加入《秋夜旧渡待归》" })
    );

    expect(onAddMaterial).toHaveBeenCalledWith(material);
  });
});
