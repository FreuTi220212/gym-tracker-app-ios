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
- `src/stats.ts` - records, progress, year calendar, chart marks (pure, tested). `src/Chart.tsx` - the line chart (react-native-svg).
- `src/SortableList.tsx` - rows sorted by dragging, also onto targets (a gym = copy the template there). `src/sort.ts` - its rules (tested).
- `src/format.ts` - numbers, times, dates.
- `src/store.ts` - the one state. Saved to `gym-data.json` 0.4 s after a change and when the app leaves the foreground.
  Unreadable data is copied aside, never lost. Import keeps the old state as `gym-data-before-import.json`.
- `src/storage.ts` - files, share sheet, file picker. `src/rest.ts` - local notification when the rest is over.
- `src/syncRules.ts` - sync rules without network (tested), `src/sync.ts` - requests, timing, status. `src/secret.ts` - the sync code in the keychain.
- `src/exercises.json` - 1415 exercises: 897 from free-exercise-db (Unlicense), 513 from MoveKit (CC BY 4.0, **credit in More and README must stay**, no
  instructions), 5 own ones. `aliases` are other names for the search. Rebuild: see `tools/make-library.py`. IDs stay stable.
  Existing data gets the exercises of a newer library once (`addNewDefaults`, `LIBRARY`), with sync on only after the first sync.
- `src/cardio.ts` - made by the same script: library exercises logged as km and time. Own exercises carry `cardio: true`.
- `src/chime.ts` - the sound at the end of a rest while the app is open (`assets/rest.wav`, made by `tools/make-sound.py`). In the background the
  notification makes the sound, so `rest.ts` plays none in the foreground. The iPhone plays it also with the silent switch on.
- `src/keypad.ts` - rules of the own number pad (tested), `src/screens/Keypad.tsx` - its keys.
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

Like an app made by Apple (user request): almost black ground (`#0e0e10`, pure black was too harsh for the user; cards unchanged), grouped lists, large titles, SF Symbols, floating Liquid Glass bars
(iOS 26+, blur before). Accent is the blue of AI Glass. Red stays unused.
Amber is only for the W of warm-up sets, gold only for the trophy of records (user requests).

## Traps

- The running workout is opened from `App.tsx` (`WorkoutSheet`, minimised: `MiniBar`), not from the Workout tab. It is a `Panel`, not a Modal:
  it grows out of the mini bar and shrinks back into it (user request). One animated value drives pull and spring, with transforms and opacity only
  (native driver). Do not animate width, height or top there, that is a new layout per frame.
  Set no state while it moves, keep the animated styles in `useMemo`, and cover the content instead of fading it (glass flickers in see-through views).
  Keep one fixed corner radius there, moving or different radii are a new mask per frame. `MiniRow` is drawn in the bar and in the panel.
- Every sheet can be pulled down by its top (`usePullDown`, `header` belongs to it). iOS does that itself for `pageSheet`. A sheet with rows to drag needs
  `sortable`: it is then no `pageSheet`, because the native pull would probably cancel the drag (not tested on the iPhone).
- Exercises are dragged in the template, its editor (`SortableRows` in a `Group`) and the running workout (`SortableList`). There are no move buttons.
- iOS cannot open a new `Sheet` (Modal) while another one closes. Switch the content inside one Sheet, or nest the new one in the open one.
- Wrap every sheet in `<Present>`, otherwise it vanishes without the closing animation. Use `useKept` if its data is deleted while it closes.
- Menus, questions and text prompts go through `useAsk()`. They are drawn inside the current sheet and are not Modals.
  `icons` puts symbol-only buttons side by side (exercise menu in a workout: progress, swap, remove; user request).
- `openWorkout(true)` when called from an open sheet: it waits until that one is closed (iOS).
- `src/model.ts`, `src/stats.ts` and `src/format.ts` run in plain Node for the tests: import with the `.ts` ending, no React Native in there.

## Rules of the data

- Every template belongs to one gym (user request). Old data without `Template.gymID` is split into one copy per gym (`perGym`, on load, import and sync).
  Deleting a gym deletes its templates. The main gym is `mainGym(d)`, never read `Gym.main` directly. `Exercise.gymIDs == []` = possible at every gym.
- Read templates with `templatesAt`: it sorts by `Template.order` (cards are dragged on the Workout tab). The sync does not keep the array order.
- Rest is kept per exercise and gym (`Exercise.rests`, user request) like the notes. Change it only with `setRest`: it also updates the templates of that gym.
- Preferred reps are kept per exercise for all gyms (`Exercise.reps`, `setReps`): it writes them into every template, but a template can differ
  afterwards. Reps and rest are set on the About page of an exercise (user request).
