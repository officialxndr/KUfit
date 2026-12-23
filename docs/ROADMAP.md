# Roadmap & Status

Honest status of the rebuild. **Update this when features land or plans change.**

## Done
- [x] **The redesign (1.1.0, now `main`; the old look is on `old-design`)** — dark Mono look with Fredoka Light on every screen, watch app,
      widgets and Live Activity; sections always at the bottom; Settings split into small pages; Goals as its own
      page; two columns from 600pt wide. Choices made on the way: [REDESIGN-QUESTIONS.md](REDESIGN-QUESTIONS.md).
- [x] **3D demo for every exercise** — one figure, working muscles lit through his clothes (`trainer/`).
- [x] **52 more exercises**, mostly gym machines and common variations (`assets/exercises/extra.json`).
- [x] **Unit dial and grams for every food**: the unit is a dial beside the number, and foods offer their real
      pieces (egg, slice, can, package) next to grams, ounces and volume.
- [x] **New popups**: quick actions as blocks with live numbers, one shared calendar of day blocks.
- [x] **A new man in the 3D demo**, skin and hair made from photo-based CC0 material. The old exercise clips are gone.
- [x] **Past workouts as blocks**: tap an exercise's block in the History sheet to see its sets.
- [x] **Flat trainer**: the 3D figure is drawn in solid colors with a drawn-on face, from any angle.
- [x] **Lost-data fixes**: a workout survives the app closing, a second start can't overwrite it, deleted recipes keep
      their calories in past days, saved meals are in backups, and weighing in again keeps that day's body fat.
- [x] **App Store fixes**: privacy policy linked in the app, a page with the study behind every health number, and a
      policy that matches what the app really sends (home server, update check, ML Kit).
- [x] **Barbell H app icon**, one per accent color; a custom color gets the closest one.
- [x] **Today widget in one tile and one row**: calories, weight and workout together, Small and Medium.
- [x] **Widgets match the app**: Fredoka, the accent glow, and fading blocks and bars.
- [x] **Pick any accent color**: a color square, a rainbow slider and a typed code, with a live preview.
- [x] **Soft accent glow**: pages, cards, sheets, meal blocks and bars fade with the accent color, dark and light themes.
- [x] **Weigh a recipe** (`recipe/log`): as written, ingredient by ingredient in any order with a ring that closes on
      the target, or one bowl out of a weighed pot. Servings chooser, whole pieces, leftovers. Not yet tried on a real scale.
- [x] **Effort rating and a new finish page**: after a workout you pick 1 to 10 (or skip), then a block per exercise
      stacks up over time, sets, effort, heart rate and a comparison with last time. Effort can be changed later.
- [x] **Renpho tape on the body**: the tape wraps the spot being measured, its own button saves, with an undo.
      Not yet tried on the real tape.
- [x] **Animations round**: set check, new best, rest 3-2-1, exercise swap, water glass, tape ruler for measuring by
      hand, food splitting into macros, day line, weigh-in drop, delete, stretching tabs, quick actions, week to month
      bars, stacking loader, sleeping block on empty pages, barbell pull-to-refresh (iPhone). All follow Reduce Motion.
- [ ] **Textures**: mockups shown, undecided for now.
- [x] **Swap an exercise mid-workout**, **warm-up calculator with plates**, and a quiet **weight-increase hint**
      (Settings → Workouts turns it off).
- [x] **Weight-trend line (scale vs. trend) + more ranges** — the Health → Weight chart now draws a smoothed
      **trend line** (EWMA, `lib/weightTrend.ts` — the Hacker's Diet / Happy Scale method) over the raw scale
      weight, so day-to-day water bounce doesn't obscure the real direction (eases weight frustration). Both
      lines are smoothed curves (Catmull-Rom), the trend is the hero with hollow markers on short ranges + a
      legend; drag-to-inspect shows scale + trend. Trend is computed over **full weigh-in history**
      (`getWeightEntries` all-time, not the 90-day `computeStats` slice) so it keeps momentum at a window's
      left edge. The card also shows the **current trend weight** as a headline number + its change across the
      window. Range toggle: **1W / 2W / 1M / 3M / 6M / 1Y**.
- [x] **Routine builder prefills last-lifted weight** — adding an exercise to a template/routine now
      defaults its weight + reps to the heaviest set from that exercise's most recent finished workout
      (`templateDraftStore.addExercise` → `WorkoutRepo.getLastSetsForExercise`), so you don't have to look
      up and re-type what you last lifted. Weight+reps come from the same set (stay coherent); no history →
      blank + the 8-rep default; editing an existing template keeps its saved values.
- [x] **Raw-meat base foods + workout-summary sheet scroll fix** — added 11 **raw** cuts to the bundled base
      foods (`assets/foods/base-ingredients.json`, per-100 g USDA raw: chicken breast/thigh, ground chicken/
      turkey, ground beef 80·90·93, pork chop/tenderloin, salmon, shrimp) so recipes weighed from raw log
      accurately, searchable as "… (raw)" beside the cooked ones (`BASE_FOODS_VERSION`→6 re-seeds installs).
      Fixed the past-workout summary **bottom sheet** not scrolling — the whole body (summary + every exercise)
      now lives in one `flexShrink` `ScrollView` that fills the sheet instead of only the exercise list scrolling.
- [x] **Progress photos on weigh-ins (attach + view + side-by-side compare)** — tap a logged weigh-in
      (Health-imported or manual) → **Add progress photo** (Take photo / Choose from library) attaches an
      image; the row then shows a small photo icon on Health → Weight. Tapping the thumbnail opens a
      full-screen viewer (`app/photo-compare.tsx`, `fullScreenModal`) with **Compare with…** → a picker of
      only the other weigh-ins that have photos → **side-by-side** panels ordered oldest→newest with the
      weight change over the span. Storage mirrors the avatar (`lib/progressPhoto.ts`): a **filename** is
      stored on `weight_entries.photoUri` (new idempotent column) and the file lives device-local under
      `Documents/progress-photos/`, resolved to an absolute URI at display time (survives iOS container
      changes). Files are cleaned up on remove / delete-weigh-in (both swipe + editor paths) and on the full
      **wipe** (`clearProgressPhotos`); `deleteWeightEntry` nulls `photoUri` so re-logging a date can't revive
      a dangling reference. Reuses existing camera/photo permissions — no new native config. **Not** synced or
      in the JSON backup (only the filename rides along; a cross-device restore yields a resolvable-to-null name).
- [x] **Home Assistant add-on (Hale Hub) + snapshot sync** — a sibling repo `hale-mcp-addon` (Node/TS,
      modeled on `orbit-hub`) packages a Home Assistant add-on that holds a copy of your Hale data on the
      HA box and exposes it over **MCP** for a local LLM ("daily briefing"). The phone pushes a full
      **snapshot** (reusing the tested `lib/backup.ts` `exportData()`) to `POST /sync/snapshot`; the add-on
      writes `/data/hale-backup.json` (the file you own) and materializes it into `/data/hale.db`, then
      answers MCP tools (`get_daily_briefing` — which also carries a `yesterday` block + a `previousWeek`
      recap; `get_nutrition`, `get_weight_progress`, `get_recent_workouts`, `get_exercise_progress`,
      `get_body_measurements`, `get_active_goal`, plus `get_schema` + a guarded read-only `query` SQL escape
      hatch) over token-auth'd Streamable HTTP on port 8126. App side (`lib/sync.ts`): `syncNow()` is **upload-only** (auto on background via `_layout.tsx`
      + a manual "Sync now" button) and `restoreFromServer()` is the only write-back path (Settings → Server,
      confirmation-gated, merge by default). Pure target/Epley/per-side math is ported into the add-on so its
      numbers match the app. Replaces the old `apps/api`-contract plan; the schema's localId/serverId/syncStatus
      remain available for a future incremental engine.
