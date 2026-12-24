import Foundation
import Observation

/// Holds all data and writes it to one JSON file in Documents (visible in the Files app).
@MainActor @Observable
final class Store {
    private(set) var data: AppData
    var message: String?

    @ObservationIgnored private let url: URL
    @ObservationIgnored private var pending: Task<Void, Never>?

    nonisolated static var defaultURL: URL {
        URL.documentsDirectory.appending(path: "gym-data.json")
    }

    init(url: URL = Store.defaultURL, fallback: AppData = Seed.make()) {
        self.url = url
        var loaded = fallback
        var problem: String?
        if FileManager.default.fileExists(atPath: url.path) {
            do {
                loaded = try Store.decode(Data(contentsOf: url))
            } catch {
                // Never overwrite data that could not be read: put it aside first.
                let name = "gym-data-unreadable-\(Int(Date.now.timeIntervalSince1970)).json"
                try? FileManager.default.moveItem(at: url, to: url.deletingLastPathComponent().appending(path: name))
                problem = "Your data could not be read. The old file is kept as \(name) in the Files app"
            }
        }
        data = loaded
        message = problem
    }

    func update(_ change: (inout AppData) -> Void) {
        change(&data)
        pending?.cancel()
        pending = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(400))
            if !Task.isCancelled { self?.save() }
        }
    }

    func save() {
        pending?.cancel()
        do { try Store.encode(data).write(to: url, options: .atomic) }
        catch { message = "Saving failed: \(error.localizedDescription)" }
    }

    /// Replaces everything. The current state is kept in a separate file first.
    func restore(from raw: Data) throws {
        let new = try Store.decode(raw)
        try Store.encode(data).write(
            to: url.deletingLastPathComponent().appending(path: "gym-data-before-import.json"), options: .atomic)
        data = new
        save()
    }

    nonisolated static func encode(_ data: AppData) throws -> Data {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.sortedKeys]
        return try encoder.encode(data)
    }

    nonisolated static func decode(_ raw: Data) throws -> AppData {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let data = try decoder.decode(AppData.self, from: raw)
        guard !data.gyms.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
        return data
    }
}
