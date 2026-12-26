/**
 * Home as the shelf of worlds — Playwright E2E Tests
 *
 * - Home opens on the worlds, and the switch to the Engine's widget page is remembered
 * - the URL bar and the bookmarks only show with the widget page
 * - cards are searched, filtered by rating and ordered by when they were last played
 * - a card opens the page of its world: scenes start from there, stories carry on, and Back leads to the shelf
 * - a world is played, exported and deleted from its page, and its description is shown without any scripts
 * - recent chats carry on from Home, and a new world is created there
 */
import { expect, test, type Page } from "@playwright/test";
import { StoryBundleAPI, type StoryBundle } from "../helpers/story-bundle-api.js";
import { entitySuffix } from "../helpers/story-bundle-entities.js";
import { createTestConnection, deleteTestConnection } from "../helpers/start-connection.js";
import { BasePage } from "../pages/base.page.js";
import { CreateStoryBundleDialogPage } from "../pages/create-story-bundle-dialog.page.js";
import { DeleteStoryBundleDialogPage } from "../pages/delete-story-bundle-dialog.page.js";
import { StoryBundleEditorPage } from "../pages/story-bundle-editor.page.js";
import { StoryBundleHomePage } from "../pages/story-bundle-home.page.js";
import { StoryBundleStartConnectionsModalPage } from "../pages/story-bundle-start-connections-modal.page.js";

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let bundles: string[];
let chats: string[];
let suffix: string;

test.beforeEach(({}, testInfo) => {
  bundles = [];
  chats = [];
  suffix = entitySuffix(testInfo.title);
});

test.afterEach(async ({ page }) => {
  for (const id of chats) await page.request.delete(`/api/chats/${id}?force=true`);
  for (const id of bundles) await page.request.delete(`/api/story-bundles/${id}`);
});

async function newWorld(page: Page, name: string, rating: "sfw" | "nsfw" = "sfw"): Promise<StoryBundle> {
  const bundle = await new StoryBundleAPI(page).create({ name: `${name} ${suffix}`, rating });
  bundles.push(bundle.id);
  return bundle;
}

