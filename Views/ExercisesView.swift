import SwiftUI

struct ExercisesView: View {
    @State private var query = ""
    @State private var creating = false

    var body: some View {
        NavigationStack {
            ExerciseList(query: $query) { exercise in
                NavigationLink(value: exercise.id) { ExerciseLabel(exercise: exercise) }
            }
            .navigationTitle("Exercises")
            .navigationDestination(for: UUID.self) { ExerciseDetail(id: $0) }
            .toolbar { Button("New exercise", systemImage: "plus") { creating = true } }
            .sheet(isPresented: $creating) { NewExercise(name: query) }
        }
    }
}

struct ExerciseDetail: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let id: UUID
    @State private var deleting = false

    var body: some View {
        if let exercise = store.data.exercise(id) {
            let results = store.data.results(id)
            List {
                Section {
                    LabeledContent("Muscle", value: exercise.muscle)
                    if let item = Library.item(id), !item.secondary.isEmpty {
                        LabeledContent("Also", value: item.secondary.joined(separator: ", "))
                    }
                    LabeledContent("Equipment", value: exercise.equipment)
                }
                .glassRow()
                Section("Possible at") {
                    ForEach(store.data.gyms) { gym in
                        Toggle(gym.name, isOn: Binding(
                            get: { exercise.isAvailable(at: gym.id) },
                            set: { on in store.update { $0.setAvailable(on, exercise: id, at: gym.id) } }))
                    }
                }
                .glassRow()
                if !results.isEmpty {
                    Section("History") {
                        ForEach(results) { result in
                            VStack(alignment: .leading, spacing: 3) {
                                Text(Fmt.sets(result.entries.flatMap(\.sets)))
                                Text("\(Fmt.day(result.start)) · \(result.gymName)")
                                    .font(.footnote).foregroundStyle(Theme.textSub)
                            }
                        }
                    }
                    .glassRow()
                }
                if let steps = Library.item(id)?.steps, !steps.isEmpty {
                    Section("How to") {
                        ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                            Text(verbatim: "\(index + 1). \(step)").font(.subheadline)
                        }
                    }
                    .glassRow()
                }
                if store.data.active == nil {
                    Section { Button("Delete exercise", role: .destructive) { deleting = true } }.glassRow()
                }
            }
            .screen()
            .navigationTitle(exercise.name)
            .navigationBarTitleDisplayMode(.inline)
            .confirmationDialog("Delete \(exercise.name)?", isPresented: $deleting, titleVisibility: .visible) {
                Button("Delete exercise", role: .destructive) {
                    dismiss()
                    store.update { $0.deleteExercise(id) }
                }
            } message: { Text("It is also removed from your templates. History stays") }
        }
    }
}
