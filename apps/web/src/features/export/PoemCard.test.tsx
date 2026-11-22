import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import { PoemCard } from "./PoemCard.js";

afterEach(() => {
  cleanup();
});

function projectWithProvenance(): PoemProject {
  const project = createBlankProject({
    id: "project-1",
    title: "秋江晚望",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  const lines = ["秋色满江天欲暮", "孤帆一片日边来", "长风吹起芦花雪", "归雁声声入客怀"];
  return {
    ...project,
    dataVersion: "2026.11.17",
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index]!,
      spans:
        index === 0
          ? [{ start: 0, end: 7, origin: "exact_quote", sourceId: "source-1" }]
          : index === 1
            ? [{ start: 0, end: 7, origin: "ai", aiRecordId: "ai-1" }]
            : []
    })),
    sourcesUsed: [
      {
        id: "source-1",
        originalText: "秋色满江天欲暮",
        sourceName: "宋诗钞",
        sourceUrl: "https://example.org/song",
        sourceTier: "primary",
        retrievedAt: "2026-11-17T01:02:03Z",
        isAiSummary: false,
        explanation: "宋王安石《江上》"
      }
    ],
    adoptedAiRecords: [
      {
        id: "ai-1",
        provider: "fake",
        model: "fake-model",
        promptSnapshot: "test",
        generatedAt: "2026-11-17T00:00:00Z",
        adoptedText: "孤帆一片日边来",
        adoptedLineId: project.lines[1]!.id,
        adoptedRange: {
          start: 0,
          end: 7,
          origin: "ai",
          aiRecordId: "ai-1"
        }
      }
    ]
  };
}

describe("PoemCard", () => {
  it("always includes source and AI participation statements", () => {
    render(<PoemCard project={projectWithProvenance()} signature="" />);

    expect(screen.getByRole("heading", { name: "秋江晚望" })).toBeTruthy();
    expect(screen.getByText("佚名")).toBeTruthy();
    expect(screen.getByText(/宋诗钞/)).toBeTruthy();
    expect(screen.getByText(/明示集句/)).toBeTruthy();
    expect(screen.getByText(/AI 参与声明/)).toBeTruthy();
  });

  it("does not invent provenance for an original-only poem", () => {
    const project = createBlankProject({
      id: "project-2",
      title: "原创",
      form: "wujue",
      now: "2026-11-17T00:00:00Z"
    });
    render(<PoemCard project={project} signature="松窗" />);

    expect(screen.getByText("松窗")).toBeTruthy();
    expect(screen.queryByText(/AI 参与声明/)).toBeNull();
    expect(screen.queryByText(/明示集句/)).toBeNull();
  });

  it("renders the shared per-line source archive with complete verification metadata", () => {
    render(<PoemCard project={projectWithProvenance()} signature="" />);

    const archive = screen.getByRole("region", { name: "逐句来源档案" });
    const sourceEntry = within(archive).getByText(/^第 1 句/).closest("li");

    expect(sourceEntry).not.toBeNull();
    expect(within(sourceEntry!).getByText("字符范围：1–7")).toBeTruthy();
    expect(within(sourceEntry!).getByText("宋 · 王安石 · 《江上》")).toBeTruthy();
    expect(
      within(sourceEntry!).getByRole("link", { name: "https://example.org/song" })
    ).toBeTruthy();
    expect(
      within(sourceEntry!).getByText("检索时间：2026-11-17T01:02:03Z")
    ).toBeTruthy();
    expect(within(sourceEntry!).getByText("数据版本：2026.11.17")).toBeTruthy();
  });
});