- [x] **Exercise catalog cleanup (curation pass)** — generalized/de-noised the raw ExerciseDB set (~1500 →
      ~1270) via a new `scripts/lib-curate.mjs`: drops gimmick families (stability/medicine/BOSU ball, ab
      wheel, cardio machines), reclassifies mislabeled equipment (the "Sled" facet is the leg-press machine;
      "Lever"→Machine), strips cosmetic/surface tags from names ("…on Exercise Ball", "(male)", "- X
      Variation", "V. 2", parentheticals, mojibake) under a *Balanced* policy that keeps real variations
      (incline/decline, grips, hammer, sumo, RDL…), and de-dupes the collapsed names keeping the GIF-bearing
      row. Backfilled 22 missing common staples into `extra.json` (e.g. dumbbell sumo squat, goblet/front
      squats, walking lunges, kettlebell deadlift/RDL/clean-and-press, pistol/cossack/wall-sit, cable
      pull-through) so `scripts/coverage-check.mjs` reports 0 gaps across 160 staple movements. Wired into
      `seed-exercises.mjs` for future regens; `SEED_VERSION` bumped so it reaches existing installs (renames
      upsert in place; dropped rows are pruned).
- [x] **Milestone progress card** — a weight-journey card with a filling bar from **starting weight → goal**,
      milestone ticks, and a projected-date **ladder** (every 5 lb/2.5 kg or 10 lb/5 kg via an in-app toggle).
      Pure math in `lib/milestones.ts` (`computeMilestones`); the card (`components/MilestoneProgressCard.tsx`)
      reuses `computeStats().weeklyChange` for the rate so dates match the existing Goal ETA. The starting
      anchor is configurable (`milestoneStartBasis`: goal-phase start / earliest log / peak / custom — default
      phase; persisted on `profile` with `milestoneInterval`/`milestoneStartKg`). Shown **compact on the
      Dashboard** (tap → Weight tab) and **full on Health → Weight**; degrades gracefully with no goal /
      <2 weigh-ins / goal reached / wrong-direction trend. The `MarkerRail` measures its width and **culls
      overlapping labels** (keeps both ends + greedily fills inner labels that fit) so tightly-spaced
      milestones no longer collide into an unreadable smear; ticks still render for every milestone.
- [x] **Milestone timeline: current rate ⇄ by goal date** — a toggle on the milestone card flips the
      projected-date ladder between **"Current rate"** (ETA at your current pace — the existing behaviour) and
      **"By goal date"** (the date you'd need to hit each milestone to reach your goal by its goal date). The
      new mode feeds `computeMilestones` the required signed rate (`-computeStats().requiredWeeklyRate`) instead
      of `weeklyChange`, so the goal marker lands on your goal date and each milestone shows its required date.
      Persisted on `profile.milestoneRateMode` (default `'current'`); the toggle only appears when a goal date +
      a still-reachable timeline exist. Reached rows keep their actual crossing date; the rate caption switches
      to "Lose/Gain ~X/wk to hit &lt;goal date&gt;".
- [x] **Milestone bar scrubbing + custom milestones** — the progress bar is now **draggable** (RNGH
      `Gesture.Pan` with `activeOffsetX`/`failOffsetY` so it coexists with the vertical scroll): dragging shows
      a live tooltip of the projected **weight + date** at any point along the start→goal journey, snapping back
      on release (the fill stays at actual progress — the scrub is an overlay). Plus a **"Your milestones"**
      section for user-defined markers, two kinds: a **target weight** (→ projected date you'll reach it) or a
      **target date/event** like Thanksgiving (→ projected weight you'll be, placed on the bar at that weight).
      Persisted on `profile.customMilestones` (`CustomMilestone[]`), added/edited/deleted via a
      `custom-milestone` modal route. All projection reuses shared pure helpers in `lib/milestones.ts`
      (`projectDateFor`, `projectWeightAtDate`, `weightAtFraction`; `computeMilestones`'s `etaFor` now delegates
      to `projectDateFor` so the ladder, scrubber, and customs use identical math).
- [x] **Calculated maintenance (adaptive TDEE) card** — a **"Calculated maintenance"** card in Food → Stats
      (`FoodTrends`) that back-calculates real maintenance from the user's own data instead of a population
      formula: `maintenance = avgIntake − Δmass×7700/days` over the selected date window. Pure calc
      `calcEmpiricalMaintenance` + the extracted `KCAL_PER_KG` constant live in `lib/tdee.ts` (the two prior
      inline `7700` sites now share it). The weight trend is a **least-squares fit over every in-span weigh-in**
      (robust to endpoint water-weight noise + uneven spacing; slope×span = the change over exactly the intake
      period), the intake average counts only **full-logging days** (≥500 cal — near-zero days are partial logs),
      and both halves cover the **same first→last weigh-in span**. Gated on data sufficiency — ≥3 weigh-ins,
      ≥14-day span, and **≥50 % logging density** (≥10 full days) — plus a plausibility guard rejecting a trend
      faster than ~1.5 kg/wk as water weight. Shows the model-based formula TDEE alongside **only when the
      window includes today** (the formula reflects current weight, so a paged-back window would mismatch).
- [x] **Adaptive calorie basis (data-driven daily target)** — the calculated maintenance can now *drive* the
      daily calorie target, two ways: a one-time **"Use as my calorie target"** button on the Food-stats card
      (freezes maintenance − your goal deficit into `profile.calorieGoal`), and a continuous **Formula ⇄ Adaptive**
      toggle in the Goals editor's Maintenance & TDEE card. When Adaptive is on, `resolveBaseTargets` substitutes
      the cached empirical maintenance for the formula TDEE as the base and `calcGoalCalories` applies the goal
      deficit on top (so every calorie surface follows; a `MAINTAIN` goal ⇒ eat at maintenance). The compute was
      lifted to `lib/adaptiveMaintenance.ts`; `recomputeAdaptiveMaintenance()` runs on each app foreground (after
      health-sync) over a trailing 28-day window and caches the number on the profile (`adaptiveMaintenanceKcal`
      + updatedAt + loggedDays). Guardrails: `isAdaptiveUsable` requires the cache be non-null, fresh (≤10 days),
      and physiologically plausible (1.1–2.2× BMR) — else it silently falls back to the formula. Consistent
      logging bias self-cancels; the gates guard against *inconsistent* logging.
- [x] **Full exercise catalog (1,500 + GIFs)** — fixed the seed to walk the source's `after`
      cursor (the working param; `cursor`/`offset`/`page` are ignored), pulling all ~1500 with GIFs
      (was ~440). Cleanup pass normalizes names, infers categories (Strength/Stretching/Cardio),
      tidies equipment facets, and **de-bakes** attachment names ("Cable Pushdown (V-Bar)" →
      "Cable Pushdown", collision-safe). Reseed is `SEED_VERSION`-gated and upserts **in place** by
      `exerciseDbId`, preserving localIds (so templates/history survive) and user overrides
      (perSide/unilateral/leadSide). `scripts/lib-debake.mjs` is shared by the seed script.
- [x] **Per-accent app icon** — the iOS app icon background follows the Settings → Appearance accent. Preset
      accents get pre-generated alternate icons (`scripts/generate-icon.mjs` → `assets/icons/`, via
      `expo-alternate-app-icons`); indigo/custom keep the brand icon. `lib/appIcon.ts` switches it on accent
      change (only when it actually differs, to avoid iOS's "icon changed" alert).
- [x] **Workout Live Activity** (Lock Screen + Dynamic Island) — an in-progress-workout activity showing the
      current exercise, sets done / total, a self-ticking elapsed (and rest) timer, and volume. ActivityKit
      lifecycle in a **local Expo native module** (`modules/hale-live-activity/`) driven by `lib/liveActivity.ts`;
      `sessionStore` starts/updates/ends it. SwiftUI in the widget extension (`targets/widget/LiveActivity.swift`),
      themed from the same snapshot. Lays groundwork (native module + shared `ActivityAttributes`) reusable by a
      future Apple Watch app. Needs `NSSupportsLiveActivities` + a dev/prod build (iOS 16.2+).
- [x] **Apple Watch workout app** — a SwiftUI watchOS app (`targets/watch/`, built via `@bacons/apple-targets`
      `type: 'watch'`) that's a rich **remote + display** for the phone's existing workout engine. Start a
      workout from either device; on the watch see elapsed time + **HR-based live calories** (`HKWorkoutSession`)
      and the **current set** entered with **−/+ steppers + the Digital Crown** (weight by 5, reps by 1, snapped
      to clean numbers; a single **Next** walks weight → reps → done → rest), a **rest screen** (ring + countdown
      centered, Next-set button below, Finish/Discard kept in the toolbar), and a **finish → summary**. The watch
      **mirrors the phone's focused cell** (tap a set/field on the phone → the watch follows). Idle, it shows a
      **start menu** (default routine's next-up + your templates). The phone stays the brain: the watch sends
      commands over **WatchConnectivity** (`modules/hale-watch/` native bridge + `src/lib/watch.ts`) that drive
      the same `sessionStore`/`restStore` actions the phone UI calls, so PRs/volume/supersets/rest all reuse the
      engine. The watch's HKWorkoutSession improves the phone's stored calories/HR for free (the existing
      `finishActiveWorkout` reconciliation reads it from Health) and its live kcal shows in the phone session
      header too. Themed from the same snapshot (accent + surface). Needs a paid team + a physical watch (App
      Groups/HealthKit can't be signed by a free team; workout features don't run in the simulator). **Build
      gotcha:** the `hale-watch` podspec must sit in `modules/hale-watch/ios/` or the WCSession module won't
      register; older watches (SE 1st-gen / watchOS ≤10) need the deploy target at 10.0 + a direct `devicectl`
      install.
- [x] **Apple Watch refinements** — (1) the phone **auto-launches the watch app** when you start a workout
      (HealthKit `startWatchApp(with:)` via `launchWatchWorkout`); (2) the Digital Crown now uses
      `sensitivity: .high` so a partial turn moves several steps (was a near-full revolution per step); (3) fixed
      set mirroring — completing a set **from the watch** now advances `currentFocus` (`nextSetCell` →
      `setWatchFocus`), so the watch no longer sticks on the just-completed set, and re-confirming an
      already-logged set (snapshot carries `currentSet.done`) saves edits without re-firing rest.
- [x] **Exercise search by machine + curated extras** — free-text search matches **name OR equipment**
      (`searchExercises`) so typing a machine surfaces its exercises, plus an **equipment filter chip row**
      (`getDistinctEquipment`) beside the muscle chips. Added **65** hand-curated non-API exercises ExerciseDB
      lacks (`assets/exercises/extra.json`, stable `hale-*` ids, merged into the seed) — machines (hack/pendulum/
      belt squat, pec deck, chest-supported/seal/Meadows row, standing leg curl, glute kickback), barbell/
      dumbbell staples (barbell + B-stance hip thrust, RDL variants, JM press, Z/landmine/Viking press, Bayesian
      curl, snatch-grip/deficit deadlift), bodyweight + calisthenics (Nordic/reverse-Nordic/Copenhagen, dragon
      flag, hollow hold, toes-to-bar, pseudo-planche push-up, dead hang), neck/grip/conditioning (neck curl/
      extension, plate pinch, battle ropes, sled push/drag, air bike), and more — each with metadata + form cues.
- [x] **Exercise picker polish** — selecting exercises for a workout/template now **confirms before exiting**
      if you've made a selection (no accidental loss on a misclick), and the list **dismisses the keyboard on
      scroll** (`keyboardDismissMode="on-drag"`). `src/app/exercises.tsx`.
- [x] **iOS home & lock-screen widgets** — **four** WidgetKit/SwiftUI widgets users choose from: **Food**
      (calorie ring with remaining in the center + themed macro bars w/ numbers + weight/body-fat), **Workout**
      (next + last workout, this-week sessions/sets/volume), **Health** (weight, body-fat %/lean/fat mass,
      weekly trend, goal), and a combined **Overview** (all three; **Medium + Large**, the Large adding a
      7-day volume sparkline). Food/Workout/Health support Small + Medium home + Circular/Rectangular/Inline
      lock-screen. Home widgets are **styled by the
      live app theme** (accent + surface colors push through the snapshot, so they match the in-app
      appearance and update on theme change). Built with `@bacons/apple-targets` (`targets/widget/index.swift`);
      `expo prebuild` generates the target so `ios/` stays disposable. `src/lib/widget.ts` (`syncWidget()`)
      pushes the snapshot to the App Group `group.com.zanderhalverson.hale` and reloads on AppState
      background/active + theme change. Requires a dev/prod build (no Expo Go).
- [x] **Pre-set templates** — a curated set of starter workouts (Full Body, Push/Pull/Legs,
      Upper/Lower, Dumbbell-only, Bodyweight) on the Workout library, above the Exercise Library card.
      Each "Add to my templates" saves a real, fully-editable `WorkoutTemplate` the user owns.
      `lib/presetTemplates.ts` references the catalog by stable `exerciseDbId` (resolved at add time via
      `WorkoutRepo.getExerciseByDbId`); screen at `app/preset-templates.tsx`.
- [x] **Cable attachments** — pick Rope/Bar/V-Bar/… per cable exercise; history/PRs/ghosts are keyed
      on (exercise + attachment), so each attachment is its own progress line. Stored per performance
      (`session_exercises.attachment`) with a template default (`lib/attachments.ts`).
- [x] **Per-arm (unilateral) sets** — a per-exercise toggle splits each set into L/R rows with a
      configurable lead side; volume sums both arms (load factor forced to 1) and rest fires after the
      second arm. Schema: `exercises.unilateral`/`leadSide`, `exercise_sets.side`; pure list transforms
      in `lib/unilateral.ts`.
- [x] **Coaching notes** — a persistent per-exercise technique cue (`exercises.coachingNote`) that shows as a
      banner on the session exercise card **every** time you do that movement, so form tips build into a habit.
      Add/edit from the session kebab ("coaching note"), the exercise detail screen, or the **template
      builder** (creation + editing) — all write the same global exercise note, so it's entered once and
      carries into every workout/template; distinct from the per-performance `session_exercises.notes`. Each note has a **per-exercise hide/show** (`coachingNoteHidden`)
      that **persists across workouts** — tap the eye to hide the banner, a "Show note" chip brings it back.
      Both columns are user overrides preserved across a catalog reseed (kept out of `upsertExercise`'s catalog
      cols) and aliased into the `getTemplates` JOIN so from-template workouts carry them.
- [x] **Inline logging selectors** — Per-arm, Cable attachment, and **Load counting** are anchored
      dropdowns under the exercise name (and in the template builder + exercise detail "Logging
      defaults"). Reusable `components/Dropdown.tsx` + `PerArmDropdown`/`AttachmentDropdown`/`LoadDropdown`.
- [x] **Faster set entry** — a "Use previous" key on the numpad fills the focused field from the
      previous set (or last workout for set 1), and the rest timer is bigger with a horizontal
      depleting bar (numpad + floating banner).
- [x] **Custom exercises** — create, a "My exercises" group in the library (+ a filter chip in the
      add picker, refreshes on focus), and delete (only your own; the seeded catalog is protected,
      with a usage-aware confirm). `searchExercises(onlyCustom)`, `deleteCustomExercise`, `getExerciseUsage`.
- [x] **Searchable in-app Feature guide** (Settings → Help → Feature guide) — detailed hand-written
      docs (`lib/guideContent.ts`, ~12 sections) filtered live; plus **data-source attribution**
      (ExerciseDB/AscendAPI, Open Food Facts/ODbL) in Settings → About & credits and on the
      exercise/food list footers.
- [x] **Navigation fix** — modal routes over `(tabs)` (session, workout-summary, template/new) now exit
      via `router.back()` instead of `router.replace('/(tabs)')`, removing the "land then wipe again"
      double transition. Also fixed the exercise picker cap (50 → full catalog) and a dropdown/kebab
      close-flash.
- [x] Fresh Expo SDK 56 app (expo-router, TypeScript), dark-first theme from the design system.
- [x] Local-first SQLite data layer + repositories; `initDb` + exercise seed on launch.
- [x] Settings: metric/imperial, full profile, offline-demos download.
- [x] Food: daily log (calorie ring + macro bars), OFF search, barcode scan, custom foods.
- [x] Exercises: bundled catalog (~440 unique, deduped by `exerciseDbId`), grouped/searchable
      library, detail with GIF demos, on-device GIF caching (per-view + bulk). Seed self-heals
      duplicate-bloated or stale databases on launch.
- [x] Workouts: empty/template start, active session (sets, ghost values, timer, **rest-timer
      vibration**), finish → volume + Epley PR detection, history with PR badges, template builder with
      **drag-to-reorder** (`react-native-sortables`; supersets drag as one locked block).
- [x] **Workout heart rate** (native build + watch): live BPM readout during a session, and on finish
      a Health window-read stores avg/min/max + a series — shown on the summary/history as stats, an
      HR-over-time line, and time-in-zone bars (`lib/heartRate.ts` + `components/HeartRatePanel.tsx`).
- [x] Health: weight logging, 7/30/90-day stats + **direction-aware pace guidance** (correct for both
      lose and gain goals, with unrealistic-pace wording), body measurements, TDEE calculator.
- [x] Dashboard: Overview (calorie ring, macros, weekly calorie chart, weight + ETA, pace alert,
      recent workouts, quick actions) and a **Goals** master list grouped by section.
- [x] **Navigation shell** (`src/navigation`): top section switcher, contextual bottom nav with a
      center "+" multi-action FAB + quick-actions sheet; Settings hides the bottom nav. Replaces the
      flat tab bar to match the design mock.
- [x] **Sub-tabbed sections**: Food (Today w/ date nav · Recipes · Trends · Goals),
      Workout (Library · History · Exercises · Stats), Health (Weight · Goals · Body · Measure).
- [x] **Workout routines** (`routineStore`): group templates into a rotation; "Start" auto-picks
      the least-recently-done template.
- [x] **Charts**: weight-trend line chart (react-native-svg), food calorie-intake trends (7/30/90d),
      workout weekly-volume bars + recent PRs.
- [x] **Goal editors**: nutrition (calories/macros), weight (goal + rate → ETA), training (weekly
      sessions + focus) — all persist live to the profile.
- [x] **Body composition** view: body-fat %, lean/fat mass, BMI, FFMI from the latest weigh-in.
- [x] **Recipe building/logging** — builder (`recipe/new`) + "Log Serving → food log"; recipe
      nutrition flows into day totals and the Today view.
- [x] **Local base-ingredient database** — **~218** bundled whole foods (fruits/veg/meats incl.
      ground-beef %s/fish & seafood/grains/legumes/dairy incl. plant milks/nuts & seeds/condiments),
      seeded with synthetic `base:<slug>` barcodes, searchable offline (`baseFoodsSeed.ts`,
      `assets/foods/base-ingredients.json`). **Fully enriched** to OFF parity: fiber/sugar/sat-fat/sodium,
      a ~22-nutrient micronutrient breakdown per 100 g, NOVA group, a **computed 2023 Nutri-Score**,
      **allergen badges** (`ALLERGEN_GROUPS`) and **diet labels** (vegan/vegetarian/gluten-free, derived) —
      so base foods open the same rich sheet as scanned products. Macros + micros are pulled from
      **USDA FoodData Central** by `scripts/fetch-base-foods.mjs` (each food stamped with its `fdcId`;
      `scripts/base-foods-fdc.json` lockfile makes the pull verifiable/reproducible, independently
      spot-checked by `scripts/verify-base-foods.py`); NOVA + fruit/veg % stay curated and Nutri-Score
      is computed. Re-seeds in place via `app_meta` `baseFoodsVersion` + `foodRepo.upsertBaseFood`.
- [x] **Bluetooth kitchen scale (live weigh)** — a pluggable `ScaleAdapter` layer (`src/lib/scales/`,
      grams-normalized) + `useScale` hook (scan→connect→live grams, software/BLE tare, built-in simulator).
      A scale button in `FoodQuantitySheet` + custom-food streams the live weight into the amount so macros
      update as you add/remove food; Settings → Bluetooth scale (`app/scale.tsx`) connects/tests with a raw
      packet inspector. **Confirmed on hardware with the Etekcity Nutrition Scale** (`a5scale.ts`, FFF0/A5
      protocol — reads live grams in g/ml/oz incl. water/milk volume modes, with **hardware tare** wired via
      the captured FFF2 command).
- [x] **USDA household portions** — foods carry curated measures (Small/Medium/Large, cup/tbsp/tsp,
      slice/piece, 3 oz, ½) from each FDC record's `foodPortions`, shown as tap-to-fill "Quick portions"
      chips in the add-food quantity sheet (`FoodQuantitySheet`). See `docs/BASE_FOODS.md` for the
      add-a-food + labeling reference.
- [x] **Quick-add calories** — log a bare calorie (+ optional macros) with no food item, for
      restaurant meals / estimates. Nullable `custom*` columns on `food_logs` (coalesced into every
      totals/range query); a `quick-add` modal reached from the Food FAB + the add-food screen.
- [x] **Copy meal / copy day** — re-log a previous day's items into today from the meal-section kebab
      ("Copy from another day") or the date-header kebab ("Copy entire day"); pick the source day on the
      calendar. `FoodRepo.copyMeal`/`copyDay` re-insert via `addLog` (food/recipe/quick-add all carry over).
- [x] **Saved meals** — save a meal's items as "My usual breakfast" (meal kebab → "Save as meal") and
      re-log them in one tap from add-food (a saved meal **fans out** into individual editable logs, unlike
      a recipe). New `saved_meals` + `saved_meal_items` tables + `FoodRepo` CRUD. **Editable** via
      `app/saved-meal.tsx` (add-food row kebab → "Edit meal"): rename, adjust each item's servings, remove items.
- [x] **Water intake tracker (optional)** — a toggle-gated daily water log on **Food → Today**
      (`profile.trackWater`, off by default so it never clutters the interface). A `<WaterCard>` shows a
      progress bar vs a daily goal with unit-aware quick-add pills (glass/bottle) + undo; stored in a new
      `water_logs` table via `WaterRepo` (ml, mirrors `food_logs`) and shown in ml or fl oz per unit system.
      Enable it + set the goal under Settings → **Water tracking**. Included in backup/restore + the data-wipe.
- [x] **Quick-add / recent foods + inline edit-serving** — tap a logged item to adjust servings/delete.
- [x] **Remembered quantity per food** — the add-food sheet prefills the last amount + unit you logged
      an item at (`food_items.lastAmount`/`lastUnit`, set on log via `foodRepo.setFoodItemLastEntry`);
      editing an existing log doesn't overwrite it. The unit dropdown opens **downward** below the field.
- [x] **Goal Phases & cycles UI** — `goal-phases` create/list with active-phase detection feeding
      `resolveTargets`.
- [x] **MET "how to hit it" suggestions** — `ActivitySuggestions` when behind pace.
- [x] **Workout Data/Reports** — per-exercise progress (`exercise-reports`/`exercise-progress`):
      labelled 1RM line chart (`LineChart`), volume bars with values, and **compare** mode.
- [x] **Muscle heatmap** — anatomical front/back body (`react-native-body-highlighter`) shaded by
      weekly sets vs a 12-set target (`MuscleMap`).
- [x] **Post-workout summary** — full-screen summary with a layered, scrolling **liquid-wave** wipe
      (RN `Animated` + SVG), stats, PRs, weekly-goal progress + success haptic (`workout-summary`).
- [x] **Active set-logger redesign** — per-set rows, ghost/previous values, ✓ + between-set rest
      timers, per-exercise notes + rest config (30/60/90/120/180 + custom), swipe-to-delete with
      confirms, tap exercise → detail, and a **custom numpad** (Next: lbs → reps → complete + rest → next).
- [x] **Supersets** — group adjacent exercises (in-session via the **Superset** button on an exercise,
      or baked into templates), labelled A1/A2 with an accent band. Sets run **alternating rounds**
      (A1→B1→rest→A2→B2…); rest only fires after the last exercise in a round. Logic in `lib/supersets.ts`;
      `supersetGroup` column on `template_exercises`/`session_exercises`.
- [x] **Numpad overwrite-on-focus** — a freshly focused weight/reps cell is overwritten by the first
      digit typed (then appends), instead of appending to the existing value. **Next** now also carries
      focus into the following exercise's first set instead of dismissing the keypad.
- [x] **Workout calories burned** — measured from Apple Health / Health Connect active energy for the
      session window (`health.getActiveEnergyBurned`), falling back to a **MET time estimate**
      (`caloriesBurnedFromDuration`, ~5.0 MET). Live estimate in the session header, final value on the
      summary, stored on `workout_sessions.caloriesBurned`.
- [x] **Active-calorie eat-back source** — Settings picker (`activeCalorieSource`: Off / Automatic /
      Watch only / In-app only). **Automatic** adds the watch's whole-day active energy plus the app's
      MET estimate for any workout window the watch didn't cover (no double counting). Computed async in
      `lib/activeCalories.ts`, cached in `stores/activeCaloriesStore.ts`, added to the budget in
      `resolveTargets`. Migrated from the old `countActiveCalories` boolean.
- [x] **Goal-coaching toggle** — `showCoachingNudges` (Settings) hides the pace alerts, "cut X cal/day",
      "how to hit it" activity suggestions and weekly-workout shortfall (harm-reduction for disordered
      eating). Safety warnings stay visible regardless.
- [x] **Goal safety warnings** — non-blocking cautions when a goal is unsafe: faster than the ~2 lb/week
      doctor-recommended max (`safeRateWarning`), a target below BMR, or under a ~1200 kcal floor. Shown
      via the shared `GoalWarning` card on every goal surface (Health goals + **weight trend**, Goals
      editor, Goal phases, Food goals, dashboard). Never blocks saving. `calcGoalCalories` also **caps the
      calorie target** at the safe rate so an aggressive goal date can't yield an absurd number (the
      warning still flags the real pace).
- [x] **Calendar date picker** (`components/DateField.tsx`) — tappable field → calendar popup with month
      arrows and a tap-the-title **year jump** list (good for far goal dates and decades-back birth dates).
      JS-only (works in Expo Go). Replaces the `YYYY-MM-DD` text inputs in onboarding (birth date),
      Settings (birth date), the Goals editor (goal date), and Goal Phases (start/end).
- [x] **Calorie-anchored macros** (`lib/macros.ts`) — Daily Calories is the anchor; protein/carbs/fat
      are always a split of it and can never disagree with the goal. Editing calories rescales the
      macros (keeping the ratio, `rescaleToCalories`); editing one macro re-weights the other two
      (`rebalanceMacro`); **preset chips** (Moderate / Lower / Higher Carb + a Custom state via
      `activePresetKey`) split the goal. **Per-macro lock** (`profile.lockedMacro`) pins one macro
      (e.g. 150 g protein) so the other two flex to fill the calories on any calorie/macro/preset
      change (`presetMacros` + the `locked` arg). Wired into Food → Goals and the Goals editor.
- [x] **Workout history** — month navigator (‹ ›), calendar day picker (`MonthCalendar`),
      swipe-to-delete sessions.
- [x] **Edit a past workout** — an **Edit** toggle in the history detail sheet (`WorkoutSummarySheet`) lets you
      fix a mistyped set (tap → weight/reps editor), add a set, or delete one on a *finished* session.
      Repo mutators `updateSet`/`addSetToLoggedExercise`/`deleteSet` key on the stable `exercise_sets.localId`
      and bump the parent `workout_sessions.syncStatus` (sets have no sync columns of their own); a new
      `getSession(localId)` re-reads after each edit. All derived stats (volume, top weight, 1RM, all-time PR,
      **ghost prefills**) recompute from the corrected sets on read — so fixing a bogus 200 lb set un-poisons
      future prefills + PR lines; the one stored value, the per-set PR badge, is cleared on edit.
- [x] **Routines** — create/**edit**/delete, **default** toggle, and a "Start {routine}" FAB action.
- [x] **Workout variations (A/B days)** — one workout with named versions (A, B, …) that share most exercises
      but swap a few. Exercises are **shared by default**; the builder's per-exercise ⋯ → "Only in {version}"
      pins one to a version (amber badge), and a **version switcher** (Add A/B · tabs · +) filters what you
      edit. Model: `workout_templates.variants` (JSON list) + `variantLastDones` (JSON map) + a `variant` tag
      on each `template_exercises` row (null = shared); starting a version builds `variant IS NULL OR = chosen`
      (and re-normalizes any superset left with <2 members). In the library it's **one card with A/B pills** —
      tap a pill to start that version, or tap the card to **auto-alternate** to the least-recently-done one
      (`pickNextVariant`, mirroring the routine rotation); `startFromTemplate` resolves the version once so the
      last-done stamp + built exercises always agree. Round-trips through save/edit/start/backup/restore/sync;
      plain (no-variant) templates are unchanged.
- [x] **Custom exercises** — `exercise/new` create form; joins the library grouped by muscle.
- [x] **Onboarding wizard** (`onboarding`, gated on `settingsStore.onboarded`).
- [x] **Haptics** (`lib/haptics.ts`) on set-complete, nav taps, FAB, finish.
- [x] **Reorder template exercises** (move up/down in the builder).
- [x] **EAS build config** (`eas.json`: development / preview / production for iOS **and Android**).
- [x] **Rebranded FitSelf → Hale** (2026-06-03) — display name + all user-facing copy + bundle id/scheme now
      `Hale` / `com.zanderhalverson.hale`. Internal DB filename + Zustand storage keys intentionally kept
      (`fitself.db`, `fitself-*`) so existing on-device data survives the rename; backup import still accepts
      the old `app:'FitSelf'` marker.
- [x] **Shipped to TestFlight (iOS)** (2026-06-03) — `eas build -p ios --profile production --local` (needs
      `fastlane`, installed via `brew install fastlane`) → signed `.ipa` → `eas submit` → App Store Connect
      app **6776380902**. EAS stored an ASC API key, so subsequent submits are non-interactive; build numbers
      auto-increment (`appVersionSource: "remote"`). A first `--local` archive can fail transiently — re-run.
- [x] **EAS Update (OTA)** — `expo-updates` wired (production channel, `runtimeVersion: appVersion`); ship
      JS-only changes with `eas update` without an App Store resubmit.
- [x] **Imperial height entry (ft + in)** — `components/HeightField.tsx` shows ft/in for imperial, cm for
      metric, always storing metric cm (`cmToFeetInches`/`feetInchesToCm` in `lib/units.ts`); used in
      onboarding, Settings → Profile, and the TDEE calc. (Body measurements were already unit-aware.)
- [x] **Calorie ring default** — `resolveTargets` falls back to `DEFAULT_CALORIE_TARGET` (2000) when there's
      no logged weight and no manual goal, so the ring shows a target (with a "personalize" hint) instead of
      "No goal set".
- [x] **Birthday cascade picker** — `DateField` gained `mode="cascade"` (year → month → day) for birth dates;
      goal dates keep the `calendar` mode.
- [x] **Onboarding Preferences step** — confetti **preview + toggle**, **U.S. Navy body-fat** toggle (new
      `profile.navyBodyFatEnabled`, gated in HealthBody/HealthTrends/DashboardReports, with a matching Settings
      toggle), and the **active-calorie source** selector.
- [x] **Build variants** — `app.config.js` suffixes name + bundle id for non-production builds
      (`Hale Dev` / `com.zanderhalverson.hale.dev`) via `APP_VARIANT` (set per profile in `eas.json`), so a
      local `expo run:ios` dev build installs **alongside** the TestFlight release and is easy to tell apart.
- [x] **In-app feedback (bug + feature)** — `app/feedback.tsx` + `lib/feedback.ts` + `FeedbackRepo` /
      `feedback` table. Forms **email** the report to the dev (mailto, no server) with auto diagnostics
      (app version, variant, device, OS) and keep a local "Mine" history; `serverId`/`syncStatus` columns
      leave room for a future **community-voting board**. Reachable from Settings → Feedback and the
      What's-New sheet. Beta bug reports also lean on **TestFlight's native screenshot/crash feedback**.
- [x] **What's-New / beta sheet** — `components/WhatsNew.tsx` shows once per `WHATS_NEW_VERSION` (tracked in
      `app_meta`): lists what to test, nudges feedback, adds a "test build" note on non-prod variants, and
      points testers at the TestFlight screenshot flow. Bump `WHATS_NEW_VERSION` in `lib/feedback.ts` per beta.
- [x] **Body-fat / DEXA entry from the Body screen** — `HealthBody` links to the dedicated **Log DEXA scan**
      flow (`app/log-dexa.tsx`) so a fresh Body tab is no longer a dead end (full DEXA handling documented below).
      *(Merge note: this session's inline DEXA modal was superseded by beta's dedicated screen.)*
- [x] **Onboarding privacy + Apple Health** — a "Private by design" step (no account/servers, never sold or
      tracked, free forever, only Open Food Facts lookups leave the device) and a "Connect {Apple Health /
      Health Connect}" action in Preferences (no-ops gracefully without the native module).
- [x] **Multi-select exercise picker** — `app/exercises.tsx` `pick=template`/`pick=session` modes let you
      check off several exercises (numbered in pick order) and add them all at once via "Add N exercises",
      instead of one-tap-then-close. Browsing (no `pick`) still opens the exercise detail page.
- [x] **Long-press exercise preview** — `components/ExerciseInfoSheet.tsx`: press-and-hold a row in the picker
      to peek at an exercise (demo GIF, muscles, equipment, instructions) without losing your selection; a hint
      above the list announces the gesture. Its instructions list now **scrolls** — the card was wrapped in a
      `Pressable` (to swallow background taps) that won the touch-responder race over the inner `ScrollView`;
      backdrop + card are now siblings so nothing intercepts the scroll.
- [x] **Modal top-padding fix** — sheet-style modals (`exercises`, `template/new`, …) were adding the device's
      top safe-area inset *on top of* the iOS page-sheet's own offset → wasted space. Dropped the redundant
      inset (full-screen `onboarding` keeps its real status-bar inset; its hero margin trimmed).
- [x] **Native StoreKit tip jar ("Buy the dev a coffee")** — replaced the iOS external Ko-fi link with
      **`expo-iap`** consumable IAPs (`lib/iap.ts` `useTipJar` + `app/tip.tsx`; three tiers
      `…hale.tip.{small,medium,large}` $1.99/$4.99/$9.99, store-localized prices, confetti on success).
      **Android keeps the Ko-fi link** (`lib/support.android.ts`, not in the iOS app since Dec 23, 2026) — Play bars Billing for tips. `openSupportFlow()`
      branches on the platform. Wording is **"tip"/"coffee"**, never "donation" (Apple 3.1.1 permits IAP
      tips; 3.2.2 bars the charitable word). No server (StoreKit 2 on-device verify), no IAP entitlement to
      strip, `ios.deploymentTarget` pinned to 16.4. Manual App Store Connect setup: `docs/IAP-TipJar.md`.
- [x] **Optional-donation flow** — `stores/donationStore.ts` + `components/DonationBanner.tsx` (Dashboard) +
      a final wizard step (Buy me a coffee / Remind me later / No thanks). "Remind later" re-prompts after
      ~30 days; X / "No thanks" dismisses forever. Entry centralised in `lib/iap.ts` `openSupportFlow()`
      (iOS tip jar / Android Ko-fi `ko-fi.com/haleapp`).
- [x] **Settings reorg + wizard profile photo** — Settings cards regrouped by adjacency (display prefs /
      you+body / data / reminders) with the **Donate card moved to the bottom**; the wizard's "About you"
      step gained a **profile photo** picker so the profile basics are together.
- [x] **Nutrition-OCR parser hardening** — `parseNutritionText` is now **%DV-aware** (skips "% Daily Value"
      numbers), **unit-aware** (sodium g→mg, mcg→mg), reads the value *after* the label word (handles trailing
      %DV + labels merged onto one line), drops the "Includes …/Added Sugars" clause so **Total Sugars** reads
      correctly, and handles **decimal commas** + vertical label/value splits. Pure TS (ships via `eas update`
      too); ML Kit engine unchanged — an Apple Vision swap (`expo-text-extractor`) is a possible further step.
- [x] **Standard swipe-to-delete + confirm** (`SwipeToDelete`) across user logs: food items, weight
      entries, measurements, workout history (recipes/routines/phases keep explicit delete + confirm).
- [x] **Quick-log weight** modal (`log-weight`) wired to the FAB + dashboard (the inline Health form
      remains too).
- [x] **Muscle heatmap** uses **opacity + a non-linear (eased) curve** vs the 12-set target, so one
      set reads faint and color only deepens near the goal.
- [x] **Profile picture** — pick from photos (`expo-image-picker`), persisted to the document dir;
      shown in the header + Settings (`lib/avatar.ts`).
- [x] **Shared add-food sheet for editing** — the rich quantity/nutrition sheet is extracted to
      `components/FoodQuantitySheet.tsx` and reused for both adding (add-food) and **editing a logged
      item** (Food → Today). Tapping a logged item opens the full sheet (units, live "this food adds",
      day-progress projection) instead of the old bare stepper; an optional `baselineQty` strips the
      existing entry so the projection replaces rather than stacks.
- [x] **Saturated fat + full nutrient inputs** — `saturatedFat` added to `food_items` (via a new
      forward-only `ensureColumn` migration in `db.ts`), pulled from OFF/USDA, summed into day +
      recipe totals, shown in the sheet and the Today "Other nutrients" page. The custom-food form
      now exposes fiber, sugar, saturated fat, and sodium inputs (blank = unknown/null).
- [x] **Rich Open Food Facts product data** — search/barcode now also capture the **full extended
      nutriment list** (~45 vitamins/minerals/fats/sugars via `lib/offNutrients.ts`), Nutri-Score,
      NOVA, Eco-Score, nutrient-level traffic lights, ingredients, allergens, and additives, stored as
      a `detailsJson` blob on `food_items`. The add/edit sheet (now scrollable) shows **diet/allergen
      badges** ("Contains gluten", "Vegan", "Gluten-free"…) + score chips under the name, and an
      expandable per-serving nutrient list (compact 6 → "Show all", grouped) plus ingredients/additives
      (`components/FoodDetails.tsx`). Extended nutriments are display-only (not summed into day totals).
- [x] **Unified Goals editor** — Nutrition/Health/Training collapsed into one shared
      `components/GoalsEditor.tsx`, opened as a modal (`GoalsEditorModal`) from the header **gear** on
      Dashboard/Food/Workout/Health. Adds **maintain range** (`goalRangeKg`, hides goal
      date), an **active-cycle card** (replaces weight controls when a GoalPhase is live), and custom
      **"track other nutrient"** goals (`profile.nutrientGoals`) that drive Food → Today's "Other
      nutrients" bars. Freed sub-tabs: Food **Goals → Search** (`FoodSearch.tsx`), Health
      **Goals → Trends** (`HealthTrends.tsx`).
- [x] **Food add/edit + recipes parity** — the sheet is now notch-safe (insets-bound height); recipes
      aggregate full per-serving nutrition from ingredients (`FoodRepo.getRecipeBreakdown`) and open the
      same rich `FoodQuantitySheet` (incl. extended nutriments + allergen badges); add-food gains
      **Search/Recent/Favorites** tabs, lists **recipes** inline, **local-first** ordering, and a
      **favorite** star (`food_items.isFavorite`). Core extras (fiber/sugar/sat-fat/sodium) moved into
      the sheet's "Nutrients per amount" list.
- [x] **Food Trends** — pageable 7/30/90 **date window** (‹ › + range label) and an **other-nutriments**
      daily-average summary vs target.
- [x] **Workout fixes/features** — unit-aware training volume (`units.formatVolume`) across Stats/
      History/Summary; fixed the weekly-volume bucket that dropped **today's** workouts (and the "0 kg"
      best week); History session → **summary detail** (`workout-summary?from=history`, no wipe) +
      **year jump** arrows; **template edit/delete** (`WorkoutRepo.updateTemplate`), **labels/folders +
      search**, and a **blank-vs-wizard** template builder.
- [x] **Health** — weight logging via the `/log-weight` popup (inline form removed); weight chart gets
      **x-axis dates + drag-to-scrub** tooltip; measurements gain a **history list** (swipe-delete) and a
      **snapshot detail** modal with per-site edit, change-vs-previous, and "since first log" milestones
      (`HealthRepo.updateMeasurement`).
- [x] **Dashboard** — week/streak bars give logged days a clear minimum height so a light day no longer
      looks empty.
- [x] **Round 2 polish** — shared `components/CalorieMacroCard.tsx` (circular ring) used by both Dashboard
      Overview and Food → Today (ring caption + "kcal" label fixed); Goals gear added to **Workout** and
      the editor floats the **current section's group to the top**, with an always-available Goal Phases/
      Cycles link and a one-time **auto-maintain** prompt at goal; a **favorite star** in the food/recipe
      sheet (foods + `recipes.isFavorite`) with recipe **ingredients** in the summary and a robust
      scroll/clip fix; equal-height template cards + a **history popup** summary (`WorkoutSummarySheet`)
      instead of the full-screen view; weight chart **y-axis + scrub-capture**; and a Measure **per-site
      detail** (3/6/12-mo trends, landmarks, per-site goals, approximate golden-ratio targets).
- [x] Verified: `tsc --noEmit` clean; full `expo export` iOS bundle clean.
- [x] **Round 3 fixes** — recipe edit gains optional **grams per serving** (`recipes.servingWeightG`) for
      weight-based logging; Workout **Library label-filter chips** + always-on template search; a
      weight-chart **fit-data / show-goal zoom toggle**; and the Dashboard greeting now shows the saved
      **profile photo** instead of a generic icon.
- [x] **Goal Phases as a sub-page** — the Goals modal renders Goal Phases & Cycles **inside itself**
      (`components/GoalPhasesPanel.tsx`, an internal view swap with a "‹ Goals" back arrow) instead of
      pushing `/goal-phases`. Fixes the header lockup: an RN `Modal` left over a pushed route was
      capturing all touches. The standalone `/goal-phases` route now just wraps the panel.
- [x] **Sheets pull down from anywhere**, and the blank gap above page and sheet titles is gone (iPhone card
      pages counted the clock's space twice).
- [x] **Shared draggable bottom sheet** — new `components/BottomSheet.tsx`: slide-in, **grab-strip
      drag-to-dismiss**, a **fade backdrop driven by the sheet's travel** (no more dim popping/sliding
      with the sheet), notch-safe `maxHeight`, and animated close on every path. Rolled out to
      `QuickActionsSheet`, `WorkoutSummarySheet`, the Measure site/snapshot pop-ups, and the
      `exercise-progress` "Compare" picker; `FoodQuantitySheet` matches the same pattern (incl. the
      reliable scroll fix — a concrete ScrollView `maxHeight`). Centered dialogs/popovers left as-is.
- [x] **Custom app themes** — Settings → Appearance: surface **presets** (Charcoal/Slate/Mocha/Light)
      + **accent** (presets or custom `#hex`), applied live. Implemented as runtime-mutable `colors`
      with a `themedStyles()` Proxy wrapping every `StyleSheet.create` (codemod, ~51 files), a
      `themeStore`, and a shell remount; persisted in SQLite and re-applied at module load. (Replaces
      the old "dark/light theme toggle — deferred" note below.) See ARCHITECTURE → Theming.
- [x] **Settings de-duped** — removed the redundant Goal/Targets cards (they live in the unified Goals
      editor); Settings now links out to Goals. Recipe edit shows **grams per serving** when set.
- [x] **Android dev build fixed** — builds require **JDK 17** (the default JDK 25 fails the native CMake
      configure for nitro-modules/worklets); `JAVA_HOME` → JDK 17, `android/local.properties` holds `sdk.dir`.
- [x] **SQLite black-screen fix** — `openDatabaseSync(..., { useNewConnection: true })` so the dev-tools
      registration can't tear the native connection down mid-render (`NativeDatabase.prepareSync` NPE).
- [x] **Superset integrity** — `normalizeSupersets` invariant (a superset needs ≥2 adjacent members):
      removing/ungrouping one half reverts the other to solo, in both the template editor and live session.
- [x] **Drag-to-superset** — a dedicated **chain handle** on each solo exercise in the template editor;
      drag it onto another exercise (its own pan gesture, so the list never reorders) → confirm → linked.
      Live target highlight; `linkExerciseInto`. (Also fixed: gestures in the modal needed their own
      `GestureHandlerRootView`.)
- [x] **Active-session UX** — auto-scroll the focused set above the numpad; **set-complete animation**
      (checkmark `ZoomIn` + whole row turns green); **per-set rest overrides** (tap a rest divider to set a
      custom time for that set); long exercise names truncate instead of overlapping the kebab.
- [x] **Body-fat estimation** — `lib/bodyComposition.ts`: estimate current BF% from a measured (DEXA)
      baseline holding lean mass constant, **and** the **U.S. Navy tape method** (waist/neck/+hip + height +
      sex). Body tab labels the source (Measured / Estimated / U.S. Navy) and can log a Navy reading. A
      **Settings → Body composition** toggle (`profile.navyBodyFatEnabled`, default on) disables the Navy
      fallback everywhere (Body / Stats / Reports) for users who'd rather only show a body-fat % they entered.
- [x] **Choose body-fat source (DEXA ⇄ Navy)** — when both a DEXA/measured % and a Navy estimate exist, the
      Body card shows a two-up `SourceToggle` (each side shows its own %) so you can pick which drives the card
      after seeing both numbers; persists as `profile.bodyFatSource` (`'dexa' | 'navy'`, default `'dexa'`).
      Composition / FFMI / body-fat goal recompute live off the choice; hidden when only one source is available.
- [x] **DEXA scans → 3-compartment body comp** — a dedicated **Log DEXA scan** flow (`app/log-dexa.tsx` →
      `HealthRepo.logDexaScan`, stored as a weigh-in with `source='DEXA'` + `boneMassKg`/`visceralFatKg`/`boneTScore`)
      unlocks a true fat + **lean soft tissue** + **bone** split in the Body view (`bodyComposition.composition()`),
      carrying ~constant bone mass / T-score forward (`getLatestDexa`) so you scan less often. Visceral fat shows
      the scan value with a **direction-only** waist-trend cue (magnitude isn't reliable from waist). Gated — nothing
      shows until a scan is logged; example scans are seeded into the demo/tour data.
- [x] **Skinfold-caliper body fat** — a dedicated **Log skinfold** flow (`app/log-skinfold.tsx` → `lib/skinfold.ts`
      Jackson–Pollock **3-site & 7-site** density → Siri → `HealthRepo.logSkinfold`) turns caliper pinch
      measurements (mm) into a body-fat %. Saved as a weigh-in `source='CALIPER'` with the raw folds in
      `skinfoldJson` (reopen/edit from Health → Weight), so it flows through the shared resolver as a measured
      reading — the Body card badges it **"CALIPERS"** and the derived goal weight updates. Entry points: a
      **Body** sub-tab button and the Health **FAB → "Log calipers"**.
- [x] **Wrist-anchored ideal proportions** — replaced the pick-an-anchor `IDEAL` ratio table with a wrist-based
      system (`lib/proportions.ts`: McCallum `chest = wrist×6.5` → chest-% ratios, golden-ratio shoulders,
      optional Steve Reeves ankle anchor for legs). A dedicated **Ideal proportions** flow (`app/proportions.tsx`,
      opened from Health → Measure or the FAB) takes a wrist (+ optional ankle) — stored as `profile.wristCm`/
      `ankleCm` config, not tracked sites — shows every part's target vs current + a Small/Medium/Large frame,
      and **"Set all as goals"** writes them into `measurementGoals`. Per-site sheets show the wrist-derived
      target too. Framed honestly as aesthetic tradition (waist = keep-at-or-below; symmetry triad note).
- [x] **Per-side (dumbbell) volume fix** — two-arm dumbbell/kettlebell work counts **×2** (weight is
      per-hand). `lib/load.ts` + `exercises.perSide` override (toggle on the exercise detail page);
      volume recomputed from sets × factor everywhere, so **past sessions correct themselves**. 1RM/top
      weight stay per-hand.
- [x] **Renpho smart tape measure (BLE)** — `react-native-ble-plx` + `lib/renphoTape.ts` (reverse-engineered
      RF-BMF01 protocol). Measurements → **"Measure with Renpho tape"** opens a view with connection status,
      a big live reading (2 decimals) in your unit, body-part chips (green when measured), a **`BodyDiagram`
      guide** (smooth silhouette + indigo ring on the part to measure), and per-part Save. **Verified on a
      physical device** (see below). The hook scans **continuously** and **auto-reconnects** (the tape
      powers off when idle); the only error is phone Bluetooth being off, which auto-recovers. Needs a dev
      build + physical device.
- [x] **Native Health activated** — `@kingstinct/react-native-healthkit` (iOS) + `react-native-health-connect`
      (Android) are installed with config plugins/permissions and wired through `lib/health.ts` (weight,
      active energy, heart rate). HealthKit needs a paid Apple account at runtime.
- [x] **OFF serving-size fix** — `foodSearch.ts` `offNutrition()` normalizes Open Food Facts onto one basis
      (numeric `serving_quantity`, per-100g scaled, or serving-only), fixing "30 g → 15,000 kcal". A one-time
      `lib/offRepair.ts` re-fetches corrupt (>9 kcal/g) saved items by barcode (cache-free `fetchOffByBarcode`)
      and rescales their logs/recipe/saved-meal refs to keep the logged grams.
- [x] **Per-day active calories** — burned calories are now counted per day (incl. Apple Health):
      `activeCalories.computeActiveCaloriesForRange(source,start,end)` + `WorkoutRepo.getCaloriesBurnedBetween`;
      window/trend contexts use the exported `resolveBaseTargets` (no burn), FoodToday adds the selected day's
      own burn. Fixes today's burn inflating every day's budget.
- [x] **Avatar persistence** — `lib/avatar.ts` stores a stable filename + `resolveAvatarUri` re-derives the
      absolute URI against the live `Documents` dir, so the profile photo survives app updates (iOS container UUID changes).
- [x] **Pick the next routine workout** — `routineStore` `nextOverride` + `setNextWorkout`; tap a routine's
      "Next:" chip → picker (WorkoutLibrary). `getNextTemplateId` honors the pin; `markDone` clears it.
- [x] **Consistency grid + chart numbers** — DashboardReports consistency card is now a GitHub-style per-day
      activity grid (weight+food+workout → grey→green); weight change keeps its minus sign. WorkoutStats
      Training Volume chart gained a y-axis + range labels.
- [x] **Keyboard-aware bottom sheet** — shared `BottomSheet` lifts above the keyboard (measurement goal input etc.).
- [x] **Local-date cleanup** — new `lib/date.ts` (`todayLocal`/`parseLocalDay`/`shortDate`/`addDays`) is the single
      date seam; migrated ~21 files off UTC `new Date(dateStr)` / `toISOString().slice(0,10)`. Fixes the weight-trend
      date showing a day early and evening entries filing under tomorrow.
- [x] **Goal date vs. projection toggle** — the goal date around the app now shows your set target (`goalTargetDate`
      in `computeStats`, phase-aware), tappable on Health → Weight to flip `profile.goalDateMode` between your target
      and the pace ETA (`targets.goalDateStat`). Previously every "Goal ETA" was a projection that ignored your date.
- [x] **Copy specific food items** — "Copy from another day" opens an item-selection sheet (all pre-checked, select-all)
      so you can copy one item, several, or the whole day/meal (`FoodRepo.copyLogsByLocalIds`).
- [x] **Drag food between meals** — long-press a logged item and drag it onto another meal card (`DraggableFoodRow`
      = long-press `Gesture.Pan` + reanimated, over the existing swipe/tap; `FoodRepo.updateLogMeal`).
- [x] **Body-fat sources reworked** — a single resolver (`lib/bodyFatResolve.ts` `computeBodyFatView`) now drives
      the Body card, the body-fat-goal weight (`goalWeight.currentLeanMassKg`), the Goals editor and the trend, so
      they always agree. Fixes the bug where the DEXA/Navy source toggle didn't move the derived goal weight
      (toggling now calls `syncBodyFatGoalWeight`). New `profile.bodyFatEstimateBasis` ('anyMeasured' | 'dexaOnly')
      + Settings → Body toggle anchors the estimate strictly on DEXA when chosen. Opt-in Apple Health / Health
      Connect **body-fat import** (`profile.healthBodyFatImport`, default off; `HealthRepo.upsertBodyFatFromHealth`
      never overwrites DEXA/manual). Logged readings are now **editable/deletable** — tap a weigh-in under
      Health → Weight → `log-weight?date=` (`HealthRepo.updateWeightEntryValues`, preserves source + DEXA columns).
- [x] **Health weight auto-import** — a weigh-in logged in Apple Health / Health Connect now imports on its
      own (no re-tapping "Connect"). `lib/healthSync.ts` (`syncHealthWeights` + `ensureHealthWeightObserver`)
      runs on launch + every foreground and via a live iOS HealthKit observer, gated by the new
      `profile.healthWeightSync` flag (set on connect; a Settings toggle turns it on/off; migrated on for prior
      auto/watch active-calorie users). Imports are conflict-safe (`HealthRepo.upsertWeightFromHealth` never
      overwrites a hand-logged or deleted day) and refresh the UI + widget when anything changed.
- [x] **HealthKit build toggle** — `app.config.js` reads `HEALTHKIT`; `HEALTHKIT=0` strips HealthKit so a
      free Apple ID can sideload (e.g. to test Bluetooth). `npm run ios:free` / `prebuild:ios:free`.
- [x] **Nutrition-label OCR** — Custom Food gains a **"Scan nutrition label"** action: capture the panel
      with the camera and auto-fill the nutrition fields. Fully **on-device** (Google ML Kit via
      `@react-native-ml-kit/text-recognition`, no cloud/LLM cost). `lib/nutritionOcr.ts` =
      `recognizeNutritionLabel(uri)` + a pure, testable `parseNutritionText` heuristic; always lands on the
      editable form (never auto-saves). Needs a dev build + physical device.
- [x] **On-device AI label scanning (Gemma 4 E2B vision)** — an opt-in upgrade that feeds the label **photo
      directly to a local Gemma 4 E2B vision model** (no OCR) via `llama.rn` (llama.cpp) and returns the same
      `ParsedNutrition` shape (so the form-fill path is reused). `src/lib/llm/` = `gemma.ts` (llama.rn wrapper:
      `initMultimodal` + schema-constrained JSON, load+release per scan, reasoning toggle), `models.ts` (Q4/Q3
      GGUF + shared `mmproj` catalog), `modelManager.ts` (download/delete + progress store); `nutritionVision.ts`
      `scanLabel` dispatches on `profile.aiProvider`. Fully **offline + private** (nothing leaves the phone),
      with the ML Kit OCR path kept as the graceful fallback. **Runtime toggle** (Settings → AI label scanning:
      Off / On-device, + a Deep-reasoning switch) and **build-time off switch** (`AI=0` strips `llama.rn` +
      entitlements). Model is a **~2 GB first-run download** (onboarding model-choice step or Settings), never
      bundled; needs the memory entitlements + a paid team + an **8 GB-class iPhone**. Provider enum is built to
      extend to API providers (Gemini key / self-hosted server) — see `docs/AI-Food-Scanning.md`.
- [x] **Apple Intelligence** — reads labels (iOS 26) and guesses meals (iOS 27) with the model built into the iPhone, no
      download. `modules/hale-apple-ai` + `lib/llm/appleAi.ts`. **Not yet compiled or tried on a phone.**
- [x] **Reminders system** — **per-type interfaces** (a `mode` union in `remindersStore`): **measurements** =
      interval (every N days/weeks/months/years), **weight/workout** = weekdays + time (with an "Every day"
      shortcut), **food** = one+ daily times that **only fire if nothing's been logged that day** (smart;
      reconciled on Dashboard focus). Each fires a **local notification** (`expo-notifications`,
      `lib/reminders.ts`) and a **dismissible Dashboard banner** (`ReminderBanner` + pure
      `lib/reminderStatus.ts`). Each individually opt-in (`remindersStore`, all off); managed from **Settings →
      Notifications & reminders** (`app/reminders.tsx`). Notifications need a dev build; banners work everywhere.
- [x] **Workout-summary toggle** — `showWorkoutSummary` (Settings → Coaching & reminders) skips the
      post-workout celebration screen; finishing a session then returns straight to Workout history.
- [x] **Motion & dynamism pass** — app-wide animation built on a shared layer (`theme/motion.ts` tokens +
      `lib/useMotion.ts` gate + `components/anim/*`: `AnimatedNumber`, `PressableScale`, `ScreenTransition`,
      `GrowBar`, `Confetti`, `Skeleton`). Section/sub-tab **screen transitions** (directional fade/slide),
      a sliding **bottom-nav indicator** + icon pop + FAB "+"→"×" morph + staggered quick-actions, the
      **calorie ring sweep** + count-up headline numbers, **growing** weekly bars, line-chart **draw-on**,
      animated macro bars, **press-scale** on cards/buttons, a pulsing streak flame, **confetti** on big
      wins (goal weight, new PRs), reminder-banner entrance, food-log **add/remove layout** animation,
      search **skeletons**, and **pull-to-refresh** on the shell. All gated by the OS Reduce-Motion setting
      + a Settings → Motion toggle (`animationsEnabled`); confetti has its own toggle (`confettiEnabled`).

- [x] **Dashboard Reports + consistent goal button** — the goal (target) header button now appears on
      **Dashboard** too (was only Food/Workout/Health), opening the same `GoalsEditorModal`. The freed
      Dashboard **Goals** sub-tab became **`DashboardReports`** — a cross-domain at-a-glance digest
      (Nutrition, Training, Weight & body comp, Consistency & goals) built from existing repos + a new
      `FoodRepo.getRangeNutrition` aggregate, with "see detailed" links into Food Trends / Workout Stats /
      Health. **Date navigation**: a segmented preset selector (Week/Month/3 Mo/Year) + a navigator toolbar
      (‹ › paging, tappable range → calendar jump, **custom start→end range** picker, **Today** jump). Every
      stat — including window-aware weight and a **`MuscleMap` whose target scales to the window length** —
      recomputes for the selected `[from, to]`, so you can browse any past week/month/year or custom range.

- [x] **Guided feature tour** — a skippable, replayable walkthrough that introduces the app. A **driven
      section tour** (`components/FeatureTour.tsx` + runtime `stores/tourStore.ts` + `lib/tourSteps.ts`):
      each step navigates the real screens via `navStore.setSection` with a docked explainer card
      (Skip/Back/Next + dots) and a touch-blocker. **Auto-starts once for brand-new users** from onboarding
      `finish()` (event-driven, no persisted flag, so existing users aren't prompted); replay anytime from
      **Settings → Help → "Take the app tour"**.

- [x] **Demo/sample data + richer tour** — a **hidden Developer tool** (unlock by tapping the Settings
      version footer **7×** → `devMode` in `stores/devStore.ts`) that seeds ~1 year of realistic food
      logs, weigh-ins (incl. example DEXA scans), body measurements and progressive-overload workouts (`lib/demoSeed.ts` +
      `WorkoutRepo.seedFinishedSession` + repo `clearAll…` helpers) so every screen looks alive for the
      feature tour and App Store screenshots; **Load / Clear / turn-off** buttons, never shown to normal
      users. The guided tour gained **auto-scroll + more steps** (`lib/appScroll.ts` registers the shell's
      scroll; steps carry a `scroll` offset) so it walks down each section.

- [x] **Shared date-range controls (Reports + Food Trends)** — extracted the Reports date machinery into a
      reusable `lib/useDateRange.ts` hook + `components/DateRangeBar.tsx` (segmented presets + ‹ › paging +
      custom start→end picker + Today). **Food Trends** now uses the same controls — full Week/Month/3 Mo/
      Year + custom ranges + paging (was a basic 7/30/90 pager) — and `FoodRepo.getRangeNutrition` gained
      fiber/sugar/sodium/sat-fat averages so its macro + nutrient cards come from one bounded query.

- [x] **Unified section "Stats" tabs** — each main section's stats page is now the **far-right sub-tab,
      named "Stats"** (Food: was Trends → Stats; Workout: Stats; Health: was Trends → Stats) and all three
      use the shared `DateRangeBar` + `useDateRange`. `WorkoutStats` and `HealthTrends` were made
      window-aware (workouts/volume/PRs/muscle-balance and weight/measurement deltas now reflect the
      selected Week/Month/3 Mo/Year or custom range), matching `FoodTrends` and Dashboard Reports.

- [x] **Data export / import / wipe** — user-owned backups (no server): `lib/backup.ts` exports all data
      tables + persisted stores to a JSON file (`expo-file-system` + `expo-sharing`); import
      (`expo-document-picker`) offers **Replace** (exact clone) or **Merge** (add records by `localId`).
      A guarded **Wipe all data** (acknowledge toggle + `SwipeToConfirm` drag bar) clears user data, keeps
      the seeded catalog, and returns to onboarding. Settings → Data & backup.
- [x] **Launch prep** — hidden dev tools gated behind `__DEV__`, removed the temp confetti preview, a
      "Support Hale" donation link (`expo-web-browser` → external page, to dodge store fees), plus
      `docs/PRIVACY.md` (hostable policy) and `docs/LAUNCH.md` (deployment / marketing / listing / analytics
      / donations reference).
- [x] **Settings search** — a search bar at the top of Settings filters which section cards render,
      matching a per-section keyword map (synonyms, e.g. "dark" → Appearance, "backup" → Data). Built on a
      new `Card` `hidden` prop so each section guards with one line; empty-state when nothing matches.
- [x] **Body-fat-over-time (Health → Stats)** — `HealthTrends` gains a **Body fat** card with start /
      current / change over the window + a bar **sparkline**. Per-weigh-in body fat via the shared
      `bodyFatForEntry` (measured → lean-mass estimate from the last measured baseline), falling back to a
      U.S. Navy tape series; labels the method (Measured / Estimated / U.S. Navy). Weight card's 4th cell is
      now a **weekly rate**.
- [x] **Tour preview data** — `lib/tourPreview.ts` loads the demo dataset as a **temporary preview** when
      the tour starts on an **empty** account so screens look alive, then removes it (and reverts the demo's
      profile fills) when the tour ends. Never touches a real account; a persisted marker + launch-time
      `recoverTourPreview()` undo a preview a force-quit interrupted. Also toned down the tour card's
      entrance (was an overshooting spring → a 220 ms standard-ease slide).
- [x] **Body-fat goal (mode toggle)** — the Goals editor (Health group) gains a **"Set goal by: Weight | Body
      fat %"** switch (`profile.goalMode`). The two never conflict because only one is active. In **body-fat
      mode** the user enters a target % (`profile.goalBodyFat`) and the **goal weight becomes derived &
      read-only** — `targetWeightForBodyFat` (in `bodyComposition.ts`) holds current lean mass constant to get
      the target total mass. `lib/goalWeight.ts` (`syncBodyFatGoalWeight` / `currentLeanMassKg`) recomputes and
      **persists that into `goalWeightKg`** after any weigh-in / DEXA / goal edit, so the *entire* existing
      weight + calorie + pacing + chart engine (all of which read `goalWeightKg`) drives off it with no rewiring.
      Current lean uses the Body subview's source priority (measured → DEXA/measured baseline → U.S. Navy tape).
      The Health → **Body** subview shows a goal card (target weight + fat-to-lose / room-to-gain) in body-fat
      mode. Needs a logged body-fat % to compute; messaged when absent.
- [x] **Actionable BMI/FFMI empty state** — when height is unset the Body subview's BMI/FFMI cards now read
      **"Add height"** and tap straight to Settings (via `navStore.setSection`) instead of a dead "—".
- [x] **TDEE moved into the Goals editor** — the standalone TDEE calculator screen (`app/tdee.tsx`) + its
      Settings → Tools link are gone; a profile-driven **"Maintenance & TDEE"** card now lives at the top of
      the Goals editor's Nutrition group (`TdeeCard` in `GoalsEditor.tsx`). Shows BMR + maintenance from the
      latest weigh-in & profile, an **inline activity-level selector** (the main TDEE lever), and tappable
      rate targets (moderate/mild loss · maintain · mild/moderate gain, unit-aware) that set `calorieGoal` —
      so calorie derivation sits next to the calorie/macro goals instead of behind a separate screen.
- [x] **Removed "Primary focus" training goal** — `profile.trainingFocus` (Cut/Maintain/Bulk/Recomp) was
      write-only (nothing consumed it) and overlapped the Lose/Maintain/Gain goal type; dropped the field,
      type, and the Goals-editor control.
- [x] **Basic / Advanced / per-page tour** — the guided tour now opens a **chooser** (`TourMenu`): a **Basic**
      run (essentials), an **Advanced** run (every feature across all sections), or **jump to one section's
      tour** on replay. `tourSteps.ts` groups steps into pages (Getting started / Dashboard / Food / Workout /
      Health / Settings) with an `advanced` flag; `tourStepsFor(tier, pageKey?)` resolves the run, which
      `tourStore` holds. The overlay swaps its fixed dot row for a **page label + progress bar** so long tours
      scale. First-run (onboarding) shows a clean **Basic / Advanced** choice; the per-section jump list only
      appears on **replay** (Settings → Help) via `openMenu(showPages)`. Both open the chooser instead of auto-starting.
- [x] **Swipe to switch sections** — the `AppHeader` title now takes a **vertical swipe** (up = next,
      down = previous, clamped) on top of tap → dropdown. A `PanResponder` claims only clearly-vertical drags
      so taps still open the menu; the chevron became `ChevronsUpDown` to hint the gesture.
- [x] **Real app icon** — replaced the Expo placeholder symbol with a branded mark: a white "H" whose
      crossbar is a heartbeat/ECG pulse, on an indigo gradient. Generated from SVG via
      `scripts/generate-icon.mjs` (+ `sharp` devDep) → icon, Android adaptive (fg/bg/mono), splash, favicon.
      iOS now uses the flat `icon.png` (dropped the placeholder `.icon` Composer bundle).
- [x] **Bug fixes (post-launch)** — (1) `DateField` calendar now always renders a full **6-week grid**, so the
      centered modal (and its ◀ ▶ arrows) no longer shifts up/down when a month has 4 vs 5 vs 6 weeks; (2)
      onboarding `finish()` resets the shell to **Dashboard** (`navStore.setSection`) so finishing setup after a
      data wipe no longer lands on Settings (navStore is in-memory, untouched by a wipe); (3) the onboarding
      **Health connect** step now backfills weight history immediately (matching Settings), instead of importing
      nothing until you later tapped the Settings Health button.

## Not built yet (planned)
- [ ] **Check the redesign on real devices** — 3D demo speed, widgets, lock screen, watch app (the Swift was only
      syntax-checked on Windows), foldable rotation.
- [ ] **Google Play submit setup** — developer account, service-account key, first manual upload.
- [ ] **Expo SDK 57** — fixes a known memory regression in SDK 56's Hermes.
- [ ] **Renpho tape on-device test** — built and the protocol is implemented, but the BLE connection is
      **untested against the physical tape** (emulator/simulator have no Bluetooth). Verify on a real device
      (live reading, the `S`/`P` confirm flag, and metric/imperial `x[18]` handling).
- [ ] **Incremental (row-level) server sync** — snapshot sync to the Hale Hub add-on now ships (see
      Done → *Home Assistant add-on*), which is upload-only + full-snapshot. A future delta engine could push
      only dirty rows (`syncStatus='pending'`) with a cursor and pull changes back — the schema is already
      sync-ready (localId/serverId/syncStatus) and `upsertFromServer` repo methods exist. Only needed if a
      second writer (e.g. editing data on the HA side) is added; the read-only LLM consumer doesn't require it.
- [ ] **Health on-device verification** — the providers are installed and wired (see Done → *Native Health
      activated*), but real reads (weight backfill, active energy, heart rate) still need validation on a
      physical iPhone (paid account for HealthKit auth) / Android with Health Connect. In Expo Go and the
      free-account HealthKit-stripped build, the seam returns `null` and the MET estimate is used.
- [ ] **Home Assistant entity bridge (optional)** — the Hale Hub add-on (Done) exposes data over MCP, not as
      HA sensors. If native HA automations are wanted, the add-on could additionally publish a few entities
      (today's calories, weight, weekly volume) via the Supervisor API / MQTT discovery.
- [ ] **Apple home-screen widgets (native milestone)** — quick-action widgets: start the default
      routine, log weight, log a food/recipe, plus **user-configured quick-log buttons** (search a food
      in widget settings, pick it, give it a custom name — e.g. a daily protein shake). Requires a
      **WidgetKit extension** (Swift), an **App Group** to share a small read/quick-log store with the
      app, an **Expo config plugin** + dev/EAS build (no Expo Go), and **deep links** into the app for
      each action. Scoped as its own native track — keeps the JS feature work runnable in Expo Go.
- [ ] Richer trend visuals (gifted-charts), recipe edit, food Recipes "New" entry polish.
- [ ] **Better nutrition-label OCR engine** — largely superseded by **on-device AI label scanning** (see
      Done), which reads the photo directly with Gemma vision. The ML Kit OCR path remains the fallback; if it
      still matters for low-RAM devices, swapping iOS OCR to **Apple Vision** via `expo-text-extractor` or
      pairing labels↔values via ML Kit bounding boxes are still open (modest gain).
- [ ] **AI scanning — API providers** — the `aiProvider` enum + `scanLabel` dispatch are built to extend
      beyond `'device'`: add `'gemini'` (paste an API key) and `'server'` (a self-hosted OpenAI-compatible /
      local model endpoint) as new cases returning the same `ParsedNutrition`, plus a settings chip + secret
      storage. Design notes in `docs/AI-Food-Scanning.md` (the cloud OpenRouter/Gemini sketch predates the
      on-device build; reconcile under the same provider toggle).
- [ ] **OpenFoodFacts contribution** — let users submit/edit foods to the OFF open database. ToS allows it:
      register the app (API-usage form) + authenticate writes via the user's OFF login (session or creds;
      moving to OAuth/Keycloak); submitted data is **ODbL-licensed** (public). Add a submit/edit form + login,
      and offer it in the setup wizard. Needs a dev build to test.

## Future considerations
- [ ] **Expand the exercise catalog.** The bundled catalog is ~440 (the free `oss.exercisedb.dev`
      API's pagination is broken — filter fan-out caps reachable exercises at ~440). Options to grow it:
      (a) switch to the public-domain **free-exercise-db** (yuhonas, ~873 exercises, richer metadata,
      but **static images** instead of animated GIFs — would need the seed + `exerciseMedia.ts` remapped
      from `gifUrl` to image URLs); or (b) license the paid **ExerciseDB Pro** dataset (1500+ with GIFs).
      Decided to stay on the current 437 + GIFs for now.

## Known notes
- USDA food fallback is disabled on-device by default (would require embedding an API key).
- Exercise instructions come from ExerciseDB; `description`/`tips` are often empty there.
- One weigh-in per day (upsert by date), matching the web app.
