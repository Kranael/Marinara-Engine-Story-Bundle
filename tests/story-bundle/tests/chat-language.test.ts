/**
 * Chat language — Playwright E2E Tests
 *
 * - it is chosen beside the interface language, saved for all devices and can be taken back
 * - the prompt of a chat names it, and the interface keeps its own language
 */
import { expect, test, type Page } from "@playwright/test";
import { entitySuffix } from "../helpers/story-bundle-entities.js";
import { createTestConnection, deleteTestConnection } from "../helpers/start-connection.js";
import { BasePage } from "../pages/base.page.js";
import { ChatLanguageSettingPage } from "../pages/chat-language-setting.page.js";

const SETTING = "/api/app-settings/chat-language";

/** The setting is one for the whole server, so the browser gets its own copy and parallel tests stay apart. */
async function ownSetting(page: Page): Promise<{ value: string | null }> {
  const setting: { value: string | null } = { value: null };
  await page.route(`**${SETTING}`, async (route) => {
    if (route.request().method() === "PUT") setting.value = (route.request().postDataJSON() as { value: string }).value;
    await route.fulfill({ json: { value: setting.value } });
  });
  return setting;
}

test.describe("Chat language", () => {
  test("is chosen beside the interface language, stays after a reload and can be taken back", async ({ page }) => {
    const saved = await ownSetting(page);
    const setting = new ChatLanguageSettingPage(page);
    await new BasePage(page).goto();
    await setting.open();
    await expect(setting.trigger).toContainText("Not set");
    await setting.choose("German");
    await expect(setting.trigger).toContainText("Deutsch");
    await expect(setting.uiLanguage).toContainText("English");
    expect(saved.value).toBe("de");

    // An open panel comes back by itself after a reload.
    await setting.close();
    await page.reload();
    await setting.open();
    await expect(setting.trigger).toContainText("Deutsch");
    await setting.choose("Not set");
    await expect(setting.trigger).toContainText("Not set");
    expect(saved.value).toBe("");
  });

  test("reaches the prompt of a chat", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "Changes the server's one setting, so it runs once.");
    const connection = await createTestConnection(page);
    const created = await page.request.post("/api/chats", {
      data: {
        name: `Language ${entitySuffix(testInfo.title)}`,
        mode: "roleplay",
        characterIds: [],
        connectionId: connection.id,
      },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const { id } = (await created.json()) as { id: string };
    try {
      await page.request.post(`/api/chats/${id}/messages`, { data: { role: "user", content: "Hello there." } });
      const prompt = async () => {
        const response = await page.request.post(`/api/chats/${id}/peek-prompt`, { data: {} });
        expect(response.ok(), await response.text()).toBe(true);
        return response.text();
      };
      expect(await prompt()).not.toContain("[Chat language:");
      await page.request.put(SETTING, { data: { value: "de" } });
      expect(await prompt()).toContain("[Chat language: German]");
    } finally {
      await page.request.put(SETTING, { data: { value: "" } });
      await page.request.delete(`/api/chats/${id}?force=true`);
      await deleteTestConnection(page, connection);
    }
  });
});
