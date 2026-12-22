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
- [ ] Every exercise resolves to an animation, and the automatic pose check passes for all of them
- [ ] Every screen uses the new look (no leftovers of the old one)
- [ ] Layouts hold at small phone, large phone, folded cover, unfolded and landscape widths
- [ ] Existing data, settings and features still work
- [ ] Typecheck, tests, lint and the iOS + Android bundles pass
- [ ] Docs updated, questions file complete

## Progress log
