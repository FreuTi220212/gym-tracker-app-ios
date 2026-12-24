import Foundation

/// Bundled exercise library (free-exercise-db, public domain). Read-only, works offline.
struct LibraryItem: Decodable {
    var id: UUID
    var name: String
    var muscle: String
    var secondary: [String]
    var equipment: String
    var steps: [String]
}

enum Library {
    static let items: [LibraryItem] = {
        guard let url = Bundle.main.url(forResource: "exercises", withExtension: "json"),
              let raw = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([LibraryItem].self, from: raw)) ?? []
    }()
    private static let byID = Dictionary(uniqueKeysWithValues: items.map { ($0.id, $0) })

    static func item(_ id: UUID) -> LibraryItem? { byID[id] }
}

extension Exercise {
    /// Every word must appear in the name, muscle or equipment, in any order ("press dumbbell").
    func matches(_ query: String) -> Bool {
        let text = "\(name) \(muscle) \(equipment)".replacingOccurrences(of: "-", with: " ")
        return query.replacingOccurrences(of: "-", with: " ").split(separator: " ")
            .allSatisfy { text.localizedCaseInsensitiveContains($0) }
    }
}
