import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { WorkspaceLayout } from "./WorkspaceLayout.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceLayout", () => {
  it("keeps brief, editor, and AI regions in stable layout slots", () => {
    render(
      <WorkspaceLayout>
        <aside aria-label="left-brief">brief</aside>
        <div aria-label="center-editor">editor</div>
        <aside aria-label="right-ai">ai</aside>
      </WorkspaceLayout>
    );

    const layout = screen.getByLabelText("left-brief").parentElement;
    expect(layout?.className).toContain("workspace-layout");
    expect(screen.getByLabelText("center-editor")).toBeTruthy();
    expect(screen.getByLabelText("right-ai")).toBeTruthy();
  });
});
