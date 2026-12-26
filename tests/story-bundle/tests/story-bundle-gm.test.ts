/**
 * Story Bundle GM (Game Mode) — Playwright E2E Tests
 *
 * Covers: the GM button and DirectInject bootstrapper in the Gallery and
 * the Editor (story-bundle-gm-direct-inject.ts), driven through the single
 * combined "Start Adventure" wizard (StoryBundleGmStartModal): a Persona
 * step, then — only when the bundle has saved scenarios — a Scenario step.
 * - GM button is visible and enabled in the gallery detail card and the
 *   editor header (no longer "Coming soon")
 * - Clicking GM opens the wizard's Persona step, defaulting to the bundle's
 *   own persona
 * - Canceling the Persona step, or closing the modal (X) from either step,
 *   aborts without creating anything
 * - "Next" advances to the Scenario step (only when scenarios exist); "Back"
 *   returns to Persona without canceling
 * - Confirming creates a game session chat tagged with the story bundle,
 *   using only party members as the chat's characters
 *
 * The default test environment has no configured connection, so the
 * AI-driven world-setup call always fails fast — this mirrors the existing
 * "roleplay button enabled when no connection configured" coverage in
 * story-bundle-play.test.ts. The game session chat itself is still created
 * by the time that failure surfaces, since /game/create needs no connection.
 *
 * Each test imports its own data via importStoryBundleFixture and cleans up.
 */
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { BasePage } from "../pages/base.page.js";
import { HomePage } from "../../pages/home.page.js";
import { StoryBundlesPanelPage } from "../pages/story-bundles-panel.page.js";
import { StoryBundleGalleryPage } from "../pages/story-bundle-gallery.page.js";
import { StoryBundleEditorPage } from "../pages/story-bundle-editor.page.js";
import { StoryBundleGmStartModalPage } from "../pages/story-bundle-gm-start-modal.page.js";
import { importStoryBundleFixture } from "../helpers/story-bundle-fixture.js";
import { StoryBundleAPI } from "../helpers/story-bundle-api.js";
import {
  createCharacter,
  createPersona,
  deleteCharacter,
  deletePersona,
  entitySuffix,
  type EntityRef,
} from "../helpers/story-bundle-entities.js";
import { StoryBundleStartConnectionsModalPage } from "../pages/story-bundle-start-connections-modal.page.js";
import { createTestConnection, deleteTestConnection, type TestConnection } from "../helpers/start-connection.js";

const DATA_DIR = path.resolve(import.meta.dirname, "..", "data");

interface CreatedChat {
  id: string;
  name: string;
  mode: string;
  characterIds: string[];
  personaId: string | null;
  metadata: Record<string, unknown>;
}

/** Open the Story Bundles panel, then the gallery, and return the gallery PO. */
async function openGallery(page: Page): Promise<StoryBundleGalleryPage> {
  const base = new BasePage(page);
  const home = new HomePage(page);
  const panel = new StoryBundlesPanelPage(page);
  const gallery = new StoryBundleGalleryPage(page);

  await base.goto();
  await home.openStoryBundlesPanel();
  await panel.waitFor();
  await gallery.openFromPanel();
  return gallery;
}

/** Navigate to the app, open the panel, and click a bundle row to open its editor. */
async function openEditorForBundle(page: Page, bundleName: string) {
  const base = new BasePage(page);
  const home = new HomePage(page);
  const panel = new StoryBundlesPanelPage(page);

  await base.goto();
  await home.openStoryBundlesPanel();
  await panel.waitFor();
  await panel.clickRow(bundleName);

  const editor = new StoryBundleEditorPage(page);
  await editor.waitFor();
  return editor;
}

/** Find the game-mode chat created from a bundle by name, for assertions and cleanup. */
async function findGameChatByName(page: Page, name: string): Promise<CreatedChat | null> {
  const response = await page.request.get("/api/chats");
  const chats = (await response.json()) as CreatedChat[];
  return chats.find((chat) => chat.name === name && chat.mode === "game") ?? null;
}

let startConnection: TestConnection;

test.beforeEach(async ({ page }) => {
  startConnection = await createTestConnection(page);
});

test.afterEach(async ({ page }) => {
  await deleteTestConnection(page, startConnection);
});

