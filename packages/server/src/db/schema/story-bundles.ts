// ──────────────────────────────────────────────
// Schema: Story Bundles
// ──────────────────────────────────────────────
import { fileTable, text } from "../file-schema.js";

export const storyBundles = fileTable("story_bundles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  imagePath: text("image_path"),
  avatarCrop: text("avatar_crop"),
  comment: text("comment").notNull().default(""),
  creator: text("creator").notNull().default(""),
  version: text("version").notNull().default(""),
  tags: text("tags"),
  characterIds: text("character_ids"),
  personaIds: text("persona_ids"),
  lorebookIds: text("lorebook_ids"),
  presetIds: text("preset_ids"),
  agentIds: text("agent_ids"),
  scenarios: text("scenarios"),
  partyCharacterIds: text("party_character_ids"),
  rating: text("rating"),
  ratingNote: text("rating_note"),
  gameConfig: text("game_config"),
  gameAssetSelection: text("game_asset_selection"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
