import Foundation

struct Gym: Codable, Equatable, Identifiable {
    var id = UUID()
    var name: String
}

struct Exercise: Codable, Equatable, Identifiable {
    var id = UUID()
    var name: String
    var muscle: String
    var equipment = "Other"
    /// Gyms where this exercise is possible. Empty means everywhere.
    var gymIDs: [UUID] = []
    /// Note per gym (seat position, handle, ...). Key: gym id string.
    var notes: [String: String] = [:]

    func isAvailable(at gym: UUID) -> Bool { gymIDs.isEmpty || gymIDs.contains(gym) }
}

struct TemplateItem: Codable, Equatable, Identifiable {
    var id = UUID()
    var exerciseID: UUID
    var sets = 3
    var repsMin = 8
    var repsMax = 12
    var rest = 120
}

struct Template: Codable, Equatable, Identifiable {
    var id = UUID()
    var name: String
    var split: String
    /// nil means the template is shown at every gym.
    var gymID: UUID?
    var items: [TemplateItem] = []
}

struct SetEntry: Codable, Equatable, Identifiable {
    var id = UUID()
    var weight: Double?
    var reps: Int?
    var done = false
}

struct WorkoutEntry: Codable, Equatable, Identifiable {
    var id = UUID()
    var exerciseID: UUID
    /// Name snapshot, so history survives deleting the exercise.
    var name: String
    var target = ""
    var rest = 120
    var sets: [SetEntry] = []
}

struct Workout: Codable, Equatable, Identifiable {
    var id = UUID()
    var name: String
    var gymID: UUID
    /// Name snapshot, so history survives deleting the gym.
    var gymName: String
    var start: Date
    var end: Date?
    var entries: [WorkoutEntry] = []

    var doneSets: Int { entries.reduce(0) { $0 + $1.sets.filter(\.done).count } }
    var volume: Double {
        entries.flatMap(\.sets).filter(\.done).reduce(0) { $0 + ($1.weight ?? 0) * Double($1.reps ?? 0) }
    }
}

struct LastResult: Equatable {
    var sets: [SetEntry]
    var date: Date
    var gymName: String
    var sameGym: Bool
}

struct AppData: Codable, Equatable {
    var version = 1
    var gyms: [Gym]
    var exercises: [Exercise]
    var templates: [Template]
    var workouts: [Workout] = []
    var active: Workout?
    var selectedGymID: UUID
    var restEnd: Date?
}

// MARK: - Logic (pure, unit tested)

extension AppData {
    func gym(_ id: UUID) -> Gym? { gyms.first { $0.id == id } }
    func exercise(_ id: UUID) -> Exercise? { exercises.first { $0.id == id } }
    var selectedGym: Gym { gym(selectedGymID) ?? gyms[0] }

    func templates(at gym: UUID) -> [Template] {
        templates.filter { $0.gymID == nil || $0.gymID == gym }
    }

    /// Split names in the order in which they first appear.
    func splits(in list: [Template]) -> [String] {
        list.reduce(into: []) { if !$0.contains($1.split) { $0.append($1.split) } }
    }

    /// Newest result at this gym. Machines differ, so another gym is only a fallback.
    func last(_ exerciseID: UUID, at gymID: UUID) -> LastResult? {
        var other: LastResult?
        for workout in workouts.sorted(by: { $0.start > $1.start }) {
            let sets = workout.entries.filter { $0.exerciseID == exerciseID }.flatMap(\.sets)
            if sets.isEmpty { continue }
            let same = workout.gymID == gymID
            let result = LastResult(sets: sets, date: workout.start, gymName: workout.gymName, sameGym: same)
            if same { return result }
            if other == nil { other = result }
        }
        return other
    }

    /// Weights are only prefilled from the same gym.
    func makeEntry(_ item: TemplateItem, at gymID: UUID) -> WorkoutEntry? {
        guard let exercise = exercise(item.exerciseID) else { return nil }
        let result = last(item.exerciseID, at: gymID)
        let previous = result?.sameGym == true ? result!.sets : []
        let sets = (0..<max(1, item.sets)).map { index -> SetEntry in
            let old = index < previous.count ? previous[index] : previous.last
            return SetEntry(weight: old?.weight, reps: old?.reps ?? item.repsMin)
        }
        let target = item.repsMin == item.repsMax ? "\(item.repsMin)" : "\(item.repsMin)-\(item.repsMax)"
        return WorkoutEntry(exerciseID: exercise.id, name: exercise.name, target: target, rest: item.rest, sets: sets)
    }

    mutating func startWorkout(_ template: Template?, now: Date = .now) {
        guard active == nil else { return }
        let gym = selectedGym
        active = Workout(name: template?.name ?? "Quick workout", gymID: gym.id, gymName: gym.name, start: now,
                         entries: (template?.items ?? []).compactMap { makeEntry($0, at: gym.id) })
        restEnd = nil
    }

