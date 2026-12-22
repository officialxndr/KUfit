# Redesign: goal and progress

Branch: `redesign` (cut from `beta` at e9b0ec7). `beta` is untouched, so the previous app is always one `git switch beta` away.

## Goal (as asked, 2026-12-21)
1. **3D groundwork**: exercises posed from body landmarks, not fixed points, plus an automatic check of every exercise after a model change.
2. **Full redesign** of the app in the agreed look: dark Mono, Fredoka Light, horizontal meal blocks, playful through the design itself.
3. **A 3D animation for every exercise** in the catalog, with the working muscles lit through his clothes.
4. **Add common exercises and gym machines that are missing.**
5. **iOS and Android, responsive**. Foldables are a nice-to-have, not a priority: flexible layouts where it is cheap.
5b. **Apple Watch app** (and widgets / Live Activity) restyled to match.
6. Keep questions and self-made decisions in `docs/REDESIGN-QUESTIONS.md`; report only when entirely finished.

## Done means
- [x] Every exercise resolves to an animation (`node trainer/run.mjs`: 0 missing, 0 errors; 5 small pose flaws, listed in the questions file)
- [x] Every screen uses the new look
- [x] Layouts looked at in a browser at 320, 393 and 844 wide
- [x] Typecheck, tests and the iOS + Android bundles pass
- [x] Docs updated, questions file complete
- [ ] **On a real phone**: nothing here has run on a device yet. Needed: 3D demos (WebView speed), widgets, lock screen, haptics
- [ ] **Swift compiled**: the watch app, widgets and Live Activity were only syntax-checked. The first iOS build is the real test

## Look at it without a phone
`npm run web:preview` opens the app in a desktop browser with in-memory data.

## Progress log
See the commits on `redesign`.
