/**
 * Keeping SFW and NSFW apart — Playwright E2E Tests
 *
 * What the user sees of the rules the server enforces (scripts/regressions/story-bundles/content-separation):
 * - a new bundle needs a rating, and keeps it once it holds anything
 * - only characters with the bundle's tag can be added, and an import asks for the rating
 * - characters are tagged in the library, one or many at once
 * - a chat's rating can be set once and never changed
 * - Professor Mari needs a mode per chat, and names what it hides and which connection it rules out
 */
import { expect, test, type Page } from "@playwright/test";
import { acquireMariThreadLock, releaseMariThreadLock } from "../../../e2e/mari-thread-lock.js";
import { HomePage } from "../../pages/home.page.js";
import { StoryBundleAPI, type StoryBundle } from "../helpers/story-bundle-api.js";
import { createCharacter, deleteCharacter, entitySuffix, type EntityRef } from "../helpers/story-bundle-entities.js";
import { createTestConnection, deleteTestConnection, type TestConnection } from "../helpers/start-connection.js";
import { BasePage } from "../pages/base.page.js";
import { CharacterLibraryPage } from "../pages/character-library.page.js";
import { CreateStoryBundleDialogPage } from "../pages/create-story-bundle-dialog.page.js";
import { ImportStoryBundleModalPage } from "../pages/import-story-bundle-modal.page.js";
import { MariRatingPage } from "../pages/mari-rating.page.js";
import { StoryBundleCharactersTabPage } from "../pages/story-bundle-characters-tab.page.js";
import { StoryBundleEditorPage } from "../pages/story-bundle-editor.page.js";
import { StoryBundlesPanelPage } from "../pages/story-bundles-panel.page.js";
import { StoryBundleStartConnectionsModalPage } from "../pages/story-bundle-start-connections-modal.page.js";

type Rating = "sfw" | "nsfw";

let bundles: string[];
let characters: EntityRef[];
let suffix: string;

test.beforeEach(({}, testInfo) => {
  bundles = [];
  characters = [];
  suffix = entitySuffix(testInfo.title);
});

test.afterEach(async ({ page }) => {
  for (const id of bundles) await page.request.delete(`/api/story-bundles/${id}`);
  for (const character of characters) await deleteCharacter(page.request, character.id);
});

async function newCharacter(page: Page, name: string, rating: Rating | null): Promise<EntityRef> {
  const character = await createCharacter(page.request, `${name} ${suffix}`, rating);
  characters.push(character);
  return character;
}

async function newBundle(page: Page, rating: Rating, fields: Record<string, unknown> = {}): Promise<StoryBundle> {
  const bundle = await new StoryBundleAPI(page).create({ name: `Separation ${suffix}`, rating });
  bundles.push(bundle.id);
  const response = await page.request.patch(`/api/story-bundles/${bundle.id}`, { data: fields });
  expect(response.ok(), await response.text()).toBe(true);
  return bundle;
}

async function tagOf(page: Page, id: string): Promise<string | null> {
  const card = (await (await page.request.get(`/api/characters/${id}`)).json()) as { contentRating?: string | null };
  return card.contentRating ?? null;
}

async function openEditor(page: Page, name: string): Promise<StoryBundleEditorPage> {
  const panel = new StoryBundlesPanelPage(page);
  const editor = new StoryBundleEditorPage(page);
  await new BasePage(page).goto();
  await new HomePage(page).openStoryBundlesPanel();
  await panel.waitFor();
  await panel.clickRow(name);
  await editor.waitFor();
  return editor;
}

