import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProviderSettings } from "./ProviderSettings.js";

afterEach(() => {
  cleanup();
});

describe("ProviderSettings", () => {
  it("keeps the key in component memory and clears it after a test request", async () => {
    const onTest = vi.fn(async () => undefined);
    const { unmount } = render(<ProviderSettings onTest={onTest} />);

    fireEvent.change(screen.getByLabelText("API Key"), {
      target: { value: "secret-key" }
    });
    fireEvent.change(screen.getByLabelText("模型"), {
      target: { value: "fake-model" }
    });
    fireEvent.click(screen.getByRole("button", { name: "测试连接" }));

    expect(onTest).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: "secret-key",
        model: "fake-model"
      })
    );
    expect((screen.getByLabelText("API Key") as HTMLInputElement).value).toBe("");

    unmount();
  });
});
