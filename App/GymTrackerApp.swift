import SwiftUI
import UserNotifications

@main
struct GymTrackerApp: App {
    @State private var store: Store
    @Environment(\.scenePhase) private var phase

    init() {
        UNUserNotificationCenter.current().delegate = RestNotifier.shared
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-uiTesting") {
            RestNotifier.enabled = false
            let url = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).json")
            _store = State(initialValue: Store(url: url, fallback: Seed.demo()))
            return
        }
        #endif
        _store = State(initialValue: Store())
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(\.locale, Locale(identifier: "en_GB"))
                .preferredColorScheme(.dark)
                .tint(Theme.accent)
        }
        .onChange(of: phase) { _, new in
            if new != .active { store.save() }
        }
    }
}

struct RootView: View {
    @Environment(Store.self) private var store

    var body: some View {
        @Bindable var store = store
        TabView {
            TrainingView().tabItem { Label("Workout", systemImage: "dumbbell.fill") }
            HistoryView().tabItem { Label("History", systemImage: "calendar") }
            ExercisesView().tabItem { Label("Exercises", systemImage: "list.bullet") }
            MoreView().tabItem { Label("More", systemImage: "ellipsis") }
        }
        .alert("Note", isPresented: Binding(get: { store.message != nil }, set: { if !$0 { store.message = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(store.message ?? "") }
    }
}
