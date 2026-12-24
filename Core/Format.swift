import Foundation

enum Fmt {
    private static let formatter: NumberFormatter = {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.numberStyle = .decimal
        f.usesGroupingSeparator = false
        f.maximumFractionDigits = 2
        return f
    }()

    static func number(_ value: Double?) -> String {
        guard let value else { return "" }
        return formatter.string(from: NSNumber(value: value)) ?? ""
    }

    /// Accepts comma and dot. Rejects negative, huge and non-numeric input.
    static func parse(_ text: String) -> Double? {
        let clean = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        guard let value = Double(clean), value.isFinite, value >= 0, value < 10_000 else { return nil }
        return value
    }

    static func set(_ entry: SetEntry) -> String {
        let reps = entry.reps ?? 0
        guard let weight = entry.weight, weight > 0 else { return "\(reps) reps" }
        return "\(number(weight)) × \(reps)"
    }

    static func sets(_ list: [SetEntry]) -> String { list.map(set).joined(separator: ", ") }

    static func rest(_ seconds: Int) -> String { String(format: "%d:%02d", seconds / 60, seconds % 60) }

    static func duration(_ workout: Workout) -> String {
        let minutes = Int((workout.end ?? .now).timeIntervalSince(workout.start) / 60)
        return minutes < 60 ? "\(minutes) min" : "\(minutes / 60) h \(minutes % 60) min"
    }

    static func day(_ date: Date) -> String {
        date.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated).locale(Locale(identifier: "en_GB")))
    }
}