    mutating func addToWorkout(_ exerciseID: UUID) {
        guard let gymID = active?.gymID,
              let entry = makeEntry(TemplateItem(exerciseID: exerciseID), at: gymID) else { return }
        active?.entries.append(entry)
    }

    /// Replaces an exercise and keeps set count, target and rest. Finished sets stay as their own entry.
    mutating func swap(entry entryID: UUID, to exerciseID: UUID) {
        guard let workout = active, let index = workout.entries.firstIndex(where: { $0.id == entryID }) else { return }
        let old = workout.entries[index]
        let done = old.sets.filter(\.done)
        let item = TemplateItem(exerciseID: exerciseID, sets: max(1, old.sets.count - done.count), rest: old.rest)
        guard var new = makeEntry(item, at: workout.gymID) else { return }
        new.target = old.target
        if done.isEmpty {
            active?.entries[index] = new
        } else {
            active?.entries[index].sets = done
            active?.entries.insert(new, at: index + 1)
        }
    }

    /// Toggles a set. Returns the rest in seconds if the set was just completed.
    mutating func toggleSet(_ setID: UUID, in entryID: UUID, now: Date = .now) -> Int? {
        guard let e = active?.entries.firstIndex(where: { $0.id == entryID }),
              let s = active?.entries[e].sets.firstIndex(where: { $0.id == setID }),
              var sets = active?.entries[e].sets, let rest = active?.entries[e].rest else { return nil }
        if sets[s].done {
            sets[s].done = false
            active?.entries[e].sets = sets
            return nil
        }
        guard (sets[s].reps ?? 0) > 0 else { return nil }
        sets[s].done = true
        for i in sets.indices where i > s && !sets[i].done && sets[i].weight == nil {
            sets[i].weight = sets[s].weight
        }
        active?.entries[e].sets = sets
        restEnd = rest > 0 ? now.addingTimeInterval(Double(rest)) : nil
        return rest
    }

    /// Saves finished sets only. A workout without any finished set is dropped.
    mutating func finishWorkout(now: Date = .now) {
        guard var workout = active else { return }
        workout.entries = workout.entries.compactMap { entry in
            var entry = entry
            entry.sets = entry.sets.filter(\.done)
            return entry.sets.isEmpty ? nil : entry
        }
        workout.end = now
        if !workout.entries.isEmpty { workouts.append(workout) }
        active = nil
        restEnd = nil
    }

    mutating func setAvailable(_ available: Bool, exercise id: UUID, at gymID: UUID) {
        guard let i = exercises.firstIndex(where: { $0.id == id }) else { return }
        var ids = Set(exercises[i].gymIDs.isEmpty ? gyms.map(\.id) : exercises[i].gymIDs)
        if available { ids.insert(gymID) } else { ids.remove(gymID) }
        if ids.isEmpty { return } // must stay possible somewhere
        exercises[i].gymIDs = ids.count == gyms.count ? [] : gyms.map(\.id).filter(ids.contains)
    }

    /// Templates of a deleted gym are kept and become visible everywhere. History is untouched.
    mutating func deleteGym(_ id: UUID) {
        guard gyms.count > 1, active?.gymID != id else { return }
        gyms.removeAll { $0.id == id }
        for i in templates.indices where templates[i].gymID == id { templates[i].gymID = nil }
        for i in exercises.indices {
            exercises[i].gymIDs.removeAll { $0 == id }
            exercises[i].notes[id.uuidString] = nil
        }
        if selectedGymID == id { selectedGymID = gyms[0].id }
    }

    /// Exercises in any template or workout. They are listed first.
    var usedExerciseIDs: Set<UUID> {
        Set(templates.flatMap(\.items).map(\.exerciseID))
            .union((workouts + (active.map { [$0] } ?? [])).flatMap(\.entries).map(\.exerciseID))
    }

    /// Finished workouts that contain the exercise, newest first, reduced to this exercise.
    func results(_ exerciseID: UUID) -> [Workout] {
        workouts.compactMap { workout in
            var workout = workout
            workout.entries.removeAll { $0.exerciseID != exerciseID }
            return workout.entries.isEmpty ? nil : workout
        }
        .sorted { $0.start > $1.start }
    }

    mutating func addExercise(_ exercise: Exercise) {
        exercises.append(exercise)
        exercises.sort { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    mutating func deleteExercise(_ id: UUID) {
        exercises.removeAll { $0.id == id }
        for i in templates.indices { templates[i].items.removeAll { $0.exerciseID == id } }
    }

    mutating func duplicateTemplate(_ id: UUID) {
        guard let i = templates.firstIndex(where: { $0.id == id }) else { return }
        var copy = templates[i]
        copy.id = UUID()
        copy.name += " copy"
        for j in copy.items.indices { copy.items[j].id = UUID() }
        templates.insert(copy, at: i + 1)
    }

    mutating func saveTemplate(_ template: Template) {
        if let i = templates.firstIndex(where: { $0.id == template.id }) { templates[i] = template }
        else { templates.append(template) }
    }
}
