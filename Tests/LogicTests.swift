import XCTest
@testable import GymTracker

final class LogicTests: XCTestCase {
    private func finished(_ data: inout AppData, gym: Int, weight: Double, at date: Date) {
        data.selectedGymID = data.gyms[gym].id
        data.startWorkout(data.templates[0], now: date)
        data.active!.entries[0].sets[0].weight = weight
        let entry = data.active!.entries[0]
        _ = data.toggleSet(entry.sets[0].id, in: entry.id, now: date)
        data.finishWorkout(now: date.addingTimeInterval(60))
    }

    func testLibraryAndSeed() {
        XCTAssertGreaterThan(Library.items.count, 850)
        let data = Seed.make()
        XCTAssertEqual(data.exercises.count, Library.items.count)
        XCTAssertEqual(data.templates.map(\.items.count), [5, 5, 5])
        XCTAssertEqual(data.gyms.count, 3)
    }

    func testSearchIgnoresOrderAndHyphens() {
        let exercise = Exercise(name: "Wide-Grip Lat Pulldown", muscle: "Lats", equipment: "Cable")
        XCTAssertTrue(exercise.matches("pulldown wide grip"))
        XCTAssertTrue(exercise.matches("cable lat"))
        XCTAssertTrue(exercise.matches(""))
        XCTAssertFalse(exercise.matches("row"))
    }

    func testPrefillUsesSameGymOnly() {
        var data = Seed.make()
        let id = data.templates[0].items[0].exerciseID
        finished(&data, gym: 0, weight: 80, at: Date(timeIntervalSince1970: 1_000))
        finished(&data, gym: 1, weight: 50, at: Date(timeIntervalSince1970: 2_000))
        XCTAssertEqual(data.last(id, at: data.gyms[0].id)?.sets.first?.weight, 80)
        XCTAssertEqual(data.last(id, at: data.gyms[1].id)?.sets.first?.weight, 50)
        let other = data.last(id, at: data.gyms[2].id)
        XCTAssertEqual(other?.sameGym, false)
        XCTAssertEqual(other?.gymName, "Side 1")

        data.selectedGymID = data.gyms[0].id
        data.startWorkout(data.templates[0])
        XCTAssertEqual(data.active?.entries[0].sets.map(\.weight), [80, 80, 80])
        data.active = nil
        data.selectedGymID = data.gyms[2].id
        data.startWorkout(data.templates[0])
        XCTAssertEqual(data.active?.entries[0].sets.map(\.weight), [nil, nil, nil])
        XCTAssertEqual(data.active?.entries[0].sets[0].reps, 6)
    }

    func testToggleStartsRestAndCopiesWeight() {
        var data = Seed.make()
        let now = Date(timeIntervalSince1970: 1_000)
        data.startWorkout(data.templates[0], now: now)
        data.active!.entries[0].sets[0].weight = 62.5
        let entry = data.active!.entries[0]
        XCTAssertEqual(data.toggleSet(entry.sets[0].id, in: entry.id, now: now), 180)
        XCTAssertEqual(data.restEnd, now.addingTimeInterval(180))
        XCTAssertEqual(data.active!.entries[0].sets.map(\.weight), [62.5, 62.5, 62.5])
        XCTAssertNil(data.toggleSet(entry.sets[0].id, in: entry.id, now: now))
        XCTAssertFalse(data.active!.entries[0].sets[0].done)
        data.active!.entries[0].sets[0].reps = nil
        XCTAssertNil(data.toggleSet(entry.sets[0].id, in: entry.id, now: now))
        XCTAssertFalse(data.active!.entries[0].sets[0].done)
    }

    func testFinishKeepsOnlyDoneSets() {
        var data = Seed.make()
        finished(&data, gym: 0, weight: 80, at: Date(timeIntervalSince1970: 1_000))
        XCTAssertNil(data.active)
        XCTAssertEqual(data.workouts[0].entries.count, 1)
        XCTAssertEqual(data.workouts[0].doneSets, 1)
        XCTAssertEqual(data.workouts[0].volume, 480)
        data.startWorkout(nil)
        data.finishWorkout()
        XCTAssertEqual(data.workouts.count, 1)
    }

    func testSwapKeepsFinishedSets() {
        var data = Seed.make()
        data.startWorkout(data.templates[0])
        let entry = data.active!.entries[0]
        _ = data.toggleSet(entry.sets[0].id, in: entry.id)
        let new = data.templates[2].items[0].exerciseID
        data.swap(entry: entry.id, to: new)
        XCTAssertEqual(data.active!.entries.count, 6)
        XCTAssertEqual(data.active!.entries[0].sets.count, 1)
        XCTAssertEqual(data.active!.entries[1].exerciseID, new)
        XCTAssertEqual(data.active!.entries[1].sets.count, 2)
    }

    func testAvailability() {
        var data = Seed.make()
        let id = data.exercises[0].id
        let gyms = data.gyms.map(\.id)
        data.setAvailable(false, exercise: id, at: gyms[1])
        XCTAssertEqual(data.exercises[0].gymIDs, [gyms[0], gyms[2]])
        data.setAvailable(false, exercise: id, at: gyms[0])
        data.setAvailable(false, exercise: id, at: gyms[2])
        XCTAssertEqual(data.exercises[0].gymIDs, [gyms[2]], "the last gym cannot be switched off")
        data.setAvailable(true, exercise: id, at: gyms[0])
        data.setAvailable(true, exercise: id, at: gyms[1])
        XCTAssertEqual(data.exercises[0].gymIDs, [])
    }

    func testDeleteGymKeepsTemplatesAndHistory() {
        var data = Seed.make()
        finished(&data, gym: 1, weight: 50, at: .now)
        let id = data.gyms[1].id
        data.templates[0].gymID = id
        data.deleteGym(id)
        XCTAssertNil(data.templates[0].gymID)
        XCTAssertEqual(data.workouts[0].gymName, "Side 1")
        XCTAssertEqual(data.selectedGymID, data.gyms[0].id)
    }

    func testNumbers() {
        XCTAssertEqual(Fmt.parse("62,5"), 62.5)
        XCTAssertEqual(Fmt.parse("62.5"), 62.5)
        XCTAssertNil(Fmt.parse(""))
        XCTAssertNil(Fmt.parse("-5"))
        XCTAssertNil(Fmt.parse("nan"))
        XCTAssertEqual(Fmt.number(62.5), "62.5")
        XCTAssertEqual(Fmt.number(60), "60")
        XCTAssertEqual(Fmt.rest(95), "1:35")
    }

    @MainActor func testStoreRoundTripAndBrokenFile() throws {
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appending(path: "gym-data.json")
        let store = Store(url: url)
        store.update { $0.gyms[0].name = "Home" }
        store.save()
        XCTAssertEqual(Store(url: url).data.gyms[0].name, "Home")

        XCTAssertThrowsError(try store.restore(from: Data("{}".utf8)))
        XCTAssertEqual(store.data.gyms[0].name, "Home")

        try Data("broken".utf8).write(to: url)
        let recovered = Store(url: url)
        XCTAssertNotNil(recovered.message)
        let files = try FileManager.default.contentsOfDirectory(atPath: folder.path)
        XCTAssertTrue(files.contains { $0.hasPrefix("gym-data-unreadable-") })
    }
}
