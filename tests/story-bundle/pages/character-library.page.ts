/**
 * Character library panel: selecting characters and tagging them SFW or NSFW.
 *
 * Data test IDs:
 *   characters-bulk-rating-sfw / characters-bulk-rating-nsfw
 *   character-rating-confirm (app dialog)
 *   character-rating-{id}
 */
import type { Locator, Page } from "@playwright/test";
import { chooseMoreAction } from "../../../e2e/library-toolbar.js";
import { clickTopbarPanel } from "../../../e2e/topbar-navigation.js";

export class CharacterLibraryPage {
  readonly page: Page;
  readonly searchInput: Locator;
  readonly tagSfwButton: Locator;
  readonly tagNsfwButton: Locator;
  readonly confirmDialog: Locator;
  readonly confirmButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.searchInput = page.getByPlaceholder("Search characters/tags", { exact: true });
    this.tagSfwButton = page.getByTestId("characters-bulk-rating-sfw");
    this.tagNsfwButton = page.getByTestId("characters-bulk-rating-nsfw");
    this.confirmDialog = page.getByTestId("character-rating-confirm");
    this.confirmButton = this.confirmDialog.getByTestId("app-dialog-confirm-button");
    this.cancelButton = this.confirmDialog.getByTestId("app-dialog-cancel-button");
  }

  async open(): Promise<void> {
    await clickTopbarPanel(this.page, "characters");
    await this.searchInput.waitFor({ state: "visible" });
  }

  /** Select every character a search finds. */
  async select(query: string, ids: string[]): Promise<void> {
    await this.searchInput.fill(query);
    await chooseMoreAction(this.page, "Select characters");
    for (const id of ids) {
      await this.page
        .locator(`[data-character-id="${id}"]`)
        .getByRole("button", { name: "Select character", exact: true })
        .click();
    }
  }

  badge(id: string): Locator {
    return this.page.getByTestId(`character-rating-${id}`);
  }
}
