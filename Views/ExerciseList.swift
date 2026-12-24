import SwiftUI

/// Searchable list with muscle and equipment filters. Shared by the picker and the Exercises tab.
struct ExerciseList<Row: View>: View {
    @Environment(Store.self) private var store
    @Binding var query: String
    var gymID: UUID?
    @ViewBuilder var row: (Exercise) -> Row
    @State private var muscle: String?
    @State private var equipment: String?

    var body: some View {
        let all = store.data.exercises
        let hits = all.filter { exercise in
            (muscle == nil || exercise.muscle == muscle)
                && (equipment == nil || exercise.equipment == equipment)
                && (gymID == nil || exercise.isAvailable(at: gymID!))
                && exercise.matches(query)
        }
        let used = store.data.usedExerciseIDs
        let mine = hits.filter { used.contains($0.id) }
        List {
            Section {
                HStack(spacing: Theme.s2) {
                    filter("Muscle", Set(all.map(\.muscle)).sorted(), $muscle)
                    filter("Equipment", Set(all.map(\.equipment)).sorted(), $equipment)
                    Spacer()
                }
            }
            .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
            if !mine.isEmpty {
                Section("Yours") { ForEach(mine) { row($0) } }.glassRow()
            }
            Section("\(hits.count - mine.count) exercises") {
                ForEach(hits.filter { !used.contains($0.id) }) { row($0) }
            }
            .glassRow()
        }
        .screen()
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search")
        .autocorrectionDisabled()
    }

    private func filter(_ title: String, _ options: [String], _ value: Binding<String?>) -> some View {
        Menu {
            Picker(title, selection: value) {
                Text("All").tag(String?.none)
                ForEach(options, id: \.self) { Text($0).tag(String?.some($0)) }
            }
        } label: {
            Text(value.wrappedValue ?? title)
                .font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                .padding(.horizontal, Theme.s3).padding(.vertical, Theme.s2)
                .background(value.wrappedValue == nil ? Theme.fill : Theme.accentStrong, in: Capsule())
        }
    }
}

struct ExerciseLabel: View {
    let exercise: Exercise
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(exercise.name).foregroundStyle(.white)
            Text("\(exercise.muscle) · \(exercise.equipment)").font(.footnote).foregroundStyle(Theme.textSub)
        }
    }
}

struct ExercisePicker: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    var gymID: UUID?
    let pick: (UUID) -> Void
    @State private var query = ""
    @State private var creating = false

    var body: some View {
        NavigationStack {
            ExerciseList(query: $query, gymID: gymID ?? store.data.active?.gymID) { exercise in
                Button { choose(exercise.id) } label: { ExerciseLabel(exercise: exercise) }
            }
            .navigationTitle("Choose exercise")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button("New exercise", systemImage: "plus") { creating = true }
                }
            }
            .sheet(isPresented: $creating) { NewExercise(name: query) { choose($0) } }
        }
    }

    private func choose(_ id: UUID) {
        pick(id)
        dismiss()
    }
}

struct NewExercise: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State var name: String
    var created: (UUID) -> Void = { _ in }
    @State private var muscle = "Chest"
    @State private var equipment = "Machine"

    var body: some View {
        let clean = name.trimmingCharacters(in: .whitespaces)
        NavigationStack {
            Form {
                Section {
                    TextField("Name", text: $name)
                    Picker("Muscle", selection: $muscle) {
                        ForEach(Set(store.data.exercises.map(\.muscle) + [muscle]).sorted(), id: \.self) { Text($0) }
                    }
                    Picker("Equipment", selection: $equipment) {
                        ForEach(Set(store.data.exercises.map(\.equipment) + [equipment]).sorted(), id: \.self) { Text($0) }
                    }
                }
                .glassRow()
            }
            .screen()
            .navigationTitle("New exercise")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let exercise = Exercise(name: clean, muscle: muscle, equipment: equipment)
                        store.update { $0.addExercise(exercise) }
                        dismiss()
                        created(exercise.id)
                    }
                    .disabled(clean.isEmpty)
                }
            }
        }
        .presentationDetents([.medium])
    }
}
