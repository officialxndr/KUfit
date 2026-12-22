# Hale — Privacy Policy

_Last updated: December 22, 2026_

**Short version: Hale does not collect, sell, or share your personal data, and runs
no Hale server. Everything you log stays on your device. What can leave your phone is listed
below: food lookups, a few technical details sent by two building blocks of the app, and optional
features you turn on yourself. None of it comes to us.**

Hale is a local-first health & fitness app. There is no account to create and no
Hale server. We (the developer) cannot see your data. By default it never leaves your
phone; the exceptions are listed below.

## What we collect

**Nothing.** We run no analytics. Hale has no advertising, no tracking, and no user
accounts. We do not collect your name, email, location, device identifiers, or any of
the health, food, workout, weight, or measurement information you enter. Two building blocks of
the app, Google ML Kit and Expo, send a few technical details to their makers. Both are described below.

## Where your data is stored

All of your data — food logs, recipes, workouts, weight entries, body measurements,
goals, settings, and your profile — is stored **only in a local database on your
device**. It is included in your device's own encrypted backups (iCloud / Google) if
you have those enabled, under your control. Deleting the app removes this data.

## Information that leaves your device

Hale works offline. These are the only things that use the network:

- **Food search / barcode lookup (Open Food Facts).** When you search for a food or
  scan a barcode, the search text or barcode number is sent to the Open Food Facts API
  (`openfoodfacts.org`) to fetch nutrition data. No account or personal data is included.
  See Open Food Facts' own privacy terms for how they handle requests.
- **App updates (Expo).** When it opens, Hale may ask Expo (`expo.dev`), the service that delivers small
  fixes, whether there is a newer version. The request carries the app version, the type of phone system and
  a random number for this installation. It says nothing about you or what you log.
- **Label reader (Google ML Kit).** Without AI turned on, nutrition labels are read by Google's ML Kit,
  on your phone. The photo and its text are never uploaded. ML Kit may send Google technical details:
  phone model and system version, app version, image size, that a scan ran, how fast it was, any error,
  and a random number for this installation. See [Google's ML Kit terms](https://developers.google.com/ml-kit/terms).
- **AI model download (opt-in).** If you choose a downloadable AI model, the file comes from Hugging Face
  (`huggingface.co`). Nothing you log is sent.
- **Home server (opt-in, off by default).** If you enter the address of your own Hale Hub server, Hale sends
  it a full copy of your data as a backup. It goes to the address you typed and nowhere else. You control
  that server and what is kept there.
- **Feedback you send.** Sending feedback opens an email you can read and change first. It includes basic
  details such as the app version and phone model.
- **External AI vision endpoint (opt-in — off by default).** Hale can read nutrition labels
  and estimate a meal from a photo with AI. Apple Intelligence and the downloadable models both run
  **on your phone**, so the photo never leaves it. If you instead open **Settings → AI vision → API / cloud** and
  add an endpoint, then scanning a label or estimating a meal **sends that photo (plus a text
  prompt) to the endpoint you configured** — either a server you run yourself (e.g. Ollama, LM
  Studio, or OpenWebUI on your own network) or a third-party cloud service you choose (e.g.
  OpenAI, OpenRouter, or Google Gemini). Hale sends it directly to the address and key you
  entered; it never passes through a Hale server. Whatever provider you pick handles the image
  under **their** privacy policy. This feature is entirely optional and stays off unless you set
  it up.

## Device features Hale uses (with your permission)

- **Camera** — to scan barcodes, read nutrition labels, and estimate a meal from a photo.
  By default these images are processed **on-device** and are not uploaded or stored by us.
  The one exception is if you have set up an external AI endpoint (see above), in which case
  the label/meal photo is sent to the endpoint you chose.
- **Apple Health / Health Connect** (optional) — to read your weight/activity/heart-rate
  so your stats stay in sync. If you use the Apple Watch app, workouts are saved to Apple Health. This
  data is never used for advertising and never sold, and we never see it. It only leaves your phone if you
  set up your own home server (see above), as part of that backup. You control access in your system Health settings.
- **Bluetooth** (optional) — to connect to a compatible Bluetooth smart tape measure for
  body measurements, or a kitchen scale to weigh food. Readings are processed on-device.
- **Notifications** (optional) — local reminders you schedule. These are generated and
  delivered on your device; no push server is involved.
- **Photo library** (optional) — if you choose a profile picture (stored locally), or pick a
  photo of a meal to estimate. A meal/label photo follows the same rule as the camera above:
  on-device by default, or sent to your configured AI endpoint if you've set one up.

## Tips ("Buy the dev a coffee")

Supporting Hale with a tip is entirely optional and unlocks nothing.

- **On iOS**, tips are handled by **Apple's In-App Purchase** through the App Store. Apple
  processes the payment; Hale never sees or receives your payment details. Apple's privacy
  policy applies to the transaction.
- **On Android**, the tip link opens **Ko-fi** (a third-party payment provider) in your
  browser. Hale does not process or receive your payment details. Ko-fi has its own privacy
  policy that applies to the payment.

Either way, Hale stores nothing about your payment — there is no account and no server.

## Children's privacy

Hale does not knowingly collect any data from anyone, including children, because it
does not collect data at all.

## Not medical advice

Hale's numbers are estimates, not medical advice. The app lists the studies behind them under
**Settings → Where the numbers come from**. Check with a doctor before making decisions about your health.

## Changes to this policy

If this policy changes, the updated version will be posted here with a new "last
updated" date.

## Contact

Questions about privacy? Contact the developer at **haledevteam@protonmail.com**.
