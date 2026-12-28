import UserNotifications

/// Reminders the watch schedules for itself: a free Apple account has no push, so nothing else can send them.
/// The tap a reminder makes is always the system's notification tap; tapping the reminder opens the app,
/// and AppDelegate starts the routine.
enum Reminders {
    static let category = "routine"
    /// The UserDefaults key for the Reminders switch.
    static let onKey = "remindersOn"

    /// Hour and minute of each daily reminder. Made-up defaults; an app's own copy sets its times.
    static let times: [(hour: Int, minute: Int)] = [(10, 0), (14, 0)]

    /// Replaces every pending reminder: none when off, one a day at each of `times` when on.
    /// Returns false when they were wanted but notifications aren't allowed.
    @discardableResult
    static func apply(_ on: Bool) async -> Bool {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        guard on else { return true }
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return false }
        let start = UNNotificationAction(identifier: "start", title: "Start", options: [.foreground])
        center.setNotificationCategories([
            UNNotificationCategory(identifier: category, actions: [start], intentIdentifiers: [])
        ])
        for time in times {
            let content = UNMutableNotificationContent()
            content.title = Routine.example.name
            content.body = "Ready when you are."
            content.categoryIdentifier = category
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(
                dateMatching: DateComponents(hour: time.hour, minute: time.minute),
                repeats: true
            )
            try? await center.add(
                UNNotificationRequest(identifier: "reminder-\(time.hour)-\(time.minute)", content: content, trigger: trigger)
            )
        }
        return true
    }
}
