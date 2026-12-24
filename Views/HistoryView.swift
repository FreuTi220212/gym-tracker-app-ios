import SwiftUI

struct HistoryView: View {
    @Environment(Store.self) private var store

    var body: some View {
        let workouts = store.data.workouts.sorted { $0.start > $1.start }
        NavigationStack {
            List(workouts) { workout in
                NavigationLink(value: workout.id) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(workout.name).font(.headline)
                        Text("\(Fmt.day(workout.start)) · \(workout.gymName) · \(Fmt.duration(workout))")
                            .font(.footnote).foregroundStyle(Theme.textSub)
                    }
                }
                .glassRow()
            }
            .screen()
            .overlay {
                if workouts.isEmpty { Text("No workouts yet").foregroundStyle(Theme.textSub) }
            }
            .navigationTitle("History")
            .navigationDestination(for: UUID.self) { WorkoutDetail(id: $0) }
        }
    }
}

struct WorkoutDetail: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let id: UUID
    @State private var deleting = false

    var body: some View {
        if let workout = store.data.workouts.first(where: { $0.id == id }) {
            List {
                Section {
                    LabeledContent("Date", value: Fmt.day(workout.start))
                    LabeledContent("Gym", value: workout.gymName)
                    LabeledContent("Duration", value: Fmt.duration(workout))
                    LabeledContent("Sets", value: "\(workout.doneSets)")
                    LabeledContent("Volume", value: "\(Fmt.number(workout.volume)) kg")
                }
                .glassRow()
                Section("Exercises") {
                    ForEach(workout.entries) { entry in
                        VStack(alignment: .leading, spacing: 3) {
                            Text(entry.name)
                            Text(Fmt.sets(entry.sets)).font(.footnote).foregroundStyle(Theme.textSub)
                        }
                    }
                }
                .glassRow()
                Section { Button("Delete workout", role: .destructive) { deleting = true } }.glassRow()
            }
            .screen()
            .navigationTitle(workout.name)
            .navigationBarTitleDisplayMode(.inline)
            .confirmationDialog("Delete this workout?", isPresented: $deleting, titleVisibility: .visible) {
                Button("Delete workout", role: .destructive) {
                    dismiss()
                    store.update { $0.workouts.removeAll { $0.id == id } }
                }
            }
        }
    }
}
