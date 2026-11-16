import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { App } from "./App";

const originalInnerWidth = window.innerWidth;

afterEach(() => {
  cleanup();
  window.innerWidth = originalInnerWidth;
});

function renderRoute(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

describe("application routes", () => {
  it("renders the home route", () => {
    renderRoute("/");

    expect(screen.getByRole("heading", { name: "琢句" })).toBeTruthy();
  });

  it("renders the editable workspace route on desktop", () => {
    window.innerWidth = 1440;
    renderRoute("/workspace/project-1");

    expect(screen.getByRole("heading", { name: /创作工作台/ })).toBeTruthy();
    expect(screen.getByText(/project-1/)).toBeTruthy();
  });

  it("renders the library route", () => {
    renderRoute("/library");

    expect(screen.getByRole("heading", { name: "资料库" })).toBeTruthy();
  });

  it("renders the settings route", () => {
    renderRoute("/settings");

    expect(screen.getByRole("heading", { name: "设置" })).toBeTruthy();
  });

  it("renders the read-only route", () => {
    renderRoute("/read-only/project-1");

    expect(screen.getByRole("heading", { name: "只读查看" })).toBeTruthy();
    expect(screen.getByText(/不能在此宽度编辑/)).toBeTruthy();
  });

  it("redirects workspace editing below 960px", () => {
    window.innerWidth = 800;
    renderRoute("/workspace/project-1");

    expect(screen.getByRole("heading", { name: "只读查看" })).toBeTruthy();
    expect(screen.getByText(/project-1/)).toBeTruthy();
  });

  it("renders a Chinese 404 page", () => {
    renderRoute("/missing");

    expect(screen.getByRole("heading", { name: "页面未找到" })).toBeTruthy();
  });
});
