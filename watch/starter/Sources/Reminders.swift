import UserNotifications

/// Reminders the watch schedules for itself: a free Apple account has no push, so nothing else can send them.
/// The tap a reminder makes is always the system's notification tap; tapping the reminder opens the app,
/// and AppDelegate starts the routine.
enum Reminders {
    static let category = "routine"

    /// Hour and minute of each daily reminder. Made-up defaults; an app's own copy sets its times.
    static let times: [(hour: Int, minute: Int)] = [(10, 0), (14, 0)]

    static func apply(_ on: Bool) async {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        guard on, (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return }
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
    }
}
