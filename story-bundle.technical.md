# Story Bundle

> Development documentation for the new **Story Bundle** object in Marinara Engine.
> Branch: `story-bundle-dev` · Status: current iteration (Scenarios + Gallery + RP/CONVO modes + Custom Scenario).

## 1. Overview & Scope

A **Story Bundle** is a new, self-contained data object in Marinara Engine.
It carries a **title** (`name`) and an optional **HTML description** (`description`),
plus assignments to characters, personas, lorebooks, presets, agents, and inline
scenarios. Further fields (chapters, scenes, …) are intentionally not
implemented yet — but the architecture is designed so later iterations can
extend it without rebuilding existing layers.

```ts
interface StoryBundle {
  id: string; // nanoid, generated server-side
  name: string; // Bundle title (1–200 chars, trimmed)
  description: string | null; // Optional HTML description (sanitized client-side via DOMPurify)
  imagePath: string | null; // Optional bundle picture (served from the story-bundle image store)
  avatarCrop?: AvatarCrop | null; // Avatar crop settings for the bundle image
  comment: string; // Optional free-text note shown under the bundle name
  creator: string; // Optional author/creator
  version: string; // Optional version string (e.g. "1.0.0")
  tags: string[]; // Free tags (JSON array in the DB)
  characterIds: string[]; // Assigned character IDs (JSON array in the DB)
  personaIds: string[]; // Assigned persona IDs (JSON array in the DB)
  lorebookIds: string[]; // Assigned lorebook IDs (JSON array in the DB)
  presetIds: string[]; // Assigned prompt-preset IDs (JSON array in the DB)
  agentIds: string[]; // Pre-configured agent IDs (JSON array in the DB)
  scenarios: StoryBundleScenario[]; // Inline scenarios (title + opening message + optional image), JSON array in the DB
  partyCharacterIds: string[]; // Subset of characterIds who join the party; the rest are NPCs (JSON array in the DB)
  rating: "sfw" | "nsfw" | null; // Rating of the whole world; null until the user chooses
  ratingNote: string; // Extra lines for the content frame
  gameConfig: StoryBundleGameConfig | null; // Frozen Game Mode setup metadata (JSON in the DB)
  gameAssetSelection: StoryBundleAssetSelection | null; // Game-asset folder scope (JSON in the DB)
  createdAt: string; // ISO-8601 timestamp
  updatedAt: string; // ISO-8601 timestamp
}

interface StoryBundleScenario {
  id: string; // generated client-side via generateClientId()
  title: string; // Scenario title (1–200 chars)
  openingMessage: string; // Opening chat message (min 1 char)
  imagePath?: string | null; // Optional scenario picture (served image URL, thumbnail + card artwork)
  avatarCrop?: AvatarCrop | null; // Crop settings for the scenario image
}
```

> **Rename note:** the `intros` field (with `name`/`text`) was renamed to
> `scenarios` (with `title`/`openingMessage` + optional `imagePath`/`avatarCrop`).
> A server-side migration (`story-bundle-scenario-migration.ts`) converts legacy
> `intros` rows into `scenarios` on read, so existing bundles keep their content.

The object follows the repo's established end-to-end pattern exactly:

```
Shared (types + Zod) → Server (DB schema + storage + REST routes) → Client (hooks + store + panel + editor)
```

## 2. Layer: Shared (`packages/shared`)

| File                                 | Purpose                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/types/story-bundle.ts`          | TypeScript interfaces `StoryBundle` (with comment, creator, version, tags, imagePath, avatarCrop, agentIds, scenarios) and `StoryBundleScenario` |
| `src/schemas/story-bundle.schema.ts` | Zod schemas for API input                                                                                                                        |
| `src/index.ts`                       | Barrel exports (`export * from ...`)                                                                                                             |

### Zod Schemas

| Schema                      | Rule                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storyBundleIdParamsSchema` | `{ id: string, min 1 }` — URL params                                                                                                                                                                                                                                                                                                                                   |
| `storyBundleScenarioSchema` | `{ id: string min 1, title: string trimmed min 1 max 200, openingMessage: string min 1, imagePath?: string \| null, avatarCrop?: unknown \| null }`                                                                                                                                                                                                                    |
| `createStoryBundleSchema`   | `{ name: string, description?: string \| null, imagePath?: string \| null, avatarCrop?: unknown \| null, comment?: string, creator?: string, version?: string, tags?: string[], characterIds?: string[], personaIds?: string[], lorebookIds?: string[], presetIds?: string[], agentIds?: string[], scenarios?: StoryBundleScenario[] }` — name trimmed, min 1, max 200 |
| `updateStoryBundleSchema`   | Same fields as create, all optional                                                                                                                                                                                                                                                                                                                                    |

Derived types: `CreateStoryBundleInput`, `UpdateStoryBundleInput`.

## 3. Layer: Server (`packages/server`)

