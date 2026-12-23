# Architecture

## Principles
- **Local-first.** The app is fully usable with no network and no server. Every write goes to
  on-device SQLite and is marked `syncStatus='pending'`.
- **Server-optional & server-compatible.** The SQLite schema mirrors the server's Prisma models
  (each table carries `localId`, `serverId`, `syncStatus`, `updatedAt`). When a user later points
  the app at their own Hale server, the sync layer can push/pull with no schema translation.
- **Dates are local calendar days.** Stored `date` columns are `YYYY-MM-DD` calendar days; `src/lib/date.ts`
  is the single seam — `todayLocal()` (local today), `parseLocalDay(d)`/`shortDate`/`longDate` (parse/format),
  `addDays`. Never `new Date(dateStr)` (UTC-parses → a day early in US zones) or `toISOString().slice(0,10)`
  (UTC today → evening entries under tomorrow); both were live bugs now routed through this util.
- **Stored metric, displayed either.** Weights are kg, lengths cm in the DB; conversion happens at
  the display edge via `src/lib/units.ts`. Height input uses `components/HeightField.tsx` (ft+in in
  imperial, cm in metric → stored cm); birth dates use `DateField` `mode="cascade"` (year → month → day).
  U.S. Navy body-fat estimation is gated on `profile.navyBodyFatEnabled` (HealthBody / HealthTrends /
  DashboardReports), and the calorie ring falls back to `DEFAULT_CALORIE_TARGET` (`lib/targets.ts`) before a
  weight/TDEE exists, so it's never empty.

## Layers
```
Screens (src/app/**, expo-router)
   │  read on focus via useFocusEffect(refresh)
   ▼
Zustand stores (src/stores/*)          ← UI/session/profile state
   │
   ▼
Repositories (src/lib/repositories/*)  ← the ONLY code that touches SQLite
   │
   ▼
SQLite (src/lib/db.ts)  →  fitself.db
```
External network (Open Food Facts) is called directly from the device by `src/lib/foodSearch.ts` —
never required for core use.

