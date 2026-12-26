/**
 * Codex — Playwright E2E Tests
 *
 * - a click on a released entry's name in the story opens it; an entry that was not released never leaves the server
 * - the switch in the lorebook editor releases an entry
 */
import { expect, test, type Page } from "@playwright/test";
import { entitySuffix } from "../helpers/story-bundle-entities.js";
import { BasePage } from "../pages/base.page.js";

let chatId: string | undefined;
let lorebookId: string | undefined;

test.beforeEach(() => {
  chatId = undefined;
  lorebookId = undefined;
});

test.afterEach(async ({ page }) => {
  if (chatId) await page.request.delete(`/api/chats/${chatId}?force=true`);
  if (lorebookId) await page.request.delete(`/api/lorebooks/${lorebookId}`);
});

async function send(
  page: Page,
  method: "post" | "put" | "patch",
  path: string,
  data: unknown,
): Promise<{ id: string }> {
  const response = await page.request[method](path, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as { id: string };
}

/** Where the browser drew the codex mark for a word, or null while there is none. */
const markOf = (page: Page, word: string) =>
  page.evaluate((wanted) => {
    for (const range of CSS.highlights.get("codex") ?? []) {
      if (range.toString() !== wanted) continue;
      const { x, y, width, height } = (range as Range).getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }
    return null;
  }, word);

test("a released entry opens from the story text, a secret one stays hidden", async ({ page }, testInfo) => {
  const suffix = entitySuffix(testInfo.title);
  lorebookId = (await send(page, "post", "/api/lorebooks", { name: `Codex ${suffix}` })).id;
  const entries = `/api/lorebooks/${lorebookId}/entries`;
  const harbor = await send(page, "post", entries, { name: "Old Harbor", content: "Built after the flood." });
  await send(page, "post", entries, { name: "Night Watch", content: "They did it." });
  await send(page, "put", `/api/codex/lorebooks/${lorebookId}`, { entryIds: [harbor.id], visible: true });
  chatId = (await send(page, "post", "/api/chats", { name: `Codex ${suffix}`, mode: "roleplay", characterIds: [] })).id;
  await send(page, "patch", `/api/chats/${chatId}/metadata`, { activeLorebookIds: [lorebookId] });
  await send(page, "post", `/api/chats/${chatId}/messages`, {
    role: "narrator",
    content: "Fog lies over the *Old Harbor*. The Night Watch passes the Old Harbor.",
  });

  const codex = page.waitForResponse(`**/api/codex/chats/${chatId}`);
  await new BasePage(page).goto();
  await page.getByTestId(`home-continue-${chatId}`).click();
  expect(await (await codex).text()).not.toContain("Night Watch");

  await expect.poll(() => markOf(page, "Old Harbor")).not.toBeNull();
  expect(await markOf(page, "Night Watch")).toBeNull();
  const card = page.getByTestId("codex-card");
  await expect(async () => {
    const mark = (await markOf(page, "Old Harbor"))!;
    await page.mouse.click(mark.x, mark.y);
    await expect(card).toContainText("Built after the flood.", { timeout: 1000 });
  }).toPass();
  await testInfo.attach("codex", { body: await page.screenshot(), contentType: "image/png" });
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
});

test("the switch in the lorebook editor releases an entry", async ({ page }, testInfo) => {
  lorebookId = (await send(page, "post", "/api/lorebooks", { name: `Codex ${entitySuffix(testInfo.title)}` })).id;
  const entry = await send(page, "post", `/api/lorebooks/${lorebookId}/entries`, { name: "Old Harbor", content: "x" });
  await new BasePage(page).goto();
  await page.evaluate(async (id) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openLorebookDetail(id);
  }, lorebookId);
  await page
    .getByTestId(`lorebook-editor-entry-row-${entry.id}`)
    .getByTestId("lorebook-editor-entry-expand-button")
    .click();
  await page.getByTestId("lorebook-editor-entry-codex-toggle").click();
  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/lorebooks/${lorebookId}/entries/${entry.id}`);
      return ((await response.json()) as { dynamicState: unknown }).dynamicState;
    })
    .toEqual({ codex: true });
});