async function playedChat(page: Page, bundle: StoryBundle): Promise<string> {
  const created = await page.request.post("/api/chats", {
    data: { name: `Chat ${suffix}`, mode: "conversation", characterIds: [], connectionId: null },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  chats.push(id);
  await page.request.patch(`/api/chats/${id}/metadata`, { data: { storyBundleId: bundle.id } });
  const message = await page.request.post(`/api/chats/${id}/messages`, {
    data: { role: "assistant", content: `Where were we? ${suffix}` },
  });
  expect(message.ok(), await message.text()).toBe(true);
  return id;
}

async function openHome(page: Page): Promise<StoryBundleHomePage> {
  const home = new StoryBundleHomePage(page);
  await new BasePage(page).goto();
  await home.waitFor();
  return home;
}

test.describe("Story Bundle Home", () => {
  test("Home opens on the worlds and remembers the widget page", async ({ page }) => {
    const world = await newWorld(page, "Shelf");
    const home = await openHome(page);
    await expect(home.card(world.id)).toBeVisible();
    await expect(home.widgetPage).toHaveCount(0);

    await home.widgetsButton.click();
    await expect(home.widgetPage).toBeVisible();
    await expect(home.root).toHaveCount(0);
    await page.reload();
    await expect(home.widgetPage).toBeVisible();

    await home.worldsButton.click();
    await expect(home.card(world.id)).toBeVisible();
  });

  test("the URL bar and the bookmarks belong to the widget page only", async ({ page, isMobile }) => {
    const home = await openHome(page);
    await expect(home.bookmarks).toHaveCount(0);
    await expect(home.addressRow).toHaveCount(0);

    await home.widgetsButton.click();
    await expect(home.bookmarks).toBeVisible();
    // A phone never shows the URL bar.
    await expect(home.addressRow).toHaveCount(isMobile ? 0 : 1);

    await home.worldsButton.click();
    await expect(home.bookmarks).toHaveCount(0);
    await expect(home.addressRow).toHaveCount(0);
  });

  test("worlds are searched and filtered by rating", async ({ page }) => {
    const calm = await newWorld(page, "Calm", "sfw");
    const hot = await newWorld(page, "Hot", "nsfw");
    const home = await openHome(page);
    await home.searchField.fill(suffix);
    await expect(home.cards).toHaveCount(2);
    await expect(home.badge(hot.id)).toHaveAttribute("data-rating", "nsfw");

    await home.ratingFilter("nsfw").click();
    await expect(home.card(hot.id)).toBeVisible();
    await expect(home.card(calm.id)).toHaveCount(0);
    await home.ratingFilter("sfw").click();
    await expect(home.card(calm.id)).toBeVisible();
    await expect(home.card(hot.id)).toHaveCount(0);

    await home.ratingFilter("all").click();
    await home.searchField.fill(`Hot ${suffix}`);
    await expect(home.cards).toHaveCount(1);
  });

  test("the world played last comes first, and sorting by age is remembered", async ({ page }) => {
    const older = await newWorld(page, "Older");
    const newer = await newWorld(page, "Newer");
    await playedChat(page, older);
    const home = await openHome(page);
    await home.searchField.fill(suffix);
    await expect(home.lastPlayed(older.id)).toBeVisible();
    await expect(home.lastPlayed(newer.id)).toHaveCount(0);
    expect(await home.order()).toEqual([older.id, newer.id]);

    await home.sortSelect.selectOption("newest");
    await expect.poll(() => home.order()).toEqual([newer.id, older.id]);
    await page.reload();
    await home.waitFor();
    await expect(home.sortSelect).toHaveValue("newest");
  });

  test("a chat carries on from Home", async ({ page }) => {
    const world = await newWorld(page, "Continue");
    const chatId = await playedChat(page, world);
    const home = await openHome(page);
    await home.continueChat(chatId).click();
    await expect(page.getByText(`Where were we? ${suffix}`).first()).toBeVisible();
    await expect(home.root).toBeHidden();
  });

  test("a card opens the page of its world, which leads back to the shelf or to the editor", async ({ page }) => {
    const world = await newWorld(page, "Open");
    const home = await openHome(page);
    await home.card(world.id).click();
    await expect(home.world).toBeVisible();
    await expect(home.cards).toHaveCount(0);
    await expect(home.worldContinue).toHaveCount(0);
    await home.worldBack.click();
    await expect(home.card(world.id)).toBeInViewport();

    await home.card(world.id).click();
    await expect(home.world).toBeVisible();
    await page.goBack();
    await expect(home.card(world.id)).toBeVisible();

    await home.card(world.id).click();
    await home.worldAction(world.id, "edit").click();
    await new StoryBundleEditorPage(page).waitFor();
  });

  test("a scene on the world's page starts the roleplay with its opening", async ({ page }) => {
    const world = await newWorld(page, "Scene");
    const openingMessage = `The lamp goes out. ${suffix}`;
    await page.request.patch(`/api/story-bundles/${world.id}`, {
      data: {
        scenarios: [
          { id: "calm", title: "Calm", openingMessage: "Nothing happens." },
          { id: "dark", title: "Dark", openingMessage },
        ],
      },
    });
    const connection = await createTestConnection(page);
    try {
      const home = await openHome(page);
      await home.card(world.id).click();
      await home.scene("dark").click();
      await new StoryBundleStartConnectionsModalPage(page).start(connection.name);
      // The scene is picked already, so the wizard ends with the persona.
      await expect(page.getByTestId("story-bundle-rp-wizard-next")).toHaveCount(0);
      await page.getByTestId("story-bundle-rp-wizard-confirm").click();
      await expect(page.getByText(openingMessage)).toBeVisible({ timeout: 10_000 });
      const all = (await (await page.request.get("/api/chats")).json()) as Array<{ id: string; name: string }>;
      chats.push(...all.filter((chat) => chat.name === world.name).map((chat) => chat.id));
    } finally {
      await deleteTestConnection(page, connection);
    }
  });

  test("a story of the world carries on from its page", async ({ page }) => {
    const world = await newWorld(page, "Played");
    await playedChat(page, world);
    const home = await openHome(page);
    await home.card(world.id).click();
    await home.worldContinue.click();
    await expect(page.getByText(`Where were we? ${suffix}`).first()).toBeVisible();
  });

  test("every way to play is offered on the card and on the page, even without a connection", async ({ page }) => {
    const world = await newWorld(page, "Modes");
    const upload = await page.request.post(`/api/story-bundles/${world.id}/image`, { data: { image: TINY_PNG } });
    expect(upload.ok(), await upload.text()).toBe(true);
    const home = await openHome(page);
    await expect(home.artwork(world.id)).toBeVisible();
    const modes = ["play", "mode-conversation", "mode-game"] as const;
    for (const mode of modes) await expect(home.cardStart(world.id, mode)).toBeEnabled();
    await home.openWorld(world.id);
    for (const mode of modes) await expect(home.worldAction(world.id, mode)).toBeEnabled();
  });

  test("a roleplay starts from the page of a world", async ({ page }) => {
    const world = await newWorld(page, "Play");
    const connection = await createTestConnection(page);
    try {
      const home = await openHome(page);
      await home.openWorld(world.id);
      await home.worldAction(world.id, "play").click();
      await new StoryBundleStartConnectionsModalPage(page).start(connection.name);
      await page.getByTestId("story-bundle-rp-wizard-confirm").click();
      await expect(page.getByText("Roleplay started!")).toBeVisible({ timeout: 10_000 });
      const all = (await (await page.request.get("/api/chats")).json()) as Array<{ id: string; name: string }>;
      chats.push(...all.filter((chat) => chat.name === world.name).map((chat) => chat.id));
    } finally {
      await deleteTestConnection(page, connection);
    }
  });

  test("a description keeps its formatting and loses its scripts", async ({ page }) => {
    const world = await newWorld(page, "Safe");
    await page.request.patch(`/api/story-bundles/${world.id}`, {
      data: {
        description:
          "<h2>Chapter One</h2><p>Safe text</p><script>window.__pwned = true;</script>" +
          '<img src="/missing.png" onerror="window.__pwned = true">',
      },
    });
    const home = await openHome(page);
    await home.openWorld(world.id);
    await expect(home.worldDescription.getByRole("heading", { name: "Chapter One" })).toBeVisible();
    await expect(home.worldDescription).toContainText("Safe text");
    await expect(home.worldDescription.locator("script, [onerror]")).toHaveCount(0);
    expect(await page.evaluate(() => "__pwned" in window)).toBe(false);
  });

  test("a world is exported and deleted from its page", async ({ page }) => {
    // The browser's own save dialog cannot be driven from a test; without it the file is downloaded.
    await page.addInitScript(() =>
      Object.defineProperty(window, "showSaveFilePicker", { configurable: true, value: undefined }),
    );
    const world = await newWorld(page, "Leave");
    const home = await openHome(page);
    await home.openWorld(world.id);
    const download = page.waitForEvent("download");
    await home.worldAction(world.id, "export").click();
    expect((await download).suggestedFilename()).toMatch(/\.storybundle$/);

    await home.worldAction(world.id, "delete").click();
    const dialog = new DeleteStoryBundleDialogPage(page);
    await dialog.waitFor();
    await dialog.confirm();
    await expect(home.world).toHaveCount(0);
    await expect(home.card(world.id)).toHaveCount(0);
    expect((await page.request.get(`/api/story-bundles/${world.id}`)).status()).toBe(404);
  });

  test("a new world is created from the shelf", async ({ page }) => {
    const name = `Created ${suffix}`;
    const home = await openHome(page);
    await home.createButton.click();
    const dialog = new CreateStoryBundleDialogPage(page);
    await dialog.waitFor();
    await dialog.create(name, "nsfw");
    await new StoryBundleEditorPage(page).waitFor();
    const all = (await (await page.request.get("/api/story-bundles")).json()) as Array<
      StoryBundle & { rating: string }
    >;
    const created = all.find((entry) => entry.name === name);
    expect(created?.rating).toBe("nsfw");
    bundles.push(created!.id);
  });
});
