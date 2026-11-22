import { describe, expect, it } from "vitest";

import { createBlankProject } from "../src/forms.js";
import { checkPoem, initializeMeterRhymeBooks } from "../src/meter.js";
import type { Form, PoemProject } from "../src/types.js";

function projectFromLines(form: Form, lines: string[]): PoemProject {
  const project = createBlankProject({
    id: `project-${form}`,
    form,
    now: "2026-11-17T00:00:00Z"
  });

  return {
    ...project,
    lines: project.lines.map((line, index) => ({
      ...line,
      text: lines[index] ?? ""
    }))
  };
}

const poems = {
  wujue: ["白日依山尽", "黄河入海流", "欲穷千里目", "更上一层楼"],
  qijue: [
    "两个黄鹂鸣翠柳",
    "一行白鹭上青天",
    "窗含西岭千秋雪",
    "门泊东吴万里船"
  ],
  wulv: [
    "国破山河在",
    "城春草木深",
    "感时花溅泪",
    "恨别鸟惊心",
    "烽火连三月",
    "家书抵万金",
    "白头搔更短",
    "浑欲不胜簪"
  ],
  qilv: [
    "风急天高猿啸哀",
    "渚清沙白鸟飞回",
    "无边落木萧萧下",
    "不尽长江滚滚来",
    "万里悲秋常作客",
    "百年多病独登台",
    "艰难苦恨繁霜鬓",
    "潦倒新停浊酒杯"
  ]
} satisfies Record<Form, string[]>;

describe("checkPoem", () => {
  it.each(["wujue", "qijue", "wulv", "qilv"] as const)(
    "accepts a known regulated %s without warnings",
    (form) => {
      const report = checkPoem(projectFromLines(form, poems[form]));

      expect(report.form).toBe(form);
      expect(report.rhymeBook).toBe("pingshui");
      expect(
        report.issues.filter(
          (issue) =>
            issue.state !== "ok" &&
            ["lineLength", "tone", "rhyme", "coupling"].includes(issue.category)
        )
      ).toEqual([]);
      expect(report.blocking).toBe(false);
    }
  );

  it("reports line count and character count mismatches as non-blocking warnings", () => {
    const project = projectFromLines("qijue", ["两个黄鹂鸣翠柳", "缺字", "", ""]);
    const report = checkPoem(project);

    expect(report.issues.some((issue) => issue.category === "lineLength")).toBe(true);
    expect(
      report.issues.some(
        (issue) =>
          issue.category === "unsupported" &&
          issue.message.includes("canLevel")
      )
    ).toBe(false);
    expect(report.issues.every((issue) => issue.state !== "ok")).toBe(true);
    expect(report.blocking).toBe(false);
  });

  it("keeps short input readable while a patterned poem is incomplete", () => {
    const report = checkPoem(projectFromLines("wujue", ["高飞", "", "", ""]));

    expect(
      report.issues.filter((issue) => issue.category === "lineLength")
    ).toHaveLength(1);
    expect(report.issues.some((issue) => issue.category === "unsupported")).toBe(false);
    expect(report.characters[0]?.map((character) => character.char)).toEqual([
      "高",
      "飞"
    ]);
  });

  it("reports a dropped rhyme while leaving the poem editable", () => {
    const project = projectFromLines("wujue", [
      "白日依山尽",
      "黄河入海流",
      "欲穷千里目",
      "更上一层烟"
    ]);
    const report = checkPoem(project);

    expect(report.issues.some((issue) => issue.category === "rhyme")).toBe(true);
    expect(report.blocking).toBe(false);
  });

  it("marks unresolved polyphones as uncertain", () => {
    const project = projectFromLines("wujue", [
      "红豆生南国",
      "春来发几枝",
      "愿君多采撷",
      "此物最相思"
    ]);
    const report = checkPoem(project);

    expect(
      report.issues.some(
        (issue) => issue.category === "polyphone" && issue.state === "uncertain"
      )
    ).toBe(true);
  });

  it("marks unknown rhyme-table coverage as uncertain rather than passed", () => {
    const project = projectFromLines("wujue", ["龘龘龘龘龘", "龘龘龘龘龘", "龘龘龘龘龘", "龘龘龘龘龘"]);
    const report = checkPoem(project);

    expect(
      report.issues.some(
        (issue) => issue.category === "tone" && issue.state === "uncertain"
      )
    ).toBe(true);
  });

  it("uses the selected rhyme book", () => {
    const report = checkPoem(projectFromLines("wujue", poems.wujue), {
      rhymeBook: "xinyun"
    });

    expect(report.rhymeBook).toBe("xinyun");
  });

  it("initializes and uses the Tongyun rhyme table", async () => {
    await initializeMeterRhymeBooks();

    const report = checkPoem(projectFromLines("wujue", poems.wujue), {
      rhymeBook: "tongyun"
    });

    expect(report.rhymeBook).toBe("tongyun");
    expect(report.issues.some((issue) => issue.category === "unsupported")).toBe(false);
  });
});
