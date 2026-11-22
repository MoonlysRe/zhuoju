import { createElement } from "react";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import { toPng } from "html-to-image";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBlankProject, type PoemProject } from "@zhuoju/poetry-core";

import { ExportDialog } from "./ExportDialog.js";
import {
  ProjectImportError,
  cloneProjectWithNewIds,
  importProjectJson,
  recoverProjectFromRaw,
  toProjectJson,
  toText
} from "./exportProject.js";
import { buildSourceArchive } from "./toText.js";

vi.mock("html-to-image", () => ({
  toPng: vi.fn()
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function sampleProject(): PoemProject {
  const project = createBlankProject({
    id: "project-internal-id",
    title: "秋江晚望",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  return {
    ...project,
    dataVersion: "2026.11.17",
    lines: project.lines.map((line, index) => ({
      ...line,
      text: ["秋色满江天欲暮", "孤帆一片日边来", "长风吹起芦花雪", "归雁声声入客怀"][
        index
      ]!,
      locks: index === 0 ? [{ start: 0, end: 2, level: "word" }] : []
    }))
  };
}

function projectWithCrossLineSources(): PoemProject {
  const project = createBlankProject({
    id: "project-source-archive",
    title: "秋江晚望",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  return {
    ...project,
    dataVersion: "2026.11.17",
    lines: project.lines.map((line, index) => ({
      ...line,
      text: ["秋色满江天欲暮", "孤帆一片日边来", "长风吹起芦花雪", "归雁声声入客怀"][
        index
      ]!,
      spans:
        index === 0
          ? [{ start: 0, end: 5, origin: "exact_quote", sourceId: "source-wang" }]
          : index === 2
            ? [{ start: 0, end: 7, origin: "adaptation", sourceId: "source-su" }]
            : []
    })),
    sourcesUsed: [
      {
        id: "source-wang",
        originalText: "秋色满江",
        sourceName: "维基文库",
        sourceUrl: "https://example.org/wang-wei",
        sourceTier: "primary",
        retrievedAt: "2026-11-17T01:02:03Z",
        isAiSummary: false,
        explanation: "唐王维《山居秋暝》"
      },
      {
        id: "source-su",
        originalText: "长风卷起芦花雪",
        sourceName: "宋诗钞",
        sourceUrl: "https://example.org/su-shi",
        sourceTier: "secondary",
        retrievedAt: "2026-11-18T04:05:06Z",
        isAiSummary: false,
        explanation: "宋苏轼《江上看山》"
      }
    ]
  };
}

function projectWithLinkedIds(): PoemProject {
  const project = createBlankProject({
    id: "project-original",
    title: "春风旧稿",
    form: "qijue",
    now: "2026-11-17T00:00:00Z"
  });
  const originalFirstLineId = project.lines[0]!.id;
  const projectWithRelations: PoemProject = {
    ...project,
    sourcesUsed: [
      {
        id: "source-original",
        originalText: "空山新雨后",
        sourceName: "山居秋暝",
        sourceTier: "primary",
        isAiSummary: false
      }
    ],
    lines: project.lines.map((line, index) => {
      if (index === 0) {
        return {
          ...line,
          text: "春风入青山",
          spans: [
            {
              start: 0,
              end: 5,
              origin: "ai",
              aiRecordId: "ai-original"
            }
          ]
        };
      }
      if (index === 1) {
        return {
          ...line,
          text: "空山新雨后",
          spans: [
            {
              start: 0,
              end: 5,
              origin: "exact_quote",
              sourceId: "source-original"
            }
          ]
        };
      }
      return line;
    }),
    adoptedAiRecords: [
      {
        id: "ai-original",
        provider: "deepseek",
        model: "deepseek-chat",
        promptSnapshot: {
          schemaVersion: 1,
          revision: 3,
          seedHash: "seed-hash",
          briefTheme: "春山"
        },
        evidenceIds: ["source-original"],
        generatedAt: "2026-11-17T01:00:00Z",
        adoptedText: "春风入青山",
        adoptedLineId: originalFirstLineId,
        adoptedRange: {
          start: 0,
          end: 5,
          origin: "ai",
          aiRecordId: "ai-original"
        }
      }
    ],
    snapshots: [
      {
        id: "snapshot-original",
        reason: "finalize",
        createdAt: "2026-11-17T02:00:00Z",
        projectHash: "fnv1a64:original",
        project: {
          ...project,
          id: "snapshot-project-original",
          title: "春风旧稿历史版",
          sourcesUsed: [
            {
              id: "snapshot-source-original",
              originalText: "空山新雨后",
              sourceName: "山居秋暝",
              sourceTier: "primary",
              isAiSummary: false
            }
          ],
          lines: project.lines.map((line, index) =>
            index === 0
              ? {
                  ...line,
                  id: "snapshot-line-original",
                  text: "春风入青山",
                  spans: [
                    {
                      start: 0,
                      end: 5,
                      origin: "ai" as const,
                      aiRecordId: "snapshot-ai-original"
                    }
                  ]
                }
              : line
          ),
          adoptedAiRecords: [
            {
              id: "snapshot-ai-original",
              provider: "deepseek",
              model: "deepseek-chat",
              promptSnapshot: "历史提示快照",
              generatedAt: "2026-11-17T01:00:00Z",
              adoptedText: "春风入青山",
              adoptedLineId: "snapshot-line-original",
              adoptedRange: {
                start: 0,
                end: 5,
                origin: "ai",
                aiRecordId: "snapshot-ai-original"
              }
            }
          ]
        }
      }
    ]
  };

  return projectWithRelations;
}

function collectIds(project: PoemProject): string[] {
  return [
    project.id,
    ...project.sourcesUsed.map((source) => source.id),
    ...project.lines.map((line) => line.id),
    ...project.adoptedAiRecords.map((record) => record.id),
    ...project.snapshots.flatMap((snapshot) => [
      snapshot.id,
      ...collectIds(snapshot.project)
    ])
  ];
}

describe("project text export", () => {
  it("exports readable poetry without internal IDs or snapshot internals", () => {
    const text = toText(sampleProject());

    expect(text).toContain("# 秋江晚望");
    expect(text).toContain("秋色满江天欲暮");
    expect(text).not.toContain("project-internal-id");
    expect(text).not.toContain("projectHash");
    expect(text).not.toContain("schemaVersion");
  });

  it("maps every source span to its own line number and character range", () => {
    const archive = buildSourceArchive(projectWithCrossLineSources());

    expect(archive).toHaveLength(2);
    expect(archive[0]).toMatchObject({
      lineNumber: 1,
      start: 0,
      end: 5,
      author: "王维",
      title: "山居秋暝",
      dynasty: "唐",
      sourceTier: "primary",
      sourceUrl: "https://example.org/wang-wei",
      retrievedAt: "2026-11-17T01:02:03Z",
      originalText: "秋色满江",
      dataVersion: "2026.11.17"
    });
    expect(archive[1]).toMatchObject({
      lineNumber: 3,
      start: 0,
      end: 7,
      author: "苏轼",
      title: "江上看山",
      dynasty: "宋",
      sourceTier: "secondary",
      sourceUrl: "https://example.org/su-shi",
      retrievedAt: "2026-11-18T04:05:06Z",
      originalText: "长风卷起芦花雪",
      dataVersion: "2026.11.17"
    });
  });

  it("maps adopted AI spans to their generation record", () => {
    const project = projectWithCrossLineSources();
    const aiProject: PoemProject = {
      ...project,
      lines: project.lines.map((line, index) =>
        index === 1
          ? {
              ...line,
              spans: [{ start: 0, end: 7, origin: "ai", aiRecordId: "ai-record-1" }]
            }
          : line
      ),
      adoptedAiRecords: [
        {
          id: "ai-record-1",
          provider: "DeepSeek",
          model: "deepseek-chat",
          promptSnapshot: "测试提示快照",
          generatedAt: "2026-11-19T07:08:09Z",
          adoptedText: "孤帆一片日边来",
          adoptedLineId: project.lines[1]!.id,
          adoptedRange: {
            start: 0,
            end: 7,
            origin: "ai",
            aiRecordId: "ai-record-1"
          }
        }
      ]
    };

    const archive = buildSourceArchive(aiProject);
    const aiEntry = archive.find((entry) => entry.aiRecordId === "ai-record-1");

    expect(aiEntry).toMatchObject({
      kind: "ai",
      lineNumber: 2,
      start: 0,
      end: 7,
      author: "DeepSeek",
      title: "deepseek-chat",
      dynasty: "AI 辅助（非历史来源）",
      sourceTier: "ai_association",
      retrievedAt: "2026-11-19T07:08:09Z",
      originalText: "孤帆一片日边来",
      dataVersion: "2026.11.17"
    });
  });

  it("includes the shared per-line source archive in TXT exports", () => {
    const text = toText(projectWithCrossLineSources());

    expect(text).toContain("## 逐句来源档案");
    expect(text).toContain("第 1 句");
    expect(text).toContain("字符范围：1–5");
    expect(text).toContain("唐 · 王维 · 《山居秋暝》");
    expect(text).toContain("https://example.org/wang-wei");
    expect(text).toContain("2026-11-17T01:02:03Z");
    expect(text).toContain("第 3 句");
    expect(text).toContain("宋 · 苏轼 · 《江上看山》");
    expect(text).toContain("数据版本：2026.11.17");
  });
});

describe("workspace export dialog", () => {
  it("downloads the current project as text, complete JSON, and an annotated PNG", async () => {
    const downloads: Array<{ filename: string; blob: Blob }> = [];
    const blobsByUrl = new Map<string, Blob>();
    let objectUrlIndex = 0;

    class TestUrl extends URL {
      static createObjectURL = vi.fn((blob: Blob) => {
        const url = `blob:zhuoju-${objectUrlIndex++}`;
        blobsByUrl.set(url, blob);
        return url;
      });

      static revokeObjectURL = vi.fn();
    }

    vi.stubGlobal("URL", TestUrl);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      const href = this.getAttribute("href") ?? "";
      const blob = blobsByUrl.get(href);
      if (!blob) {
        throw new Error(`Missing blob for ${href}`);
      }
      downloads.push({ filename: this.download, blob });
    });
    vi.mocked(toPng).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        return {
          blob: async () => new Blob([png], { type: "image/png" })
        } as Response;
      })
    );

    render(createElement(ExportDialog, { project: sampleProject() }));
    fireEvent.click(screen.getByRole("button", { name: "导出作品" }));

    const dialog = screen.getByRole("dialog", { name: "导出作品" });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "导出文本" })
    );
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]!.filename).toBe("秋江晚望.txt");
    expect(await downloads[0]!.blob.text()).toContain("# 秋江晚望");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "导出完整 JSON" })
    );
    await waitFor(() => expect(downloads).toHaveLength(2));
    expect(downloads[1]!.filename).toBe("秋江晚望.json");
    const json = JSON.parse(await downloads[1]!.blob.text()) as {
      title: string;
      snapshots: unknown[];
    };
    expect(json.title).toBe("秋江晚望");
    expect(json.snapshots).toEqual([]);

    fireEvent.click(
      within(dialog).getByRole("button", { name: "生成 PNG 诗笺" })
    );
    await waitFor(() => expect(downloads).toHaveLength(3));
    expect(downloads[2]!.filename).toBe("秋江晚望.png");
    expect(toPng).toHaveBeenCalledOnce();
    expect(
      Array.from(new Uint8Array(await downloads[2]!.blob.arrayBuffer()).slice(0, 8))
    ).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });
});

