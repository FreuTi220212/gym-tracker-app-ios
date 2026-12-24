import SwiftUI

struct WorkoutView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var adding = false
    @State private var swapping: WorkoutEntry?
    @State private var finishing = false
    @State private var info: Exercise?
    @State private var noteFor: Exercise?
    @State private var noteText = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                if let workout = store.data.active {
                    VStack(alignment: .leading, spacing: Theme.s3) {
                        HStack {
                            Text(workout.gymName)
                            Spacer()
                            Text(workout.start, style: .timer).monospacedDigit()
                        }
                        .font(.subheadline).foregroundStyle(Theme.textSub)
                        ForEach(workout.entries) { entryTile($0, workout) }
                        Button("Add exercise") { adding = true }.buttonStyle(PillButton())
                    }
                    .padding(Theme.s3)
                }
            }
            .screen()
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(store.data.active?.name ?? "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Minimise", systemImage: "chevron.down") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Finish") { hideKeyboard(); finishing = true }
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { hideKeyboard() }
                }
            }
            .safeAreaInset(edge: .bottom) { RestBar() }
            .confirmationDialog("Finish workout?", isPresented: $finishing, titleVisibility: .visible) {
                if (store.data.active?.doneSets ?? 0) > 0 {
                    Button("Save workout") { close { $0.finishWorkout() } }
                }
                Button("Discard workout", role: .destructive) { close { $0.active = nil; $0.restEnd = nil } }
                Button("Keep going", role: .cancel) {}
            } message: { Text("Only ticked sets are saved") }
        }
        .sheet(isPresented: $adding) {
            ExercisePicker { id in store.update { $0.addToWorkout(id) } }
        }
        .sheet(item: $swapping) { entry in
            ExercisePicker { id in store.update { $0.swap(entry: entry.id, to: id) } }
        }
        .sheet(item: $info) { exercise in
            NavigationStack { ExerciseDetail(id: exercise.id) }
        }
        .alert("Note for this gym", isPresented: Binding(get: { noteFor != nil }, set: { if !$0 { noteFor = nil } })) {
            TextField("Seat 4, narrow grip", text: $noteText)
            Button("Save") { saveNote() }
            Button("Cancel", role: .cancel) {}
        }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }

    private func close(_ change: (inout AppData) -> Void) {
        store.update(change)
        store.save()
        RestNotifier.shared.schedule(at: nil)
        dismiss()
    }

    private func saveNote() {
        guard let id = noteFor?.id, let gym = store.data.active?.gymID.uuidString else { return }
        let text = noteText.trimmingCharacters(in: .whitespacesAndNewlines)
        store.update { data in
            guard let i = data.exercises.firstIndex(where: { $0.id == id }) else { return }
            data.exercises[i].notes[gym] = text.isEmpty ? nil : text
        }
    }

    // MARK: Exercise tile

    private func entryTile(_ entry: WorkoutEntry, _ workout: Workout) -> some View {
        let exercise = store.data.exercise(entry.exerciseID)
        let last = store.data.last(entry.exerciseID, at: workout.gymID)
        return VStack(alignment: .leading, spacing: Theme.s2) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(entry.name).font(.headline)
                    if let last {
                        Text("\(last.sameGym ? "Last" : "At \(last.gymName)"): \(Fmt.sets(last.sets))")
                            .font(.footnote).foregroundStyle(Theme.textSub)
                    }
                    if let note = exercise?.notes[workout.gymID.uuidString] {
                        Label(note, systemImage: "note.text").font(.footnote).foregroundStyle(Theme.textSub)
                    }
                    if let exercise, !exercise.isAvailable(at: workout.gymID) {
                        Text("Not at this gym").font(.footnote.weight(.semibold)).foregroundStyle(Theme.accent)
                    }
                }
                Spacer()
                entryMenu(entry, exercise, workout)
            }
            HStack {
                Text("Set").frame(width: 32, alignment: .leading)
                Text("kg").frame(maxWidth: .infinity)
                Text(entry.target.isEmpty ? "Reps" : "Reps (\(entry.target))").frame(maxWidth: .infinity)
                Spacer().frame(width: 44)
            }
            .font(.caption.weight(.semibold)).foregroundStyle(Theme.textSub)
            ForEach(Array(entry.sets.enumerated()), id: \.element.id) { index, set in
                SetRow(entryID: entry.id, set: set, index: index)
            }
            HStack {
                Button("Add set") {
                    change(entry.id) { e in
                        e.sets.append(SetEntry(weight: e.sets.last?.weight, reps: e.sets.last?.reps))
                    }
                }
                if entry.sets.count > 1, entry.sets.last?.done == false {
                    Button("Remove set") { change(entry.id) { $0.sets.removeLast() } }
                }
            }
            .buttonStyle(PillButton())
        }
        .tile()
    }

    private func entryMenu(_ entry: WorkoutEntry, _ exercise: Exercise?, _ workout: Workout) -> some View {
        let index = workout.entries.firstIndex { $0.id == entry.id } ?? 0
        return Menu {
            if let exercise {
                Button("How to and history", systemImage: "info.circle") { info = exercise }
                Button("Note for this gym", systemImage: "note.text") {
                    noteText = exercise.notes[workout.gymID.uuidString] ?? ""
                    noteFor = exercise
                }
            }
            Button("Swap exercise", systemImage: "arrow.left.arrow.right") { swapping = entry }
            if index > 0 {
                Button("Move up", systemImage: "arrow.up") { move(entry.id, by: -1) }
            }
            if index < workout.entries.count - 1 {
                Button("Move down", systemImage: "arrow.down") { move(entry.id, by: 1) }
            }
            Button("Remove", systemImage: "trash", role: .destructive) {
                store.update { $0.active?.entries.removeAll { $0.id == entry.id } }
            }
        } label: {
            Image(systemName: "ellipsis").frame(width: 44, height: 32).contentShape(Rectangle())
        }
        .foregroundStyle(Theme.textSub)
        .accessibilityLabel("Options for \(entry.name)")
    }

    private func change(_ id: UUID, _ body: (inout WorkoutEntry) -> Void) {
        store.update { data in
            guard let i = data.active?.entries.firstIndex(where: { $0.id == id }) else { return }
            body(&data.active!.entries[i])
        }
    }

    private func move(_ id: UUID, by offset: Int) {
        store.update { data in
            guard let i = data.active?.entries.firstIndex(where: { $0.id == id }),
                  data.active!.entries.indices.contains(i + offset) else { return }
            data.active!.entries.swapAt(i, i + offset)
        }
    }
}

