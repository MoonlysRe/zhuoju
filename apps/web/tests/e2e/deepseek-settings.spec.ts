import { expect, test } from "@playwright/test";

test("configures and changes DeepSeek once from the web settings page", async ({
  page
}) => {
  let savedBody: Record<string, unknown> | null = null;
  await page.route("**/v1/assistant/config", async (route) => {
    if (route.request().method() === "PUT") {
      savedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            provider: "deepseek",
            baseUrl: "https://api.deepseek.com",
            model: "deepseek-v4-pro",
            configured: true,
            searchMode: "web_search",
            webConfigurable: true
          }
        })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          provider: "deepseek",
          baseUrl: "https://api.deepseek.com",
          model: "deepseek-flash",
          configured: false,
          searchMode: "web_search",
          webConfigurable: true
        }
      })
    });
  });

  await page.goto("/settings");
  await expect(page.getByText("需要填写 DeepSeek API Key")).toBeVisible();
  await page.getByLabel("DeepSeek API Key").fill("web-configured-key");
  await page.getByLabel("模型").selectOption("deepseek-v4-pro");
  await page.getByRole("button", { name: "保存 DeepSeek 配置" }).click();

  await expect(page.getByText("DeepSeek 已配置")).toBeVisible();
  expect(savedBody).toEqual({
    apiKey: "web-configured-key",
    model: "deepseek-v4-pro"
  });
  await expect(page.getByLabel("DeepSeek API Key")).toHaveValue("");
});
