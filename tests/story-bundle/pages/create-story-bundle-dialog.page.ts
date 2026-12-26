/**
 * Create Story Bundle Dialog Page Object.
 *
 * Data test IDs:
 *   story-bundle-create-dialog
 *   story-bundle-create-dialog-close-button
 *   story-bundle-create-name
 *   story-bundle-create-rating-sfw / story-bundle-create-rating-nsfw
 *   story-bundle-create-confirm
 *   story-bundle-create-cancel
 */
import { type Locator, type Page } from "@playwright/test";

export class CreateStoryBundleDialogPage {
  readonly page: Page;
  readonly dialog: Locator;
  readonly nameInput: Locator;
  readonly rateSfwButton: Locator;
  readonly rateNsfwButton: Locator;
  readonly confirmButton: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.dialog = page.getByTestId("story-bundle-create-dialog");
    this.nameInput = page.getByTestId("story-bundle-create-name");
    this.rateSfwButton = page.getByTestId("story-bundle-create-rating-sfw");
    this.rateNsfwButton = page.getByTestId("story-bundle-create-rating-nsfw");
    this.confirmButton = page.getByTestId("story-bundle-create-confirm");
    this.cancelButton = page.getByTestId("story-bundle-create-cancel");
  }

  // ── Actions ───────────────────────────────────────────────

  /** Wait for the dialog to appear. */
  async waitFor(): Promise<void> {
    await this.dialog.waitFor({ state: "visible", timeout: 10_000 });
  }

  /** Wait for the dialog to close. */
  async waitForClosed(): Promise<void> {
    await this.dialog.waitFor({ state: "hidden", timeout: 5_000 });
  }

  /** Fill the name, choose the rating and confirm to create the bundle. */
  async create(name: string, rating: "sfw" | "nsfw" = "sfw"): Promise<void> {
    await this.waitFor();
    await this.nameInput.fill(name);
    await (rating === "sfw" ? this.rateSfwButton : this.rateNsfwButton).click();
    await this.confirmButton.click();
    await this.waitForClosed();
  }
}
