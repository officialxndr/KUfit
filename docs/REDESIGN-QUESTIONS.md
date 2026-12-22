# Questions and decisions to review

Part 1 needs an answer from you. Part 2 is what was decided along the way, so any of it can be changed.

## 1. Questions for you

1. **App icon.** The store icon is still the indigo H. The app is now near-black with blue. Keep it, or make a new one (for example a white H on black)? A blue version already exists as an optional icon (Settings, Look and feel).
2. **Accent color.** Blue (`#5b95ff`) is the default. Anyone who picked an accent themselves before keeps it. Is blue the one you want?
3. **The trainer's look.** He has a short beard and an invented face. Clean-shaven, stubble, lighter eyes?
4. **Exercise form.** Every exercise has a 3D movement, but no trainer has checked them. Can you look through the ones you do often? A handful still have a small flaw: Turkish get-up, kettlebell figure 8, side-lying adductor stretch, seated glute stretch.
5. **Google Play.** Sending to Play from here isn't set up. It needs a Google Play developer account ($25 once), a service-account key, and a first upload by hand. The Android package name is `com.hale.health`, which can never change after the first upload. Is that the name you want?
6. **Expo SDK 57.** Expo reports a memory problem in the engine version that comes with SDK 56 and says SDK 57 fixes it. This was already the case before the redesign. Upgrade after this release?

## 2. Decisions made

### Moving around
- The four sections (Today, Food, Train, Body) sit at the bottom, always in the same place, with "+" in the middle. A section's pages are words at the top. Before, the bottom bar changed per section and sections were behind a dropdown, which hid most of the app.
- Renamed: Dashboard to Today, Workout to Train, Health to Body, Pre-set templates to Ready-made workouts, templates to your workouts, Feature guide to How it works, Ideal proportions to Ideal sizes.
- **Settings** was one very long scroll. It is now a short list with small pages behind it, and a search.
- **Goals** is its own page with three tabs (Weight, Food, Training) and pace buttons that set the goal date. Before, it was a popup.

### Look
- Fredoka stays, although the mockup used another font, because you picked Fredoka Light.
- No red or green judging. Over your calories is just a number. Heart-rate zones are shades of the accent instead of traffic-light colors.
- A full blue panel only shows up for a win (a new record). The next workout is a dark card, like in the mockup.
- The wave animation after a workout is gone. A workout with records gets the blue panel instead.

### Food
- The amount sheet shows this food and the rest of your day together, instead of a switch between them.
- A saved meal can go down to a quarter portion.

### Train
- **Swap** changes only this workout, not the saved one.
- **Warm-up sets** are a checklist and aren't logged.
- **Weight hint**: one small line, only after you finished every set last time. It never changes your number and can be turned off in Settings, Workouts.
- Tapping a saved workout opens it for editing. The play button starts it.
- Tapping an exercise name during a workout opens its demo in a sheet, so you don't leave the workout.
- Tap a set's number to change its rest time.
- Jumping a whole year in History is now a long press on the arrows.
- The old clips are still there. A switch on the demo goes between 3D and clip, and Settings, Workouts can still download them all.
- Weights in the 3D demo are grey so only the working muscles are colored.
- **52 exercises added**, mostly gym machines: rowing machine, stair climber, elliptical, treadmill, ski erg, spin bike, V-squat, iso-lateral presses and rows, torso rotation, captain's chair, Smith hip thrust, trap bar lifts, landmine squat and row, single-arm and rope cable work, dumbbell and barbell Bulgarian split squats, box jump, planks and more.
- Some names from the free exercise database are still odd. They were left alone so logged history keeps matching.

### Body
- Measurements sit around the anatomy body, not the 3D trainer. Tapping a spot zooms in on it. "Change" compares with your first ever reading.
- Measurements saved on the same day join into one entry.
- The 2-week weight range is gone (1 week, 1, 3, 6 months and 1 year remain).
- The estimated goal date is hidden when your weight is moving away from the goal.
- The share picture shows only the change by default, not your weight.

### Setup
- The active-calories question is now on or off. The finer choice (watch only, or logged workouts only) is in Settings.
- The last step's main button is "Start using Hale". The coffee page comes second.

### Watch, widgets, lock screen
- Same look. Apple's rounded light system font stands in for Fredoka, which keeps the watch app small and sharp.
- The food widget shows your meals as blocks. Widgets start empty after midnight; before, yesterday's food stayed until you opened the app.
- "Workouts this week" in the widget now counts your own days, not UTC days.
- With the light theme the watch stays dark, because a watch screen is always black.

### Building
- The version went from 1.0.0 to **1.1.0**. The 3D demo needs a new native part, so this can't go out as an over-the-air update. The new number also keeps later updates away from old installs that lack it.
- Unfolded phones may rotate and get two columns. Normal phones stay upright.