| File                                                  | Purpose                                                                                                     |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/db/schema/story-bundles.ts`                      | `fileTable("story_bundles", …)` — table definition                                                          |
| `src/db/schema/index.ts`                              | Barrel export added                                                                                         |
| `src/db/file-table-rows.ts`                           | `"story_bundles"` registered in `FILE_BACKED_TABLES`                                                        |
| `src/db/story-bundle-scenario-migration.ts`           | `migrateLegacyStoryBundleScenariosRow()` — converts legacy `intros` rows to `scenarios` on read             |
| `src/services/storage/story-bundles.storage.ts`       | `createStoryBundlesStorage(db)` — CRUD access                                                               |
| `src/routes/story-bundles.routes.ts`                  | REST endpoints under `/api/story-bundles`                                                                   |
| `src/services/export/story-bundle-archive.ts`         | `.storybundle` ZIP builder: `gatherBundleArchiveSources()` + `packBundleArchive()` + `buildBundleArchive()` |
| `src/services/export/story-bundle-asset-optimizer.ts` | `optimizeArchiveImages()` — re-encodes large images (e.g. WebP) before packing                              |
| `src/services/import/story-bundle-archive-import.ts`  | `.storybundle` ZIP unpacker + bootstrapper: `unpackBundleArchive()` + `unpackAndBootstrapBundle()`          |
| `src/routes/index.ts`                                 | Route registration added                                                                                    |

The `story_bundles` table is a file-native JSON table like all other entities
(lorebooks, presets, personas …). IDs are generated via `newId()` (nanoid),
timestamps via `now()` (ISO) from `utils/id-generator.ts`.

`characterIds`, `personaIds`, `lorebookIds`, `presetIds`, `agentIds`, and
`scenarios` are stored as JSON strings in text columns and serialized on
read/write via `JSON.stringify`/`JSON.parse` (same pattern as Character Groups).

> **Important:** Every new `fileTable` must additionally be registered in
> `FILE_BACKED_TABLES` (`src/db/file-table-rows.ts`), otherwise the store
> throws `Unsupported table: <name>` on every access.

### REST API

| Method   | Path                                       | Behavior                                                 |
| -------- | ------------------------------------------ | -------------------------------------------------------- |
| `GET`    | `/api/story-bundles`                       | List, sorted by `createdAt`                              |
| `GET`    | `/api/story-bundles/:id`                   | A single bundle, else `404`                              |
| `POST`   | `/api/story-bundles`                       | Create (Zod-validated), `201` + object                   |
| `PATCH`  | `/api/story-bundles/:id`                   | Update fields, `404` if unknown                          |
| `DELETE` | `/api/story-bundles/:id`                   | Delete, `404` if unknown                                 |
| `POST`   | `/api/story-bundles/:id/image`             | Upload/replace the bundle picture (base64 image in body) |
| `DELETE` | `/api/story-bundles/:id/image`             | Remove the bundle picture and reset the avatar crop      |
| `GET`    | `/api/story-bundles/images/file/:filename` | Serve a stored bundle image file                         |
| `GET`    | `/api/story-bundles/:id/export`            | Export as a `.storybundle` ZIP (streamed download)       |
| `POST`   | `/api/story-bundles/import-archive`        | Import a `.storybundle` ZIP (multipart upload)           |

Import of the current `.storybundle` ZIP format goes through
`POST /api/story-bundles/import-archive` (multipart upload). Import accepts
**only** `.storybundle` archives — the import dialog rejects anything else.
There is **no backward compatibility**: the old `.marinara.json` envelope
(`type: "marinara_story_bundle"`) was never released and is not a supported
import path.

Error handling: Zod errors → `400`, missing records → `404`,
internal errors → `500` with `logger.error(err, …)` (Pino, never `console.*`).

## 4. Layer: Client (`packages/client`)

### Data Access

| File                                    | Purpose                                                                          |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| `src/hooks/use-story-bundles.ts`        | TanStack Query hooks                                                             |
| `src/hooks/use-story-bundle-actions.ts` | Shared Play / CONVO / Export / Delete actions (reused by panel, editor, gallery) |

- `storyBundleKeys` — query-key factory (`all`, `list`, `detail(id)`)
- `useStoryBundles()` — list (`staleTime` 2 min, `placeholderData`)
- `useStoryBundle(id)` — detail, only active when `id` is set
- `useCreateStoryBundle()` / `useUpdateStoryBundle()` / `useDeleteStoryBundle()`
  — mutations, invalidate `storyBundleKeys.all` on success
- `useUploadStoryBundleImage()` / `useRemoveStoryBundleImage()` — image mutations
- `useStoryBundleActions()` — returns `play`, `exportBundle`, `remove`, plus
  per-bundle busy state (`playingId`, `exportingId`). Single implementation
  shared by the panel, editor, and gallery. CONVO's DirectInject flow (see
  `story-bundle-convo-direct-inject.ts`) lives separately, mirroring GM's
  `story-bundle-gm-direct-inject.ts`.

### Navigation & State (`src/stores/ui.store.ts`)

- New panel type: `"story-bundles"` in the `Panel` union.
- New detail-surface field: `storyBundleDetailId: string | null`.
- New gallery state: `storyBundleGalleryOpen: boolean`,
  `storyBundleGallerySelectedId: string | null`, `storyBundleGallerySort`,
  `storyBundleGalleryScrollTop`.
- Actions: `openStoryBundleDetail(id)` / `closeStoryBundleDetail()`,
  `openStoryBundleGallery()` / `closeStoryBundleGallery()`,
  `setStoryBundleGallerySelectedId/Sort/ScrollTop`.
- Mutual exclusion: every `open*Detail` action sets `storyBundleDetailId: null`
  and `storyBundleGalleryOpen: false` (and vice versa), so exactly one detail
  view is ever open. `hasAnyDetailOpen`, `closeAllDetails`, and
  `requestChatModeShortcut` account for both new fields too.

### UI Components

| File                                                                    | Purpose                                                                                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/components/panels/StoryBundlesPanel.tsx`                           | List panel in the right panel (Open Gallery / New Bundle / Import toolbar + per-row Export/Delete)                 |
| `src/components/story-bundles/StoryBundleGalleryView.tsx`               | Full-page card gallery (mirrors CharacterLibraryView) with detail card + mode/action buttons                       |
| `src/components/story-bundles/StoryBundleEditor.tsx`                    | Full-page editor (detail view) — shell with tab rail + CONVO/RP/GM mode buttons                                    |
| `src/components/story-bundles/StoryBundleMetadata.tsx`                  | Metadata tab (avatar/image upload, bundle ID, name, comment, creator, version, tags)                               |
| `src/components/story-bundles/StoryBundleDescription.tsx`               | Description tab (HTML description with preview toggle)                                                             |
| `src/components/story-bundles/StoryBundleCharacters.tsx`                | Characters tab (search/random/load-more, groups dropdown, selected list)                                           |
| `src/components/story-bundles/StoryBundlePersonas.tsx`                  | Personas tab (single-select persona picker with avatar-crop support)                                               |
| `src/components/story-bundles/StoryBundleLorebooks.tsx`                 | Lorebooks tab (search/random/load-more, selected list; no groups)                                                  |
| `src/components/story-bundles/StoryBundlePresets.tsx`                   | Presets tab (search/random/load-more, selected list; no groups)                                                    |
| `src/components/story-bundles/StoryBundleAgents.tsx`                    | Agents tab (search/random/load-more, selected list; no groups)                                                     |
| `src/components/story-bundles/StoryBundleScenarios.tsx`                 | Scenarios tab (inline scenarios: title + opening message + optional image, add/edit/delete)                        |
| `src/lib/story-bundle-html.ts`                                          | `sanitizeStoryBundleDescription()` — shared DOMPurify sanitizer for the HTML description                           |
| `src/components/story-bundles/StoryBundlePartyMemberToggle.tsx`         | Party-member toggle (marks a character as a party member vs. NPC)                                                  |
| `src/components/story-bundles/StoryBundleGameConfigForm.tsx`            | Game Mode config form (frozen setup metadata)                                                                      |
| `src/components/story-bundles/StoryBundleGmStartModal.tsx`              | GM "Start Adventure" modal                                                                                         |
| `src/components/story-bundles/StoryBundleRpStartModal.tsx`              | RP start modal                                                                                                     |
| `src/components/story-bundles/StoryBundleConvoCharacterPickerModal.tsx` | CONVO character picker modal                                                                                       |
| `src/lib/story-bundle-convo-direct-inject.ts`                           | CONVO DirectInject flow (mirrors GM's)                                                                             |
| `src/lib/story-bundle-gm-direct-inject.ts`                              | GM DirectInject flow                                                                                               |
| `src/lib/story-bundle-game-config-generation.ts`                        | Game config generation                                                                                             |
| `src/components/layout/RightPanel.tsx`                                  | Panel registered (`PANEL_CONFIG` + `PANELS`)                                                                       |
| `src/components/layout/TopBar.tsx`                                      | TopBar button (`BookMarked` icon, gradient)                                                                        |
| `src/components/layout/AppShell.tsx`                                    | Lazy import + `detailView` chain (editor + gallery)                                                                |
| `src/styles/globals.css`                                                | Gradient `.mari-panel-gradient--story-bundles` (pink → violet)                                                     |
| `packages/shared/src/types/story-bundle-manifest.ts`                    | `.storybundle` ZIP manifest types (`BundleManifest`, `BUNDLE_MANIFEST_FORMAT`, `BUNDLE_MANIFEST_VERSION`)          |
| `packages/shared/src/types/story-bundle-game.ts`                        | Game Mode extension types (`StoryBundleGameConfig`, `StoryBundleAssetSelection`, party/NPC helpers)                |
| `packages/server/src/services/import/marinara.importer.ts`              | `importStoryBundle()` — dead legacy `.marinara.json` import handler (never released; the UI no longer routes here) |
| `tests/story-bundle/helpers/story-bundle-fixture.ts`                    | Test helper: `importStoryBundleFixture()`, `buildStoryBundleEnvelope()`                                            |
| `tests/story-bundle/helpers/story-bundle-api.ts`                        | Test helper: `StoryBundleAPI` class (create/delete/import/export)                                                  |
| `tests/story-bundle/helpers/fresh-client.ts`                            | Test helper: `prepareFreshClient()` (client state before each test)                                                |
| `tests/story-bundle/data/*.json`                                        | Fixture files in various states (empty, with-description, with-characters, with-personas, with-lorebooks, full)    |
| `tests/story-bundle/data/test-data.html`                                | HTML test data for the description preview                                                                         |
| `tests/story-bundle/tests/*.test.ts`                                    | Playwright e2e tests                                                                                               |

**UI workflow:**

1. The TopBar button "Story Bundles" opens the right panel.
2. The panel toolbar has **Open Gallery** (switches to the full-page gallery),
   **New Bundle**, and **Import** buttons.
3. "New Bundle" opens a prompt dialog (title "Create Story Bundle") with exactly
   one field (title). After confirming, the bundle is created and the editor opens.
4. The editor has eight tabs (via `EditorTabRail`): **Metadata** (avatar, bundle ID,
   name, comment, creator, version, tags), **Description** (HTML description with
   preview toggle), **Characters** (character assignment), **Personas**
   (single-select persona), **Lorebooks** (lorebook assignment), **Presets**
   (preset assignment), **Agents** (agent assignment), **Scenarios** (inline
   scenarios: title + opening message + optional image). Each tab is extracted
   into its own component under `src/components/story-bundles/`.
5. The editor header has three mode buttons: **CONVO** (start a conversation),
   **RP** (start a roleplay), and **GM** (coming soon, disabled).
6. The **Metadata** tab contains:
   - **Avatar/image upload**: drag & drop or file picker for a bundle picture.
     Supports JPG, PNG, WebP. Preview with crop support.
   - **Bundle ID**: read-only display of the internal ID.
   - **Name**: required field (1–200 chars, trimmed).
   - **Comment**: optional free-text note shown under the bundle name.
   - **Creator**: optional author/creator field.
   - **Version**: optional version field (e.g. "1.0.0").
   - **Tags**: free tags with add/remove. Duplicates are prevented.
7. The **Description** tab contains the HTML description textarea with a
   preview toggle.
8. The description supports a **preview toggle**: in edit mode you type HTML,
   in preview mode the sanitized HTML (via DOMPurify) is rendered live.
   Allowed tags: `a`, `b`, `blockquote`, `br`, `code`, `del`, `em`, `h1`–`h6`,
   `hr`, `i`, `img`, `ins`, `li`, `mark`, `ol`, `p`, `pre`, `s`, `small`,
   `span`, `strong`, `sub`, `sup`, `table`, `tbody`, `td`, `th`, `thead`,
   `tr`, `u`, `ul`.
9. The **Characters** tab has three sections:
   - **Selected Characters**: shows all assigned characters with avatar, name,
     title, and a remove button (Trash2 icon). Empty state shows a dashed
     placeholder box.
   - **Groups**: dropdown of all character groups. Clicking "Add" adds all
     characters of the selected group (duplicates are ignored). Shows per group
     how many new characters would be added.
   - **Add Characters**: search field with magnifier icon, "Random" button
     (picks a random character), list of all available characters with
     avatar/name/title and a plus button to add. "Load more" button for
     pagination. Empty state shows matching messages.
10. The **Personas** tab is a single-select picker:
    - **Selected Persona**: the one assigned persona with avatar (incl. crop),
      name, title, and a remove button. Picking a persona replaces any
      previously selected one.
    - **Add Personas**: search field, random button, paginated list with
      avatar/name/title and a plus button.
11. The **Lorebooks** tab has two sections (no groups, since lorebooks have no
    folder groups):
    - **Selected Lorebooks**: assigned lorebooks with BookOpen icon, name,
      category, and a remove button.
    - **Add Lorebooks**: search field, random button, paginated list with
      BookOpen icon/name/category and a plus button.
12. The **Presets** tab follows the same pattern as Lorebooks (no groups):
    - **Selected Presets**: assigned presets with SlidersHorizontal icon, name,
      description, and a remove button.
    - **Add Presets**: search field, random button, paginated list with
      SlidersHorizontal icon/name/description and a plus button.
13. The **Agents** tab follows the same pattern (no groups):
    - **Selected Agents**: assigned agents with icon, name, description, and a
      remove button.
    - **Add Agents**: search field, random button, paginated list with a plus
      button. Loading state while the agent list resolves.
14. The **Scenarios** tab manages 1:n inline scenarios (no references to
    external entities):
    - **Add Scenario**: button opens an inline form with a title input, an
      opening-message textarea, and an optional image upload (with crop).
      Saving creates a new scenario with `generateClientId()`.
    - **Selected Scenarios**: list of all scenarios with MessageSquare icon,
      title, message preview, optional image, edit button (Pencil), and delete
      button (X).
    - **Edit**: opens the form with the existing values, saving updates the
      scenario in place.
    - **Delete**: removes the scenario immediately from the list.
    - **Empty state**: dashed placeholder box when no scenarios exist.
    - **Play flow**: when clicking "RP", if scenarios exist, a choice dialog
      (`showScenarioDialog`) shows the scenario cards (title + optional image).
      The chosen scenario's `openingMessage` is inserted as the first assistant
      message into the chat (`POST /api/chats/:id/messages` with
      `role: "assistant"`). The dialog also offers a **Custom Scenario** option
      (free-text description → AI-generated opening message via the narrator
      generation guide). Cancelling stops the play flow.
15. **RP (Play)**: the gallery cards/detail and the editor header expose an RP
    button (the panel no longer has a Play button). Playing creates a new
    roleplay chat (`POST /api/chats`) seeded with the bundle's characters,
    first persona, first prompt preset, and first connection; then activates
    the bundle's lorebooks and agents on the chat via
    `PATCH /api/chats/:id/metadata`, inserts the selected scenario's opening
    message (or generates one from a custom description), and tags the chat
    with `storyBundleId` so the chat sidebar shows the bundle picture. The
    editor plays the **current draft state** (what the user sees), so unsaved
    changes are honored. If the selected preset has configurable variables,
    the ChoiceSelectionModal opens instead of the full setup wizard.
16. **CONVO (Conversation)**: the gallery cards/detail and the editor header
    expose a CONVO button. It creates a `mode: "conversation"` group chat
    (1:n) with every bundle character in `characterIds`, plus
    `personaId`/`connectionId`/`promptPresetId` pre-filled from the bundle,
    tags `metadata.storyBundleId` + `metadata.storyBundleCharacterIds` (the
    bundle's characterIds), patches `activeLorebookIds` from the bundle, and
    calls `closeAllDetails()`. No setup wizard mounts. A bundle with no
    characters shows an error and creates nothing.
17. Deleting goes through a destructive confirmation dialog.
18. **Export**: `GET /api/story-bundles/:id/export` streams a **`.storybundle`
    ZIP archive** (not the legacy `.marinara.json` base64 JSON envelope). The
    archive layout is:

    ```
    manifest.json                 — metadata, game config, isPartyMember flags (text only)
    cover.<ext>                   — optional bundle picture
    characters/<id>/card.json     — character card data (text)
    characters/<id>/avatar.<ext>  — optional
    characters/<id>/sprites/*     — optional
    characters/<id>/gallery/*     — optional images + gallery.json metadata
    personas/<id>/persona.json, avatar.<ext>, sprites/*, gallery/*
    lorebooks/<id>/lorebook.json  — { lorebook, entries, folders }
    presets/<id>/preset.json      — { preset, sections, groups, choiceBlocks }
    scenarios/<id>.<ext>          — optional scenario images
    ```

    Every binary is a raw, unencoded archive entry (no base64, no single
    combined JSON blob); `manifest.json` is the only JSON read into memory up
    front. `format` is `"marinara-story-bundle-zip"`, `version` is `1`. The
    builder (`services/export/story-bundle-archive.ts`) is split in two layers:
    `gatherBundleArchiveSources()` (the only part that touches DB/disk) returns
    a plain description, and `packBundleArchive()` streams it into a ZIP via
    `archiver` (zlib level 9; binaries STOREd verbatim, text DEFLATEd).
    `buildBundleArchive()` = gather + `optimizeArchiveImages()` (re-encodes
    large images) + pack. Agents are referenced by id only (never embedded);
    presets strip `parameters` and `systemKey` before export.

19. **Import**: `POST /api/story-bundles/import-archive` (multipart upload)
    streams the upload to a temp file, then unpacks + bootstraps it
    (`services/import/story-bundle-archive-import.ts`). `unpackBundleArchive()`
    safely extracts the ZIP (zip-slip guard rejects `..`/absolute/symlink
    entries; zip-bomb guard caps entry count at 20 000 and expanded size at
    4 GB) and reads only `manifest.json` into memory.
    `unpackAndBootstrapBundle()` inserts characters/personas/lorebooks/presets,
    maps `isPartyMember` → `partyCharacterIds`, and creates the `StoryBundle`
    row. Import deduplicates by name (case-insensitive): existing entities are
    skipped, only new ones are created. Binary data (avatars, sprites, gallery)
    is restored one small, size-bounded file at a time via `fileToDataUrl()`.
    Scenarios are inline data — parsed and validated with new IDs generated for
    each; older exports carrying the legacy `intros` field (`name`/`text`) are
    accepted and migrated. Referenced agents that are not installed are
    surfaced in the import dialog with an option to install the providing
    capability package. There is **no backward compatibility**: import accepts
    only `.storybundle` archives, and the old `.marinara.json` envelope was
    never released. For tests there are the helpers
    `importStoryBundleFixture(page, filePath)` and
    `buildStoryBundleEnvelope(input)` in
    `tests/story-bundle/helpers/story-bundle-fixture.ts`.

### Localization (`src/localization/locales/en.json`)

New semantic keys: `navigation.topbar.storyBundles` plus the `storyBundles.*`
block (add, addAgents, addCharacters, addFromGroup, addLorebooks, addPersona,
addPreset, addScenario, agentRandomHint, agentsEmpty, allAdded, allAgentsAdded,
allCharactersAdded, allLorebooksAdded, back, cancel, charactersEmpty, close,
convoFailed, convoTitle, count, create, createDialogTitle, createFailed,
createPromptMessage, customScenario, customScenarioGenerating,
customScenarioPlaceholder, customScenarioStart, delete, deleteConfirmBody,
deleteConfirmTitle, deleteFailed, descriptionEdit, descriptionEmpty,
descriptionHint, descriptionLabel, descriptionPlaceholder, descriptionPreview,
editorTitle, embeddedFound, embeddedFoundHint, empty, export, exportFailed,
exportSuccess, groups, imageReadFailed, imageRemoveFailed, imageRemoved,
imageUpdated, imageUploadFailed, invalidImageType, import, importDropHint,
importedAs, importedWithEmbedded, importEmbedded, importFailed,
importFailedCount, importFormat, importing, importNotAStoryBundle,
importParseFailed, importSucceeded, importTitle, loadingAgents, loadMore,
lorebookRandomHint, lorebooksEmpty, missingAgentInstall, missingAgentInstalled,
missingAgentInstallFailed, missingAgentInstalling, missingAgentNoPackage,
missingAgentsFound, missingAgentsFoundHint, modeComingSoon, modeConvo, modeGm,
modeRp, nameLabel, namePlaceholder, newBundle, noAgentsMatch, noCharactersMatch,
noLorebooksMatch, noPersonasAvailable, noPersonasMatch, noPresetsAvailable,
noPresetsMatch, of, openGallery, personaAlreadySelected, personaEmpty,
personaRandomHint, play, playFailed, playStarted, playTitle,
presetAlreadySelected, presetEmpty, presetRandomHint, random, randomHint,
removeAgent, removeCharacter, removeLorebook, removePersona, removePreset,
save, saveFailed, saveSuccess, scenarioAddHint, scenarioEdit,
scenarioImageRemove, scenarioImageUpload, scenarioMessagePlaceholder,
scenarioPickMessage, scenarioPickTitle, scenarioRemove, scenarioSave,
scenarioSaveEdit, scenariosEmpty, scenarioTitlePlaceholder, searchAgents,
searchCharacters, searchLorebooks, searchPersonas, searchPresets,
selectedAgents, selectedCharacters, selectedLorebooks, selectedPersona,
selectedPreset, selectedScenarios, skipEmbedded) and the
`storyBundles.metadata.*`
sub-block (add, addTag, avatar, bundleId, changeImage, comment,
commentPlaceholder, creator, creatorPlaceholder, name, removeAll, removeImageConfirm,
removeImageMessage, removeImageTitle, removeTag, tags, uploading, uploadImage,
version, versionPlaceholder).
Community locale files remain intentionally partial (fallback to English).

## 5. data-testid Catalog

Every React component of the feature carries `data-testid` attributes for
smoke/regression tests:

### TopBar

| testid                              | Element                       |
| ----------------------------------- | ----------------------------- |
| `topbar-panel-button-story-bundles` | TopBar button "Story Bundles" |

### `StoryBundlesPanel`

| testid                                    | Element                  |
| ----------------------------------------- | ------------------------ |
| `story-bundles-panel`                     | Panel root               |
| `story-bundles-gallery-button`            | "Open Gallery" button    |
| `story-bundles-import-button`             | Import button            |
| `story-bundles-create-button`             | "New Bundle" button      |
| `story-bundle-row-${bundle.id}`           | List row of a bundle     |
| `story-bundle-export-button-${bundle.id}` | Export button in the row |
| `story-bundle-delete-button-${bundle.id}` | Delete button in the row |

### `StoryBundleGalleryView`

| testid                                                     | Element                              |
| ---------------------------------------------------------- | ------------------------------------ |
| `story-bundle-gallery`                                     | Gallery root                         |
| `story-bundle-gallery-close-button`                        | Close/back button                    |
| `story-bundle-gallery-create-button`                       | "New Bundle" button                  |
| `story-bundle-gallery-import-button`                       | Import button                        |
| `story-bundle-gallery-search`                              | Search field                         |
| `story-bundle-gallery-sort`                                | Sort control                         |
| `story-bundle-gallery-detail`                              | Detail card container                |
| `story-bundle-gallery-detail-mobile`                       | Mobile inline detail slot            |
| `story-bundle-gallery-mode-conversation-${bundle.id}`      | CONVO button (detail card)           |
| `story-bundle-gallery-play-${bundle.id}`                   | RP button (detail card)              |
| `story-bundle-gallery-mode-game-${bundle.id}`              | GM button (detail card, coming soon) |
| `story-bundle-gallery-edit-${bundle.id}`                   | Edit button (detail card)            |
| `story-bundle-gallery-export-${bundle.id}`                 | Export button (detail card)          |
| `story-bundle-gallery-delete-${bundle.id}`                 | Delete button (detail card)          |
| `story-bundle-gallery-card-mode-conversation-${bundle.id}` | CONVO button (card)                  |
| `story-bundle-gallery-card-play-${bundle.id}`              | RP button (card)                     |
| `story-bundle-gallery-card-mode-game-${bundle.id}`         | GM button (card, coming soon)        |

> Note: the detail card renders twice (mobile inline slot + desktop aside), so
> detail-card testids match two nodes; page objects scope via `visible=true` or
> `aside`.

### `StoryBundleEditor`

| testid                                  | Element                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `story-bundle-editor`                   | Editor root                                                                                           |
| `story-bundle-editor-loading`           | Loading state                                                                                         |
| `story-bundle-editor-header`            | Sticky header                                                                                         |
| `story-bundle-editor-back-button`       | Back button                                                                                           |
| `story-bundle-editor-mode-conversation` | CONVO button                                                                                          |
| `story-bundle-editor-play-button`       | RP button                                                                                             |
| `story-bundle-editor-mode-game`         | GM button (coming soon)                                                                               |
| `story-bundle-editor-save-button`       | Save button                                                                                           |
| `story-bundle-editor-delete-button`     | Delete button                                                                                         |
| `story-bundle-editor-tab-${tabId}`      | Tab rail buttons (metadata, description, characters, personas, lorebooks, presets, agents, scenarios) |

### `StoryBundleDescription`

| testid                                           | Element                           |
| ------------------------------------------------ | --------------------------------- |
| `story-bundle-editor-description`                | Description tab container         |
| `story-bundle-editor-description-label`          | Description field label           |
| `story-bundle-editor-description-input`          | HTML textarea for the description |
| `story-bundle-editor-description-preview-toggle` | Preview/edit toggle button        |
| `story-bundle-editor-description-preview`        | Rendered HTML preview             |

### `StoryBundleCharacters`

| testid                                          | Element                                    |
| ----------------------------------------------- | ------------------------------------------ |
| `story-bundle-editor-characters`                | Characters tab container                   |
| `story-bundle-editor-characters-search`         | Search field in the add-characters section |
| `story-bundle-editor-characters-group-select`   | Groups dropdown                            |
| `story-bundle-editor-characters-add-group`      | "Add" button for groups                    |
| `story-bundle-editor-characters-random`         | "Random" button                            |
| `story-bundle-editor-characters-add-${id}`      | Add button of an available character       |
| `story-bundle-editor-characters-load-more`      | "Load more" button                         |
| `story-bundle-editor-characters-empty`          | Empty-state text                           |
| `story-bundle-editor-characters-selected`       | Selected-characters section                |
| `story-bundle-editor-characters-remove-${id}`   | Remove button of a selected character      |
| `story-bundle-editor-characters-selected-empty` | Selected empty-state text                  |

### `StoryBundleMetadata`

| testid                                         | Element                       |
| ---------------------------------------------- | ----------------------------- |
| `story-bundle-editor-metadata`                 | Metadata tab container        |
| `story-bundle-editor-metadata-avatar`          | Avatar/image section          |
| `story-bundle-editor-metadata-avatar-preview`  | Avatar preview after upload   |
| `story-bundle-editor-metadata-upload-button`   | Image upload button           |
| `story-bundle-editor-metadata-image-input`     | Hidden file input             |
| `story-bundle-editor-metadata-bundle-id`       | Bundle ID (read-only)         |
| `story-bundle-editor-metadata-name-input`      | Name input field              |
| `story-bundle-editor-metadata-comment-input`   | Comment textarea              |
| `story-bundle-editor-metadata-creator-input`   | Creator input field           |
| `story-bundle-editor-metadata-version-input`   | Version input field           |
| `story-bundle-editor-metadata-tags`            | Tags section                  |
| `story-bundle-editor-metadata-tags-list`       | Tags list                     |
| `story-bundle-editor-metadata-tags-remove-all` | "Remove All" tags button      |
| `story-bundle-editor-metadata-tag-input`       | Tag input field               |
| `story-bundle-editor-metadata-tag-add-button`  | Add-tag button                |
| `story-bundle-editor-metadata-tag-${tag}`      | Individual tag chip (dynamic) |

### `StoryBundlePersonas`

| testid                                        | Element                                  |
| --------------------------------------------- | ---------------------------------------- |
| `story-bundle-editor-personas`                | Personas tab container                   |
| `story-bundle-editor-personas-search`         | Search field in the add-personas section |
| `story-bundle-editor-personas-random`         | "Random" button                          |
| `story-bundle-editor-personas-add-${id}`      | Add button of an available persona       |
| `story-bundle-editor-personas-load-more`      | "Load more" button                       |
| `story-bundle-editor-personas-empty`          | Empty-state text                         |
| `story-bundle-editor-personas-selected`       | Selected-persona section                 |
| `story-bundle-editor-personas-remove-${id}`   | Remove button of the selected persona    |
| `story-bundle-editor-personas-selected-empty` | Selected empty-state text                |

### `StoryBundleLorebooks`

| testid                                         | Element                                   |
| ---------------------------------------------- | ----------------------------------------- |
| `story-bundle-editor-lorebooks`                | Lorebooks tab container                   |
| `story-bundle-editor-lorebooks-search`         | Search field in the add-lorebooks section |
| `story-bundle-editor-lorebooks-random`         | "Random" button                           |
| `story-bundle-editor-lorebooks-add-${id}`      | Add button of an available lorebook       |
| `story-bundle-editor-lorebooks-load-more`      | "Load more" button                        |
| `story-bundle-editor-lorebooks-empty`          | Empty-state text                          |
| `story-bundle-editor-lorebooks-selected`       | Selected-lorebooks section                |
| `story-bundle-editor-lorebooks-remove-${id}`   | Remove button of a selected lorebook      |
| `story-bundle-editor-lorebooks-selected-empty` | Selected empty-state text                 |

### `StoryBundlePresets`

| testid                                       | Element                                 |
| -------------------------------------------- | --------------------------------------- |
| `story-bundle-editor-presets`                | Presets tab container                   |
| `story-bundle-editor-presets-search`         | Search field in the add-presets section |
| `story-bundle-editor-presets-random`         | "Random" button                         |
| `story-bundle-editor-presets-add-${id}`      | Add button of an available preset       |
| `story-bundle-editor-presets-load-more`      | "Load more" button                      |
| `story-bundle-editor-presets-empty`          | Empty-state text                        |
| `story-bundle-editor-presets-selected`       | Selected-presets section                |
| `story-bundle-editor-presets-remove-${id}`   | Remove button of a selected preset      |
| `story-bundle-editor-presets-selected-empty` | Selected empty-state text               |

### `StoryBundleAgents`

| testid                                      | Element                                |
| ------------------------------------------- | -------------------------------------- |
| `story-bundle-editor-agents`                | Agents tab container                   |
| `story-bundle-editor-agents-loading`        | Loading state                          |
| `story-bundle-editor-agents-search`         | Search field in the add-agents section |
| `story-bundle-editor-agents-random`         | "Random" button                        |
| `story-bundle-editor-agents-add-${id}`      | Add button of an available agent       |
| `story-bundle-editor-agents-load-more`      | "Load more" button                     |
| `story-bundle-editor-agents-empty`          | Empty-state text                       |
| `story-bundle-editor-agents-selected`       | Selected-agents section                |
| `story-bundle-editor-agents-remove-${id}`   | Remove button of a selected agent      |
| `story-bundle-editor-agents-selected-empty` | Selected empty-state text              |

### `StoryBundleScenarios`

| testid                                              | Element                  |
| --------------------------------------------------- | ------------------------ |
| `story-bundle-editor-scenarios`                     | Scenarios tab container  |
| `story-bundle-editor-scenarios-add-button`          | "Add Scenario" button    |
| `story-bundle-editor-scenarios-title-input`         | Title input field        |
| `story-bundle-editor-scenarios-message-input`       | Opening-message textarea |
| `story-bundle-editor-scenarios-image-preview`       | Scenario image preview   |
| `story-bundle-editor-scenarios-image-upload-button` | Image upload button      |
| `story-bundle-editor-scenarios-image-input`         | Hidden file input        |
| `story-bundle-editor-scenarios-save-button`         | Save button              |
| `story-bundle-editor-scenarios-cancel-button`       | Cancel button            |
| `story-bundle-editor-scenarios-edit-button`         | Edit button (Pencil)     |
| `story-bundle-editor-scenarios-delete-button`       | Delete button (X)        |
| `story-bundle-editor-scenarios-empty`               | Empty-state text         |

### App Dialogs (`Modal` / `AppDialogRenderer`)

| testid                                      | Element                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| `story-bundle-create-dialog`                | Modal panel of the "Create Story Bundle" prompt dialog                    |
| `story-bundle-delete-dialog`                | Modal panel of the delete confirmation dialog                             |
| `app-dialog-prompt-input`                   | Text input of the prompt dialog                                           |
| `app-dialog-cancel-button`                  | Cancel button (prompt and confirm dialogs)                                |
| `app-dialog-confirm-button`                 | Confirm button (prompt and confirm dialogs)                               |
| `app-dialog-scenario-${scenario.key}`       | Scenario choice card in the scenario dialog                               |
| `app-dialog-scenario-surprise-me`           | Always-present "Surprise Me" card (AI-improvised opening), rendered first |
| `app-dialog-scenario-cancel-button`         | Cancel button of the scenario dialog \u2014 aborts, starts nothing        |
| `app-dialog-custom-scenario-button`         | "Custom Scenario" option button                                           |
| `app-dialog-custom-scenario-input`          | Custom-scenario free-text input                                           |
| `app-dialog-custom-scenario-back-button`    | Back button (custom-scenario view)                                        |
| `app-dialog-custom-scenario-confirm-button` | Confirm button (custom-scenario view)                                     |
| `${testId}-close-button`                    | X close button of the modal panel (if `testId` is set)                    |

> Note: `Modal` accepts an optional `testId` prop; the `AppDialog` state field
> `testId` is passed through to the `Modal` component by `AppDialogRenderer`.
> The scenario dialog is rendered by `AppDialogRenderer` from the
> `showScenarioDialog(options)` state (see §4).

### Content rating

| Test ID                                                                                                                        | Element                                                 |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `story-bundle-start-connections-modal`                                                                                         | Connections dialog in front of every start              |
| `story-bundle-start-rating-sfw` / `-nsfw`                                                                                      | Rating choice for an unrated bundle                     |
| `rating-connection-main` / `-agents` / `-fallback`                                                                             | The three connection selects (dialog and chat settings) |
| `story-bundle-start-connections-confirm` / `-cancel`                                                                           | Continue / cancel                                       |
| `story-bundle-start-default-blocked`, `story-bundle-start-none-allowed`                                                        | Notices                                                 |
| `story-bundle-editor-rating-sfw` / `-nsfw`, `story-bundle-editor-rating-note`, `story-bundle-editor-rating-frame`              | Rating in the editor                                    |
| `content-frame-modal`, `content-frame-text`, `content-frame-reset`, `content-frame-save`                                       | Standard text editor                                    |
| `story-bundle-gallery-rating-filter-{all,sfw,nsfw,unrated}`                                                                    | Gallery filter                                          |
| `story-bundle-rating-badge-${id}`, `story-bundle-gallery-rating-${id}`, `chat-rating-badge-${id}`                              | Badges                                                  |
| `chat-content-rating`, `chat-content-rating-sfw` / `-nsfw`, `chat-content-rating-conflict`                                     | Chat settings                                           |
| `story-bundle-create-name`, `story-bundle-create-rating-sfw` / `-nsfw`, `story-bundle-create-confirm` / `-cancel`              | Creating a bundle                                       |
| `story-bundle-editor-rating-locked`, `story-bundle-editor-characters-hidden`                                                   | Editor notices                                          |
| `story-bundle-rating-untagged`, `story-bundle-rating-mismatch`                                                                 | Characters a rating tags or rules out                   |
| `story-bundle-import-rating-${id}`, `story-bundle-import-rating-sfw` / `-nsfw` / `-save`, `story-bundle-import-rated-${id}`    | Rating after an import                                  |
| `characters-bulk-rating-sfw` / `-nsfw`, `character-rating-confirm`, `character-rating-${id}`, `character-rating-sfw` / `-nsfw` | Character tags                                          |
| `chat-content-rating-final`, `chat-content-rating-confirm`                                                                     | Final rating of a chat                                  |
| `mari-rating-choice`, `mari-rating-sfw` / `-nsfw`, `mari-rating-mode`, `mari-rating-hidden`, `mari-rating-conflict`            | Professor Mari's mode                                   |

Server behavior is covered by `scripts/regressions/story-bundles/content-rating.regression.ts` (connections),
`content-frame.regression.ts` (what is sent) and `content-separation.regression.ts` (tags, final ratings, Professor
Mari's mode).

## 6. Validation

```bash
pnpm install        # once
pnpm check          # TypeScript + ESLint + localization + build
pnpm localization:check
```

Current status: `pnpm check` runs fully green
(the only output is the pre-existing Vite chunk-size warning).

### 6.1 Playwright e2e Tests (Story Bundle)

The specification lives in `tests/story-bundle/tests/` and runs via a
dedicated pnpm script:

```bash
pnpm regression:story-bundle   # all story-bundle tests (desktop + mobile)
```

The script invokes `playwright test -c playwright.story-bundle.config.ts`
and starts the web servers (desktop 5178/7971, mobile 5179/7972) automatically
via `config.webServer`. Current status: **246 passed** (123 tests × 2 projects).

**Test files:**

| File                                                              | Tests | Content                                                                      |
| ----------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------- |
| `tests/story-bundle/tests/story-bundles-panel.test.ts`            | 5     | Panel (open/close, list, empty state)                                        |
| `tests/story-bundle/tests/story-bundles-panel-extra.test.ts`      | 2     | Panel extra behavior                                                         |
| `tests/story-bundle/tests/story-bundle-editor.test.ts`            | 15    | Editor shell (tab navigation, save button, delete)                           |
| `tests/story-bundle/tests/story-bundle-editor-save.test.ts`       | 1     | Save behavior                                                                |
| `tests/story-bundle/tests/story-bundle-metadata.test.ts`          | 11    | Metadata tab (fields, tags)                                                  |
| `tests/story-bundle/tests/story-bundle-metadata-extra.test.ts`    | 5     | Metadata extra behavior                                                      |
| `tests/story-bundle/tests/story-bundle-import-export.test.ts`     | 6     | Import/export                                                                |
| `tests/story-bundle/tests/story-bundle-import-embedded.test.ts`   | 2     | Import with embedded content                                                 |
| `tests/story-bundle/tests/story-bundle-import-agents.test.ts`     | 6     | Import with agent references                                                 |
| `tests/story-bundle/tests/story-bundle-characters-picker.test.ts` | 7     | Characters tab (search/random/load-more)                                     |
| `tests/story-bundle/tests/story-bundle-personas-picker.test.ts`   | 7     | Personas tab                                                                 |
| `tests/story-bundle/tests/story-bundle-lorebooks-picker.test.ts`  | 5     | Lorebooks tab                                                                |
| `tests/story-bundle/tests/story-bundle-preset.test.ts`            | 6     | Presets tab + variable-preset play flow                                      |
| `tests/story-bundle/tests/story-bundle-presets-picker.test.ts`    | 5     | Presets picker                                                               |
| `tests/story-bundle/tests/story-bundle-agents-picker.test.ts`     | 5     | Agents tab                                                                   |
| `tests/story-bundle/tests/story-bundle-agent.test.ts`             | 2     | Agent assignment                                                             |
| `tests/story-bundle/tests/story-bundle-scenario.test.ts`          | 6     | Scenarios tab (add/edit/delete)                                              |
| `tests/story-bundle/tests/story-bundle-scenario-extra.test.ts`    | 3     | Scenarios extra behavior                                                     |
| `tests/story-bundle/tests/story-bundle-play.test.ts`              | 10    | RP flow (chat start, sidebar image, preset loading)                          |
| `tests/story-bundle/tests/story-bundle-play-scenario.test.ts`     | 2     | RP scenario picker + custom scenario                                         |
| `tests/story-bundle/tests/story-bundle-gallery.test.ts`           | 11    | Gallery (open/close, search, sort, detail, mode buttons, edit/export/delete) |
| `tests/story-bundle/tests/story-bundle-happy-path.test.ts`        | 1     | End-to-end happy path                                                        |

**Page objects:**

| File                                                            | Purpose                                                      |
| --------------------------------------------------------------- | ------------------------------------------------------------ |
| `tests/story-bundle/pages/base.page.ts`                         | Base page object                                             |
| `tests/story-bundle/pages/story-bundles-panel.page.ts`          | List panel                                                   |
| `tests/story-bundle/pages/create-story-bundle-dialog.page.ts`   | Create dialog                                                |
| `tests/story-bundle/pages/delete-story-bundle-dialog.page.ts`   | Delete dialog                                                |
| `tests/story-bundle/pages/import-story-bundle-modal.page.ts`    | Import modal                                                 |
| `tests/story-bundle/pages/story-bundle-editor.page.ts`          | Editor shell (tab navigation, mode/play/save/delete buttons) |
| `tests/story-bundle/pages/story-bundle-metadata-tab.page.ts`    | Metadata tab (all fields, tags)                              |
| `tests/story-bundle/pages/story-bundle-description-tab.page.ts` | Description tab (textarea, preview toggle)                   |
| `tests/story-bundle/pages/story-bundle-characters-tab.page.ts`  | Characters tab                                               |
| `tests/story-bundle/pages/story-bundle-personas-tab.page.ts`    | Personas tab                                                 |
| `tests/story-bundle/pages/story-bundle-lorebooks-tab.page.ts`   | Lorebooks tab                                                |
| `tests/story-bundle/pages/story-bundle-presets-tab.page.ts`     | Presets tab                                                  |
| `tests/story-bundle/pages/story-bundle-agents-tab.page.ts`      | Agents tab                                                   |
| `tests/story-bundle/pages/story-bundle-scenarios-tab.page.ts`   | Scenarios tab (add/edit/delete forms)                        |
| `tests/story-bundle/pages/story-bundle-gallery.page.ts`         | Gallery (search, sort, detail, mode buttons)                 |

Execution notes:

- Playwright runs **headless** by default — no visible browser window opens.
  This is expected behavior (also in the VS Code Playwright extension). For a
  visible window append `--headed`:
  `pnpm exec playwright test -c playwright.story-bundle.config.ts --headed`
- For watching the flows by eye, run the suite headed, one test at a time:
  `pnpm exec playwright test -c playwright.story-bundle.config.ts --headed --workers=1 --project=desktop-chromium`
- The tests intentionally write nothing to stdout; a "The test case did not
  report any output" in the extension is therefore normal. The result is in the
  Test Explorer or the summary (`2 passed`).
- The files are named `*.test.ts` (Playwright extension convention). So they are
  versioned despite the "temporary tests" patterns in `.gitignore`, there are
  exceptions `!tests/**/*.test.ts` and `!tests/**/*.spec.ts`.

### 6.2 Test Fixtures & Helpers

For tests that need a story bundle in a specific state:

- **`tests/story-bundle/helpers/story-bundle-fixture.ts`**: `importStoryBundleFixture(page, filePath)`
  imports a fixture file and returns the created `StoryBundle`.
  `buildStoryBundleEnvelope(input)` builds an envelope inline for programmatic
  tests.
- **`tests/story-bundle/helpers/story-bundle-api.ts`**: `StoryBundleAPI` class
  with `create()`, `delete()`, `importFromEnvelope()`, `export()` — uses
  `page.request` for API calls with cookie/auth state.
- **`tests/story-bundle/helpers/fresh-client.ts`**: `prepareFreshClient(page)`
  seeds the client state (onboarding completed, UI store version) before each
  test.
- **`tests/story-bundle/data/`**: fixture JSONs in various states:
  `empty.json`, `with-description.json`, `with-characters.json`,
  `with-personas.json`, `with-lorebooks.json`, `full.json`, plus
  `test-data.html`.

```ts
// Example: import a bundle with a description
import { importStoryBundleFixture } from "./tests/story-bundle/helpers/story-bundle-fixture";
const bundle = await importStoryBundleFixture(page, "./tests/story-bundle/data/with-description.json");
// bundle.description === "<h1>Chapter One</h1>..."
```