test.describe("Story Bundle GM — Positive", () => {
  test("GM button is visible and enabled in the gallery detail card", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      const gallery = await openGallery(page);
      await gallery.clickCard(bundle.name);

      await expect(gallery.gmButton()).toBeVisible();
      await expect(gallery.gmButton()).toBeEnabled();
    } finally {
      await api.delete(bundle.id);
    }
  });

  test("GM button is visible and enabled in the editor header", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      const editor = await openEditorForBundle(page, bundle.name);

      await expect(editor.gmButton).toBeVisible();
      await expect(editor.gmButton).toBeEnabled();
    } finally {
      await api.delete(bundle.id);
    }
  });

  test("clicking GM opens the wizard's Persona step, defaulting to the bundle's own persona", async ({ page }) => {
    const suffix = entitySuffix(test.info().title);
    const api = new StoryBundleAPI(page);
    const persona = await createPersona(page.request, `GM Picker Persona ${suffix}`);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, { data: { personaIds: [persona.id] } });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();

      await expect(modal.personaOptionLocator(persona.id)).toBeVisible();
      // No saved scenarios — the Persona step's primary button is Start
      // Adventure directly, no "Next" to a second step.
      await expect(modal.wizardNextButton).not.toBeVisible();
      await expect(modal.startAdventureButton).toBeVisible();
    } finally {
      await api.delete(bundle.id);
      await deletePersona(page.request, persona.id);
    }
  });

  test("canceling the Persona step closes the wizard without creating a game", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await modal.cancelOnPersonaStep();

      await expect(modal.modal).toBeHidden();
      expect(await findGameChatByName(page, bundle.name)).toBeNull();
    } finally {
      await api.delete(bundle.id);
    }
  });

  test("Next advances to the Scenario step; Back returns to Persona without canceling", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, {
        data: { scenarios: [{ id: "gm-nav-start", title: "GM Nav Start", openingMessage: "Never used." }] },
      });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await expect(modal.wizardNextButton).toBeVisible();
      await modal.goNext();

      const scenarioCard = modal.scenarioCardLocator("gm-nav-start");
      await expect(scenarioCard).toBeVisible();
      await expect(modal.surpriseMeCard()).toBeVisible();

      await modal.goBack();
      await expect(scenarioCard).not.toBeVisible();
      await expect(modal.wizardNextButton).toBeVisible();

      // Backing out must not have started anything.
      expect(await findGameChatByName(page, bundle.name)).toBeNull();
    } finally {
      await api.delete(bundle.id);
    }
  });

  test("closing the wizard (X) on the Scenario step aborts — no game is created", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, {
        data: { scenarios: [{ id: "gm-close-start", title: "GM Close Start", openingMessage: "Never used." }] },
      });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await modal.goNext();
      await expect(modal.scenarioCardLocator("gm-close-start")).toBeVisible();

      await modal.close();

      await expect(modal.modal).toBeHidden();
      expect(await findGameChatByName(page, bundle.name)).toBeNull();
      await expect(editor.gmButton).toBeVisible();
    } finally {
      await api.delete(bundle.id);
    }
  });

  test("picking a scenario card on the Scenario step commits DirectInject", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    let chatId: string | null = null;
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, {
        data: { scenarios: [{ id: "gm-pick-start", title: "GM Pick Start", openingMessage: "A chosen beginning." }] },
      });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await modal.goNext();
      await modal.scenarioCardLocator("gm-pick-start").click();

      // The AI-driven world-setup call always fails in this connection-less
      // test environment, but the game session chat is already created.
      await expect(page.getByText("Failed to start the game from this story bundle.")).toBeVisible({
        timeout: 10_000,
      });

      const chat = await findGameChatByName(page, bundle.name);
      expect(chat).not.toBeNull();
      chatId = chat!.id;
    } finally {
      if (chatId) await page.request.delete(`/api/chats/${chatId}?force=true`);
      await api.delete(bundle.id);
    }
  });

  test("confirming creates a game session using only party members and tags the story bundle", async ({ page }) => {
    const suffix = entitySuffix(test.info().title);
    const seeded: EntityRef[] = [];
    const api = new StoryBundleAPI(page);
    let chatId: string | null = null;

    const partyMember = await createCharacter(page.request, `GM Party Member ${suffix}`);
    seeded.push(partyMember);
    const npc = await createCharacter(page.request, `GM NPC ${suffix}`);
    seeded.push(npc);
    const persona = await createPersona(page.request, `GM Persona ${suffix}`);

    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, {
        data: {
          characterIds: [partyMember.id, npc.id],
          partyCharacterIds: [partyMember.id],
          personaIds: [persona.id],
        },
      });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await modal.startAdventure();

      // The AI-driven world-setup call always fails in this connection-less
      // test environment, but the game session chat is already created.
      await expect(page.getByText("Failed to start the game from this story bundle.")).toBeVisible({
        timeout: 10_000,
      });

      const chat = await findGameChatByName(page, bundle.name);
      expect(chat).not.toBeNull();
      chatId = chat!.id;

      expect(chat!.characterIds).toEqual([partyMember.id]);
      expect(chat!.characterIds).not.toContain(npc.id);
      expect(chat!.personaId).toBe(persona.id);
      expect(chat!.metadata?.storyBundleId).toBe(bundle.id);
    } finally {
      if (chatId) await page.request.delete(`/api/chats/${chatId}?force=true`);
      await api.delete(bundle.id);
      for (const entity of seeded) await deleteCharacter(page.request, entity.id);
      await deletePersona(page.request, persona.id);
    }
  });

  test("confirming tags NPC-assigned characters as library-linked known NPCs (Option A)", async ({ page }) => {
    const suffix = entitySuffix(test.info().title);
    const seeded: EntityRef[] = [];
    const api = new StoryBundleAPI(page);
    let chatId: string | null = null;

    const partyMember = await createCharacter(page.request, `GM Fidelity Party ${suffix}`);
    seeded.push(partyMember);
    const npc = await createCharacter(page.request, `GM Fidelity NPC ${suffix}`);
    seeded.push(npc);

    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, {
        data: {
          characterIds: [partyMember.id, npc.id],
          partyCharacterIds: [partyMember.id],
        },
      });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await modal.startAdventure();

      // Tagging (which writes gameNpcs) runs before the world-setup AI call
      // that always fails in this connection-less test environment.
      await expect(page.getByText("Failed to start the game from this story bundle.")).toBeVisible({
        timeout: 10_000,
      });

      const chat = await findGameChatByName(page, bundle.name);
      expect(chat).not.toBeNull();
      chatId = chat!.id;

      const gameNpcs = (chat!.metadata?.gameNpcs ?? []) as Array<{
        name: string;
        characterId?: string | null;
        cardSource?: string;
      }>;
      const trackedNpc = gameNpcs.find((candidate) => candidate.name === npc.name);
      expect(trackedNpc).toBeTruthy();
      expect(trackedNpc!.characterId).toBe(npc.id);
      expect(trackedNpc!.cardSource).toBe("library");
      // The party member is never written into gameNpcs — only assigned NPCs are.
      expect(gameNpcs.find((candidate) => candidate.name === partyMember.name)).toBeUndefined();
    } finally {
      if (chatId) await page.request.delete(`/api/chats/${chatId}?force=true`);
      await api.delete(bundle.id);
      for (const entity of seeded) await deleteCharacter(page.request, entity.id);
    }
  });

  test("confirming copies the bundle's excluded asset folders onto the new session chat", async ({ page }) => {
    const api = new StoryBundleAPI(page);
    let chatId: string | null = null;

    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      await page.request.patch(`/api/story-bundles/${bundle.id}`, {
        data: { gameAssetSelection: { excludedFolders: ["music"] } },
      });

      const editor = await openEditorForBundle(page, bundle.name);
      await editor.gmButton.click();
      await new StoryBundleStartConnectionsModalPage(page).start(startConnection.name, "sfw");

      const modal = new StoryBundleGmStartModalPage(page);
      await modal.waitFor();
      await modal.startAdventure();

      await expect(page.getByText("Failed to start the game from this story bundle.")).toBeVisible({
        timeout: 10_000,
      });

      const chat = await findGameChatByName(page, bundle.name);
      expect(chat).not.toBeNull();
      chatId = chat!.id;

      const excludedFolders = (chat!.metadata?.gameAssetSelection as { excludedFolders?: string[] } | undefined)
        ?.excludedFolders;
      expect(excludedFolders).toContain("music");
    } finally {
      if (chatId) await page.request.delete(`/api/chats/${chatId}?force=true`);
      await api.delete(bundle.id);
    }
  });
});

test.describe("Story Bundle GM — Negative", () => {
  test("GM button on a gallery card is enabled even when no connection is configured", async ({ page }) => {
    // Mirrors "roleplay button is enabled when no connection is configured"
    // in story-bundle-play.test.ts — the button itself never depends on a
    // connection existing; only the eventual world-setup call can fail.
    const api = new StoryBundleAPI(page);
    const bundle = await importStoryBundleFixture(page, path.join(DATA_DIR, "empty.json"), test.info().title);

    try {
      const gallery = await openGallery(page);
      await gallery.clickCard(bundle.name);

      await expect(gallery.cardGmButton(bundle.id)).toBeEnabled();
    } finally {
      await api.delete(bundle.id);
    }
  });
});