test.describe("Content separation — bundles", () => {
  test("a new bundle cannot be created without a rating", async ({ page }) => {
    const panel = new StoryBundlesPanelPage(page);
    const dialog = new CreateStoryBundleDialogPage(page);
    const name = `Created ${suffix}`;
    await new BasePage(page).goto();
    await new HomePage(page).openStoryBundlesPanel();
    await panel.waitFor();
    await panel.createButton.click();
    await dialog.waitFor();
    await dialog.nameInput.fill(name);
    await expect(dialog.confirmButton).toBeDisabled();

    await dialog.rateNsfwButton.click();
    await dialog.confirmButton.click();
    await new StoryBundleEditorPage(page).waitFor();

    const all = (await (await page.request.get("/api/story-bundles")).json()) as Array<
      StoryBundle & { rating: string }
    >;
    const created = all.find((entry) => entry.name === name);
    expect(created?.rating).toBe("nsfw");
    bundles.push(created!.id);
  });

  test("the rating is locked once the bundle holds a character", async ({ page }) => {
    const hero = await newCharacter(page, "Hero", "nsfw");
    const bundle = await newBundle(page, "nsfw", { characterIds: [hero.id] });
    const editor = await openEditor(page, bundle.name);
    await editor.switchToMetadata();

    await expect(page.getByTestId("story-bundle-editor-rating-locked")).toBeVisible();
    await expect(page.getByTestId("story-bundle-editor-rating-sfw")).toBeDisabled();
    const response = await page.request.patch(`/api/story-bundles/${bundle.id}`, { data: { rating: "sfw" } });
    expect(response.status()).toBe(409);
  });

  test("only characters with the bundle's tag can be added", async ({ page }) => {
    const fits = await newCharacter(page, "Fits", "sfw");
    const adult = await newCharacter(page, "Adult", "nsfw");
    const untagged = await newCharacter(page, "Untagged", null);
    const bundle = await newBundle(page, "sfw");
    const editor = await openEditor(page, bundle.name);
    await editor.switchToCharacters();
    const tab = new StoryBundleCharactersTabPage(page);
    await tab.waitFor();
    await tab.search(suffix);

    await expect(page.getByTestId(`story-bundle-editor-characters-add-${fits.id}`)).toBeVisible();
    await expect(page.getByTestId(`story-bundle-editor-characters-add-${adult.id}`)).toHaveCount(0);
    await expect(page.getByTestId(`story-bundle-editor-characters-add-${untagged.id}`)).toHaveCount(0);
    await expect(page.getByTestId("story-bundle-editor-characters-hidden")).toBeVisible();
    for (const id of [adult.id, untagged.id]) {
      const response = await page.request.patch(`/api/story-bundles/${bundle.id}`, { data: { characterIds: [id] } });
      expect(response.status()).toBe(409);
      expect(await response.json()).toMatchObject({ code: "content_rating_rejected" });
    }
  });

  test("an import is unrated until the user rates it, and tags its characters with it", async ({ page }, testInfo) => {
    const hero = await newCharacter(page, "Travelling Hero", "sfw");
    const source = await newBundle(page, "sfw", {
      characterIds: [hero.id],
      gameConfig: {
        genre: "Fantasy",
        setting: "A realm",
        tone: "Calm",
        difficulty: "",
        playerGoals: "",
        gmMode: "standalone",
        rating: "sfw",
      },
    });
    const exported = await page.request.get(`/api/story-bundles/${source.id}/export`);
    expect(exported.ok()).toBe(true);
    const file = testInfo.outputPath("separation.storybundle");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(file, await exported.body());

    const panel = new StoryBundlesPanelPage(page);
    const modal = new ImportStoryBundleModalPage(page);
    await new BasePage(page).goto();
    await new HomePage(page).openStoryBundlesPanel();
    await panel.waitFor();
    await panel.importButton.click();
    await modal.waitFor();
    const uploaded = page.waitForResponse((response) => response.url().endsWith("/api/story-bundles/import-archive"));
    await modal.uploadFile(file);
    const imported = (await (await uploaded).json()) as StoryBundle & {
      rating: string | null;
      suggestedRating: string;
    };
    bundles.push(imported.id);
    const importedHero = imported.characterIds[0]!;
    characters.push({ id: importedHero, name: hero.name });

    expect(imported).toMatchObject({ rating: null, suggestedRating: "sfw" });
    expect(await tagOf(page, importedHero)).toBeNull();
    await expect(modal.saveRatingButton).toBeDisabled();
    await modal.rateNsfwButton.click();
    await page.screenshot({ path: test.info().outputPath("import-rating.png") });
    await expect(modal.untaggedCharacters).toContainText(hero.name);
    await modal.saveRatingButton.click();
    await expect(page.getByTestId(`story-bundle-import-rated-${imported.id}`)).toHaveAttribute("data-rating", "nsfw");
    expect(await tagOf(page, importedHero)).toBe("nsfw");
    expect(await tagOf(page, hero.id)).toBe("sfw");
  });

  test("a world with a character of the other tag does not start", async ({ page }) => {
    const hero = await newCharacter(page, "Changed", "sfw");
    const bundle = await newBundle(page, "sfw", { characterIds: [hero.id] });
    const tagged = await page.request.post("/api/characters/content-rating", {
      data: { ids: [hero.id], rating: "nsfw" },
    });
    expect(tagged.ok()).toBe(true);
    const connection = await createTestConnection(page);
    try {
      const editor = await openEditor(page, bundle.name);
      const modal = new StoryBundleStartConnectionsModalPage(page);
      await editor.playButton.click();
      await modal.waitFor();
      await modal.choose(modal.mainSelect, connection.name);
      await expect(page.getByTestId("story-bundle-rating-mismatch")).toContainText(hero.name);
      await expect(modal.confirmButton).toBeDisabled();
    } finally {
      await deleteTestConnection(page, connection);
    }
  });
});

test.describe("Content separation — character tags", () => {
  test("several characters are tagged at once, and NSFW asks first", async ({ page }) => {
    const first = await newCharacter(page, "Bulk One", null);
    const second = await newCharacter(page, "Bulk Two", null);
    const library = new CharacterLibraryPage(page);
    await new BasePage(page).goto();
    await library.open();
    await library.select(suffix, [first.id, second.id]);

    await library.tagNsfwButton.click();
    await library.cancelButton.click();
    expect(await tagOf(page, first.id)).toBeNull();

    await library.tagNsfwButton.click();
    await library.confirmButton.click();
    for (const { id } of [first, second]) {
      await expect(library.badge(id)).toHaveAttribute("data-rating", "nsfw");
      await expect(library.badge(id).locator('[data-rating-icon="nsfw"]')).toBeVisible();
      expect(await tagOf(page, id)).toBe("nsfw");
    }
  });
});