## Data layer
- **`src/lib/db.ts`** — `openDatabaseSync('fitself.db', { useNewConnection: true })`, `initDb()` creates
  all tables + indexes, then runs `runMigrations()`. Run once in `src/app/_layout.tsx` on startup.
  **`useNewConnection: true` is deliberate**: the default connection is shared with the dev-tools
  registration (`registerDatabaseForDevToolsAsync`), which in development tears the native connection
  down out from under us and surfaces as `NativeDatabase.prepareSync … NullPointerException` mid-render
  → a black screen until reload. A dedicated connection has a lifecycle we control and skips that
  registration. Columns added after a DB already exists go through `ensureColumn(table, col, decl)`
  (forward-only, no-op once present) since `CREATE TABLE IF NOT EXISTS` never alters an existing table —
  e.g. `food_items.saturatedFat`, `food_items.detailsJson`, `food_items.isFavorite`, `recipes.isFavorite`,
  `recipes.servingWeightG` (optional grams-per-serving), **`exercises.perSide`** (per-side volume
  override — see *Per-side load* below), **`exercises.unilateral`/`leadSide`** + **`exercise_sets.side`**
  (per-arm logging — see *Attachments & per-arm* below), and **`session_exercises.attachment`** /
  **`template_exercises.attachment`** (cable attachment per performance), and **workout variations** —
  `workout_templates.variants` (JSON list of version names) + `variantLastDones` (JSON epoch-ms map for
  auto-alternation) + a per-row **`template_exercises.variant`** (null = shared across all versions). Starting
  a version filters `buildLocalExercisesFromTemplate(id, variant)` to `variant IS NULL OR = chosen` (then
  re-normalizes supersets left with <2 members); `sessionStore.startFromTemplate` resolves the version once
  (caller's choice, else `pickNextVariant` LRD) and passes the same value to `startSession` (stamps the map)
  + the build, so they never disagree. The builder (`templateDraftStore` + `template/new.tsx`) filters the
  grid to `activeVariant` and its drag-reorder splices the reordered visible rows back into the full list so
  hidden-version exercises aren't dropped. An `app_meta` key/value table
  (`getMeta`/`setMeta`) tracks seed versions (`baseFoodsVersion`, **`exerciseSeedVersion`**) so bundled
  data can re-seed in place when bumped.
  **New columns need a fresh app launch** to run `runMigrations()`.
- **Repositories** (`FoodRepo`, `WaterRepo`, `HealthRepo`, `WorkoutRepo`) — synchronous SQLite access, mapping
  rows ↔ domain types from `src/types`. Mutations set `syncStatus='pending'`; soft-deletes set
  `deleted=1`. Dedup on `barcode` / `serverId` / `exerciseDbId`.
- **Why repos**: keeps SQL in one place and gives the future sync engine a clean seam.

## Stores (`src/stores`)
- `settingsStore` — the local user **Profile** (units, sex, height, activity, goal, targets, plus the
  weekly training target `weeklySessionTarget`, the goal expression `goalMode` + `goalBodyFat`, the
  maintain-buffer `goalRangeKg`, and custom `nutrientGoals[]`). Persisted via AsyncStorage with a `merge` that backfills new profile fields onto
  older stored data. Source of truth in no-server mode; mirrors the server `UserProfile`.
- `sessionStore` — active workout, copied to disk as it changes (`lib/activeWorkout.ts`); joins the history only on `finish()` (which also takes
  the workout's `caloriesBurned`). Holds `pendingSuperset` so the next exercise added from the picker
  joins a superset (`startSuperset`/`ungroup` toggle `supersetGroup` on exercises). Mutations that can
  orphan a superset (`removeExercise`, `ungroup`) run **`normalizeSupersets`** (see `lib/supersets.ts`).
  Per-set rest lives on `LocalSet.restSeconds` (kept with the active workout, no column); the rest after
  a set is `set.restSeconds ?? exercise.restSeconds ?? 90`.
- `restStore` — the active **rest countdown** (`endsAt`/`total`, a wall-clock epoch so it survives
  backgrounding), lifted out of the session screen so it has one owner the phone **and** the Apple Watch can
  read/drive. `startRest`/`skipRest` carry the side effects (feed the Live Activity countdown via
  `setLiveActivityRest`, schedule the locked-phone rest-end notification, push a fresh watch snapshot);
  `resetRest` is a pure clear for finish/discard teardown (it must not poke the Live Activity, which would
  resurrect a just-ended one). `session.tsx` reads it for its in-app ring/banner + end buzz.
- `templateDraftStore` — in-progress template being built; supports **editing** an existing template
  (`loadTemplate` + `editingId` → `WorkoutRepo.updateTemplate`), a `label`, and supersets (same
  `pendingSuperset`/`startSuperset`/`ungroup` pattern, persisted as `supersetGroup`). Order is set by
  drag-to-reorder: the editor groups adjacent superset members into one draggable block, and `setExercises`
  writes the flattened result back (array index → `sortOrder` on save). **`linkExerciseInto(draggedId,
  targetId)`** powers drag-to-superset (the chain handle): it groups the two and places the dragged one
  right after the target. Every membership/order mutation (`removeExercise`/`ungroup`/`setExercises`/
  `moveExercise`/`loadTemplate`) runs **`normalizeSupersets`** so a superset never has <2 adjacent members.
- `navStore` — shell navigation state: active `section` + `subTab` (local-only).
- `routineStore` — workout **routines** (named template rotations, auto-pick least-recently-done,
  a **default** routine for the FAB quick-action); local-only, persisted via AsyncStorage.
- **iOS widgets** (`lib/widget.ts` + `targets/widget/`, no store) — **four** WidgetKit/SwiftUI widgets
  (Food / Workout / Health / combined Overview) added via the `@bacons/apple-targets` config plugin (target
  source in `targets/widget/index.swift`, generated into the Xcode project by `expo prebuild`). They can't
  read SQLite, so `syncWidget()` assembles one snapshot covering all of them — nutrition (calorie ring +
  macros), workout (next/last, this-week sessions/sets/volume + a 7-day volume series from
  `getVolumeBySession`/`getSetCount`), health (weight + body-fat via the same measured→DEXA→Navy priority as
  Health → Body, lean/fat mass, weekly trend) — **plus the current app theme** (accent +
  surface colors from `theme/tokens` `colors`) so the home widgets match the in-app appearance. It's written
  as JSON to the shared **App Group** `group.com.zanderhalverson.hale` via `ExtensionStorage`, then
  `reloadWidget()`. Called from `app/_layout.tsx` on AppState background/active and from `themeStore` on
  theme/accent change (no-op off iOS / in Expo Go). The Swift `HaleSnapshot`/`WidgetTheme` structs mirror the
  JS snapshot keys.
- **Workout Live Activity** (`lib/liveActivity.ts` + `modules/hale-live-activity/` + `targets/widget/LiveActivity.swift`)
  — a Lock Screen + Dynamic Island activity for the in-progress workout. The ActivityKit lifecycle lives in a
  **local Expo native module** (`start`/`update`/`end`/`isSupported`); `sessionStore` calls it on
  start/finish/discard and on set-complete / exercise add-remove (not on weight/rep keystrokes — ActivityKit
  has an update budget), and `_layout.tsx` ends any orphan on launch. It shows current exercise, sets
  done/total, a live calorie estimate, volume, and a **rest countdown** — the session screen's rest timer is
  **timestamp-based** (`rest.endsAt`, so it survives backgrounding without drift) and feeds the same end time
  to the activity via `setLiveActivityRest`. The SwiftUI (in the widget extension) reads the same themed
  snapshot and self-ticks the elapsed/rest timers via `Text(…style:.timer)` / `Text(timerInterval:)`.
  `WorkoutActivityAttributes` is duplicated in the module and the widget target (ActivityKit matches by type
  name) — keep both copies identical. Needs `NSSupportsLiveActivities` + a dev/prod build; iOS 16.2+.
- **Apple Watch app** (`lib/watch.ts` + `modules/hale-watch/` + `targets/watch/`) — a SwiftUI watchOS app
  that's a **remote + display** for the phone's workout engine (no engine on the watch). The transport is
  **WatchConnectivity** — App Groups don't cross devices, so the widget's snapshot trick can't reach the watch.
  Phone→watch: `lib/watch.ts` `buildSnapshot()` (same shape as `liveActivity.ts buildState()` — current
  exercise/set, sets done/total, volume, rest end from `restStore`, the start-menu templates when idle, and the
  same `buildTheme()` accent/surface colors as the widget) is JSON-pushed via the `HaleWatch` native module
  (`updateApplicationContext` + a live `sendMessage` when reachable). Watch→phone: the watch sends commands
  (`startEmpty`/`startTemplate`/`setValue`/`completeSet`/`skipRest`/`finish`/`discard`) + live HR/calorie
  metrics, which `initWatchBridge()` routes onto the **same** `sessionStore`/`restStore` actions the phone UI
  calls — so both devices stay in lockstep and all PR/volume/superset/rest logic is reused. `sessionStore`
  pushes a fresh snapshot (`syncWatch`/`endWatch`) next to every Live Activity call; `themeStore` re-pushes on
  theme change; `_layout.tsx` wires the bridge at launch. Starting a workout on the phone also **auto-launches
  the watch app** into it: `sessionStore` calls `launchWatchWorkout()` → the native module's `startWatchWorkout`
  → HealthKit `startWatchApp(with:)` (guarded on a paired + installed watch; the watch then starts its own
  session via the `active:true` snapshot, `WorkoutManager`'s `guard !running` preventing a double-start). The
  watch runs an **`HKWorkoutSession`** for
  heart-rate-based active calories (also keeps the app alive during rests) — pushed live for the Live Activity
  calorie readout (`watchLiveCalories()`), and, because it's saved to HealthKit, picked up for free by the
  phone's existing post-finish reconciliation (`finishActiveWorkout` → `getActiveEnergyBurned`). Finishing is
  shared via `lib/finishWorkout.ts` (`finishActiveWorkout`, extracted from `session.tsx`). The set-entry UI is
  **steppers + Digital Crown** (no keypad): −/+ step weight by 5, reps by 1, `snapped()` to clean whole numbers;
  the crown uses `sensitivity: .high` so a partial turn moves several detents. Finish/Discard sit in the nav
  toolbar. The **rest screen** is screen content (toolbar stays visible): a ring
  with the countdown centered (`TimelineView` + `Text(timerInterval:countsDown:)`), a Next-set button below, a
  black background. The watch **mirrors the phone's focused cell** — `session.tsx` calls `setWatchFocus()` on
  focus change, and `buildSnapshot` resolves the snapshot's `currentSet`/`currentField` to the focused cell
  (falling back to the first-unfinished set when nothing is focused). **Completing a set *from the watch*
  advances the focus** itself (`handleMessage`'s `completeSet` calls `nextSetCell` → `setWatchFocus`, mirroring
  the phone numpad) — otherwise `currentFocus` would stay pinned on the just-completed set and the watch couldn't
  move past it; re-confirming an already-logged set (the snapshot carries `currentSet.done`) saves edits without
  re-firing rest and still advances. The Swift `Snapshot`/command shapes mirror
  the JS keys in `lib/watch.ts` — keep them in sync. **The `hale-watch` podspec must live in `modules/hale-watch/
  ios/`** or the module won't register in `ExpoModulesProvider` (WCSession never activates — see CLAUDE.md).
  Needs a paid team + a physical watch (App Groups/HealthKit signing; no simulator). Older watches (SE 1st-gen,
  watchOS ≤10) need the watch deployment target at 10.0 + a direct `devicectl` install (Xcode 26 can't prepare
  a watchOS-10 device).
- **Pre-set templates** (`lib/presetTemplates.ts`, no store) — a static list of curated starter
  workouts that reference the bundled catalog by stable **`exerciseDbId`** (not localId). The
  `preset-templates` modal (opened from the Workout library card above Exercise Library) calls
  `addPresetTemplate`, which resolves each id via `WorkoutRepo.getExerciseByDbId` and `saveTemplate`s a
  real, user-owned `WorkoutTemplate` (the preset is just a seed — never linked back).
- `serverStore` — optional server URL + bearer token (+ `lastSyncedAt`); **null by default** (sync inactive
  until set). The token is the **Hale Hub add-on's `api_token`** (no login flow).
- **Snapshot sync** (`lib/sync.ts`) — talks to the optional **Hale Hub** Home Assistant add-on (sibling repo
  `hale-mcp-addon`, which stores a copy of the data + serves it to a local LLM over MCP; see ROADMAP → Done).
  Two directions, deliberately asymmetric so routine sync can never wipe the phone:
  - `syncNow()` is **upload-only** — it `exportData()`s the local DB (a pure read; reuses `lib/backup.ts`) and
    POSTs the JSON to `POST {serverUrl}/sync/snapshot`. **No code path here writes the local DB.** Fired
    automatically on app-background (`_layout.tsx` AppState handler, guarded on `serverUrl`) and from a manual
    **Sync now** button (Settings → Server).
  - `restoreFromServer(mode)` is the **only** write-back path — `GET /sync/snapshot` then `importData(json,
    mode)`. Exposed solely as a confirmation-gated **Restore from server** button (Settings → Server), `merge`
    (additive) by default. `testServerConnection()` still pings unauth'd `/health`.
- `remindersStore` — the **reminders system** (`measurements`/`weight`/`workout`/`food`), a **discriminated
  union on `mode`** so each reminder has its own shape + UI: `interval` (measurements: `every`/`unit`/time/
  `anchorDate`), `schedule` (weight/workout: `weekdays[]`/time), `food` (`times[]`). All have `enabled` +
  `bannerDismissedFor`. **Each individually opt-in** (all off by default); persisted via AsyncStorage at
  **`version: 2`** with a `migrate` (old uniform `frequency/weekdays` → the union) + a `merge` that backfills
  new keys. Drives both scheduled local notifications (`lib/reminders.ts`) and the Dashboard banner
  (`lib/reminderStatus.ts`).

## First-run & onboarding
`settingsStore` carries `onboarded`/`hydrated`. `(tabs)/index.tsx` redirects to `onboarding` once
the profile has hydrated and `onboarded` is false; the wizard (`src/app/onboarding.tsx`) collects
name/units/sex/height/activity/goal, writes the profile, calls `completeOnboarding()`, and returns
to the shell.

**Guided feature tour** (`components/FeatureTour.tsx` + `components/TourMenu.tsx` + `stores/tourStore.ts` +
`lib/tourSteps.ts`). A **driven section walkthrough**: an overlay rendered at the top of `AppShell` that,
per step, calls `navStore.setSection(...)` so the *real* screens slide in behind a docked explainer card
(icon/title/body + a **page label & progress bar** + Skip/Back/Next). A transparent touch-blocker keeps the
live UI non-interactive during the tour. **Tiers & pages:** `tourSteps.ts` groups steps into **pages**
(Getting started / Dashboard / Food / Workout / Health / Settings); each step may be flagged `advanced`.
`tourStepsFor(tier, pageKey?)` flattens them — **Basic** = non-advanced steps (the essentials), **Advanced**
= all steps, and a `pageKey` narrows to one page's full set (the per-page replay). `TourMenu` is the chooser,
opened via `tourStore.openMenu(showPages?)`: **first run** (onboarding) passes `false` for a clean **Basic /
Advanced** choice; **replay** (Settings → Help) defaults to `true`, adding the **jump-to-a-section** list.
`tourStore` is **runtime-only** (no persistence) and holds the **resolved step list** for the active run:
onboarding `finish()` calls `openMenu(false)` so **brand-new** users pick a tour (or dismiss); existing users
reach it via **Settings → Help → "Take the app tour"**. Skip/Done land back on Dashboard → Overview. Steps can carry a `scroll` y-offset;
`FeatureTour` `setSection`s then scrolls the shell via `lib/appScroll.ts` (`AppShell` registers its main
`ScrollView`'s `scrollTo`), so the tour walks **down** each section, not just to its top.

**Tour preview data** (`lib/tourPreview.ts`). So the tour isn't a blank app, `tourStore.startTour()` calls
`beginTourPreview()`, which — **only when the account has no logged data** — loads the demo dataset as a
temporary preview; every tour-end path (`stop`, `next` past the last step) calls `endTourPreview()` to
remove it and restore the prior profile. It's guarded so a real account is never touched (an existing user
replaying the tour sees their own data), the demo's profile fills (`DEMO_PROFILE_KEYS`) are snapshotted and
reverted, and a persisted marker lets `recoverTourPreview()` (called from `_layout` on launch) undo a
preview a force-quit left behind — gated on the `demo:whey-shake` food still being present so a stale marker
can't wipe a real account.

**Developer tools + demo data** (`stores/devStore.ts` + `lib/demoSeed.ts`). Hidden from normal users:
tapping the **version footer in Settings 7×** unlocks `devMode` (persisted), revealing a **Developer** card
with **Load sample data** / **Clear logged data** / **Turn off developer tools**. `loadDemoData(spanDays = 365)`
clears-then-seeds ~1 year of realistic activity for screenshots (the tour preview passes a shorter ~10-week
span to keep its synchronous seed-on-start snappy) — meals composed from the
**enriched base foods** (logged by their `base:<slug>` barcode, so each carries the full OFF-style detail:
micronutrients, Nutri-Score, NOVA, allergens) plus one branded `demo:` shake with additives/labels, a
weight trend (incl. a couple of example **DEXA scans** via `HealthRepo.logDexaScan` so the 3-compartment Body
view lights up) + body measurements, and progressive-overload workouts (via `WorkoutRepo.seedFinishedSession`, which backdates `startedAt`)
that flag PRs as weights climb; fills demographics + goal/weekly-target (`DEMO_PROFILE_KEYS`: height, sex,
birth date, goal weight, weekly target) **only where unset** — without height/sex/birth date `resolveTargets`
can't produce a calorie/macro target, so the calorie ring + macro bars would render empty. All inside `db.withTransactionSync`.
Bulk clears (`{Food,Workout,Health}Repo.clearAll…`) wipe logs/sessions/weigh-ins/measurements but keep the
profile, theme, exercises and base foods.

**Data backup / restore / wipe** (`lib/backup.ts` + `components/SwipeToConfirm.tsx`, Settings → Data &
backup). Local-first means users own their backups: `exportData()` dumps all 13 data tables (`SELECT *`,
excluding `app_meta`) + the persisted stores to JSON, written via `expo-file-system/legacy` and shared with
`expo-sharing`. Import (via `expo-document-picker`) offers **Replace** (wipe + restore an exact clone,
stores included) or **Merge** (`INSERT OR IGNORE` by each table's `localId` PK — adds records, keeps your
current settings); both run in `db.withTransactionSync`. **Wipe** deletes the user's rows + custom
foods/exercises but **keeps the seeded base foods + exercise catalog**, resets the profile (→ onboarding),
and is guarded by an acknowledge `Switch` **plus** a `SwipeToConfirm` drag bar so it can't be accidental.
(`expo-sharing`/`expo-document-picker` are native modules — need a dev build.)

## Helper libs added
- `lib/haptics.ts` — crash-safe expo-haptics wrappers (`tap`/`light`/`medium`/`success`/`warning`),
  used on set-complete, nav taps, the FAB, and finishing a workout.
- `lib/baseFoodsSeed.ts` (+ `assets/foods/base-ingredients.json`) — seeds ~218 common whole foods
  (source `'BASE'`, synthetic `base:<slug>` barcode) so staples are searchable offline via
  `foodSearch`. Seeded in `_layout.tsx` startup alongside the exercise seed. The macros + extended
  micronutrients are pulled from **USDA FoodData Central** (lab-analyzed Foundation/SR Legacy records)
  by `scripts/fetch-base-foods.mjs`, which stamps each food with its `fdcId` and records a
  `scripts/base-foods-fdc.json` lockfile (slug → fdcId/description) so the values are **verifiable**
  (independently spot-checked against the FDC Foundation bulk download by `scripts/verify-base-foods.py`);
  NOVA group + fruit/veg % are curated in the script (FDC has no such classification) and the
  Nutri-Score is computed from the fetched values. Foods also carry curated USDA **household `portions`**
  (Small/Medium/Large + cup/tbsp/tsp/slice/piece/3-oz gram weights from each record's `foodPortions`) →
  tap-to-fill chips in `FoodQuantitySheet`; **allergen** tags (`ALLERGEN_GROUPS`) and derived **diet
  labels** (`dietLabels` → vegan/vegetarian/gluten-free) give base foods the same badges scanned products
  get. The seed converts micros + portions + allergens + labels → `FoodDetails` and **upserts in place**
  (`foodRepo.upsertBaseFood`) gated by
  `BASE_FOODS_VERSION` vs `app_meta`, so bumping the data refreshes existing rows without orphaning
  logged references. (FDC gotchas the script handles: µg nutrient units — `.toUpperCase()` maps the
  micro sign U+00B5 to Greek Mu, so it normalizes both mu codepoints; older Foundation `fdcId`s that
  transiently 404 on the `/food/{id}` detail endpoint → retried, or pinned to SR-Legacy equivalents; and
  a search 400 when a query mixes commas with `/`.) **See `docs/BASE_FOODS.md` for the full add-a-food
  checklist + labeling rules.**
- `lib/sync.ts` — optional server backup **seam**: `testServerConnection(url)` pings `/health`;
  `syncNow()` is a documented stub (full push/pull pending the `apps/api` contract).
- `lib/health.ts` — **cross-platform health seam** (`HealthService` interface + `healthPlatformLabel`).
  Default impl reports unavailable; a native/dev build wires Apple HealthKit (iOS) / Health Connect
  (Android). Surfaced in Settings → "Health". Reads weight history (`getAllWeights` full backfill +
  `getWeightsSince(iso)` cheap incremental), `getActiveEnergyBurned(start, end)` (active calories for
  a workout window; `null` when unavailable → MET fallback), heart rate (`getHeartRateSamples(start,
  end)` BPM series + `getLatestHeartRate()` last ~2 min for the live readout), and — iOS only —
  `subscribeToWeightChanges(cb)` (HealthKit observer query; returns an unsubscribe, `null` where
  unsupported). All return `null`/`[]` in Expo Go / without a watch, so HR UI just hides.
- `lib/healthSync.ts` — **auto-import of weigh-ins** so a weight logged in Apple Health / Health Connect
  shows up without re-tapping "Connect". Gated by `profile.healthWeightSync` (set the first time the user
  connects; migrated on for prior `activeCalorieSource: auto/watch` users). `syncHealthWeights({full,force})`
  reads Health, dedupes to one/day (latest wins), and upserts via **`HealthRepo.upsertWeightFromHealth`** —
  which **never clobbers a hand-logged (`MANUAL`/`DEXA`) or soft-deleted day**, only inserts empty days or
  refreshes an existing `source='HEALTH'` row — then bumps `refreshStore` + `syncWidget()` +
  `syncBodyFatGoalWeight()` when anything changed. Runs on launch + every AppState `active` (`_layout.tsx`),
  and `ensureHealthWeightObserver()` keeps a live iOS observer so new weigh-ins land while the app is open.
  Syncs are **serialized on a promise chain** (a forced full backfill can't be dropped by an in-flight
  incremental run; observer/foreground bursts coalesce into one trailing run); non-finite samples are dropped
  and the incremental read is bounded to the last imported day − 3 days.
  **Opt-in body-fat import** (`profile.healthBodyFatImport`, default off): when on, `runSync` also reads
  `health.getBodyFatSince` (iOS normalizes HealthKit's fraction → %; Android reads Health Connect `BodyFat`)
  and attaches it via **`HealthRepo.upsertBodyFatFromHealth`** — only ever onto a `source='HEALTH'` weigh-in,
  **never a DEXA/hand-logged or missing day**. Enabling it also turns weight sync on (body fat needs a weigh-in
  to attach to). With `bodyFatEstimateBasis: 'dexaOnly'` these imported values are ignored by the estimate anyway.
- `lib/supersets.ts` — pure superset ordering for the active session: `supersetRuns` (maximal runs of
  adjacent same-`supersetGroup` exercises), `buildSetSequence`/`nextSetCell` (round-interleaved set
  order — A1→B1→A2→B2…, which also gives "Next carries into the next exercise" for solo runs),
  `restAfterSet` (rest only after the last exercise in a round), and `supersetLabels` (A1/A2…). Plus
  **`normalizeSupersets(items)`** — a generic invariant enforcer used by both workout stores: a superset
  needs **≥2 adjacent members**, so it clears `supersetGroup` on any exercise with no adjacent same-group
  peer (e.g. removing one half of a pair reverts the other to solo). Returns the same array ref when
  unchanged.
- `lib/bodyComposition.ts` — body-fat math. `leanMassKg(weight, bf%)`; **`estimateBodyFat(baselineWeight,
  baselineBf, currentWeight)`** holds the measured baseline's lean mass constant to estimate current
  BF% as weight changes (accurate on a cut; re-baseline after muscle gain); **`navyBodyFat({sex, heightCm,
  neckCm, waistCm, hipCm})`** is the U.S. Navy (Hodgdon–Beckett) tape estimate, metric form.
- `lib/skinfold.ts` — **Jackson–Pollock caliper body fat.** `skinfoldBodyFat(method, sex, folds, ageYears)`
  sums the required folds (mm) → body density (JP3 or JP7 quadratic regression) → Siri, clamped `[3,70]` like
  `navyBodyFat`. `SKINFOLD_SITES` gives the sites per method+sex (JP3 differs by sex; JP7 shares 7 sites).
  Entered via `app/log-skinfold.tsx` (method + sex + per-site mm, with a live BF% preview) and saved as a
  weigh-in `source='CALIPER'` with the raw folds in `weight_entries.skinfoldJson` (`HealthRepo.logSkinfold`) —
  so it flows through the resolver below as an ordinary **measured** reading (no `computeBodyFatView` change) and
  can be reopened/edited (Health → Weight rows route `CALIPER` entries to `log-skinfold?date=`).
- `lib/proportions.ts` — **wrist-anchored ideal proportions.** `idealProportions(wristCm, ankleCm?)` returns a
  target circumference per measurement site from the wrist (McCallum `chest = wrist×6.5` → chest-percentage
  ratios; golden-ratio `shoulders = waist×1.618`; an optional ankle switches calves/thighs to Steve Reeves'
  anchor). Wrist/ankle are **profile config** (`profile.wristCm`/`ankleCm`, like `heightCm` — not tracked
  sites), entered in the **Ideal proportions** flow (`app/proportions.tsx`, opened from Health → Measure or the
  FAB). "Set all as goals" writes the targets into `profile.measurementGoals` (cm); `proportionProgress()` +
  `frameFromWrist()` drive the current-vs-target table and Small/Medium/Large frame. This replaced the old
  pick-an-anchor `IDEAL` ratio table that lived inline in `HealthMeasure`.
- `lib/bodyFatResolve.ts` — **single body-fat resolver** (`computeBodyFatView(profile)`) shared by
  `screens/HealthBody.tsx`, `goalWeight.currentLeanMassKg`, `GoalsEditor` and (for its trend) `HealthTrends`,
  so the % on screen and the % that drives the derived goal weight can never disagree. It honors two knobs:
  `profile.bodyFatSource` (`'dexa' | 'navy'`, default `'dexa'`) picks which source wins when both exist; and
  **`profile.bodyFatEstimateBasis`** (`'anyMeasured' | 'dexaOnly'`, default `'anyMeasured'`) anchors the
  non-Navy source — `anyMeasured` uses any logged % (`getLatestBodyFatBaseline()`), `dexaOnly` uses strictly
  DEXA scans (`getLatestDexa()`; a latest entry's own % counts as measured only if `isDexaEntry()`), so a
  scale/hand-typed % can't pollute the estimate. When **both** the non-Navy value **and** a Navy estimate are
  available the Body card shows a two-up **`SourceToggle`**; picking one recomputes the whole card **and**
  (via `syncBodyFatGoalWeight()` on change) the derived body-fat-goal weight — previously the toggle was
  ignored by the goal-weight math. The Navy source is gated by `profile.navyBodyFatEnabled` (Settings → Body
  composition; default on).
  **DEXA scans**: a dedicated "Log DEXA scan" flow (`app/log-dexa.tsx` → `HealthRepo.logDexaScan`, stored as a
  weigh-in with `source='DEXA'` + `boneMassKg`/`visceralFatKg`/`boneTScore` columns) unlocks a true
  **3-compartment** Body view via `composition(weight, bf%, boneKg)` → fat + lean soft tissue + bone (FFMI still
  uses fat-free mass). `HealthRepo.getLatestDexa()` carries the ~constant bone mass / T-score forward between
  scans; visceral fat shows the scan value plus a **direction-only** cue from the waist-measurement trend
  (magnitude isn't reliable from waist alone). Nothing appears for users who've never logged a scan.
  **`targetWeightForBodyFat(leanKg, goalBf%)`** = `lean / (1 − bf/100)` — the target total mass to reach a
  goal body-fat % while holding lean mass constant; powers the body-fat goal (below).
- `lib/goalWeight.ts` — **body-fat-goal ⇆ goal-weight bridge.** The goal can be expressed two ways
  (`profile.goalMode`: `'weight' | 'bodyfat'`). The whole weight/calorie/pacing/chart engine reads one field,
  `profile.goalWeightKg`, so in **body-fat mode** that field is kept *derived & fresh*: `currentLeanMassKg`
  (now the **same `computeBodyFatView`** the Body card uses, so it honors `bodyFatSource` + `bodyFatEstimateBasis`)
  feeds `targetWeightForBodyFat`, and `syncBodyFatGoalWeight()` recomputes + persists `goalWeightKg` (only when
  changed, so it converges). Called after every weigh-in / DEXA (`log-weight`, `log-dexa`, `HealthBody.logReading`),
  on Goals-editor focus / goal-mode or goal-BF edit, on the Body-card source toggle + the Settings estimate-basis
  toggle, and after a Health body-fat import. **Editing** a logged reading: `HealthWeight` recent rows tap into
  `log-weight?date=` (edit mode) — `HealthRepo.updateWeightEntryValues` changes weight/body-fat **in place**,
  preserving `source` + DEXA columns (a blank body-fat field clears just that reading); the row still swipes to delete. The Goals editor shows the derived weight read-only; weight mode is
  unchanged. No downstream rewiring — by design only the *input method* differs.
- **Progress photos** (`lib/progressPhoto.ts` + `weight_entries.photoUri` + `app/photo-compare.tsx`) — attach a
  body photo to a weigh-in. Storage mirrors the **avatar** (`lib/avatar.ts`): store only a **filename** on the
  row and re-derive the absolute URI at display (iOS container UUID changes on update), but in a dedicated
  `Documents/progress-photos/` dir. `pickProgressPhoto('camera'|'library')` requests the matching permission
  (Alert → Open Settings when permanently denied), `launchCamera/ImageLibraryAsync` then **`await File.copy`**
  (copy is async in expo-file-system 56) into the dir; `resolveProgressPhotoUri` resolves by basename (null if
  the file is gone); `deleteProgressPhoto` / `clearProgressPhotos` reclaim files. `HealthRepo`: `setWeightPhoto`,
  `getWeighInsWithPhotos`, and `deleteWeightEntry` now also **nulls `photoUri`** so a re-logged date can't revive
  a dangling ref. The edit screen (`log-weight.tsx`, edit mode only) adds/views/removes the photo; `HealthWeight`
  rows show a photo icon; `photo-compare.tsx` (a `fullScreenModal`) is a full-screen, edge-to-edge viewer +
  **Compare with…** picker (only weigh-ins that have photos). Photos are **pinch-to-zoom / pan / double-tap**
  (`components/ZoomableImage.tsx` — gesture-handler + reanimated, pan clamped to the image edges), and the two
  compare either **side by side** (each zoomable) or as a draggable **before/after slider** (a mode toggle;
  the divider is stored as a 0–1 fraction so rotation keeps its position), ordered oldest→newest with the
  weight change over the span. **Gotcha:** a native-stack modal renders outside the app-root
  `GestureHandlerRootView`, so this screen wraps its own — without it the gestures silently no-op (same fix as
  `session.tsx`/`measurements.tsx`). Photos are **device-local**: not synced, not in the JSON backup (only the
  filename is, so a cross-device restore resolves to null — the file is absent), and purged on the full data wipe
  (`backup.ts`). **Rotation**: the app is portrait-locked at the root (`lib/orientation.ts` `lockPortrait`, called
  in `_layout.tsx`), but the compare view **unlocks landscape while two photos are shown** (`allowRotation` when a
  second photo is picked; re-locks portrait for the single view + on exit) so side-by-side fills a wide screen.
  Needs `orientation: "default"` in `app.json` (iOS Info.plist must allow the orientations) + the
  `expo-screen-orientation` native module → **a new build**; the helper lazy-requires + guards it, so a JS-only
  OTA onto an older binary simply no-ops (no rotation, no crash) until that build ships.
- `lib/load.ts` — **per-side load** for volume. `defaultPerSide(equipment)` (true for Dumbbell/Kettlebell),
  `isPerSide(ex)` (explicit `exercise.perSide` override else the equipment default), `loadFactor(ex)` (×2
  for per-side, else ×1; **forced to ×1 when `exercise.unilateral`** since both arms are logged as
  separate sets). A two-arm dumbbell logs per-hand weight, so volume = `weight·reps·loadFactor`.
  Applied in `WorkoutRepo` everywhere volume is computed (`finishSession`, `getVolumeBySession`,
  `getExerciseSessionHistory`, `mapSession`) so **past sessions recompute correctly** too; 1RM/top-weight
  stay per-hand. Overridable per exercise on the detail screen (`WorkoutRepo.setExercisePerSide`).
- **Exercise catalog & seed** — `scripts/seed-exercises.mjs` builds `assets/exercises/catalog.json` from
  oss.exercisedb.dev by walking the list endpoint's **`after=<nextCursor>`** cursor (the only working
  pager — `cursor`/`offset`/`page`/`limit` are ignored), pulling all ~1500 with GIFs. Two cleanup passes
  normalize the raw set: it **de-bakes** attachment names via shared `scripts/lib-debake.mjs` (only when the
  cleaned name stays unique), then **curates** via `scripts/lib-curate.mjs` (`curate()`) down to ~1270 —
  dropping gimmick families (stability/medicine/BOSU ball, ab wheel, cardio machines), reclassifying
  mislabeled equipment (Sled→Machine leg-press, Lever→Machine), stripping cosmetic/surface tags + mojibake
  from names ("…on Exercise Ball", "(male)", "- X Variation", "V. 2", parentheticals) under a *Balanced*
  policy that keeps real variations, then de-duping the collapsed names (keeping the GIF-bearing row). Re-run
  on the committed catalog with `node scripts/curate-exercises.mjs --write` (idempotent; dry-run without
  `--write`); `scripts/coverage-check.mjs` flags any missing common staple. `lib/exerciseSeed.ts` imports the
  catalog on launch (concatenated with a hand-curated `assets/exercises/extra.json` — non-API machines and
  popular staples ExerciseDB lacks, with stable `hale-*` ids so they're never clobbered when the script
  regenerates `catalog.json`, and upsert/prune alongside it); it reseeds when empty, duplicate-bloated, stale,
  or the **`SEED_VERSION`** changed,
  **upserting in place by `exerciseDbId`** so localIds (and the templates/sessions that reference them)
  survive — `WorkoutRepo.upsertExercise` updates only catalog columns, preserving user overrides
  (perSide/unilateral/leadSide), then `pruneSeededExercisesNotIn` drops removed entries.
- **Exercise search/filter** — `app/exercises.tsx` is the picker (browse, or multi-select when opened with
  `?pick=`). Free-text search matches **name OR equipment** (`WorkoutRepo.searchExercises`), so typing a
  machine ("smith machine", "cable", "sled") surfaces exercises on it. Two chip rows filter on top: muscle
  group (`getDistinctMuscleGroups`) and equipment (`getDistinctEquipment`, most-common first), AND-ed together.
- **Attachments & per-arm** — `lib/attachments.ts` (cable attachment list + `supportsAttachment`,
  cable-only) and `lib/unilateral.ts` (pure L/R set-list transforms: expand/collapse/append/remove/
  reorder/renumber). A cable **attachment** is chosen per performance and stored on
  `session_exercises`/`template_exercises`; **history/PRs/ghosts are keyed on (exercise + attachment)**
  (`getLastSetsForExercise`/`getBestEpleyForExercise`/`getExerciseSessionHistory` take an optional
  attachment). **Per-arm** is a per-exercise default (`exercises.unilateral`/`leadSide`); each logical set
  becomes flat L/R rows tagged `exercise_sets.side`, and `supersets.restAfterSet` defers rest until the
  second arm. A **coaching note** is another global per-exercise field (`exercises.coachingNote` +
  `coachingNoteHidden`; `setExerciseCoachingNote`/`…Hidden` + `sessionStore.setCoachingNote`/`…Hidden`) — a
  technique cue rendered as a banner on the session exercise card every workout, with a per-exercise persisted
  hide/show; distinct from the per-performance `session_exercises.notes`, and (like the other user overrides)
  preserved across a catalog reseed by omission from `upsertExercise` + aliased into the `getTemplates` JOIN so
  from-template workouts carry it. Custom exercises: `searchExercises(onlyCustom)`, `deleteCustomExercise` (refuses seeded
  rows), `getExerciseUsage` (delete confirm).
- `lib/renphoTape.ts` — **Renpho RF-BMF01 smart tape measure** (BLE) integration via `react-native-ble-plx`.
  `useRenphoTape()` hook exposes `{ status, reading, error, start, stop }` and is **continuous**: it scans
  the whole time the screen is open and **auto-reconnects** — the tape powers itself off when idle, so on
  disconnect it simply resumes scanning and re-links the moment it's switched back on. Everything is driven
  by a **BLE power-state listener** (`onStateChange(…, true)`): the *only* hard error (`status='error'`) is
  the phone's Bluetooth being off, which **auto-recovers** when it's turned back on; a missing tape is not
  an error, just "scanning" + an on-screen prompt to ready the tape. A `closingRef` guards the device's
  `onDisconnected` so an intentional stop/unmount doesn't trigger a phantom rescan.
  - **Device match:** the tape advertises its name as **`ES-Tape`** (and `serviceUUIDs` is null in the
    advert), so matching is by **name, normalised** (`normalizeName` strips case + non-alphanumerics, so
    `ES_TAPE`/`ES-Tape`/`es tape` all match) — an exact `=== 'ES_TAPE'` compare silently failed.
  - **`parseTapePacket`** decodes the reverse-engineered ASCII frame (service `0783B03E-…-CB7`, char `…CB8`),
    e.g. `*03140;00000;0000PI`: `x[1..5]` low-nibble digits are **hundredths of a cm** (`÷100`, e.g. `03140`
    → 31.40 cm); `x[17]&1` = tape's confirm button. **The tape always transmits cm**, even when its own
    display is in inches — `x[18]` (`'M'`/`'I'`) is the *display* mode only and must **not** trigger a unit
    conversion (an earlier `×2.54` on `'I'` double-converted every reading by 2.54×). Display conversion to
    the user's units happens at the view edge as usual.
  - Needs a **dev build + a physical device** (no Bluetooth on emulators/simulators).
- `lib/scales/` — **pluggable Bluetooth kitchen-scale layer** (same `react-native-ble-plx` pattern as the
  tape). A `ScaleAdapter` (`types.ts`) is mostly declarative — match rule + notify UUIDs + a `parse(bytes)`
  → **grams-normalized** `ScaleReading` (so the rest of the app never sees a scale's g/oz/ml display unit) +
  optional `init`/`tare`. `registry.ts` lists adapters; `esn00.ts` is the **Renpho ES-SNG01 / Etekcity ESN00**
  (VeSync) driver — service `0x1910`, notify `0x2c12`; the `0xD0` measurement frame is `[sign][weight BE16]
  [unit][stable]`, grams = weight ÷ 10, and the **unit byte converts oz/ml→grams** (so it adapts to whatever
  the scale is set to). `useScale({ simulate })` mirrors `useRenphoTape` (scan → match → connect → live grams,
  auto-reconnect) and adds **software tare** (offset fallback when no BLE tare) + a **`simulate`** mode (mock
  pour-and-settle weight, works in Expo Go). The live grams drive the amount in `FoodQuantitySheet`
  (`ScaleWeighBar` strip → macros update live) + custom-food's serving size; **Settings → Bluetooth scale**
  (`app/scale.tsx`) is a connect/test screen with a **raw-frame inspector** to confirm a new scale's layout.
  Add a scale = one adapter file + a `registry` entry. *(The ESN00 frame header/checksum + the `0xC1` tare
  command aren't confirmed yet — `parse` signature-scans for the `0xD0` type and software-tare covers it
  until the inspector confirms the real frames on hardware.)*
- `lib/activities.ts` — MET table plus `caloriesBurnedFromDuration(min, kg, met=STRENGTH_MET)`, the
  no-watch fallback estimate for workout calories.
- `lib/nutritionOcr.ts` — **on-device Nutrition Facts OCR** for the Custom Food "Scan label" flow.
  `recognizeNutritionLabel(uri)` runs Google ML Kit text recognition
  (`@react-native-ml-kit/text-recognition`, fully offline — no cloud/LLM cost) then hands the raw text to
  the **pure, unit-testable `parseNutritionText`**: a keyword/number heuristic (mirroring `offNutrients.ts`'s
  style) that pulls the standard U.S. label fields (serving, calories, protein, carbs, fat, sat fat, fiber,
  sugar, sodium-as-mg). Every field optional — the screen prefills an editable form and never auto-saves.
  Needs a dev build + physical device (native module; absent in Expo Go, where the flow alerts gracefully).
  Now also the **fallback** for the on-device AI path below.
- `lib/llm/` + `lib/nutritionVision.ts` + `lib/aiConfig.ts` — **on-device AI label scanning**: feeds the
  label **photo straight to Gemma 4 E2B vision** (no OCR) via **`llama.rn`** (llama.cpp) and returns the same
  `ParsedNutrition` shape, so `custom-food`'s `applyParsed` is reused unchanged.
  - `llm/gemma.ts` — the llama.rn wrapper. `describeImageJson()` does `initLlama` + `initMultimodal(mmproj)`,
    sends one user turn (text + `image_url`; **Gemma has no `system` role** — instructions go in the user
    turn), constrains output with `response_format: json_schema` (→ GBNF grammar), and **loads + `release()`s
    the context per scan** to bound the ~2.5–4 GB resident RAM. **Reasoning is on** (`reasoning_format:'auto'`
    + `thinking_budget_tokens`, returns `content` with the think block stripped) but **toggleable** — off ⇒
    `enable_thinking:false` + smaller `n_predict`, much faster.
  - `llm/models.ts` — model catalog (`MODELS`): Gemma 4 E2B **Q4 "Balanced" / Q3 "Smaller"**, each = main GGUF
    + a shared `mmproj` projector, with `sizeLabel`/`minRamGB`. `llm/modelManager.ts` — download (legacy
    `createDownloadResumable` for progress + cancel), delete, `isModelReady`, and a tiny non-persisted
    `useModelDownload` Zustand store both onboarding + Settings subscribe to. Files live under
    `Documents/ai-models` — **never bundled** (~2 GB first-run download). `llm/nutritionSchema.ts` is the
    JSON schema + prompt hint.
  - `nutritionVision.ts` — `scanLabel(uri, cfg)` **dispatches on `cfg.provider`** (`profile.aiProvider`:
    `'off' | 'device'`). Device path: resize (`expo-image-manipulator`) → `describeImageJson` →
    **`parseVisionJson`** (pure, testable: strips fences, JSON-parses, **range-validates** each field, drops
    out-of-range). Any failure / empty / not-ready → falls back to OCR; `ScanResult.aiError` surfaces *why* so
    a silent fallback is visible (the prompt itself is a synonym map — Total Sugars→sugar, EU Salt→sodium×400,
    "Serving size" vs "Servings per container", prefer the gram weight). **Extensible**: an API provider
    (Gemini key / self-hosted server) is a new `else if` + enum value + settings chip, same `ParsedNutrition`.
  - `lib/aiConfig.ts` — **`AI_ENABLED`** (build-time flag, from `extra.aiEnabled`) + `DEVICE_AI_SUPPORT`
    device-guidance text. `AI=0` builds strip `llama.rn` (autolinking via `react-native.config.js`, plugin +
    entitlements via `app.config.js`) and `AI_ENABLED` hides every AI surface; `AI_MEM=1` adds the memory
    entitlements for local paid-team testing (see README + CLAUDE.md). Settings → "AI label scanning"; the
    profile carries `aiProvider` / `aiModelId` / `aiThinking` (with a migration from the old `aiVisionEnabled`).
- `modules/hale-apple-ai/` + `lib/llm/appleAi.ts` — **Apple Intelligence** (`aiProvider: 'apple'`), the model built into
  iPhone 15 Pro and newer. The Swift module has three calls: `status()` (ready / off / downloading / unsupported, and
  whether it can see photos), `readLines()` (Vision's document reader: text + boxes) and `ask()` (prompt + optional photo +
  a list of fields → JSON, guided by a schema built at run time, greedy so the same label gives the same answer). JS owns the
  prompts and fields. `toRows` (pure) puts lines back into printed rows. With photo support (iOS 27, built with Xcode 27)
  the photo and text both go; if that fails the text is tried alone, then the basic reader with `aiError`. The answer goes
  through the same `parseVisionJson` / `parseMealJson`. `labelAddsUp` flags calories that can't match the macros, for every
  AI reader. Onboarding picks it by default when it's ready; existing users keep their choice.
- `lib/reminders.ts` + `lib/reminderStatus.ts` — the **reminders system** (driven by `remindersStore`).
  `reminders.ts` orchestrates `expo-notifications`: `configureNotifications()` (handler, called once at
  module load in `_layout.tsx`), `ensurePermission()`, and **`syncScheduledNotifications(reminders)`** which
  cancels all app-scheduled notifications and reschedules per **mode**: `schedule` → DAILY (all 7 weekdays)
  or one WEEKLY trigger per weekday (Expo weekday = `(jsDay % 7) + 1`); `interval` → a one-shot DATE trigger
  at the next occurrence (`nextOccurrence`, calendar math for months/years, anchored to the last measurement
  via `healthRepo`); `food` → one-shot DATE triggers for today's remaining times **only while unlogged**
  (`foodRepo.getDayTotals`) + tomorrow's. Re-armed on each sync; wrapped in try/catch so it no-ops in Expo
  Go. Callers: `_layout` on launch, the reminders screen on edit, `backup` on import, and the **Dashboard
  focus refresh** (which reconciles a smart food reminder once you've logged). `reminderStatus.ts` is
  **pure**: given a `ReminderContext` (today, `nowMinutes`, last-logged dates, today's calories) it decides
  which reminders are "due" per mode (schedule = scheduled weekday + outstanding; interval = ≥ one interval
  since last measurement; food = nothing logged + earliest time passed) — `dueReminders` / `topDueReminder`
  (priority measurements > weight > food > workout).
  Local-only — so `plugins/withoutPushEntitlement.js` strips the `aps-environment` entitlement that
  prebuild's bundled `expo-notifications` plugin adds. **Push Notifications is the one capability a
  personal/free Apple team can't sign** (independent of paid status / HealthKit), so stripping it lets the
  normal `npm run ios` build sign on a personal team. Android `POST_NOTIFICATIONS` comes from the module's
  own manifest. The strip mod runs *after* the notifications plugin in the entitlements chain (it's
  registered earlier, and the last-registered mod runs first), so the key it deletes stays deleted.

## Components added
- `components/Dropdown.tsx` — reusable anchored dropdown pill (icon + label + chevron → a positioned
  menu with a check on the current value). Visibility and position are **separate state** so the menu
  doesn't flash back to the top-left corner during the fade-out close (same fix applied to `KebabMenu`).
  Wrapped by **`AttachmentDropdown`** (cable-only; auto-hides otherwise), **`PerArmDropdown`** (Both /
  L-first / R-first), and **`LoadDropdown`** (Total / Per side ×2) — used inline under the exercise name
  in `session.tsx`, in `template/new.tsx`, and in the exercise detail "Logging defaults" card.
- `app/guide.tsx` + `lib/guideContent.ts` — searchable in-app **How it works** guide (Settings → How it works):
  ~12 hand-written sections filtered live across title/body/keywords/tips.
- `components/MuscleMap.tsx` — anatomical front/back body (`react-native-body-highlighter`) shaded by
  weekly sets vs target (Stats tab).
- `components/MonthCalendar.tsx` — month of day blocks, shared by every calendar popup (Food, History, stats
  ranges, `DateField`). `marked` as a Set fills days evenly, as a Map (0 to 1) fills them by amount.
- `components/mono/*` — the redesign's building blocks: `Hero` (giant number), `Blocks` (the day as meal
  blocks), `Meter`, `MacroRow`, `Ticks`, `Bars`, `StatTile`/`TileGrid`, `PlanCard`, `LoudPanel` (wins only),
  `Columns` (two columns when wide), `AreaChart`, `WeekStrip`, `SearchField`, `HeatGrid`.
- `components/ui/form.tsx` — `FormPage`, `NumberTile`, `NumberRow`, `NameInput`, `TextField`, `SwitchRow`, `ChoiceRow`.
- `components/trainer/Trainer3D.tsx` + `components/ExerciseDemo.tsx` — the 3D exercise demo (WebView page
  built from `trainer/`), with a pause button; a plain icon if WebGL is missing.
- `components/BodyFigure.tsx` — the shaded anatomy body (paths in `lib/anatomy.ts`) with a tape ring at every
  measured spot, mirror view (your left on the left). `BodyFigure` is the whole body (Body → Measure, Ideal
  sizes, tape view); `BodyZoom` glides in to one spot and adds a dotted ring for an earlier size.
- `app/spot/[site].tsx` — one spot, opened by tapping it: size, `BodyZoom`, change per period, trend, goal, ideal.
- `components/session/*` — `SwapSheet` (ranked by `lib/alternatives.ts`), `WarmupSheet` + `PlateBar` (`lib/plates.ts`).
- `app/workout-summary.tsx` — asks for effort (`EffortSteps`, 1 to 10, stored on the session), then the recap:
  `components/finish/BlockTower` + `CompareBars`, numbers from `lib/workoutRecap.ts` (last time = same name).
- `components/MeasureSheet.tsx` + `TapeRuler.tsx` — measuring one spot by hand on a sliding tape. Each spot **saves
  on its own** right away; `/measurements?site=waist` opens straight at one. `TapeMeasureView` is the Bluetooth
  version: the tape's button saves on its rising edge, `clearMeasurementSite` takes a save back.
- `components/ActivitySuggestions.tsx` — MET-based "how to hit it" options (`lib/activities.ts`).
- `components/SwipeToDelete.tsx` — standard swipe-left → red Delete + confirm for user logs
  (food items, weight entries, measurements, history). Built on gesture-handler `ReanimatedSwipeable`;
  the button tracks the finger via `useAnimatedStyle`. `lib/avatar.ts` picks a profile picture
  (`expo-image-picker`), copies it into the document dir, and **stores only the filename** — display sites
  resolve the live absolute URI via **`resolveAvatarUri`** (iOS's container path changes on update, so a
  persisted absolute URI would dangle — that was the "photo vanishes after every update" bug).
- `components/BottomSheet.tsx` — **shared draggable bottom sheet** (the one place that owns sheet
  behavior). Slides up on `visible`, a full-screen dim backdrop whose **opacity is driven by the
  sheet's `translateY`** (fades in/out and lightens as you drag), a **pull down from anywhere on it** to
  dismiss (gesture-handler `Pan`, in its own `GestureHandlerRootView` because a Modal is a separate window),
  an absolute tap layer to dismiss, and a `maxHeight` cap that keeps the top edge below the notch. Stays mounted through the
  slide-out (internal `mounted` state) so closing always animates — whether from the grab gesture,
  the backdrop, a child button calling `onClose`, or the parent flipping `visible`. Vertical scrolling inside
  a sheet uses **`SheetScroll`** (same file): it scrolls as usual, and once at its top a pull moves the sheet.
- **Card pages on iPhone**: `PageInsets` in `app/_layout.tsx` zeroes the top safe-area inset for pages in
  `CARDS` (and plain pages opened from one), because iOS already starts them below the clock.
- `components/UnitDial.tsx` — the unit as a dial beside the number (roll or tap). Units come from
  `lib/foodUnits.ts` `unitsFor(food)`: the food's own serving first, then its pieces (egg, slice, can, package),
  then weight and volume. **Every food offers grams**; when only an estimate is possible the sheet says so.
  `foodSearch.withServing` asks Open Food Facts once for the serving words a search result lacks.
- `components/FoodQuantitySheet.tsx` — shared quantity editor (unit conversion + live nutrition +
  day-progress projection), used by `add-food` (logging), `FoodToday` (editing a logged item), and the
  **recipe editor** (`recipe/new` — adding/editing an ingredient opens the same sheet so amounts are
  grams/oz/servings/portions, not just whole servings; `onSubmit`'s servings multiplier is stored as the
  ingredient's `quantity`, a `REAL`). `hideDayContext` drops the day-total toggle + calorie-goal bar for
  the recipe case (no "day"). The recipe editor adds ingredients via a **full-screen search overlay**
  (a `+ Add ingredient` button → pinned input + scrolling `FlatList`, so the keyboard can't cover it —
  fixing the old inline box) that runs the **same `searchFood` local + Open Food Facts search as
  `add-food`** (debounced, stale-guarded); a picked OFF product is persisted via `ensureFoodItem` on
  submit (its `localId` backfilled onto the candidate to dedupe re-taps), then referenced as the
  ingredient. Android hardware-back closes the overlay (a `BackHandler`, since it's a plain `View` not a Modal). Edit mode passes `baselineQty` to strip the existing entry from the projection. It sits in the
  shared `BottomSheet`; embeds `FoodDetails` for OFF rich data. For
  a recipe with a `servingWeightG`, the sheet offers a `g` unit so recipes log by weight.
- `app/recipe/log.tsx` — adding a recipe to a meal (opened from `add-food` with `from=add`, and from the Recipes tab).
  Steps: pick a way → `weigh` (ingredients, any order) → `review`; or `pot` → `bowl`; or `left` (leftovers). The numbers
  are pure functions in `lib/recipeWeigh.ts`; `lib/useWeigher.ts` is one weight from a scale or typed in;
  `components/WeighRing.tsx` draws it. Whatever is weighed is saved as a **batch**: a hidden `recipes` row (`deleted = 1`,
  `batchOf`, `batchDate`) holding the real amounts, logged through `recipeLocalId`, so totals, copies, saved meals and
  backups need nothing special. What's left of a batch is its servings minus its logs (`getLeftovers`, 7 days).
  `recipe_ingredients.whole` (null = guess by name) marks things with no exact weight to hit.
- `components/FoodDetails.tsx` — `FoodBadgeRow` (diet/allergen badges + Nutri/NOVA/Eco score chips)
  and `FoodDetailSections` (expandable per-serving nutrient list + ingredients/additives), driven by
  a `FoodDetails` blob and scaled by the chosen servings.
- **Water tracking** (optional; `profile.trackWater`, off by default so it never clutters the log) — a
  `water_logs` table (append one row per quick-add, mirrors `food_logs`) + `WaterRepo`
  (`addWater`/`getWaterTotal`/`deleteLastWater`/`getDailyWater`), amounts stored in **ml**. A gated
  `<WaterCard>` on **Food → Today** (below the meals) shows a progress bar vs `profile.waterGoalMl` with
  quick-add pills (glass/bottle) + undo, reloaded in `FoodToday`'s `refresh()` on focus. Converts to fl oz at
  the display edge (`units.ts` `mlToDisplay`/`toMl`/`FL_OZ_ML`, `UNIT_LABELS.volume`). Settings →
  **Water tracking** card toggles it + sets the goal. Included in backup (`backup.ts` `TABLES`) + the data-wipe.
- **New food** (`custom-food`): the + beside the barcode button in Food > Search and in `add-food`. It takes the search text as `name`,
  and `getRecentFoodItems` lists a food you made before its first log.
- **Logging shortcuts** (all in `FoodRepo` + `FoodToday`/`add-food`): a `food_log` row is a food item,
  a recipe, **or** a **quick-add** custom entry (nullable `food_logs.custom*` columns — a bare
  calorie + optional macros with no food, for restaurant meals; reached from the Food FAB / add-food →
  `app/quick-add.tsx`). Every totals query coalesces `fi.<macro>` → `customCalories`/etc. **Copy
  meal/day** (`copyMeal`/`copyDay`) re-logs a chosen source day's items into today (meal-section kebab /
  date-header kebab → pick the day on the calendar); picking a day then opens an **item-selection sheet**
  (`copyLogsByLocalIds` re-logs just the checked items — all pre-checked). **Drag a logged item to another
  meal**: each row is a `DraggableFoodRow` (long-press-activated `Gesture.Pan` + reanimated, nested around
  the existing swipe-to-delete/tap-to-edit) that lifts and drops onto a measured meal card → `updateLogMeal`. **Saved meals** (`saved_meals` +
  `saved_meal_items`) bundle a meal's items under a name (meal kebab → "Save as meal") and **fan out**
  into individual editable logs when re-added from add-food (`addSavedMeal`) — distinct from a recipe,
  which logs as one combined entry. Saved meals are editable in `app/saved-meal.tsx` (add-food row kebab →
  "Edit meal"): rename, per-item servings steppers, remove items (`renameSavedMeal`/`updateSavedMealItem`/
  `removeSavedMealItem`).
- `components/TapeMeasureView.tsx` — the **Renpho tape** measuring UI (swapped in from `measurements.tsx`
  via a mode toggle). Back button, a live **connection indicator** (dot/label from `useRenphoTape().status`),
  a big bold **live reading** (2 decimals) in the user's unit, body-part selector chips (selected = indigo;
  measured = green ✓), the `BodyFigure` guide, a **Save** button (persists via
  `HealthRepo.upsertMeasurementSite` into one daily snapshot, then auto-advances to the next unmeasured
  site), and a "This session" list with green dots for measured parts. Connection UX matches the
  **continuous-scan** hook: while not connected it shows a *"turn your tape on and pull it out — it'll
  connect automatically"* prompt (no manual connect button); the only error path is **Bluetooth off**,
  which shows the message + a **Try again** button and auto-recovers when BT returns.
- `components/ReminderBanner.tsx` — the dismissible **Dashboard reminder nudge**: per-reminder icon +
  title + CTA, tap routes to the action (Measure / Log weight / Log food / Start workout), the X dismisses
  it for the day. The Dashboard (`DashboardOverview`) computes the single `topDueReminder(...)` in its
  focus `refresh` and renders at most one banner at a time.
- `components/TimeField.tsx` — JS-only tappable **time picker** (consistent with `DateField` — no native
  datetime dependency, works in Expo Go): opens a popup with hour/minute `StepperField`s and displays
  12-hour AM/PM via the exported `formatTime(hour, minute)`. Used by the Reminders screen.

## Navigation shell (`src/navigation`)
The main app area is **not** an expo-router tab bar — it's a single custom shell
(`AppShell.tsx`) recreated from the design mock (`FitSelf Design System/ui_kits/app`):
- **`AppHeader`** — the section's title (the date on Today), its sub-tabs as plain words, and the goals and
  profile buttons.
- **`BottomNav`** — the four sections, always in the same place, around the center "+". At 600pt and wider it
  is a side rail. **Hidden on Settings**.
- **`QuickActionsSheet`** — section-specific quick actions opened by the "+": the first action is the big light
  block, the rest are tiles. The live line under each comes from `navigation/quickActionNotes.ts`.
- **`config.ts`** — `SECTIONS`, per-section `SECTION_TABS`, `LAUNCHER`, `FAB_ACTIONS`.
- **Exiting modal routes back to the shell** — routes pushed over `(tabs)` (`session`,
  `workout-summary`, `template/new`) set the target section on `navStore` then **`router.back()`** (pop
  the modal to reveal the already-mounted tabs underneath). Using `router.replace('/(tabs)')` instead
  stacks a *second* tabs screen → a "land on the page, then wipe back to it again" double transition.
  Only `onboarding` uses `replace('/(tabs)')`, because it was itself *reached* via replace.
Section bodies live in **`src/screens/*`** as plain content fragments (no `Screen` wrapper); the
shell provides the scroll area, header, and bottom bar. Each still reads on focus via
`useFocusEffect`. Sub-tabs: Dashboard (Overview/**Reports**), Food (Today/Recipes/Search/**Stats**),
Workout (Library/History/Exercises/**Stats**), Health (Weight/Body/Measure/**Stats**) — each section's
**Stats** tab is the far-right sub-tab, consistently named, and shares the `DateRangeBar` controls (Food
Stats = `FoodTrends`, Workout Stats = `WorkoutStats`, Health Stats = `HealthTrends`). Goals are one page,
`app/goals.tsx` (`/goals?tab=weight|food|training`, `components/GoalsEditor.tsx`), opened from the target button
in `AppHeader` on the tab that fits the section.
- **Shared date-window controls** (`lib/useDateRange.ts` + `components/DateRangeBar.tsx`) — used by
  **Dashboard Reports** and all three section **Stats** tabs (`FoodTrends` / `WorkoutStats` / `HealthTrends`)
  so they behave identically and recompute for the same selected window. `useDateRange(initial)` owns the
  window `[fromIso, endIso]` (the source of truth; `periodKey` is just the segment highlight) and exposes
  `days`/`isCurrent`/`rangeLabel`/`fmt` + actions (`selectPeriod`/`jumpToday`/`goBack`/`goFwd`/`jumpEnd`/
  `setCustom`). `DateRangeBar` renders the **full-width segmented presets** (Week / Month / 3 Mo / Year)
  plus the **navigator toolbar**: ‹ › page by the window length, a tappable range label → `MonthCalendar`
  jump, a **calendar-range icon** for a two-step start→end custom pick, and a **clock icon** to jump back to
  today. `FoodRepo.getRangeNutrition(from,to)` (one aggregate over logged days, folding recipe logs) returns
  avg **calories + macros + fiber/sugar/sodium/sat-fat**, powering both screens' averages.
- **`screens/DashboardReports.tsx`** replaced the old Goals sub-tab: a cross-domain **at-a-glance digest**
  using the shared controls above. The calorie trend is bucketed to ≤180 points so long custom ranges stay
  cheap. All stats are computed for the selected window (default ending
  today), so paging back shows that period: nutrition averages (`FoodRepo.getRangeNutrition`),
  workouts/volume/PRs, days-active, calorie trend, and
  **window-aware weight** (`healthRepo.getWeightEntries(from,to)` → current/avg/change as of the window
  end; ETA + pace via `computeStats` only on the current period). Body-fat/lean/fat/BMI/FFMI via
  `bodyComposition.ts`. The **`MuscleMap` balance covers the whole window with a target scaled to its
  length** (`12 sets/wk × weeks`), so the colour fade reads consistently from a week to a year. Reuses
  the `components/mono` kit and `MuscleMap`; "see detailed" rows route via
  `setSection` into the Food / Workout **Stats** tabs and Health.
- **`screens/HealthTrends.tsx`** (Health → Stats) adds a **Body fat** card alongside the weight/measurement
  deltas: start / current / change over the window + a bar **sparkline**. Each weigh-in's body fat comes
  from `bodyComposition.bodyFatForEntry(entry, baseline)` (measured value wins, else a lean-mass estimate
  from the last *measured* baseline — same priority as the Body subview), giving a continuous series; if no
  weigh-in yields one it falls back to a **U.S. Navy** series computed from the window's tape measurements.
  The card labels its method (Measured / Estimated / U.S. Navy). The weight card's 4th cell is a weekly rate.
- **Settings** — `SettingsView` is an index of rows with a search over keywords. Each row opens a small page
  from `screens/settings/` through `app/settings/[page].tsx`. Tapping the version 7× reveals the developer page.

## Routing (`src/app`, expo-router, file-based)
- `(tabs)/` — a single `index` route rendering `AppShell`; `_layout.tsx` is a plain Stack (the
  old per-section tab screens were removed). Cross-section navigation goes through `navStore`.
- Modals: `add-food`, `custom-food`, `exercises` (also a picker via `?pick=session|template`),
  `measurements`, `template/new`, `recipe/new`, `exercise/new` (custom exercise),
  `goal-phases`, `exercise-reports`, `exercise-progress`, `reminders`, `tip`.
- `tip` — the iOS **"Buy the dev a coffee"** StoreKit tip jar (`lib/iap.ts` `useTipJar` → `expo-iap`
  consumables; coffee tiers + confetti). Opened via `openSupportFlow()` (which opens the Ko-fi link on
  Android only, from `support.android.ts`; iOS code never contains it). Tips unlock nothing and
  need no server; see `docs/IAP-TipJar.md`. Wording is "tip"/"coffee", never "donation" (Apple 3.1.1 vs 3.2.2).
- `custom-food` — manual food create; its **"Scan nutrition label"** action opens an in-screen
  `CameraView` capture overlay → `lib/nutritionOcr.ts` → prefills the form fields (Feature: on-device OCR).
- `reminders` — the **Notifications & reminders** screen (opened from Settings): one card per reminder with
  an enable switch, frequency chips (Daily/Weekly/Custom + weekday chips), and a `TimeField`. Each change
  persists to `remindersStore` and re-runs `syncScheduledNotifications`.
- `session` — full-screen active workout → on finish routes to `workout-summary` **unless**
  `profile.showWorkoutSummary` is off, in which case it returns straight to Workout history (a `finishing`
  ref guards the inactive-redirect so the summary shows when enabled); both return to the shell via `navStore`.
- `workout-summary` — full-screen post-workout summary (accent panel when there are records). The stats body
  (duration/calories/volume/sets/exercises grid + PR callout + heart-rate panel) lives in the shared
  `components/WorkoutSummaryBody.tsx`, plus the weekly-goal nudge.
- `components/WorkoutSummarySheet.tsx` — a past workout from History: weight lifted, one block per exercise
  (`ExerciseBlocks`, rows of up to four via `lib/blockRows.ts`), and the sets of the tapped block, with Edit.
  Its totals are counted from the sets, so edits show right away.
- `onboarding` — first-run wizard (gestureless).
- `exercise/[id]` — exercise detail with the 3D demo.
Routes and their presentation are declared in `src/app/_layout.tsx`.

## Motion & animation
A shared motion layer makes the app feel dynamic without one-off code per screen. **Gate everything on
`lib/useMotion.ts`** → `{ animate, confetti }`, which ANDs the OS Reduce-Motion setting (reanimated
`useReducedMotion`) with the in-app toggles (`profile.animationsEnabled` / `confettiEnabled`, Settings →
Motion). When `animate` is false, animated components render their final state instantly.
- **Tokens:** `theme/motion.ts` — `DURATION` (fast/base/slow), `EASE`, `SPRING` (snappy/gentle).
- **Playful pieces (`components/anim/`):** `SlidingHighlight` (the mark behind tabs, `Segmented` and the bottom bar;
  leading edge first), `GlassWater` (spring row, runs only while moving), `SleepyBlock`/`EmptyState`, `BlockLoader`,
  `BarbellRefresh` (iOS only: Android can't be pulled past its top and keeps its spinner), `AddMark`, `Burst`,
  `DrawIn`/`WhenSeen`. `Bars` melts when the number of bars changes; `AreaChart` `drop` lands a new reading;
  `SwipeToDelete` calls `onDelete` ~0.4 s after confirming, once the row is gone. `FoodQuantitySheet` waits ~0.8 s
  before `onSubmit` when adding, and closing it in that time still adds the food.
- **Primitives (`components/anim/`):** `AnimatedNumber` (rAF count-up; `animateOnMount` counts from 0),
  `PressableScale` (drop-in `Pressable` that springs on press — used by `ui` `Button` + tappable cards),
  `ScreenTransition` (keyed fade + directional slide; wraps `SectionContent` in `AppShell`), `GrowBar`
  (bar chart columns grow from baseline; Dashboard + WorkoutStats), `Confetti` (dependency-free reanimated
  burst for big wins), `Skeleton` (shimmer for async surfaces, e.g. food search).
- **Where used:** `BottomNav` (sliding active-tab indicator via onLayout + icon pop + FAB "+"→"×"),
  `Meter` / `Blocks` / `AreaChart`
  (width / stroke-dash draw-on), `DashboardOverview` (count-up weight, growing week bars, pulsing streak
  flame, goal-weight confetti), `workout-summary` (PR confetti + weekly-target pop), `ReminderBanner`
  (entrance + pulse), `FoodToday` (reanimated `entering`/`exiting`/`LinearTransition` on log rows).
- **Pull-to-refresh:** `stores/refreshStore.ts` — the shell's `RefreshControl` calls `bump()`; screens opt
  in with `usePullRefresh(refresh)` (Dashboard/FoodToday/HealthWeight/WorkoutHistory) so the gesture
  re-runs their focus refresh without remounting (preserving date/section state).

`react-native-reanimated` 4 + `react-native-worklets` are installed and the worklets babel plugin is
active (auto-enabled by `babel-preset-expo` in SDK 56) — worklets work without extra config. Some older
screens still use React Native's built-in `Animated` where it was simplest: `workout-summary.tsx`
(SVG wave layers + rising body) and `components/BottomSheet.tsx` (slide + drag-to-dismiss + backdrop
fade via `Animated`/`PanResponder`). Reanimated is also used where a gesture must track the finger:
`components/SwipeToDelete.tsx` (gesture-handler `ReanimatedSwipeable` + `useAnimatedStyle` so the
Delete button is revealed in lockstep with the swipe) and the template editor's drag-to-reorder
(`react-native-sortables`, peer-deps gesture-handler + reanimated only — no native rebuild).

**Drag-to-superset (template editor, `template/new.tsx`).** Because the sortable grid reorders the list
live, "drop one card onto another" can't be the *reorder* drag. Instead each solo card has a separate
**chain handle** with its **own `Gesture.Pan`** (not the sortable's): on drag it hit-tests the finger
against cards' measured rects (stable, since nothing is reordering) and highlights the target via a
shared-value `useAnimatedStyle` overlay (`DropOverlay`); on release it confirms → `linkExerciseInto`.
The reorder grip is unchanged. **Gesture gotcha:** `template/new.tsx` is a native-stack **modal**, and
gesture-handler pan gestures don't register in a modal subtree unless it has its **own
`GestureHandlerRootView`** (taps still work without it — which is why the handle was un-grabbable until
wrapped).

**Active session (`session.tsx`).** When a set is focused, the screen **auto-scrolls** it above the
numpad (`row.measureLayout(contentRef, …)` → `scrollTo`; on the New Arch `measureLayout` takes the
relative **ref**, not a node handle). Marking a set done **pops the checkmark in** (`Animated.View
entering={ZoomIn}`) and turns the whole row green (the weight/reps cells go transparent so the values sit
on the fill). Rest dividers are tappable to set a **per-set** rest override.

**Bottom sheets:** any bottom-anchored pop-up should use `components/BottomSheet.tsx` (or, for the
food/recipe editor, `FoodQuantitySheet`) rather than a raw `Modal` + `flex-end` view, so drag-to-
dismiss and the fade backdrop stay consistent. Centered dialogs/popovers (rest-timer & notes in
`session.tsx`, the calendar pickers, the nutrient picker) are
intentionally **not** bottom sheets and keep their `animationType="fade"` modals.

## Theming (`src/theme`)
- `tokens.ts` — colors, radii, spacing, shadows (ported from `../../FitSelf Design System/colors_and_type.css`).
  Also the gradients: `pageGlow`, `cardGlow`, `veil`, `washAcross`, `accentFade` (React Native's own background image, no library).
- `text.ts` — the semantic type scale (`type.display`, `type.h1`, …); colour-free, so not themed.
- `src/components/ui/index.tsx` — primitives: `Screen`, `Card`, `Button`, `Badge`, `Chip`,
  `FsText`, `SectionHeader`. Dark-first, one accent, lucide icons, no emoji in chrome.
- **Runtime themes (Settings → Appearance).** A theme is a **surface preset** (Mono, stored as `charcoal`/Slate/Mocha/
  **Light**) plus an **accent** (7 presets or a custom `#hex`). `colors`/`tintBg`/`shadow` are
  **mutable** and rebuilt in place by `applyTheme()`; the choice persists to SQLite (`app_meta` key
  `theme`) and is re-applied **synchronously at module load**, so the first paint is themed. To make
  the ~50 existing `StyleSheet.create` blocks react without per-file hooks, each is wrapped in
  **`themedStyles(() => StyleSheet.create({…}))`** — a transparent `Proxy` that re-runs the factory
  after a theme bump, so `styles.x` access is unchanged. `stores/themeStore.ts` holds the selection +
  a `version`; `AppShell` **keys a remount** off that version so the whole UI re-renders with the new
  palette (inline `colors.x` reads refresh too). **New screens must wrap their styles in
  `themedStyles`** (and avoid module-level `const X = colors.y`, which would snapshot) to stay
  theme-correct.

## Calc libs (pure TS, ported from web — keep parity)
- `tdee.ts` (Mifflin-St Jeor BMR/TDEE + goal-aware target; `safeRateWarning` + `MAX_SAFE_RATE_KG`
  ~2 lb/week + `MIN_SAFE_CALORIES` 1200 floor for the non-blocking safety warnings). `calcGoalCalories`
  **caps the rate used for the calorie target at `MAX_SAFE_RATE_KG`** (≈±1000 kcal/day) so an aggressive
  goal date can't produce an absurd target — the real pace is still flagged by `safeRateWarning`.
  `calcEmpiricalMaintenance` is the **adaptive/empirical TDEE** — it back-calculates maintenance from real
  data (`avgIntake − Δmass×KCAL_PER_KG/days`) rather than a formula; `KCAL_PER_KG` (7700) is the shared
  body-mass energy constant (also used by `calcGoalCalories` + `HealthRepo.computeStats`'s pace delta). It
  powers the **"Calculated maintenance" card** in Food → Stats (`FoodTrends`), which gathers avg intake over
  full-logging days (`FoodRepo.getDailyCalories`, ≥500 cal) + a **least-squares weight-trend fit** over every
  in-span weigh-in (`HealthRepo.getWeightEntries`), both across the same first→last weigh-in span. Gated on
  ≥3 weigh-ins, ≥14-day span, ≥50 % logging density (≥10 full days), + a ≤~1.5 kg/wk plausibility guard; the
  formula TDEE is shown beside it only when the window includes today (it reflects current weight).
  The compute lives in **`adaptiveMaintenance.ts`** (`computeAdaptiveMaintenance`, lifted out of the card so it
  can also drive targets) alongside `recomputeAdaptiveMaintenance()` — run on each app foreground (chained after
  `syncHealthWeights`, `_layout.tsx`) over a trailing 28-day window, caching the number on the profile
  (`adaptiveMaintenanceKcal`/`…UpdatedAt`/`…LoggedDays`) so the hot-path resolver reads it synchronously. When
  `profile.calorieBasis === 'adaptive'`, `resolveBaseTargets` swaps that cached number in for the formula TDEE
  as the base (deficit still applied by `calcGoalCalories`), gated by **`isAdaptiveUsable`** (non-null + fresh
  ≤10 days + 1.1–2.2× BMR; else falls back to formula). One-time apply reuses **`deficitAdjustedTarget`** to
  freeze `maintenance − deficit` into `calorieGoal`; `ResolvedTargets.basis` reports which base was used.
  `epley.ts` (1RM), `activities.ts` (MET table + `caloriesBurnedFromDuration`), `units.ts` (conversions),
  `targets.ts` (resolves daily calorie/macro targets from active GoalPhase → profile → TDEE; emits a
  `warning` for unsafe goals via `goalSafetyWarning`; and when `activeCalorieSource !== 'off'` adds the
  cached active-calorie eat-back from `activeCaloriesStore` — exposed separately via
  `activeCaloriesForDisplay` so the UI can show the burn). `describePace(deltaKcal, 'lose'|'gain')`
  turns `HealthStats.dailyCalorieDelta` into the pace-card copy: the **verb** (cut vs eat more) follows
  the delta's sign, while **behind vs ahead** follows goal direction (derive it from the sign of
  `requiredWeeklyRate`), and a delta beyond a sustainable daily adjustment switches to
  "Goal Pace Unrealistic" instead of quoting an absurd number. NB: in `HealthRepo.computeStats`,
  `requiredWeeklyRate` is signed `(current − goal)` and `weeklyChange` is `avg7 − avg14`, so the gap is
  `requiredWeeklyRate + weeklyChange` (a **sum** — the desired weeklyChange is `−requiredWeeklyRate`).
  **Goal date vs. projection**: `computeStats` returns both `goalEta` (projected date to hit the goal
  *weight* at current pace) and `goalTargetDate` (your set `goalDate`, phase-aware via `phase?.endDate ??
  profile.goalDate`, formatted local). The pure `targets.goalDateStat(stats, profile.goalDateMode)` picks
  which to show (`'target'` | `'projection'`, default `'target'`); the Health → Weight stat is **tappable
  to flip** `goalDateMode` (persisted), and Dashboard/Reports reflect it.
  `milestones.ts` (`computeMilestones({start,current,goal,weeklyRate,step})` → bar `progress`, `direction`,
  and a list of milestone `markers` with `fraction` + projected `etaDate`; **unit-agnostic** — pass display
  values so the round milestone numbers come out in lb/kg, and ETAs/positions are ratios so the unit cancels;
  returns `etaDate: null` for already-reached or wrong-direction/zero-trend points). Consumed by
  `components/MilestoneProgressCard.tsx` (a clean filling start→goal bar with a **milestone timeline below it**
  — a tick per marker, plus weight labels — and a projected-date ladder; shown
  **compact on `DashboardOverview`** → taps to the Weight tab, and **full on `HealthWeight`**). The `MarkerRail`
  ticks never collide, but the **labels would** when milestones pack close together, so it measures its width
  (`onLayout`) and shows only labels that fit: always the two ends (start + goal, clamped to the edges), then
  inner labels greedily left→right skipping any that would touch a neighbor (footprint estimated from digit
  count). Dropped inner labels lose nothing — every value is still listed in the ladder below.
  The rate is `computeStats().weeklyChange` (so dates match Goal ETA); the left anchor + 5/10 step are
  configurable via `profile.milestoneStartBasis` (`phase`→active-phase start / `earliest` / `peak` / `custom`
  + `milestoneStartKg`) and `profile.milestoneInterval` (`small`=5 lb/2.5 kg, `large`=10 lb/5 kg).
  The full-mode bar is **scrubbable** — a RNGH `Gesture.Pan` (with `activeOffsetX`/`failOffsetY` so it wins on
  horizontal intent and yields to the vertical `ScrollView` otherwise — the pattern to copy for any in-scroll
  horizontal scrub) drives a live tooltip of the projected **weight + date** at the dragged point, snapping back
  on release (fill stays at actual progress). **Custom milestones** (`profile.customMilestones: CustomMilestone[]`)
  add user markers — a target **weight** (→ projected date) or target **date/event** (→ projected weight, placed
  on the bar at that weight) — managed via the `custom-milestone` modal route and rendered as amber rail ticks +
  a "Your milestones" list. All projection reuses `milestones.ts` pure helpers **`projectDateFor`** (weight→date),
  **`projectWeightAtDate`** (date→weight), **`weightAtFraction`** (bar %→weight); `computeMilestones`'s internal
  `etaFor` delegates to `projectDateFor`, so ladder/scrubber/customs share identical date math.
  `heartRate.ts` (pure HR helpers for workouts: `summarizeHeartRate` → avg/min/max, `downsample` for
  storage/charting, `maxHeartRate(age) = 220 − age`, and `zoneBreakdown` for the 5-zone time-in-zone
  bars). Consumed by `components/HeartRatePanel.tsx` (stats + `AreaChart` + zone bars) on the workout
  summary + history sheet; HR is captured in `session.tsx` (live poll of `getLatestHeartRate`, and a
  `getHeartRateSamples` window read on finish → `WorkoutRepo.setSessionHeartRate`).

## Active-calorie eat-back (`lib/activeCalories.ts` + `stores/activeCaloriesStore.ts`)
`profile.activeCalorieSource` (`off | auto | watch | inapp`) decides what gets added back to the daily
budget. **`computeActiveCaloriesForRange(source, startIso, endIso)`** is **async** (watch reads): `inapp` =
in-app workout calories in the range (`WorkoutRepo.getCaloriesBurnedBetween`); `watch` = the platform's active
energy over the range; `auto` = that **plus** the MET estimate for any workout window the watch didn't cover
(`health.getActiveEnergyBurned` per window), so watch-tracked workouts aren't double-counted.
`computeActiveCaloriesToday` is the today wrapper. **Burn is per-day**: `resolveTargets(profile)` (base +
**today's** burn) is only for the today ring (DashboardOverview); the exported **`resolveBaseTargets`** (no
burn) drives window/trend contexts (`FoodTrends`, `DashboardReports`), and `FoodToday` adds the **selected
day's own** burn (today = live `activeCaloriesForDisplay`; a past day = `computeActiveCaloriesForRange` for
that local day, computed async into state). Today's value is cached in `activeCaloriesStore` (`{day, kcal,
refresh()}`); screens subscribe to `kcal` so the budget re-renders when it lands. Migrated from the old
`countActiveCalories` boolean.

**Guards against bad data** (a wrong eat-back silently inflates the whole day's budget, so these matter):
the MET estimate caps workout duration at **6h** (a session left "running" across days can't blow up);
`WorkoutRepo.getCaloriesBurnedBetween` clamps **each session to ≤2500 kcal** in SQL; and
`computeActiveCaloriesForRange` clamps the total to **`MAX_DAILY_BURN` (4000)**. ⚠️ HealthKit gotcha:
`@kingstinct/react-native-healthkit`'s `queryQuantitySamples` filters by date via
`filter: { date: { startDate, endDate } }` — passing `from`/`to` is silently ignored and returns *all*
recent samples (summing many days). `getActiveEnergyBurned` uses the correct filter **and** re-bounds by
date in JS as a backstop.

## Calorie-anchored macros (`lib/macros.ts`)
In the goal editors, Daily Calories is the **anchor** and protein/carbs/fat are always a split of it
(stored as grams, but kept consistent on every edit). `rescaleToCalories` re-derives grams keeping
the current ratio when calories change; `rebalanceMacro` pins the edited macro and re-weights the
other two to keep the same calorie total; `macrosFromRatio`/`presetMacros` apply a `MACRO_PRESETS`
split; `activePresetKey` drives the preset chips' highlight + Custom state. Each returns whole grams
summing to the goal (carbs absorbs rounding). `GoalsEditor` calls these in the stepper
`onCommit`s and write all affected `*Target` fields together, so the macro total can never disagree
with calories. **Per-macro lock** (`profile.lockedMacro`): each of `rescaleToCalories`/`rebalanceMacro`/
`presetMacros` takes an optional `locked` macro — `distributeLocked` keeps that macro's grams fixed and
flexes only the other two, so e.g. protein can be pinned at 150 g while calories/carbs/fat change. The
preset chips render via the shared `Chip` (now accepting a `style` prop) in a 2-column grid with an
always-visible **Custom** chip.

## Goal coaching vs safety (two independent channels)
- **Coaching nudges** (pace alerts, "cut X cal/day", `ActivitySuggestions`, weekly-workout shortfall)
  are gated by `profile.showCoachingNudges` — a harm-reduction switch. Gated in `DashboardOverview`,
  `HealthWeight`, `workout-summary`.
- **Safety warnings** (`targets.warning` / `safeRateWarning`) are **always** shown via the shared
  `components/GoalWarning.tsx` card across `GoalsEditor`, `GoalPhasesPanel`,
  and the dashboard — independent of the coaching toggle, never blocking.

## Ported feature 1 — Open Food Facts search (`src/lib/foodSearch.ts`)
Faithful port of `../../apps/api/src/routes/food.ts`, run client-side:
- `sort_by=unique_scans_n`, descriptive `User-Agent`. `fields` requests the core nutriments +
  serving/brand **plus** the rich-data fields (`nutriscore_grade`, `nova_group`, `ecoscore_grade`,
  `nutrient_levels`, `ingredients_text`, `allergens_tags`, `additives_tags`, `labels_tags`,
  `ingredients_analysis_tags`).
- Quality filters: drop no-name, name > 120 chars (ingredient dumps), and no-calorie items;
  prefer `_serving` nutriments, fall back to `_100g`.
- Relevance `score()` (exact > startsWith > first-word > word > prefix > substring); local/custom
  results merged first.
- Results are **ephemeral candidates**; a `FoodItem` row is only written when the user logs one
  (`ensureFoodItem`) — keeps the local DB from bloating with every search.
- **Rich detail** (`src/lib/offNutrients.ts`): `extractDetails(product)` normalizes the OFF payload
  into a `FoodDetails` blob — the **extended nutriment catalog** (`NUTRIENT_DEFS`, ~45 entries stored
  as grams/serving with a per-nutrient display factor g/mg/µg), scores, nutrient levels, ingredients,
  allergens, additives, and diet labels. `foodBadges()` derives the "Contains gluten / Vegan / …"
  pills. The blob rides along as `food_items.detailsJson` and renders via `components/FoodDetails.tsx`
  inside the shared `FoodQuantitySheet`. Extended nutriments are **display-only** — day totals still
  sum only the core columns.

## Ported feature 2 — Exercise catalog (`exerciseSeed.ts`)
- Catalog from open-source ExerciseDB is bundled (`assets/exercises/catalog.json`) and imported to
  SQLite on first launch (`seedExercisesIfEmpty`).
- Demonstrations are the 3D figure only. The old animated clips (`exerciseMedia.ts`, `gifMap.ts`) were
  removed; `gifUrl` stays in the catalog because curation uses it to pick between duplicates.

## Expo gotchas (SDK 56)
- Read versioned docs before using a module: https://docs.expo.dev/versions/v56.0.0/.
  `expo-file-system` uses the `File`/`Directory`/`Paths` API (legacy API is under `/legacy`).
- `expo-camera`: `CameraView` + `useCameraPermissions`, `onBarcodeScanned`, `barcodeScannerSettings`.
- HealthKit (`@kingstinct/react-native-healthkit` v14): `queryQuantitySamples(id, opts)` filters by date
  with `filter: { date: { startDate, endDate } }` — **not** `from`/`to` (those are ignored and return
  all recent samples). See `getActiveEnergyBurned` in `lib/health.ts`. JS changes to how the native
  module is *called* hot-reload; only adding/removing the native module needs a prebuild.
- Charts: built on `react-native-svg` directly (`AreaChart`, weekly/volume bars, weight trend).
  `react-native-gifted-charts` is installed if richer charts are wanted later.
- Muscle map: `react-native-body-highlighter` (SVG-only, rides on `react-native-svg` — no native
  rebuild). Slugs are mapped from our `Exercise.muscleGroup` body-part values.
- **Bluetooth** (`react-native-ble-plx`, Renpho tape): native module + config plugin (adds
  `BLUETOOTH_SCAN`/`CONNECT` + `NSBluetoothAlwaysUsageDescription`). **Needs a dev build** and a
  **physical device** — neither the Android emulator nor the iOS simulator has a Bluetooth radio. Core
  Bluetooth (central) needs **no paid Apple account**.
- **Android builds require JDK 17.** The machine default may be JDK 25, which fails the native CMake
  configure for `react-native-nitro-modules`/`react-native-worklets` with
  *"A restricted method in java.lang.System has been called"* (JDK 24+ native-access restriction; RN/AGP
  support 17–21). Set `JAVA_HOME` to a JDK 17 before `expo run:android` / `prebuild`; `android/local.properties`
  carries `sdk.dir`. The `[CXX5304] SDK XML version 4` lines are harmless warnings.
- **HealthKit build toggle** (`app.config.js`): HealthKit's entitlement requires a **paid** Apple
  Developer account and otherwise blocks signing under a free Apple ID. `HEALTHKIT=0` strips the
  `@kingstinct/react-native-healthkit` plugin + its Info.plist strings (and sets
  `extra.healthKitEnabled=false`) so a HealthKit-free variant signs on a free account — `npm run ios:free`
  / `npm run prebuild:ios:free`. `lib/health.ts` already no-ops when the module isn't authorized, so no
  code changes are needed. Default build keeps HealthKit.
- Native dirs are regenerated by `expo prebuild`; never commit `ios/`, `android/`, `Pods/`.