describe("project JSON transfer", () => {
  it("round-trips a strict project with locks and version metadata", () => {
    const project = sampleProject();
    const json = toProjectJson(project);
    const imported = importProjectJson(json);

    expect(imported).toEqual(project);
    expect(imported.dataVersion).toBe("2026.11.17");
    expect(imported.lines[0]?.locks).toHaveLength(1);
  });

  it("returns field-level errors for corrupt JSON without mutating anything", () => {
    expect(() => importProjectJson("{bad json")).toThrow(ProjectImportError);

    const invalid = { ...sampleProject(), schemaVersion: 2 };
    try {
      importProjectJson(JSON.stringify(invalid));
      throw new Error("expected import to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ProjectImportError);
      expect((error as ProjectImportError).issues.some((issue) => issue.path.includes("schemaVersion"))).toBe(
        true
      );
    }
  });

  it("can recover a valid project from an imported raw object", () => {
    const project = sampleProject();

    expect(recoverProjectFromRaw(project)).toEqual(project);
    expect(() => recoverProjectFromRaw({ broken: true })).toThrow(ProjectImportError);
  });

  it("deep clones a project with independent IDs and linked AI and source references", () => {
    const original = projectWithLinkedIds();
    const now = "2026-11-22T03:00:00Z";

    const cloned = cloneProjectWithNewIds(original, now);
    const clonedRecord = cloned.adoptedAiRecords[0]!;
    const clonedSnapshot = cloned.snapshots[0]!;
    const clonedSnapshotRecord = clonedSnapshot.project.adoptedAiRecords[0]!;

    expect(cloned.id).not.toBe(original.id);
    expect(cloned.createdAt).toBe(now);
    expect(cloned.updatedAt).toBe(now);
    expect(cloned.lines.map((line) => line.id)).not.toEqual(
      original.lines.map((line) => line.id)
    );
    expect(cloned.adoptedAiRecords[0]!.id).not.toBe(
      original.adoptedAiRecords[0]!.id
    );
    expect(cloned.snapshots[0]!.id).not.toBe(original.snapshots[0]!.id);
    expect(cloned.snapshots[0]!.project.id).not.toBe(
      original.snapshots[0]!.project.id
    );
    expect(collectIds(cloned).some((id) => collectIds(original).includes(id))).toBe(
      false
    );

    expect(cloned.lines[0]!.spans[0]!.aiRecordId).toBe(clonedRecord.id);
    expect(clonedRecord.adoptedLineId).toBe(cloned.lines[0]!.id);
    expect(clonedRecord.adoptedRange.aiRecordId).toBe(clonedRecord.id);
    expect(clonedRecord.evidenceIds).toEqual([cloned.sourcesUsed[0]!.id]);
    expect(cloned.lines[1]!.spans[0]!.sourceId).toBe(cloned.sourcesUsed[0]!.id);

    expect(clonedSnapshot.project.lines[0]!.spans[0]!.aiRecordId).toBe(
      clonedSnapshotRecord.id
    );
    expect(clonedSnapshotRecord.adoptedLineId).toBe(
      clonedSnapshot.project.lines[0]!.id
    );
    expect(clonedSnapshotRecord.adoptedRange.aiRecordId).toBe(
      clonedSnapshotRecord.id
    );

    cloned.lines[0]!.text = "副本改动";
    cloned.brief.rawInputs.push("副本输入");
    clonedSnapshot.project.title = "快照副本改动";
    expect(original.lines[0]!.text).toBe("春风入青山");
    expect(original.brief.rawInputs).toEqual([]);
    expect(original.snapshots[0]!.project.title).toBe("春风旧稿历史版");
  });
});
