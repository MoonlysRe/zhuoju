import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("App", () => {
  it("renders the Zhuoju workspace title", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "琢句" })).toBeTruthy();
  });
});
