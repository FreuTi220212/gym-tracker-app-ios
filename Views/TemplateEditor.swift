import SwiftUI

struct TemplateEditor: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State var draft: Template
    @State private var adding = false

    private var name: String { draft.name.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name, like Push A", text: $draft.name).accessibilityIdentifier("template-name")
                    HStack {
                        TextField("Split, like Upper Lower", text: $draft.split)
                        let splits = store.data.splits(in: store.data.templates).filter { !$0.isEmpty }
                        if !splits.isEmpty {
                            Menu("Choose") {
                                ForEach(splits, id: \.self) { split in Button(split) { draft.split = split } }
                            }
                        }
                    }
                    Picker("Gym", selection: $draft.gymID) {
                        Text("All gyms").tag(UUID?.none)
                        ForEach(store.data.gyms) { Text($0.name).tag(UUID?.some($0.id)) }
                    }
                }
                .glassRow()
                Section("Exercises") {
                    ForEach($draft.items) { $item in ItemRow(item: $item) }
                        .onMove { draft.items.move(fromOffsets: $0, toOffset: $1) }
                        .onDelete { draft.items.remove(atOffsets: $0) }
                    Button("Add exercise") { adding = true }
                }
                .glassRow()
            }
            .screen()
            .navigationTitle(name.isEmpty ? "New template" : name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        draft.name = name
                        draft.split = draft.split.trimmingCharacters(in: .whitespaces)
                        store.update { $0.saveTemplate(draft) }
                        dismiss()
                    }
                    .disabled(name.isEmpty)
                }
            }
            .sheet(isPresented: $adding) {
                ExercisePicker(gymID: draft.gymID) { draft.items.append(TemplateItem(exerciseID: $0)) }
            }
        }
        .interactiveDismissDisabled()
    }
}

private struct ItemRow: View {
    @Environment(Store.self) private var store
    @Binding var item: TemplateItem

    var body: some View {
        DisclosureGroup {
            Stepper("Sets: \(item.sets)", value: $item.sets, in: 1...20)
            Stepper("Reps from: \(item.repsMin)", value: $item.repsMin, in: 1...100)
                .onChange(of: item.repsMin) { _, new in item.repsMax = max(item.repsMax, new) }
            Stepper("Reps to: \(item.repsMax)", value: $item.repsMax, in: 1...100)
                .onChange(of: item.repsMax) { _, new in item.repsMin = min(item.repsMin, new) }
            Stepper("Rest: \(Fmt.rest(item.rest))", value: $item.rest, in: 0...600, step: 15)
        } label: {
            VStack(alignment: .leading, spacing: 3) {
                Text(store.data.exercise(item.exerciseID)?.name ?? "Deleted exercise")
                Text("\(item.sets) sets · \(item.repsMin)-\(item.repsMax) reps · \(Fmt.rest(item.rest)) rest")
                    .font(.footnote).foregroundStyle(Theme.textSub)
            }
        }
    }
}
