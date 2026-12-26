/**
 * Story Bundle content rating — Playwright E2E Tests
 *
 * Covers what the user sees of the rule the server enforces (scripts/regressions/story-bundles/content-rating):
 * - the start dialog offers only connections the rating allows, in both directions
 * - an unrated bundle has to be rated before it starts, and keeps that rating
 * - the chat carries the bundle's rating and connections, and shows its badge
 * - a chat whose connection was changed to a blocked one sends nothing and says why
 * - the gallery filters by rating
 *
 * No test reaches a provider: blocked connections are refused before a request, allowed ones point at a closed port.
 */
import { expect, test, type Page } from "@playwright/test";
import { BasePage } from "../pages/base.page.js";
import { HomePage } from "../../pages/home.page.js";
import { StoryBundlesPanelPage } from "../pages/story-bundles-panel.page.js";
import { StoryBundleEditorPage } from "../pages/story-bundle-editor.page.js";
import { StoryBundleGalleryPage } from "../pages/story-bundle-gallery.page.js";
import { StoryBundleStartConnectionsModalPage } from "../pages/story-bundle-start-connections-modal.page.js";
import { StoryBundleAPI, type StoryBundle } from "../helpers/story-bundle-api.js";
import { createTestConnection, deleteTestConnection, type TestConnection } from "../helpers/start-connection.js";

type Rating = "sfw" | "nsfw";

let local: TestConnection;
let subscription: TestConnection;
let router: TestConnection;
let bundle: StoryBundle | undefined;
let chatId: string | undefined;

test.beforeEach(async ({ page }) => {
  bundle = undefined;
  chatId = undefined;
  local = await createTestConnection(page);
  subscription = await createTestConnection(page, {
    name: "Subscription",
    provider: "claude_subscription",
    baseUrl: "",
    model: "claude-sonnet-5-6",
  });
  router = await createTestConnection(page, {
    name: "Router",
    provider: "nanogpt",
    baseUrl: "https://nano-gpt.com/api/v1",
    apiKey: "e2e-not-a-key",
  });
});

test.afterEach(async ({ page }) => {
  if (chatId) await page.request.delete(`/api/chats/${chatId}`);
  if (bundle) await page.request.delete(`/api/story-bundles/${bundle.id}`);
  for (const connection of [local, subscription, router]) await deleteTestConnection(page, connection);
});

async function createBundle(page: Page, rating: Rating | null, ratingNote = ""): Promise<StoryBundle> {
  const created = await new StoryBundleAPI(page).create({
    name: `Rating ${rating ?? "none"} ${process.pid}-${test.info().workerIndex}-${test.info().testId.slice(-6)}`,
  });
  const response = await page.request.patch(`/api/story-bundles/${created.id}`, { data: { rating, ratingNote } });
  expect(response.ok()).toBe(true);
  return created;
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

test.describe("Story Bundle content rating — starting a world", () => {
  for (const { rating, offered, hidden } of [
    { rating: "nsfw" as const, offered: () => [local, router], hidden: () => [subscription] },
    { rating: "sfw" as const, offered: () => [local, subscription], hidden: () => [router] },
  ]) {
    test(`an ${rating.toUpperCase()} world offers only connections it may use`, async ({ page }) => {
      bundle = await createBundle(page, rating);
      const editor = await openEditor(page, bundle.name);
      const modal = new StoryBundleStartConnectionsModalPage(page);

      await editor.playButton.click();
      await modal.waitFor();

      for (const select of [modal.mainSelect, modal.agentsSelect, modal.fallbackSelect]) {
        await select.click();
        for (const connection of offered()) {
          await expect(modal.options.filter({ hasText: connection.name })).toBeVisible();
        }
        for (const connection of hidden()) {
          await expect(modal.options.filter({ hasText: connection.name })).toHaveCount(0);
        }
        await modal.options.filter({ hasText: local.name }).click();
      }
    });
  }

  test("an unrated bundle must be rated first and keeps the rating", async ({ page }) => {
    bundle = await createBundle(page, null);
    const editor = await openEditor(page, bundle.name);
    const modal = new StoryBundleStartConnectionsModalPage(page);

    await editor.playButton.click();
    await modal.waitFor();
    await expect(modal.confirmButton).toBeDisabled();
    await expect(modal.mainSelect).toHaveCount(0);

    await modal.start(local.name, "nsfw");

    const saved = (await (await page.request.get(`/api/story-bundles/${bundle.id}`)).json()) as { rating: string };
    expect(saved.rating).toBe("nsfw");
    await expect(page.getByTestId("story-bundle-rp-start-modal")).toBeVisible();
  });

  test("cancelling the dialog starts nothing", async ({ page }) => {
    bundle = await createBundle(page, "sfw");
    const editor = await openEditor(page, bundle.name);
    const modal = new StoryBundleStartConnectionsModalPage(page);

    await editor.playButton.click();
    await modal.waitFor();
    await modal.cancelButton.click();

    await expect(modal.modal).toHaveCount(0);
    await expect(page.getByTestId("story-bundle-rp-start-modal")).toHaveCount(0);
    await expect(editor.editor).toBeVisible();
  });

  test("the chat is created with the rating, the note and all three connections", async ({ page }) => {
    bundle = await createBundle(page, "nsfw", "Alle Figuren sind über 30.");
    const editor = await openEditor(page, bundle.name);
    const modal = new StoryBundleStartConnectionsModalPage(page);

    await editor.playButton.click();
    await modal.waitFor();
    await modal.choose(modal.mainSelect, local.name);
    await modal.choose(modal.agentsSelect, router.name);
    await modal.choose(modal.fallbackSelect, router.name);
    await modal.confirmButton.click();

    const created = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/chats",
    );
    await page.getByTestId("story-bundle-rp-wizard-confirm").click();
    const chat = (await (await created).json()) as {
      id: string;
      connectionId: string;
      metadata: Record<string, unknown>;
    };
    chatId = chat.id;

    expect(chat.connectionId).toBe(local.id);
    expect(chat.metadata).toMatchObject({
      contentRating: "nsfw",
      ratingAgentConnectionId: router.id,
      ratingFallbackConnectionId: router.id,
      contentRatingNote: "Alle Figuren sind über 30.",
    });
  });
});

