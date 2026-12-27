/**
 * The assistant's mode above her composer.
 *
 * Data test IDs:
 *   mari-rating-choice, mari-rating-sfw / mari-rating-nsfw
 *   mari-rating-mode, mari-rating-hidden, mari-rating-conflict
 */
import type { Locator, Page } from "@playwright/test";
import { ASSISTANT_NAME } from "../../../packages/shared/src/constants/app-name.js";
import { pressGlobalSearchShortcut } from "../../../e2e/topbar-navigation.js";

export class MariRatingPage {
  readonly page: Page;
  readonly pane: Locator;
  readonly composer: Locator;
  readonly sendButton: Locator;
  readonly choice: Locator;
  readonly sfwButton: Locator;
  readonly nsfwButton: Locator;
  readonly mode: Locator;
  readonly hiddenCount: Locator;
  readonly conflict: Locator;

  constructor(page: Page) {
    this.page = page;
    this.pane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    this.composer = this.pane.locator("textarea.mari-workspace-composer__input");
    this.sendButton = this.pane.getByRole("button", { name: `Send to ${ASSISTANT_NAME}` });
    this.choice = this.pane.getByTestId("mari-rating-choice");
    this.sfwButton = this.pane.getByTestId("mari-rating-sfw");
    this.nsfwButton = this.pane.getByTestId("mari-rating-nsfw");
    this.mode = this.pane.getByTestId("mari-rating-mode");
    this.hiddenCount = this.pane.getByTestId("mari-rating-hidden");
    this.conflict = this.pane.getByTestId("mari-rating-conflict");
  }

  async open(): Promise<void> {
    // The shelf of worlds has no button for her; the shortcut works on every page.
    await this.page.locator('[data-component="TopBar"]').waitFor({ state: "visible" });
    await pressGlobalSearchShortcut(this.page, "mari");
    await this.composer.waitFor({ state: "visible" });
  }
}
