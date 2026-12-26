/**
 * The connections dialog in front of every Story Bundle start.
 *
 * Data test IDs:
 *   story-bundle-start-connections-modal
 *   story-bundle-start-rating-sfw / story-bundle-start-rating-nsfw
 *   rating-connection-main / rating-connection-agents / rating-connection-fallback
 *   story-bundle-start-connections-confirm / story-bundle-start-connections-cancel
 */
import type { Locator, Page } from "@playwright/test";

export class StoryBundleStartConnectionsModalPage {
  readonly page: Page;
  readonly modal: Locator;
  readonly rateSfwButton: Locator;
  readonly rateNsfwButton: Locator;
  readonly mainSelect: Locator;
  readonly agentsSelect: Locator;
  readonly fallbackSelect: Locator;
  readonly options: Locator;
  readonly defaultBlockedNotice: Locator;
  readonly noneAllowedNotice: Locator;
  readonly confirmButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.modal = page.getByTestId("story-bundle-start-connections-modal");
    this.rateSfwButton = page.getByTestId("story-bundle-start-rating-sfw");
    this.rateNsfwButton = page.getByTestId("story-bundle-start-rating-nsfw");
    this.mainSelect = page.getByTestId("rating-connection-main");
    this.agentsSelect = page.getByTestId("rating-connection-agents");
    this.fallbackSelect = page.getByTestId("rating-connection-fallback");
    this.options = page.getByRole("option");
    this.defaultBlockedNotice = page.getByTestId("story-bundle-start-default-blocked");
    this.noneAllowedNotice = page.getByTestId("story-bundle-start-none-allowed");
    this.confirmButton = page.getByTestId("story-bundle-start-connections-confirm");
    this.cancelButton = page.getByTestId("story-bundle-start-connections-cancel");
  }

  async waitFor(): Promise<void> {
    await this.modal.waitFor({ state: "visible" });
  }

  /** Pick a connection by name in one of the three selects. */
  async choose(select: Locator, connectionName: string): Promise<void> {
    await select.click();
    await this.options.filter({ hasText: connectionName }).first().click();
  }

  /** Rate the bundle when it has no rating, pick the main model and go on to the start wizard. */
  async start(connectionName: string, rateAs: "sfw" | "nsfw" | null = null): Promise<void> {
    await this.waitFor();
    if (rateAs === "sfw") await this.rateSfwButton.click();
    if (rateAs === "nsfw") await this.rateNsfwButton.click();
    await this.choose(this.mainSelect, connectionName);
    await this.confirmButton.click();
    await this.modal.waitFor({ state: "hidden" });
  }
}
