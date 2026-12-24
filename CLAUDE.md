# gym-tracker-app-ios

iPhone gym log in React Native with Expo (SDK 58, TypeScript). Works offline, no account. Optional sync over the user's own server (`daily-sync-server`).
Repo: `FreuTi220212/gym-tracker-app-ios` (public, so runners are free). Never commit training data or personal details.
It replaced a SwiftUI version on 2026-12-24, because that had no live reload on Windows. Old code: git tag `swift-v1`.

**Everything in this app is English**, also the interface (user request; exception to the German UI rule of the design system).

## Run it

- iPhone, live reload: `npm start` here, open the link in **Expo Go** (App Store). Phone and laptop must be in the same Wi-Fi.
- Browser: `npm run web`, or the preview server `gym-web` (port 8093). `*.web.ts` files are only for that.
- Before every push: `npm run check` (types) and `npm test` (logic, Node's own test runner).
- Add packages with `npx expo install <name>`. Only modules contained in Expo Go keep live reload working.
- Expo Go and the installed app have separate data. More > Sync keeps them equal, Export/Import backup copies once.

## Parts

- `src/model.ts` - data types and all rules as pure functions `AppData -> AppData`, plus `seed` and `decode`. Change rules here, not in screens.
- `src/format.ts` - numbers, times, dates.
- `src/store.ts` - the one state. Saved to `gym-data.json` 0.4 s after a change and when the app leaves the foreground.
  Unreadable data is copied aside, never lost. Import keeps the old state as `gym-data-before-import.json`.
- `src/storage.ts` - files, share sheet, file picker. `src/rest.ts` - local notification when the rest is over.
- `src/syncRules.ts` - sync rules without network (tested), `src/sync.ts` - requests, timing, status. `src/secret.ts` - the sync code in the keychain.
- `src/exercises.json` - 1415 exercises: 897 from free-exercise-db (Unlicense), 513 from MoveKit (CC BY 4.0, **credit in More and README must stay**, no
  instructions), 5 own ones. `aliases` are other names for the search. Rebuild: see `tools/make-library.py`. IDs stay stable.
  Existing data gets the exercises of a newer library once (`addNewDefaults`, `LIBRARY`), with sync on only after the first sync.
- `src/theme.ts`, `src/ui.tsx` - look and shared parts. `src/screens/` - one file per screen or sheet.

## Sync

- `POST /api/gym` with `{ since, changes }`, described in `daily-sync-server/CLAUDE.md`. Runs at the start, when the app opens, after each save and every 20 s.
- Every gym, template, exercise and finished workout is one record, **also the defaults**. Deleting one really deletes it on the server and then on
  the other devices; there is no list of deleted things (user request). The running workout and the chosen gym are not synced.
- `gym-sync.json` holds the hash of each record as the server has it. Changes and deletions are found by comparing, so screens need no sync code.
  **It must never be older than the data file is new:** with a fresh or replaced data file it is dropped, otherwise everything would count as deleted.
- If two devices change the same record, the one that syncs last wins.
- First connection: an empty server is filled. Otherwise its gyms, templates and exercises replace the local ones, workouts and own exercises are added,
  gyms are matched by name. Before that the data is saved as `gym-data-before-sync.json`.
- The code (`address#key`) comes from `daily-sync-server/gym-code.ps1`. **Never commit the address or the key**, the repo is public.

## Look

Like an app made by Apple (user request): black ground, grouped lists, large titles, SF Symbols, floating Liquid Glass bars
(iOS 26+, blur before). Accent is the blue of AI Glass. Red stays unused.

## Traps

- iOS cannot open a new `Sheet` (Modal) while another one closes. Switch the content inside one Sheet, or nest the new one in the open one.
- Menus, questions and text prompts go through `useAsk()`. They are drawn inside the current sheet and are not Modals.
- `src/model.ts` and `src/format.ts` run in plain Node for the tests: import with the `.ts` ending, no React Native in there.

## Rules of the data

- `Template.gymID` missing = shown at every gym. `Exercise.gymIDs == []` = possible at every gym.
- Weights are prefilled only from the same gym; another gym's result is shown as a hint.
- History stores name snapshots, so deleting a gym or exercise does not change it.
- The JSON format is still the one of the Swift app, so its backups can be imported. **New fields must be optional** in `decode`.

## Release

Push to `main`: Actions runs the tests, generates the Xcode project (`expo prebuild`; `ios/` is never committed), builds an unsigned IPA
and makes the release `v1.1.<run>` with `GymTracker.ipa`. Install it with Sideloadly (free Apple ID, 7 days, refreshes over Wi-Fi).
Runner: `macos-26-intel`, the arm64 pool was congested. Commits use the GitHub noreply address.
