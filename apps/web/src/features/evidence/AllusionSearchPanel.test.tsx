import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  verifiedAllusion,
  verifiedDetail
} from "./allusionTestFixtures.js";
import { AllusionSearchPanel } from "./AllusionSearchPanel.js";

afterEach(cleanup);

const candidate = {
  ...verifiedAllusion,
  id: "allusion-candidate",
  headword: "旧梦待考",
  aliases: ["旧梦"],
  status: "candidate" as const
};

describe("AllusionSearchPanel", () => {
  it("searches aliases and loads detail only after expansion", async () => {
    const user = userEvent.setup();
    const loadDetails = vi.fn(async () => verifiedDetail);
    const onAddAllusion = vi.fn();
    render(
      <AllusionSearchPanel
        records={[verifiedAllusion, candidate]}
        loadDetails={loadDetails}
        onAddAllusion={onAddAllusion}
      />
    );

    await user.type(screen.getByLabelText("检索典故"), "梦蝶");
    expect(await screen.findByText("庄周梦蝶")).toBeTruthy();
    expect(screen.getByText("有原典")).toBeTruthy();
    expect(loadDetails).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "展开详情" }));
    expect(await screen.findByText("庄周梦胡蝶，胡蝶为庄周。")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "加入参考资料" }));
    expect(onAddAllusion).toHaveBeenCalledWith(verifiedAllusion);
  });

  it("keeps the candidate in an explicitly unverified group", async () => {
    const user = userEvent.setup();
    render(
      <AllusionSearchPanel
        records={[verifiedAllusion, candidate]}
        loadDetails={async () => verifiedDetail}
      />
    );

    await user.type(screen.getByLabelText("检索典故"), "旧梦");

    expect(await screen.findByText("旧梦待考")).toBeTruthy();
    expect(screen.getByText("待核实")).toBeTruthy();
  });

  it("loads more allusions without duplicates", async () => {
    const user = userEvent.setup();
    const records = Array.from({ length: 75 }, (_, index) => ({
      ...verifiedAllusion,
      id: `allusion-page-${index}`,
      headword: `花事${index}`,
      aliases: []
    }));
    render(<AllusionSearchPanel records={records} />);

    expect(screen.getByText("显示 50 / 共 75 条")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "继续加载" }));

    expect(screen.getByText("显示 75 / 共 75 条")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "继续加载" })).toBeNull();
    expect(screen.getByText("花事74")).toBeTruthy();
  });

  it("resets the visible page when the query changes", async () => {
    const user = userEvent.setup();
    const records = Array.from({ length: 75 }, (_, index) => ({
      ...verifiedAllusion,
      id: `allusion-query-${index}`,
      headword: index < 5 ? `旧梦${index}` : `花事${index}`,
      aliases: []
    }));
    render(<AllusionSearchPanel records={records} />);

    await user.click(screen.getByRole("button", { name: "继续加载" }));
    expect(screen.getByText("显示 75 / 共 75 条")).toBeTruthy();

    await user.type(screen.getByLabelText("检索典故"), "旧梦");
    expect(screen.getByText("显示 5 / 共 5 条")).toBeTruthy();
  });
});
