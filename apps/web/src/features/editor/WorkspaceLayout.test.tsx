import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { WorkspaceLayout } from "./WorkspaceLayout.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceLayout", () => {
  it("places optional context after the editor in reading order", () => {
    render(
      <WorkspaceLayout
        contextPanel={<aside aria-label="creation-context">context</aside>}
      >
        <div aria-label="editor">editor</div>
      </WorkspaceLayout>
    );

    const contextSlot = screen.getByTestId("workspace-context-slot");
    const editorSlot = screen.getByTestId("workspace-editor-slot");

    expect(
      contextSlot.contains(screen.getByLabelText("creation-context"))
    ).toBe(true);
    expect(editorSlot.contains(screen.getByLabelText("editor"))).toBe(true);
    expect(
      Boolean(
        editorSlot.compareDocumentPosition(contextSlot) &
          Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
  });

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
