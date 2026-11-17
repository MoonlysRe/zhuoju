import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject } from "@zhuoju/poetry-core";

import { WorkspaceAiPanel } from "./WorkspaceAiPanel.js";

afterEach(() => {
  cleanup();
});

const project = createBlankProject({
  id: "project-1",
  form: "qijue",
  now: "2026-11-17T00:00:00Z"
});

describe("WorkspaceAiPanel", () => {
  it("does not request AI until the user clicks an action", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 500 }));
    render(
      <WorkspaceAiPanel
        project={project}
        fetchImpl={fetchImpl as typeof fetch}
        onAdopt={vi.fn()}
      />
    );

    expect(fetchImpl).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Base URL"), {
      target: { value: "https://provider.example/v1" }
    });
    fireEvent.change(screen.getByLabelText("模型"), {
      target: { value: "fake-model" }
    });
    fireEvent.change(screen.getByLabelText("AI API Key"), {
      target: { value: "temporary" }
    });
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() => expect(fetchImpl).toHaveBeenCalledOnce());
  });

  it("keeps the project unchanged when the AI request fails", async () => {
    const onAdopt = vi.fn();
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "MODEL_PROVIDER_ERROR",
              message: "模型接口不存在（404）。请检查 Base URL。"
            }
          }),
          {
            status: 502,
            headers: { "Content-Type": "application/json" }
          }
        )
    );
    render(
      <WorkspaceAiPanel
        project={project}
        fetchImpl={fetchImpl as typeof fetch}
        onAdopt={onAdopt}
      />
    );

    fireEvent.change(screen.getByLabelText("Base URL"), {
      target: { value: "https://provider.example/v1" }
    });
    fireEvent.change(screen.getByLabelText("模型"), {
      target: { value: "fake-model" }
    });
    fireEvent.change(screen.getByLabelText("AI API Key"), {
      target: { value: "temporary" }
    });
    fireEvent.click(screen.getByRole("button", { name: "请求局部候选" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Base URL")
    );
    expect(onAdopt).not.toHaveBeenCalled();
  });
});
