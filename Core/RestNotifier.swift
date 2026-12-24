import UserNotifications

/// Local notification when the rest is over. Works while the app is in the background.
final class RestNotifier: NSObject, UNUserNotificationCenterDelegate {
    static let shared = RestNotifier()
    static var enabled = true
    private let id = "rest"

    func schedule(at end: Date?) {
        guard Self.enabled else { return }
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [id])
        guard let end, end.timeIntervalSinceNow > 0.5 else { return }
        center.requestAuthorization(options: [.alert, .sound]) { [id] granted, _ in
            let left = end.timeIntervalSinceNow
            guard granted, left > 0.5 else { return }
            let content = UNMutableNotificationContent()
            content.title = "Rest is over"
            content.body = "Next set"
            content.sound = .default
            center.add(UNNotificationRequest(
                identifier: id, content: content,
                trigger: UNTimeIntervalNotificationTrigger(timeInterval: left, repeats: false)))
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .sound])
    }
}
