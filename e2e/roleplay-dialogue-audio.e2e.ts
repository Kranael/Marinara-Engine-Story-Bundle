import { expect, test } from "@playwright/test";
import { ttsConfigSchema } from "@marinara-engine/shared";
import { createChat, openChat } from "./chat-fixture.js";

function silentWave() {
  const dataBytes = 32000;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataBytes, 40);
  return wav;
}

for (const [mode, extractor] of [
  ["merged", false],
  ["merged", true],
  ["individual", false],
] as const) {
  test(`Roleplay dialogue plays independently (${mode}${extractor ? " with speaker extractor" : ""})`, async ({
    page,
    request,
  }) => {
    const characterIds: string[] = [];
    let chatId: string | undefined;
    let personaId: string | undefined;
    let releaseFirst = () => {};
    let releaseSecond = () => {};
    const first = new Promise<void>((resolve) => (releaseFirst = resolve));
    const second = new Promise<void>((resolve) => (releaseSecond = resolve));
    try {
      for (const [name, portrait] of [
        [
          "Lina",
          "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGNwsFpEEmIY1TCqYfhqAACafhwQg3H5YgAAAABJRU5ErkJggg==",
        ],
        [
          "Mira",
          "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGOYGyRIEmIY1TCqYfhqAACmCAAQ+/Ng3wAAAABJRU5ErkJggg==",
        ],
      ] as const) {
        const created = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
        expect(created.ok(), await created.text()).toBe(true);
        const { id } = (await created.json()) as { id: string };
        characterIds.push(id);
        const uploaded = await request.post(`/api/characters/${id}/avatar`, {
          data: { avatar: portrait, filename: "portrait.png" },
        });
        expect(uploaded.ok(), await uploaded.text()).toBe(true);
      }
      const player = await request.post("/api/characters/personas", {
        data: { name: "Kranael", dialogueColor: "#7bc5ff" },
      });
      expect(player.ok()).toBe(true);
      personaId = ((await player.json()) as { id: string }).id;
      const chat = await createChat(request, {
        name: "Dialogue audio",
        mode: "roleplay",
        characterIds,
        personaId,
        metadata: { groupChatMode: mode },
      });
      chatId = chat.id;
      const addMessage = async (data: Record<string, unknown>) => {
        const created = await request.post(`/api/chats/${chat.id}/messages`, { data });
        expect(created.ok(), await created.text()).toBe(true);
        return (await created.json()) as { id: string };
      };
      const history = await addMessage({
        role: "assistant",
        characterId: characterIds[0],
        content: '"Ein alter Satz."',
      });
      await addMessage({ role: "user", content: '"Text der Spielerfigur."' });
      const reply = await addMessage({
        role: "assistant",
        characterId: characterIds[0],
        content:
          'Die «Eisprinzessin» Lina öffnet die Tür. <speaker="Lina">"Komm kurz rein."</speaker> **Mira nickt.** ' +
          (mode === "individual"
            ? '<speaker="Mira">«Я рядом.» [Ich bin hier.]</speaker>'
            : '<speaker="Mira">«Я рядом.»</speaker> [Ich bin hier.]') +
          ' Die Tür fällt leise zu. <speaker="Kranael">"Das mache ich selbst."</speaker> <speaker="NPC">"Nicht mein Problem."</speaker>',
      });
      const expected = [
        { text: "Komm kurz rein.", speaker: "Lina", ...(extractor ? { tone: "quiet" } : {}) },
        { text: "Я рядом.", speaker: "Mira", ...(extractor ? { tone: "tender" } : {}) },
      ];
      const spoken: { text: string; speaker: string; tone?: string }[] = [];
      const spokenVoices: string[] = [];
      let extractionCalls = 0;
      await page.route("**/api/tts/roleplay-speaker-extractor", (route) => {
        extractionCalls++;
        return route.fulfill({
          json: {
            segments: [
              { kind: "narration", text: "Lina öffnet die Tür." },
              ...expected.map((line) => ({ kind: "dialogue", ...line })),
              { kind: "dialogue", speaker: "Kranael", text: "Das mache ich selbst." },
              { kind: "dialogue", speaker: "NPC", text: "Nicht mein Problem." },
            ],
          },
        });
      });
      await page.route("**/api/tts/config", (route) =>
        route.fulfill({
          json: ttsConfigSchema.parse({
            enabled: true,
            autoplayRP: false,
            dialogueOnly: false,
            voice: "test-fallback",
            voiceMode: "per-character",
            assignedVoicesOnly: true,
            voiceAssignments: characterIds.map((id, index) => ({
              characterId: id,
              characterName: index === 0 ? "Lina" : "Mira",
              voice: index === 0 ? "test-lina" : "test-mira",
            })),
            roleplaySpeakerExtractorEnabled: extractor,
          }),
        }),
      );
      await page.route("**/api/tts/speak", async (route) => {
        const { text, speaker, tone, voice } = route.request().postDataJSON();
        spokenVoices.push(voice);
        spoken.push({ text, speaker, ...(tone ? { tone } : {}) });
        await (text === "Komm kurz rein." ? first : second);
        await route.fulfill({ contentType: "audio/wav", body: silentWave() });
      });
      await page.addInitScript(() => {
        let plays = 0;
        Object.defineProperty(window, "dialogueTestPlays", { get: () => plays });
        const nativePlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function () {
          if (this.src.startsWith("blob:")) plays++;
          return nativePlay.call(this);
        };
      });
      const played = () => page.evaluate(() => Reflect.get(window, "dialogueTestPlays") as number);
      await openChat(page, chat.id);
      const row = page.locator(`[data-message-id="${reply.id}"]`);
      const german = row.locator("[data-roleplay-dialogue]").filter({ hasText: "Komm kurz rein." });
      const russian = row.locator("[data-roleplay-dialogue]").filter({ hasText: "Я рядом." });
      const gloss = russian.locator("[data-roleplay-dialogue-gloss]");
      await expect(gloss).toHaveText("[Ich bin hier.]");
      await expect(row.getByText("[Ich bin hier.]", { exact: true })).toHaveCount(1);
      await expect(german.locator("[data-roleplay-dialogue-gloss]")).toHaveCount(0);
      expect(await gloss.evaluate((node) => node.previousElementSibling?.textContent)).toContain("Я рядом.");
      await expect(gloss).toHaveCSS("color", "rgb(123, 197, 255)");
      expect(await gloss.evaluate((node) => getComputedStyle(node.previousElementSibling!).color)).not.toBe(
        "rgb(123, 197, 255)",
      );
      for (const text of ["Das mache ich selbst.", "Nicht mein Problem."]) {
        const mutedSpeaker = row.locator("[data-roleplay-dialogue]").filter({ hasText: text });
        await expect(mutedSpeaker).toBeVisible();
        await expect(mutedSpeaker.getByRole("button")).toHaveCount(0);
      }
      const historyLine = page.locator(`[data-message-id="${history.id}"] [data-roleplay-dialogue]`);
      await expect(german.getByRole("img", { name: "Lina", exact: true })).toBeVisible();
      await expect(russian.getByRole("img", { name: "Mira", exact: true })).toBeVisible();
      await expect(german.locator("img")).toHaveJSProperty("naturalWidth", 16);
      await expect(russian.locator("img")).toHaveJSProperty("naturalWidth", 16);
      const rootFontSize = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      const portraitSize = rootFontSize * (mode === "individual" ? 2.8125 : 2.34375);
      for (const quote of [german, russian]) {
        const box = await quote.locator("img").boundingBox();
        expect(box?.width).toBeCloseTo(portraitSize, 1);
        expect(box?.height).toBeCloseTo(portraitSize, 1);
      }
      expect(await german.locator("img").getAttribute("src")).not.toBe(
        await russian.locator("img").getAttribute("src"),
      );
      await expect(row).toContainText("Lina öffnet die Tür.");
      await expect(row.locator("[data-roleplay-dialogue]")).toHaveCount(4);
      await expect(row.locator("strong").filter({ hasText: "Mira nickt." })).toBeVisible();
      if (mode === "individual") {
        const turns = row.locator("[data-roleplay-turn]");
        await expect(turns).toHaveCount(7);
        expect(
          await turns.evaluateAll((elements) => elements.map((element) => element.getAttribute("data-roleplay-turn"))),
        ).toEqual(["narration", "dialogue", "narration", "dialogue", "narration", "dialogue", "dialogue"]);
        await expect(turns.nth(0)).toContainText("Eisprinzessin");
        await expect(turns.nth(2)).toContainText("Mira nickt.");
        await expect(turns.nth(4)).toContainText("Die Tür fällt leise zu.");
        await expect(turns.nth(0).getByText("Narrator", { exact: true })).toBeVisible();
        await expect(german.getByText("Lina", { exact: true })).toBeVisible();
        await expect(russian.getByText("Mira", { exact: true })).toBeVisible();
      } else {
        await expect(row.locator("[data-roleplay-transcript-turns]")).toHaveCount(0);
        expect(await german.evaluate((node) => node.tagName)).toBe("SPAN");
        expect(await russian.evaluate((node) => node.tagName)).toBe("SPAN");
        for (const [line, name, quote] of [
          [german, "Lina", /Komm kurz rein\./],
          [russian, "Mira", /Я рядом\./],
        ] as const) {
          const speaker = line.getByText(name, { exact: true });
          await expect(speaker).toBeVisible();
          const header = await speaker.boundingBox();
          const portrait = await line.getByRole("img", { name, exact: true }).boundingBox();
          const text = await line.getByText(quote).last().boundingBox();
          expect(header).not.toBeNull();
          expect(portrait).not.toBeNull();
          expect(text).not.toBeNull();
          expect(header!.y + header!.height).toBeLessThanOrEqual(text!.y);
          expect(portrait!.y + portrait!.height).toBeLessThanOrEqual(text!.y);
          expect(portrait!.x + portrait!.width).toBeLessThanOrEqual(header!.x);
        }
      }
      await expect(page.locator("[data-roleplay-dialogue]").filter({ hasText: "Text der Spielerfigur." })).toHaveCount(
        0,
      );
      await expect(historyLine.getByRole("button", { name: "Generate dialogue audio" })).toBeVisible();
      expect(spoken).toEqual([]);
      expect(extractionCalls).toBe(0);

      const data = (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as unknown;
      const saved = Array.isArray(data) ? data.find((message) => message.id === reply.id) : undefined;
      expect(saved).toBeTruthy();
      await page.evaluate(
        ({ chatId, message }) => {
          window.dispatchEvent(new CustomEvent("marinara:tts-autoplay-message-ready", { detail: { chatId, message } }));
        },
        { chatId: chat.id, message: saved },
      );
      await expect(german.getByRole("button", { name: "Preparing dialogue audio" })).toBeDisabled();
      await expect(russian.getByRole("button", { name: "Preparing dialogue audio" })).toBeDisabled();
      await expect.poll(() => spoken).toEqual(expected.slice(0, 1));
      releaseFirst();
      await expect(german.getByRole("button", { name: "Play dialogue" })).toBeEnabled();
      await expect(russian.getByRole("button", { name: "Preparing dialogue audio" })).toBeDisabled();
      releaseSecond();
      const playRussian = russian.getByRole("button", { name: "Play dialogue" });
      await expect(playRussian).toBeEnabled();
      if (mode === "individual") {
        // Play belongs at the left of the sentence, not at the far edge of the card.
        const box = await playRussian.boundingBox();
        const text = await russian
          .getByText(/Я рядом\./)
          .last()
          .boundingBox();
        expect(box).not.toBeNull();
        expect(text).not.toBeNull();
        expect(box!.x + box!.width).toBeLessThanOrEqual(text!.x);
        await expect(playRussian).toHaveClass(/mari-chrome-control--primary/);
      }
      expect(await played()).toBe(0);
      await russian.getByRole("button", { name: "Play dialogue" }).click();
      await expect.poll(played).toBe(1);
      expect(spoken).toEqual(expected);
      expect(spokenVoices).toEqual(["test-lina", "test-mira"]);
      expect(extractionCalls).toBe(extractor ? 1 : 0);
      await expect(historyLine.getByRole("button", { name: "Generate dialogue audio" })).toBeVisible();
    } finally {
      releaseFirst();
      releaseSecond();
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      if (personaId) await request.delete(`/api/characters/personas/${personaId}`);
      for (const id of characterIds) await request.delete(`/api/characters/${id}`);
    }
  });
}
