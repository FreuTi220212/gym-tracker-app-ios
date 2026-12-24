import Foundation

enum Seed {
    static func make() -> AppData {
        let gyms = [Gym(name: "Main"), Gym(name: "Side 1"), Gym(name: "Side 2")]
        let list = Library.items.map {
            Exercise(id: $0.id, name: $0.name, muscle: $0.muscle, equipment: $0.equipment)
        }

        func template(_ name: String, _ items: [(String, Int, Int, Int, Int)]) -> Template {
            Template(name: name, split: "Push Pull Legs", items: items.compactMap { item in
                guard let exercise = list.first(where: { $0.name == item.0 }) else { return nil }
                return TemplateItem(exerciseID: exercise.id, sets: item.1, repsMin: item.2, repsMax: item.3, rest: item.4)
            })
        }
        let templates = [
            template("Push", [("Barbell Bench Press - Medium Grip", 3, 6, 10, 180),
                              ("Incline Dumbbell Press", 3, 8, 12, 120), ("Machine Shoulder (Military) Press", 3, 8, 12, 120),
                              ("Side Lateral Raise", 3, 12, 15, 90), ("Triceps Pushdown", 3, 10, 15, 90)]),
            template("Pull", [("Wide-Grip Lat Pulldown", 3, 8, 12, 120), ("Seated Cable Rows", 3, 8, 12, 120),
                              ("Reverse Machine Flyes", 3, 12, 15, 90), ("Dumbbell Bicep Curl", 3, 8, 12, 90),
                              ("Hammer Curls", 3, 8, 12, 90)]),
            template("Legs", [("Barbell Squat", 3, 6, 10, 180), ("Leg Press", 3, 8, 12, 150),
                              ("Lying Leg Curls", 3, 10, 15, 90), ("Leg Extensions", 3, 10, 15, 90),
                              ("Standing Calf Raises", 3, 10, 15, 90)]),
        ]
        return AppData(gyms: gyms, exercises: list, templates: templates, selectedGymID: gyms[0].id)
    }

    #if DEBUG
    /// Seed plus one finished workout at Main and one at Side 1. Used by UI tests only.
    static func demo(now: Date = .now) -> AppData {
        var data = make()
        for (gym, base, days) in [(0, 60.0, 4.0), (1, 45.0, 2.0)] {
            data.selectedGymID = data.gyms[gym].id
            let start = now.addingTimeInterval(-days * 86_400)
            data.startWorkout(data.templates[0], now: start)
            for e in data.active!.entries.indices {
                for s in data.active!.entries[e].sets.indices {
                    data.active!.entries[e].sets[s].weight = base - Double(e) * 7.5
                    data.active!.entries[e].sets[s].done = true
                }
            }
            data.finishWorkout(now: start.addingTimeInterval(3_900))
        }
        data.selectedGymID = data.gyms[0].id
        return data
    }
    #endif
}
