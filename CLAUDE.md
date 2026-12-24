# gym-tracker-app-ios

Native iPhone gym log (SwiftUI, iOS 17+), built on GitHub Actions and installed with SideStore. No server, no account.
Repo: `FreuTi220212/gym-tracker-app-ios` (public, so macOS runners are free). Never commit training data or personal details.

**Everything in this app is English**, also the interface (user request; exception to the German UI rule of the design system).

## Parts

- `Core/Models.swift` - data types and all logic as pure functions on `AppData` (unit tested). Change rules here, not in views.
- `Core/Store.swift` - one JSON file `gym-data.json` in Documents, saved 0.4 s after a change and when the app leaves the
  foreground. Unreadable files are put aside, never overwritten. Import keeps the old state as `gym-data-before-import.json`.
- `Core/Library.swift`, `App/exercises.json` - 897 exercises with instructions from free-exercise-db (Unlicense).
  Rebuild: `python tools/make-library.py <dist/exercises.json>`. IDs stay stable. Existing installs only get the seed on first start.
  The images of that database are not included.
- `Core/Seed.swift` - first start: gyms Main, Side 1, Side 2 and a Push Pull Legs split. `demo()` is for UI tests only.
- `Core/RestNotifier.swift` - local notification when the rest is over.
- `App/Theme.swift` - AI Glass tokens, copied from `design-system/tokens.css`; fonts are system text styles because a phone
  needs larger text than the desktop widget.
- `Views/` - one file per screen.

## Rules of the data

- `Template.gymID == nil` = shown at every gym. `Exercise.gymIDs == []` = possible at every gym.
- Weights are prefilled only from the same gym; another gym's result is shown as a hint.
- History stores name snapshots, so deleting a gym or exercise does not change it.
- **A new field in a Codable struct must be optional** (or have a custom decoder). Otherwise existing data on the phone cannot be read.

## Build and test

No Mac here: push to `main`, Actions runs unit tests, the UI flow and the IPA build in parallel, then makes a release `v1.0.<run>`
with `GymTracker.ipa` and `apps.json` (SideStore source, so SideStore shows updates). Screenshots of the UI flow: artifact `screenshots`.
Runners are `macos-26-intel` (free for public repos; the arm64 pool was congested). The Xcode project is generated from `project.yml` (XcodeGen, `tools/generate-project.sh`) and not committed. Commits use the GitHub noreply address.

SideStore source: `https://github.com/FreuTi220212/gym-tracker-app-ios/releases/latest/download/apps.json`