- Finish asks what happens with unticked sets: complete them (`tickOpen`), save without them, or keep going. Sets without values are never saved.
  If the plan was changed, a second question offers to update the template (user request). Both answers save the same workout.
- The template being edited is saved with each change (`AppData.draft`) and opens again after a restart or live reload (user lost templates). Save and Cancel clear it.
- In the template editor info, swap and remove are behind the three dots of each exercise, like in a workout. Hidden in the opened row, the user did not find it.
- The note of an exercise is written in its three dots menu. If there is one, it is shown below the target reps, a touch edits it. Its rest is in the line with the target reps (user requests).
- The rest bar is solid, blue when the rest is over, then it goes away by itself after 5 seconds, without a button (user request). Glass was too hard to read over the sets (user request).
- History shows its cards also without workouts. The muscle card lists only trained muscles, touching it opens all. There is no card with workouts per week (user requests).
- The minimised workout has no icon, only text (user request).
- History shows start and end time of each workout (`times`, user request).
- Below the month calendar is a small recap of the shown month (`monthRecap`, user request), hidden in months without a workout.
- An opened exercise shows its primary and secondary muscles at the top, above Progress/History/About (user request; inside About they were not found).
- Sheets have no X, they are pulled down (user request). A `locked` sheet needs its own button, like Cancel.
  The running workout has no arrow either, its name is at the left (user request).
- A touched dot in the month or year calendar opens all workouts of that day, or the only one directly (user request). List and workout share one sheet.
- Lifting aids (`AIDS`: straps, belt, ...) belong to an exercise for all gyms (`Exercise.aids`), set in its three dots menu in a workout or on its About page.
  Each workout entry keeps the ones used (`WorkoutEntry.aids`), and the AI chat reads both (user request).
- The More tab stays plain rows. Colored icon squares like in the iOS settings were tried and rejected by the user.
- No middle dots between facts in the interface, use commas (user request). An opened template shows only warm-ups and sets, in this order, per exercise and in total next to "Exercises". No best set there either (user requests).
- Reload Expo Go from the PC: send `{"version":2,"method":"reload"}` to the web socket `ws://127.0.0.1:8081/message`. `POST /reload` answers 200 but does nothing.
- The tab bar has icons only, sliders for More (the user did not like the gear). The main gym is marked with a small square on its corner, no star (user requests).
- A finished (ticked) set is read-only until it is unticked (user request).
- Exercises added freely start with a fixed 3 x 8-12 and 2:00 rest (`newItem`), the library has no values per exercise.
- Weights and reps are prefilled only from the same gym. An exercise never done there starts empty, also in a copied template (user request); another gym's result is shown as a hint.
- Warm-up sets (`warmup`) count neither for volume nor for the number of sets. "Previous" compares warm-ups with warm-ups.
- A workout without template is named after the time of day while it runs (`freeName`, user request).
- Only the start button leaves out the part of a template name in brackets: "Pull (Back Biceps)" shows "Start Pull" (`shortName`, user request). The workout has the full name.
- A finished workout always keeps the template name. The groups that were really trained are stored in `Workout.muscles` (biceps, triceps and forearms on
  their own), shown as chips in an opened workout of History and readable for the AI chat (user requests). Without template the groups are its name. The server shows the name without brackets.
- New records are compared only with earlier results at the same gym, one per exercise. The first time counts, and so do more reps with the same weight
  (user requests). Charts are per gym too, machines differ.
- `Workout.templateID` links a workout to its template (last done, chart).
- History stores name snapshots, so deleting a gym or exercise does not change it. Show gym names with `gymNameOf`, not `Workout.gymName`:
  a renamed gym has its new name everywhere, the snapshot is only for deleted ones.
- An empty set cannot be ticked, the tap opens the missing field instead. `saveTemplate` leaves out deleted exercises.
- The JSON format is still the one of the Swift app, so its backups can be imported. **New fields must be optional** in `decode`.

## Release

**Push only after the user has approved the app** (user request), because every push builds an IPA.

Push to `main`: Actions runs the tests, generates the Xcode project (`expo prebuild`; `ios/` is never committed), builds an unsigned IPA
and makes the release `v1.1.<run>` with `GymTracker.ipa`. Install it with Sideloadly (free Apple ID, 7 days, refreshes over Wi-Fi).
Runner: `macos-26-intel`, the arm64 pool was congested. Commits use the GitHub noreply address.
