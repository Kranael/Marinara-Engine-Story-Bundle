// ──────────────────────────────────────────────
// Story Bundle Schemas (Zod)
// ──────────────────────────────────────────────
import { z } from "zod";
import { GAME_COMBAT_STYLE_ID_PATTERN } from "../types/game.js";

const nonEmptyIdSchema = z.string().min(1);
const storyBundleNameSchema = z.string().trim().min(1, "Title is required").max(200);

/** The world's content rating. `null` means the user has not rated the bundle yet; it cannot be started until then. */
export const contentRatingSchema = z.enum(["sfw", "nsfw"]);

/** The rating a chat is created with, and the connections picked for it in the start dialog. */
export const chatRatingPolicySchema = z.object({
  rating: contentRatingSchema,
  agentConnectionId: z.string().min(1).nullable().default(null),
  fallbackConnectionId: z.string().min(1).nullable().default(null),
  note: z.string().max(4000).nullable().optional(),
});

export const storyBundleScenarioSchema = z.object({
  id: nonEmptyIdSchema,
  title: z.string().trim().min(1, "Scenario title is required").max(200),
  openingMessage: z.string().min(1, "Scenario opening message is required"),
  imagePath: z.string().nullable().optional(),
  avatarCrop: z.unknown().nullable().optional(),
});

export const storyBundleIdParamsSchema = z.object({
  id: nonEmptyIdSchema,
});

export const storyBundleGameConfigSchema = z.object({
  genre: z.string(),
  setting: z.string(),
  tone: z.string(),
  difficulty: z.string(),
  playerGoals: z.string(),
  gmMode: z.enum(["standalone", "character"]),
  rating: contentRatingSchema,
  // Built-in or client-registered combat style id (see GameCombatStyle).
  combatStyle: z.string().regex(GAME_COMBAT_STYLE_ID_PATTERN).optional(),
  gameWorldMapMode: z.enum(["standard", "hierarchical"]).optional(),
  language: z.string().optional(),
  enableCustomWidgets: z.boolean().optional(),
  enableSpriteGeneration: z.boolean().optional(),
  enableGameSoundEffects: z.boolean().optional(),
  enableGameMusic: z.boolean().optional(),
  promptPresetId: z.string().nullable().optional(),
  gameGmPromptTemplateId: z.string().nullable().optional(),
  gameSystemPrompt: z.string().nullable().optional(),
  gameSpecialInstructions: z.string().nullable().optional(),
});

export const storyBundleAssetSelectionSchema = z.object({
  excludedFolders: z.array(z.string()),
});

export const createStoryBundleSchema = z.object({
  name: storyBundleNameSchema,
  description: z.string().nullable().optional(),
  imagePath: z.string().nullable().default(null),
  avatarCrop: z.unknown().nullable().optional(),
  comment: z.string().default(""),
  creator: z.string().default(""),
  version: z.string().default(""),
  tags: z.array(z.string()).default([]),
  characterIds: z.array(z.string()).optional(),
  personaIds: z.array(z.string()).optional(),
  lorebookIds: z.array(z.string()).optional(),
  presetIds: z.array(z.string()).optional(),
  agentIds: z.array(z.string()).optional(),
  scenarios: z.array(storyBundleScenarioSchema).optional(),
  partyCharacterIds: z.array(z.string()).optional(),
  rating: contentRatingSchema.nullable().optional(),
  ratingNote: z.string().max(4000).optional(),
  gameConfig: storyBundleGameConfigSchema.nullable().optional(),
  gameAssetSelection: storyBundleAssetSelectionSchema.nullable().optional(),
});

export const updateStoryBundleSchema = z.object({
  name: storyBundleNameSchema.optional(),
  description: z.string().nullable().optional(),
  imagePath: z.string().nullable().optional(),
  avatarCrop: z.unknown().nullable().optional(),
  comment: z.string().optional(),
  creator: z.string().optional(),
  version: z.string().optional(),
  tags: z.array(z.string()).optional(),
  characterIds: z.array(z.string()).optional(),
  lorebookIds: z.array(z.string()).optional(),
  personaIds: z.array(z.string()).optional(),
  presetIds: z.array(z.string()).optional(),
  agentIds: z.array(z.string()).optional(),
  scenarios: z.array(storyBundleScenarioSchema).optional(),
  partyCharacterIds: z.array(z.string()).optional(),
  rating: contentRatingSchema.nullable().optional(),
  ratingNote: z.string().max(4000).optional(),
  gameConfig: storyBundleGameConfigSchema.nullable().optional(),
  gameAssetSelection: storyBundleAssetSelectionSchema.nullable().optional(),
});

/** A bundle made by hand is rated before anything else. Only an import may arrive without one. */
export const createRatedStoryBundleSchema = createStoryBundleSchema.extend({ rating: contentRatingSchema });

/** Rates an unrated bundle and tags the characters the user confirmed for it. */
export const rateStoryBundleSchema = z.object({
  rating: contentRatingSchema,
  tagCharacterIds: z.array(z.string().min(1)).max(5000).default([]),
});

export const rateCharactersSchema = z.object({
  ids: z.array(z.string().min(1).max(256)).min(1).max(5000),
  rating: contentRatingSchema,
});

export type CreateStoryBundleInput = z.input<typeof createStoryBundleSchema>;
export type UpdateStoryBundleInput = z.infer<typeof updateStoryBundleSchema>;
