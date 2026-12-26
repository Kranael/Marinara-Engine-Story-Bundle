/**
 * One color per character — Playwright E2E Tests
 *
 * - cards without a color, a side character without a card and the player each speak in a color of their own
 * - the marks that name a speaker stay invisible, and switching the setting off gives one color again
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { entitySuffix } from "../helpers/story-bundle-entities.js";
import { BasePage } from "../pages/base.page.js";

const SETTING = "**/api/app-settings/speaker-colors";
const REPLY = [
  'Nora looks up. <speaker="Nora">"Tea or coffee?"</speaker>',
  '<speaker="Vera">"Neither, thanks."</speaker> Vera sits down.',
  'A voice from the back: <speaker="Old Sailor">"Rum for me."</speaker>',
].join("\n\n");

let characters: string[];
let personaId: string | undefined;
let chatId: string | undefined;

test.beforeEach(() => {
  characters = [];
  personaId = undefined;
  chatId = undefined;
});

test.afterEach(async ({ page }) => {
  if (chatId) await page.request.delete(`/api/chats/${chatId}?force=true`);
  for (const id of characters) await page.request.delete(`/api/characters/${id}`);
  if (personaId) await page.request.delete(`/api/characters/personas/${personaId}`);
});

async function post(page: Page, path: string, data: unknown): Promise<{ id: string }> {
  const response = await page.request.post(path, { data });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as { id: string };
}

async function openChat(page: Page, suffix: string): Promise<void> {
  for (const name of ["Nora", "Vera"]) characters.push((await post(page, "/api/characters", { data: { name } })).id);
  personaId = (await post(page, "/api/characters/personas", { name: `Player ${suffix}` })).id;
  chatId = (
    await post(page, "/api/chats", { name: `Colors ${suffix}`, mode: "roleplay", characterIds: characters, personaId })
  ).id;
  await post(page, `/api/chats/${chatId}/messages`, { role: "user", content: 'I wave. "Good morning!"' });
  await post(page, `/api/chats/${chatId}/messages`, {
    role: "assistant",
    characterId: characters[0],
    content: REPLY,
  });
  await new BasePage(page).goto();
  await page.getByTestId(`home-continue-${chatId}`).click();
  await expect(line(page, "Tea or coffee?")).toBeVisible();
}

const line = (page: Page, text: string): Locator => page.locator("strong", { hasText: text }).first();
const color = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).color);
const colors = (page: Page) =>
  Promise.all(["Tea or coffee?", "Neither, thanks.", "Rum for me.", "Good morning!"].map((t) => color(line(page, t))));

test.describe("One color per character", () => {
  test("cards, a side character and the player each have their own", async ({ page }, testInfo) => {
    await openChat(page, entitySuffix(testInfo.title));
    await expect.poll(async () => new Set(await colors(page)).size).toBe(4);
    await expect(page.getByText("<speaker", { exact: false })).toHaveCount(0);
    await testInfo.attach("speaker-colors", { body: await page.screenshot(), contentType: "image/png" });
  });

  test("switched off, all lines share the default color", async ({ page }, testInfo) => {
    await page.route(SETTING, (route) => route.fulfill({ json: { value: "off" } }));
    await openChat(page, entitySuffix(testInfo.title));
    expect(new Set(await colors(page)).size).toBe(1);
  });
});
