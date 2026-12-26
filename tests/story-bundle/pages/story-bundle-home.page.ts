/**
 * Home as the shelf of worlds.
 *
 * Data attributes / test IDs:
 *   [data-component="StoryBundleHome"], home-view-worlds / home-view-widgets
 *   home-continue, home-continue-{chatId}
 *   home-worlds-search, home-worlds-sort, home-worlds-rating-{all|sfw|nsfw}, home-worlds-create
 *   [data-story-bundle-card="{id}"], story-bundle-card-played-{id}
 *   home-world-page, home-world-back, home-world-continue, home-world-scene-{id}, home-world-chat-{id},
 *   home-world-description, home-world-{play|mode-conversation|mode-game|edit|export|delete}-{id}
 */
import type { Locator, Page } from "@playwright/test";

export class StoryBundleHomePage {
  readonly page: Page;
  readonly root: Locator;
  readonly widgetPage: Locator;
  readonly worldsButton: Locator;
  readonly widgetsButton: Locator;
  readonly searchField: Locator;
  readonly sortSelect: Locator;
  readonly createButton: Locator;
  readonly cards: Locator;
  readonly world: Locator;
  readonly worldBack: Locator;
  readonly worldContinue: Locator;
  readonly worldDescription: Locator;
  readonly addressRow: Locator;
  /** The bookmarks: a row on desktop, a button that opens them as a list on a phone. */
  readonly bookmarks: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator('[data-component="StoryBundleHome"]');
    this.widgetPage = page.locator('[data-component="HomeBrowserHub.HomePage"]');
    this.worldsButton = page.getByTestId("home-view-worlds");
    this.widgetsButton = page.getByTestId("home-view-widgets");
    this.searchField = page.getByTestId("home-worlds-search");
    this.sortSelect = page.getByTestId("home-worlds-sort");
    this.createButton = page.getByTestId("home-worlds-create");
    this.cards = this.root.locator("[data-story-bundle-card]");
    this.world = page.getByTestId("home-world-page");
    this.worldBack = page.getByTestId("home-world-back");
    this.worldContinue = page.getByTestId("home-world-continue");
    this.worldDescription = page.getByTestId("home-world-description");
    this.addressRow = page.locator('[data-component="HomeBrowserHub.AddressRow"]');
    this.bookmarks = page
      .getByRole("navigation", { name: "Home bookmarks" })
      .or(page.locator('[data-component="HomeBrowserHub.MobileBookmarksTrigger"]'));
  }

  card(id: string): Locator {
    return this.root.locator(`[data-story-bundle-card="${id}"]`);
  }

  lastPlayed(id: string): Locator {
    return this.page.getByTestId(`story-bundle-card-played-${id}`);
  }

  ratingFilter(value: "all" | "sfw" | "nsfw"): Locator {
    return this.page.getByTestId(`home-worlds-rating-${value}`);
  }

  continueChat(id: string): Locator {
    return this.page.getByTestId(`home-continue-${id}`);
  }

  scene(id: string): Locator {
    return this.page.getByTestId(`home-world-scene-${id}`);
  }

  /** The picture on a card. */
  artwork(id: string): Locator {
    return this.card(id).locator("[data-story-bundle-card-artwork] img");
  }

  badge(id: string): Locator {
    return this.page.getByTestId(`story-bundle-card-rating-${id}`);
  }

  /** A start button on a card. */
  cardStart(id: string, mode: "play" | "mode-conversation" | "mode-game"): Locator {
    return this.page.getByTestId(`story-bundle-card-${mode}-${id}`);
  }

  /** A button on the page of a world. */
  worldAction(id: string, action: "play" | "mode-conversation" | "mode-game" | "edit" | "export" | "delete"): Locator {
    return this.page.getByTestId(`home-world-${action}-${id}`);
  }

  async openWorld(id: string): Promise<void> {
    await this.card(id).click();
    await this.world.waitFor({ state: "visible" });
  }

  async waitFor(): Promise<void> {
    await this.root.waitFor({ state: "visible", timeout: 30_000 });
  }

  /** The bundle ids in the order they are shown. */
  async order(): Promise<string[]> {
    return this.cards.evaluateAll((cards) => cards.map((card) => card.getAttribute("data-story-bundle-card") ?? ""));
  }
}