test.describe("Story Bundle content rating — a running chat", () => {
  async function createRatedChat(
    page: Page,
    rating: Rating,
    connectionId: string,
    agentConnectionId: string | null = null,
  ): Promise<string> {
    const response = await page.request.post("/api/chats", {
      data: {
        name: `Rated chat ${test.info().testId.slice(-6)}`,
        mode: "roleplay",
        characterIds: [],
        connectionId,
        ratingPolicy: { rating, agentConnectionId, fallbackConnectionId: null },
      },
    });
    expect(response.ok()).toBe(true);
    return ((await response.json()) as { id: string }).id;
  }

  test("a blocked connection is refused before the message is saved", async ({ page }) => {
    chatId = await createRatedChat(page, "nsfw", subscription.id);

    const response = await page.request.post("/api/generate", { data: { chatId, userMessage: "Hallo" } });

    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "content_rating_connection_blocked",
      params: { connection: subscription.name, conflict: "nsfw_subscription" },
    });
    const messages = (await (await page.request.get(`/api/chats/${chatId}/messages`)).json()) as unknown[];
    expect(messages).toHaveLength(0);
  });

  test("agents on the chosen connection raise no warning about a default connection", async ({ page }) => {
    const created = await page.request.post("/api/agents", {
      data: {
        type: `rating-agent-${test.info().testId}-${process.pid}`,
        name: "Rating agent",
        phase: "pre_generation",
      },
    });
    expect(created.ok()).toBe(true);
    const agent = (await created.json()) as { id: string; type: string };

    try {
      chatId = await createRatedChat(page, "sfw", local.id, local.id);
      const activated = await page.request.patch(`/api/chats/${chatId}/metadata`, {
        data: { enableAgents: true, activeAgentIds: [agent.type] },
      });
      expect(activated.ok()).toBe(true);

      const response = await page.request.post("/api/generate", { data: { chatId, userMessage: "Hallo" } });

      const events = await response.text();
      expect(events).toContain("agent_start");
      expect(events).not.toContain("default_agent_connection_active");
    } finally {
      await page.request.delete(`/api/agents/${agent.id}`);
    }
  });

  test("Peek Prompt starts with the content frame", async ({ page }) => {
    chatId = await createRatedChat(page, "sfw", local.id);

    const response = await page.request.post(`/api/chats/${chatId}/peek-prompt`, { data: { current: true } });

    expect(response.ok()).toBe(true);
    const { messages } = (await response.json()) as { messages: Array<{ role: string; content: string }> };
    expect(messages[0]?.role).toBe("system");
    expect(messages[0]?.content).toContain("[Inhaltsrahmen dieser Welt: SFW]");
    expect(messages.filter((message) => message.content.includes("[Inhaltsrahmen dieser Welt"))).toHaveLength(1);
  });
});

test.describe("Story Bundle content rating — gallery", () => {
  test("the filter shows only worlds with the chosen rating", async ({ page }) => {
    bundle = await createBundle(page, "nsfw");
    const gallery = new StoryBundleGalleryPage(page);
    const badge = page.getByTestId(`story-bundle-gallery-rating-${bundle.id}`);

    await new BasePage(page).goto();
    await new HomePage(page).openStoryBundlesPanel();
    await new StoryBundlesPanelPage(page).waitFor();
    await gallery.openFromPanel();

    await expect(badge).toHaveAttribute("data-rating", "nsfw");
    await page.getByTestId("story-bundle-gallery-rating-filter-sfw").click();
    await expect(badge).toHaveCount(0);
    await page.getByTestId("story-bundle-gallery-rating-filter-nsfw").click();
    await expect(badge).toBeVisible();
  });
});
