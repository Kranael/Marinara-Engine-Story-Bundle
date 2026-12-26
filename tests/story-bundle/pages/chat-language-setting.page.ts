/** Settings → General → App Behavior: the language all chats are told in. */
import type { Locator, Page } from "@playwright/test";
import { clickTopbarPanel } from "../../../e2e/topbar-navigation.js";

export class ChatLanguageSettingPage {
  readonly page: Page;
  readonly trigger: Locator;
  readonly popup: Locator;
  readonly search: Locator;
  readonly uiLanguage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.trigger = page.locator("#settings-control-chat-language-select");
    this.uiLanguage = page.locator("#settings-control-language-select");
    this.popup = page.getByRole("dialog", { name: "Chat Language", exact: true });
    this.search = this.popup.getByRole("searchbox");
  }

  async open(): Promise<void> {
    await clickTopbarPanel(this.page, "settings");
    await this.page.locator("#settings-topic-application").click();
    await this.trigger.waitFor({ state: "visible" });
  }

  async close(): Promise<void> {
    await clickTopbarPanel(this.page, "settings");
    await this.trigger.waitFor({ state: "hidden" });
  }

  async choose(name: string): Promise<void> {
    await this.trigger.click();
    await this.search.fill(name);
    await this.popup.locator("[data-pick-row]").first().click();
  }
}
