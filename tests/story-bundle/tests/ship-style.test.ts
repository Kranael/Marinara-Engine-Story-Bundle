/**
 * The Ship style — Playwright E2E Tests
 *
 * - a new installation starts on deck, and another style takes the deck and the rooms away
 * - day is the light color scheme, evening and night are dark, all are readable, and the choice survives a reload
 * - the last story hangs on deck once and carries on from there; without one the deck welcomes the user
 * - the sailor opens the assistant
 * - each side panel with a room shows it, and Settings has none
 * - everything on deck stays inside the window
 */
import { expect, test, type Page } from "@playwright/test";
import { entitySuffix } from "../helpers/story-bundle-entities.js";
import { BasePage } from "../pages/base.page.js";
import { ShipPage } from "../pages/ship.page.js";
import { StoryBundleHomePage } from "../pages/story-bundle-home.page.js";

const ROOMS = ["characters", "personas", "lorebooks", "presets", "connections", "agents", "story-bundles"];

async function openDeck(page: Page): Promise<ShipPage> {
  await new BasePage(page).goto();
  await new StoryBundleHomePage(page).waitFor();
  const ship = new ShipPage(page);
  await expect(ship.deck).toBeVisible();
  return ship;
}

/** The test server is shared, so an empty deck needs a feed of its own. */
async function withoutChats(page: Page): Promise<void> {
  await page.route("**/api/chats/home-feed", async (route) => {
    const feed = (await (await route.fetch()).json()) as Record<string, unknown>;
    await route.fulfill({ json: { ...feed, recentChats: [] } });
  });
}

test.describe("Ship style", () => {
  test("the app starts on deck, and another style has no deck", async ({ page }) => {
    const ship = await openDeck(page);
    await expect(page.locator("html")).toHaveAttribute("data-visual-theme", "ship");
    await expect.poll(() => ship.colors(ship.deck.locator("canvas"))).toBeGreaterThan(60);

    await ship.chooseStyle("clean");
    await expect(ship.deck).toHaveCount(0);
    await expect(ship.daytime("day")).toHaveCount(0);
    await ship.chooseStyle("ship");
    await expect(ship.deck).toBeVisible();
  });

  test("day is light, evening and night are dark, and all are readable", async ({ page }) => {
    await withoutChats(page);
    const ship = await openDeck(page);
    for (const [time, scheme] of [
      ["day", "light"],
      ["evening", "dark"],
      ["night", "dark"],
    ] as const) {
      await ship.daytime(time).click();
      await expect(ship.daytime(time)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
      await expect.poll(() => ship.weakestContrast(), { message: time }).toBeGreaterThanOrEqual(4.5);
    }
    await page.reload();
    await expect(ship.daytime("night")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveAttribute("data-ship-dusk", "night");
  });

  test("the last story hangs on deck once and carries on from there", async ({ page }, testInfo) => {
    const name = `Voyage ${entitySuffix(testInfo.title)}`;
    const created = await page.request.post("/api/chats", {
      data: { name, mode: "roleplay", characterIds: [], connectionId: null },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const chat = (await created.json()) as { id: string };
    try {
      // Other tests play on the same server at the same time: only this chat counts here.
      await page.route("**/api/chats/home-feed", async (route) => {
        const feed = (await (await route.fetch()).json()) as { recentChats: { chat: { id: string } }[] };
        await route.fulfill({
          json: { ...feed, recentChats: feed.recentChats.filter((item) => item.chat.id === chat.id) },
        });
      });
      await page.request.post(`/api/chats/${chat.id}/messages`, {
        data: { role: "assistant", content: "The anchor is up." },
      });
      const ship = await openDeck(page);
      await expect(ship.deck).toHaveAttribute("data-under-way", "true");
      await expect(ship.poster).toContainText(name);
      await expect(ship.poster).toContainText("The anchor is up.");
      const onwards = new StoryBundleHomePage(page).continueChat(chat.id);
      await expect(onwards).toHaveCount(1);
      await onwards.click();
      await expect(page.locator(".rpg-chat-area")).toContainText("The anchor is up.");
    } finally {
      await page.request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });

  test("without a story the deck welcomes the user, and the sailor opens the assistant", async ({ page }) => {
    await withoutChats(page);
    const ship = await openDeck(page);
    await expect(ship.poster).toContainText("Welcome aboard, Captain");
    await expect(ship.deck).not.toHaveAttribute("data-under-way");
    await expect(ship.mate).toHaveAccessibleName("Talk to Mira");
    await ship.mate.click();
    await expect(page.getByText("What should we work on?")).toBeVisible();
  });

  test("each side panel starts with its room", async ({ page, isMobile }) => {
    test.skip(isMobile, "On a phone the panels sit in a menu; the room is the same component.");
    const ship = await openDeck(page);
    for (const panel of ROOMS) {
      await ship.openPanel(panel);
      await expect(ship.room(panel)).toBeVisible();
      await expect.poll(() => ship.colors(ship.room(panel)), { message: panel }).toBeGreaterThan(20);
    }
    await ship.openPanel("settings");
    for (const panel of ROOMS) await expect(ship.room(panel)).toHaveCount(0);
  });

  test("everything on deck stays inside the window", async ({ page, isMobile }) => {
    const ship = await openDeck(page);
    for (const width of isMobile ? [320, 390] : [1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 844 });
      for (const part of [ship.poster, ship.mate])
        await expect
          .poll(async () => {
            const box = await part.boundingBox();
            return box !== null && box.x >= 0 && box.x + box.width <= width;
          })
          .toBe(true);
      const [poster, mate] = [await ship.poster.boundingBox(), await ship.mate.boundingBox()];
      const apart = poster!.x + poster!.width <= mate!.x || poster!.y >= mate!.y + mate!.height;
      expect(apart, `poster and sailor at ${width}`).toBe(true);
    }
  });
});
