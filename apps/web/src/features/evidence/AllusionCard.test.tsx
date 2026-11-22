import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  verifiedAllusion,
  verifiedDetail
} from "./allusionTestFixtures.js";
import { AllusionCard } from "./AllusionCard.js";

afterEach(cleanup);

describe("AllusionCard", () => {
  it("shows a verified source badge and reveals the classical example on demand", async () => {
    const user = userEvent.setup();
    const loadDetails = vi.fn(async () => verifiedDetail);
    render(
      <AllusionCard
        allusion={verifiedAllusion}
        loadDetails={loadDetails}
      />
    );

    expect(screen.getByText("有原典")).toBeTruthy();
    expect(screen.queryByText("庄周梦胡蝶，胡蝶为庄周。")).toBeNull();

    await user.click(screen.getByRole("button", { name: "展开详情" }));

    expect(await screen.findByText("庄子 · 齐物论")).toBeTruthy();
    expect(screen.getByText("庄周梦胡蝶，胡蝶为庄周。")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "查看数据源记录" })
    ).toBeTruthy();
    expect(loadDetails).toHaveBeenCalledWith("allusion-zhuangzhou");
  });

  it("labels candidates as unverified and never as classical evidence", () => {
    render(
      <AllusionCard
        allusion={{ ...verifiedAllusion, id: "candidate", status: "candidate" }}
      />
    );

    expect(screen.getByText("待核实")).toBeTruthy();
    expect(screen.queryByText("有原典")).toBeNull();
  });

  it("reports source status even when details are unavailable", async () => {
    const user = userEvent.setup();
    render(
      <AllusionCard
        allusion={verifiedAllusion}
        loadDetails={async () => {
          throw new Error("offline");
        }}
      />
    );

    await user.click(screen.getByRole("button", { name: "展开详情" }));

    expect(
      await screen.findByText(/详情暂时不可用/)
    ).toBeTruthy();
  });
});
