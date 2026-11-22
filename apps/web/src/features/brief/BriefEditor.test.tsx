import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CreationBrief } from "@zhuoju/poetry-core";

import { BriefEditor } from "./BriefEditor.js";

afterEach(cleanup);

const brief: CreationBrief = {
  rawInputs: ["孤灯"],
  theme: "孤灯",
  scene: "秋夜江边",
  emotion: "克制",
  audience: "写给久别故人",
  season: "秋",
  mustInclude: ["灯"],
  forbidden: ["愁"],
  notes: "结尾留白"
};

describe("BriefEditor", () => {
  it("edits and clears the audience or occasion through the brief callback", () => {
    const onChange = vi.fn();
    render(<BriefEditor brief={brief} form="qijue" onChange={onChange} />);

    const audience = screen.getByLabelText("受众/场合") as HTMLInputElement;
    expect(audience.value).toBe("写给久别故人");

    fireEvent.change(audience, {
      target: { value: "写给毕业同窗" }
    });
    expect(onChange).toHaveBeenLastCalledWith({
      ...brief,
      audience: "写给毕业同窗"
    });

    fireEvent.change(audience, {
      target: { value: "" }
    });
    expect(onChange).toHaveBeenLastCalledWith({
      ...brief,
      audience: ""
    });
  });
});