test.describe("Content separation — chats", () => {
  test("a chat is rated once, with characters that fit", async ({ page }) => {
    const student = await newCharacter(page, "Student", "sfw");
    const adult = await newCharacter(page, "Adult", "nsfw");
    const created = await page.request.post("/api/chats", {
      data: { name: `Rated once ${suffix}`, mode: "conversation", characterIds: [student.id], connectionId: null },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const { id } = (await created.json()) as { id: string };
    const rate = (contentRating: string | null) =>
      page.request.patch(`/api/chats/${id}/metadata`, { data: { contentRating } });
    try {
      expect((await rate("nsfw")).status()).toBe(409);
      expect((await rate("sfw")).ok()).toBe(true);
      for (const other of ["nsfw", null]) {
        const refused = await rate(other);
        expect(refused.status()).toBe(409);
        expect(await refused.json()).toMatchObject({
          code: "content_rating_rejected",
          params: { reason: "chat_final" },
        });
      }
      const added = await page.request.patch(`/api/chats/${id}`, { data: { characterIds: [student.id, adult.id] } });
      expect(added.status()).toBe(409);
      expect(await added.json()).toMatchObject({ params: { reason: "character_mismatch", names: adult.name } });
    } finally {
      await page.request.delete(`/api/chats/${id}`);
    }
  });
});

test.describe("Content separation — Professor Mari", () => {
  let connection: TestConnection;

  const clearThreads = async (page: Page) => {
    const threads = (await (await page.request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
      id: string;
    }>;
    for (const { id } of threads) await page.request.delete(`/api/chats/internal/professor-mari/chats/${id}`);
  };

  test.beforeEach(async ({ page }) => {
    await acquireMariThreadLock();
    await clearThreads(page);
    connection = await createTestConnection(page, {
      name: "Mari plan",
      provider: "claude_subscription",
      baseUrl: "",
      model: "claude-sonnet-5-6",
    });
    await page.request.get(`/api/chats/internal/professor-mari?connectionId=${connection.id}`);
  });

  test.afterEach(async ({ page }) => {
    try {
      await clearThreads(page);
      await deleteTestConnection(page, connection);
    } finally {
      releaseMariThreadLock();
    }
  });

  test("she needs a mode first and then keeps it", async ({ page }) => {
    await newCharacter(page, "Hidden", "nsfw");
    const mari = new MariRatingPage(page);
    await new BasePage(page).goto();
    await mari.open();
    await expect(mari.choice).toBeVisible();
    await mari.composer.fill("Hello");
    await expect(mari.sendButton).toBeDisabled();

    await page.screenshot({ path: test.info().outputPath("mari-mode-choice.png") });
    await mari.sfwButton.click();

    await expect(mari.mode).toHaveAttribute("data-rating", "sfw");
    await expect(mari.mode.locator('[data-rating-icon="sfw"]')).toBeVisible();
    await expect(mari.choice).toHaveCount(0);
    await expect(mari.composer).toHaveValue("Hello");
    await expect(mari.hiddenCount).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("mari-mode-set.png") });
    const threads = (await (await page.request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
      metadata: Record<string, unknown>;
    }>;
    expect(threads.map((thread) => thread.metadata.contentRating)).toEqual(["sfw"]);
  });

  test("a message sent while her window still loads goes out afterwards", async ({ page }) => {
    // A closed local port, so nothing reaches a real provider.
    const local = await createTestConnection(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    try {
      await clearThreads(page);
      const query = new URLSearchParams({ contentRating: "sfw", connectionId: local.id });
      const thread = await page.request.post(`/api/chats/internal/professor-mari/restart?${query}`);
      expect(thread.ok(), await thread.text()).toBe(true);
      await page.route(/\/api\/chats\/internal\/professor-mari(\?|$)/, async (route) => {
        await held;
        await route.continue();
      });
      const prompts: unknown[] = [];
      await page.route("**/api/professor-mari/workspace/prompt", async (route) => {
        prompts.push(route.request().postDataJSON());
        await route.abort();
      });
      const mari = new MariRatingPage(page);
      await new BasePage(page).goto();
      await mari.open();
      await mari.composer.fill("Hello");
      await mari.sendButton.click();
      await expect(mari.composer).toHaveValue("Hello");
      expect(prompts).toEqual([]);

      release();

      await expect.poll(() => prompts.length).toBe(1);
      expect(prompts[0]).toMatchObject({ message: "Hello", connectionId: local.id });
    } finally {
      release();
      await deleteTestConnection(page, local);
    }
  });

  test("the server refuses a message in a chat without a mode", async ({ page }) => {
    const [thread] = (await (await page.request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
      id: string;
    }>;
    const response = await page.request.post("/api/professor-mari/workspace/prompt", {
      data: { chatId: thread!.id, message: "Hello", connectionId: connection.id },
    });
    expect(response.status()).toBe(409);
  });
});
