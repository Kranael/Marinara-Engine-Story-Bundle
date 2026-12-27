/**
 * The Ship style: the deck above the shelf of worlds and the rooms above the side panels.
 *
 * Data attributes / test IDs:
 *   ship-deck ([data-under-way] while there is a chat to continue), ship-poster, ship-mate
 *   ship-daytime-{day|evening|night}, ship-room-{panel}
 */
import type { Locator, Page } from "@playwright/test";

type Daytime = "day" | "evening" | "night";

export class ShipPage {
  readonly deck: Locator;
  readonly poster: Locator;
  readonly mate: Locator;

  constructor(private readonly page: Page) {
    this.deck = page.getByTestId("ship-deck");
    this.poster = page.getByTestId("ship-poster");
    this.mate = page.getByTestId("ship-mate");
  }

  daytime(value: Daytime): Locator {
    return this.page.getByTestId(`ship-daytime-${value}`);
  }

  room(panel: string): Locator {
    return this.page.getByTestId(`ship-room-${panel}`);
  }

  async openPanel(panel: string): Promise<void> {
    await this.page.locator(`[data-tour="panel-${panel}"]`).click();
  }

  async chooseStyle(style: "ship" | "clean"): Promise<void> {
    await this.page.evaluate(async (value) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setVisualTheme(value);
    }, style);
  }

  /** How many colors a drawn picture has: one flat color means that nothing was drawn. */
  colors(canvas: Locator): Promise<number> {
    return canvas.evaluate((element) => {
      const { width, height } = element as HTMLCanvasElement;
      const data = (element as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height).data;
      const found = new Set<number>();
      for (let index = 0; index < data.length; index += 4)
        found.add((data[index]! << 16) | (data[index + 1]! << 8) | data[index + 2]!);
      return found.size;
    });
  }

  /** The weakest contrast among the texts of the poster and the page, as WCAG counts it. */
  weakestContrast(): Promise<number> {
    return this.page.evaluate(() => {
      const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const light = (...colors: string[]) => {
        context.clearRect(0, 0, 1, 1);
        for (const color of colors) {
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const page = getComputedStyle(document.documentElement).getPropertyValue("--background");
      const results = [...document.querySelectorAll<HTMLElement>(".ship-poster h2, .ship-poster p, .ship-go")].map(
        (element) => {
          const ground = getComputedStyle(element.closest<HTMLElement>(".ship-go, .ship-poster")!).backgroundColor;
          const [a, b] = [light(page, ground), light(page, ground, getComputedStyle(element).color)];
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        },
      );
      return Math.min(...results);
    });
  }
}
