import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  checkPoem,
  createBlankProject,
  type PoemProject
} from "@zhuoju/poetry-core";

import { MeterPanel } from "./MeterPanel.js";

afterEach(() => {
  cleanup();
});

function createProject(lines: string[]): PoemProject {
  const project = createBlankProject({
    id: "meter-project",
    form: "wujue",
    now: "2026-11-17T00:00:00Z"
  });
  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index] ?? "",
      rhymeMark: index === 1 || index === 3
    }))
  };
}

describe("MeterPanel", () => {
  it("shows neutral guidance for an empty poem instead of four errors", () => {
    const project = createProject(["", "", "", ""]);
    render(<MeterPanel emptyDraft report={checkPoem(project)} />);

    expect(screen.getByText(/诗稿尚未开始/)).toBeTruthy();
    expect(screen.queryByText(/需要 5 字，现有 0 字/)).toBeNull();
  });

  it("shows rhyme warnings without claiming that saving is blocked", () => {
    const report = checkPoem(
      createProject(["白日依山尽", "黄河入海流", "欲穷千里目", "更上一层烟"])
    );
    render(<MeterPanel report={report} />);

    expect(screen.getByRole("heading", { name: "格律与韵书" })).toBeTruthy();
    expect(screen.getByText(/押韵/)).toBeTruthy();
    expect(screen.getByText(/不会阻止保存或导出/)).toBeTruthy();
  });

  it("renders a selected character with three non-fabricating disclosure tiers", () => {
    const project = createProject([
      "红豆生南国",
      "春来发几枝",
      "愿君多采撷",
      "此物最相思"
    ]);
    const report = checkPoem(project);
    const selectedCharacter = report.characters[3]?.[3];

    render(<MeterPanel report={report} selectedCharacter={selectedCharacter} />);

    expect(screen.getByText(/当前字：相/)).toBeTruthy();
    expect(screen.getByText("音韵释义")).toBeTruthy();
    expect(screen.getByText("多读与入声")).toBeTruthy();
    expect(screen.getByText("来源用例")).toBeTruthy();
    expect(screen.getByText(/未绑定可靠的逐字释义来源/)).toBeTruthy();
  });
});
