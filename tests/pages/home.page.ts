/**
 * Home Page Object — top bar navigation and main content area.
 */
import { type Locator, type Page } from "@playwright/test";
import { clickTopbarPanel } from "../../e2e/topbar-navigation.js";

export class HomePage {
  readonly page: Page;
  readonly storyBundlesButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.storyBundlesButton = page.locator('[data-tour="panel-story-bundles"]');
  }

  /** Open the Story Bundles panel — direct top bar button on desktop, More menu on phone. */
  async openStoryBundlesPanel(): Promise<void> {
    await clickTopbarPanel(this.page, "story-bundles");
  }
}