struct SetRow: View {
    @Environment(Store.self) private var store
    let entryID: UUID
    let set: SetEntry
    let index: Int

    var body: some View {
        HStack {
            Text("\(index + 1)").monospacedDigit().foregroundStyle(Theme.textSub).frame(width: 32, alignment: .leading)
            NumberField(value: Binding(get: { set.weight }, set: { new in edit { $0.weight = new } }), decimal: true)
                .accessibilityIdentifier("weight-\(index)")
            NumberField(value: Binding(get: { set.reps.map(Double.init) }, set: { new in
                edit { $0.reps = new.map { Int($0) } }
            }), decimal: false)
                .accessibilityIdentifier("reps-\(index)")
            Button(action: toggle) {
                Image(systemName: "checkmark")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(set.done ? .white : .clear)
                    .frame(width: 30, height: 30)
                    .background(set.done ? Theme.accentStrong : .clear, in: Circle())
                    .overlay(Circle().strokeBorder(set.done ? .clear : Color.white.opacity(0.55), lineWidth: 1.5))
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(set.done ? "Set \(index + 1) done" : "Finish set \(index + 1)")
            .accessibilityIdentifier("check-\(index)")
        }
        .animation(.easeOut(duration: 0.18), value: set.done)
        .sensoryFeedback(.success, trigger: set.done) { _, new in new }
    }

    private func edit(_ body: (inout SetEntry) -> Void) {
        store.update { data in
            guard let e = data.active?.entries.firstIndex(where: { $0.id == entryID }),
                  let s = data.active?.entries[e].sets.firstIndex(where: { $0.id == set.id }) else { return }
            body(&data.active!.entries[e].sets[s])
        }
    }

    private func toggle() {
        hideKeyboard()
        var completed = false
        store.update { completed = $0.toggleSet(set.id, in: entryID) != nil }
        if completed { RestNotifier.shared.schedule(at: store.data.restEnd) }
    }
}

struct NumberField: View {
    @Binding var value: Double?
    let decimal: Bool
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        TextField("0", text: $text)
            .keyboardType(decimal ? .decimalPad : .numberPad)
            .multilineTextAlignment(.center)
            .font(.body.weight(.semibold)).monospacedDigit()
            .focused($focused)
            .padding(.vertical, Theme.s2)
            .background(Theme.fill.opacity(0.6), in: RoundedRectangle(cornerRadius: Theme.radiusMd, style: .continuous))
            .onAppear { text = Fmt.number(value) }
            .onChange(of: text) { _, new in
                if focused { value = Fmt.parse(new) }
            }
            .onChange(of: value) { _, new in
                if !focused { text = Fmt.number(new) }
            }
            .onChange(of: focused) { _, now in
                if now {
                    // Select the old number, so typing replaces it.
                    DispatchQueue.main.async {
                        UIApplication.shared.sendAction(#selector(UIResponder.selectAll(_:)), to: nil, from: nil, for: nil)
                    }
                } else {
                    text = Fmt.number(value)
                }
            }
    }
}

struct RestBar: View {
    @Environment(Store.self) private var store

    var body: some View {
        if let end = store.data.restEnd {
            TimelineView(.periodic(from: .now, by: 1)) { context in
                let left = Int(end.timeIntervalSince(context.date).rounded(.up))
                HStack(spacing: Theme.s2) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(left > 0 ? "Rest" : "Rest is over").font(.caption.weight(.semibold))
                            .foregroundStyle(left > 0 ? Theme.textSub : Theme.accent)
                        if left > 0 {
                            Text(Fmt.rest(left)).font(.title2.weight(.bold)).monospacedDigit()
                                .accessibilityIdentifier("rest-left")
                        }
                    }
                    Spacer()
                    if left > 0 {
                        Button("-15") { set(end.addingTimeInterval(-15)) }
                        Button("+15") { set(end.addingTimeInterval(15)) }
                    }
                    Button(left > 0 ? "Skip" : "OK") { set(nil) }
                }
                .buttonStyle(PillButton())
                .tile()
                .padding(.horizontal, Theme.s3).padding(.bottom, Theme.s1)
            }
        }
    }

    private func set(_ end: Date?) {
        store.update { $0.restEnd = end }
        RestNotifier.shared.schedule(at: end)
    }
}
